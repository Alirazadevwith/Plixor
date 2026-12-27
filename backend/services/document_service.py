"""Reading text out of an uploaded assignment.

Only pure-Python parsers are used: Railway's buildpack installs wheels, not
system packages, so poppler/libreoffice/tesseract are not options. That rules
out OCR, which is why a scanned PDF is reported as `no_text` rather than
grading as a blank answer.

The file type is decided by the bytes, never by the client's filename or
Content-Type header -- both are attacker-controlled.
"""

import asyncio
import io
import json
import logging
import re
import unicodedata
import zipfile
import xml.etree.ElementTree as ET
from dataclasses import dataclass
from typing import Optional

from core.config import settings
from core.messages import Messages, upload_message, upload_too_large
from models.enums import ExtractionStatus

# Limits live in Settings so they are tunable per deployment without a code
# change; see core/config.py for what each one guards against.
MAX_UPLOAD_BYTES = settings.MAX_UPLOAD_BYTES

logger = logging.getLogger(__name__)

DOCX_DOCUMENT_ENTRY = "word/document.xml"
PPTX_SLIDE_RE = re.compile(r"ppt/slides/slide(\d+)\.xml$")
MAX_NOTEBOOK_OUTPUT_CHARS = 2000

PDF_MAGIC = b"%PDF-"
ZIP_MAGIC = b"PK\x03\x04"

TYPE_PDF = "application/pdf"
TYPE_DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
TYPE_PPTX = "application/vnd.openxmlformats-officedocument.presentationml.presentation"
TYPE_TEXT = "text/plain"

ALLOWED_TYPES = (TYPE_PDF, TYPE_DOCX, TYPE_PPTX, TYPE_TEXT)
DIRECT_MODEL_MIME_TYPES = frozenset({TYPE_PDF})

REPLACEMENT_CHAR = "�"

SMART_CHAR_MAP = {
    "‘": "'",
    "’": "'",
    "‚": "'",
    "“": '"',
    "”": '"',
    "„": '"',
    "•": "-",
    "●": "-",
    "▪": "-",
}

HYPHEN_LINEBREAK_RE = re.compile(r"(\w)-\n(\w)")
BLANK_LINE_RUN_RE = re.compile(r"\n{2,}")
INTRA_LINE_WHITESPACE_RE = re.compile(r"[^\S\n]+")


class _EncryptedDocument(Exception):
    pass


@dataclass
class ExtractionResult:
    status: ExtractionStatus
    text: str = ""
    error: Optional[str] = None
    detected_type: Optional[str] = None
    word_count: int = 0
    quality_flag: Optional[str] = None


def _detect_type(data: bytes) -> Optional[str]:
    """The media type implied by the content, or None if we cannot parse it."""
    if data.startswith(PDF_MAGIC):
        return TYPE_PDF

    if data.startswith(ZIP_MAGIC):
        # Office Open XML files are zip containers; a zip is not necessarily
        # a Word document or a PowerPoint presentation.
        try:
            with zipfile.ZipFile(io.BytesIO(data)) as zf:
                names = zf.namelist()
                if DOCX_DOCUMENT_ENTRY in names:
                    # Check the central-directory size before a parser
                    # decompresses XML into a potentially huge tree.
                    declared = zf.getinfo(DOCX_DOCUMENT_ENTRY).file_size
                    return (
                        TYPE_DOCX
                        if declared <= settings.MAX_DOCX_XML_BYTES
                        else None
                    )

                slides = [
                    (int(match.group(1)), name, zf.getinfo(name).file_size)
                    for name in names
                    if (match := PPTX_SLIDE_RE.fullmatch(name))
                ]
                if not slides:
                    return None
                if sum(size for _, _, size in slides) > settings.MAX_DOCX_XML_BYTES:
                    return None
                return TYPE_PPTX
        except (zipfile.BadZipFile, KeyError):
            return None

    try:
        decoded = data.decode("utf-8")
    except UnicodeDecodeError:
        return None

    # Decodable as UTF-8 is not the same as being a text document: NUL bytes
    # and a mass of control characters mean a binary file that happens to carry
    # no invalid sequences. Grading the mojibake would be worse than refusing.
    if "\x00" in decoded:
        return None
    control = sum(1 for ch in decoded if ch < " " and ch not in "\t\n\r")
    if control > len(decoded) * 0.05:
        return None

    return TYPE_TEXT


def _extract_pdf(data: bytes) -> str:
    from pypdf import PdfReader

    reader = PdfReader(io.BytesIO(data))
    if reader.is_encrypted:
        raise _EncryptedDocument()
    pages = reader.pages[: settings.MAX_PDF_PAGES]
    return "\n".join(page.extract_text() or "" for page in pages)


def _extract_docx(data: bytes) -> str:
    from docx import Document
    from docx.table import Table
    from docx.text.paragraph import Paragraph

    document = Document(io.BytesIO(data))
    blocks = []
    for child in document.element.body.iterchildren():
        if child.tag.endswith("}p"):
            blocks.append(Paragraph(child, document).text)
        elif child.tag.endswith("}tbl"):
            table = Table(child, document)
            for row in table.rows:
                blocks.append(" ".join(cell.text for cell in row.cells))
    return "\n".join(blocks)


def _extract_pptx(data: bytes) -> str:
    drawing_ns = "{http://schemas.openxmlformats.org/drawingml/2006/main}"
    with zipfile.ZipFile(io.BytesIO(data)) as zf:
        slides = sorted(
            (
                (int(match.group(1)), name)
                for name in zf.namelist()
                if (match := PPTX_SLIDE_RE.fullmatch(name))
            ),
            key=lambda slide: slide[0],
        )
        blocks = []
        for slide_number, name in slides:
            root = ET.fromstring(zf.read(name))
            paragraphs = []
            for paragraph in root.iter(f"{drawing_ns}p"):
                text = "".join(
                    node.text or "" for node in paragraph.iter(f"{drawing_ns}t")
                ).strip()
                if text:
                    paragraphs.append(text)
            if paragraphs:
                blocks.append(f"Slide {slide_number}\n" + "\n".join(paragraphs))
    return "\n\n".join(blocks)


def _extract_sync(data: bytes, media_type: str) -> str:
    if media_type == TYPE_PDF:
        return _extract_pdf(data)
    if media_type == TYPE_DOCX:
        return _extract_docx(data)
    if media_type == TYPE_PPTX:
        return _extract_pptx(data)
    return data.decode("utf-8", errors="replace")


def extract_notebook_text(data: bytes) -> str:
    notebook = json.loads(data.decode("utf-8"))
    if not isinstance(notebook, dict):
        raise ValueError("Invalid notebook document")

    source_blocks = []
    output_blocks = []
    output_chars = 0
    for cell in notebook.get("cells", []):
        if not isinstance(cell, dict):
            continue
        cell_type = cell.get("cell_type")
        source = cell.get("source", [])
        if isinstance(source, list):
            source_text = "".join(source)
        else:
            source_text = str(source)

        if source_text.strip():
            label = "Markdown" if cell_type == "markdown" else "Code" if cell_type == "code" else "Notebook"
            source_blocks.append(f"[{label} cell]\n{source_text.strip()}")

        if cell_type == "code" and output_chars < MAX_NOTEBOOK_OUTPUT_CHARS:
            for output in cell.get("outputs", []) or []:
                if not isinstance(output, dict):
                    continue
                output_texts = []
                text = output.get("text")
                if isinstance(text, list):
                    text = "".join(text)
                if isinstance(text, str) and text.strip():
                    output_texts.append(text.strip())
                if isinstance(output.get("data"), dict):
                    data_outputs = output["data"]
                    for mime_type in ("text/plain", "text/markdown"):
                        value = data_outputs.get(mime_type)
                        if isinstance(value, list):
                            value = "".join(value)
                        if isinstance(value, str) and value.strip():
                            output_texts.append(value.strip())
                for output_text in output_texts:
                    remaining = MAX_NOTEBOOK_OUTPUT_CHARS - output_chars
                    if remaining <= 0:
                        break
                    bounded_output = output_text[:remaining]
                    output_blocks.append(f"[Output]\n{bounded_output}")
                    output_chars += len(bounded_output)

    # Keep student-authored cells ahead of generated execution output so
    # truncation cannot discard the solution in favor of large dataframes.
    blocks = source_blocks + output_blocks
    if not blocks:
        raise ValueError("Notebook contains no readable cells")
    return "\n\n".join(blocks)


def normalize_text(text: str) -> str:
    text = unicodedata.normalize("NFKC", text)
    text = HYPHEN_LINEBREAK_RE.sub(r"\1\2", text)
    for smart, plain in SMART_CHAR_MAP.items():
        text = text.replace(smart, plain)
    text = BLANK_LINE_RUN_RE.sub("\n\n", text)
    text = INTRA_LINE_WHITESPACE_RE.sub(" ", text)
    return text.strip()


def count_words(text: str) -> int:
    return len(text.split())


def assess_quality(text: str) -> Optional[str]:
    non_space = [ch for ch in text if not ch.isspace()]
    if not non_space:
        return None
    alpha_ratio = sum(1 for ch in non_space if ch.isalpha()) / len(non_space)
    replacement_ratio = text.count(REPLACEMENT_CHAR) / len(non_space)
    if (
        alpha_ratio < settings.MIN_EXTRACTION_ALPHA_RATIO
        or replacement_ratio > settings.MAX_EXTRACTION_REPLACEMENT_RATIO
    ):
        return "junk"
    if count_words(text) < settings.MIN_RELIABLE_GRADING_WORDS:
        return "short"
    return None


async def extract_text(filename: str, data: bytes) -> ExtractionResult:
    """Read `data` as a document and return its text.

    Never raises: a document we cannot read is a result the student has to see,
    not an exception that loses their upload.
    """
    if len(data) > settings.MAX_UPLOAD_BYTES:
        return ExtractionResult(
            status=ExtractionStatus.too_large,
            error=upload_too_large(settings.MAX_UPLOAD_BYTES),
        )

    if not data:
        # Distinct from "we could not read any text": an empty file is not a
        # scan, and telling the student it might be one sends them looking for
        # a problem that is not there.
        return ExtractionResult(
            status=ExtractionStatus.no_text,
            error=Messages.UPLOAD_EMPTY,
            detected_type=TYPE_TEXT,
        )

    media_type = _detect_type(data)
    if filename.lower().endswith(".ipynb"):
        try:
            text = extract_notebook_text(data)
            if text:
                text = normalize_text(text)[: settings.MAX_EXTRACTED_CHARS]
                word_count = count_words(text)
                quality_flag = assess_quality(text)
                if quality_flag == "junk":
                    return ExtractionResult(
                        status=ExtractionStatus.low_quality,
                        text=text,
                        detected_type=TYPE_TEXT,
                        word_count=word_count,
                        quality_flag=quality_flag,
                    )
                return ExtractionResult(
                    status=ExtractionStatus.ok,
                    text=text,
                    detected_type=TYPE_TEXT,
                    word_count=word_count,
                    quality_flag=quality_flag,
                )
        except Exception:
            logger.exception("Could not extract notebook text from %s", filename)
            return ExtractionResult(
                status=ExtractionStatus.failed,
                error=upload_message(ExtractionStatus.failed.value),
                detected_type=TYPE_TEXT,
            )

    if media_type not in ALLOWED_TYPES:
        return ExtractionResult(
            status=ExtractionStatus.unsupported,
            error=upload_message(ExtractionStatus.unsupported.value),
            detected_type=media_type,
        )

    try:
        # pypdf and python-docx are synchronous and CPU-bound, so they run in a
        # thread. The timeout bounds how long one upload can hold that slot:
        # without it, a crafted file parked a worker thread for ~108 seconds.
        text = await asyncio.wait_for(
            asyncio.to_thread(_extract_sync, data, media_type),
            timeout=settings.EXTRACTION_TIMEOUT_SECONDS,
        )
    except asyncio.TimeoutError:
        return ExtractionResult(
            status=ExtractionStatus.failed,
            error=upload_message(ExtractionStatus.failed.value),
            detected_type=media_type,
        )
    except _EncryptedDocument:
        return ExtractionResult(
            status=ExtractionStatus.encrypted,
            error=upload_message(ExtractionStatus.encrypted.value),
            detected_type=media_type,
        )
    except Exception:
        # The parser's own words ("PdfReadError: EOF marker not found") mean
        # nothing to a student. Keep them in the log, where an operator looks.
        logger.exception("Could not extract text from %s", filename)
        return ExtractionResult(
            status=ExtractionStatus.failed,
            error=upload_message(ExtractionStatus.failed.value),
            detected_type=media_type,
        )

    text = text.strip()
    if not text:
        # Every non-ok status carries a reason: a document nobody can read must
        # not reach grading as a silent blank.
        return ExtractionResult(
            status=ExtractionStatus.no_text,
            error=upload_message(ExtractionStatus.no_text.value),
            detected_type=media_type,
        )

    text = normalize_text(text)[: settings.MAX_EXTRACTED_CHARS]
    word_count = count_words(text)
    quality_flag = assess_quality(text)

    if quality_flag == "junk":
        return ExtractionResult(
            status=ExtractionStatus.low_quality,
            text=text,
            error=upload_message(ExtractionStatus.low_quality.value),
            detected_type=media_type,
            word_count=word_count,
            quality_flag=quality_flag,
        )

    return ExtractionResult(
        status=ExtractionStatus.ok,
        text=text,
        detected_type=media_type,
        word_count=word_count,
        quality_flag=quality_flag,
    )
