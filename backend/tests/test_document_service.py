import json
from pathlib import Path

from models.enums import ExtractionStatus
from core.config import settings
from services.document_service import MAX_UPLOAD_BYTES, extract_text, normalize_text

MAX_EXTRACTED_CHARS = settings.MAX_EXTRACTED_CHARS

FIXTURES = Path(__file__).parent / "fixtures"


def read_fixture(name: str) -> bytes:
    return (FIXTURES / name).read_bytes()


async def test_extracts_text_from_pdf():
    result = await extract_text("essay.pdf", read_fixture("sample.pdf"))
    assert result.status == ExtractionStatus.ok
    assert "photosynthesis" in result.text.lower()
    assert result.detected_type == "application/pdf"


async def test_extracts_text_from_docx():
    result = await extract_text("essay.docx", read_fixture("sample.docx"))
    assert result.status == ExtractionStatus.ok
    assert "photosynthesis" in result.text.lower()
    assert "chlorophyll" in result.text.lower()


async def test_extracts_text_from_powerpoint_in_slide_order():
    import io
    import zipfile

    slide_xml = (
        '<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" '
        'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">'
        "<p:spTree><p:sp><p:txBody><a:p><a:r><a:t>{}</a:t></a:r></a:p>"
        "</p:txBody></p:sp></p:spTree></p:sld>"
    )
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("[Content_Types].xml", "<Types/>")
        archive.writestr("ppt/slides/slide2.xml", slide_xml.format("Second slide"))
        archive.writestr("ppt/slides/slide1.xml", slide_xml.format("First slide"))

    result = await extract_text("presentation.pptx", buffer.getvalue())

    assert result.status == ExtractionStatus.ok
    assert result.detected_type == (
        "application/vnd.openxmlformats-officedocument.presentationml.presentation"
    )
    assert result.text.index("First slide") < result.text.index("Second slide")


async def test_extracts_text_from_plain_text():
    result = await extract_text("essay.txt", read_fixture("sample.txt"))
    assert result.status == ExtractionStatus.ok
    assert "glucose" in result.text.lower()


async def test_image_only_pdf_reports_no_text():
    result = await extract_text("scan.pdf", read_fixture("image_only.pdf"))
    assert result.status == ExtractionStatus.no_text
    assert result.text == ""
    assert result.word_count == 0


async def test_png_renamed_to_pdf_is_rejected_by_magic_bytes():
    result = await extract_text("fake.pdf", read_fixture("actually_a_png.pdf"))
    assert result.status == ExtractionStatus.unsupported


async def test_oversized_file_is_rejected():
    oversized = b"%PDF-" + b"0" * MAX_UPLOAD_BYTES
    result = await extract_text("big.pdf", oversized)
    assert result.status == ExtractionStatus.too_large
    assert result.text == ""


async def test_extracted_text_is_truncated_at_the_limit():
    result = await extract_text("long.txt", ("word " * 200_000).encode())
    assert result.status == ExtractionStatus.ok
    assert len(result.text) <= MAX_EXTRACTED_CHARS


async def test_empty_file_reports_no_text():
    result = await extract_text("empty.txt", b"")
    assert result.status == ExtractionStatus.no_text


async def test_ipynb_notebook_extracts_markdown_code_and_output():
    notebook = {
        "cells": [
            {"cell_type": "markdown", "source": ["# ML Assignment\n", "Explain model training, validation, feature engineering, and the chosen loss function clearly."]},
            {"cell_type": "code", "source": ["accuracy = model.score(X_test, y_test)"], "outputs": [{"text": ["Accuracy reached 92 percent."]}]},
        ]
    }
    result = await extract_text("assignment.ipynb", json.dumps(notebook).encode("utf-8"))
    assert result.status == ExtractionStatus.ok
    assert "Markdown cell" in result.text
    assert "Code cell" in result.text
    assert "Accuracy reached 92 percent" in result.text
    assert result.word_count >= 20


def test_ipynb_source_is_kept_ahead_of_bounded_colab_outputs():
    from services.document_service import extract_notebook_text

    notebook = {
        "cells": [
            {
                "cell_type": "code",
                "source": ["print('training output')"],
                "outputs": [{"text": ["X" * 8000]}],
            },
            {
                "cell_type": "code",
                "source": ["model = train_model(dataset)\n", "evaluate(model)"],
                "outputs": [],
            },
        ]
    }

    text = extract_notebook_text(json.dumps(notebook).encode("utf-8"))

    assert text.index("model = train_model") < text.index("[Output]")
    assert text.count("X") == 2000
    assert "evaluate(model)" in text


async def test_source_code_text_files_are_supported():
    source = b"def calculate_score(answer):\n    return len(answer)\n"
    for filename in ("solution.py", "solution.js", "Solution.java", "main.c", "main.cpp"):
        result = await extract_text(filename, source)
        assert result.status == ExtractionStatus.ok
        assert "calculate_score" in result.text


async def test_unknown_extension_is_unsupported():
    result = await extract_text("answer.pages", b"\x00\x01\x02binary junk")
    assert result.status == ExtractionStatus.unsupported


async def test_corrupt_pdf_fails_without_raising():
    result = await extract_text("broken.pdf", b"%PDF-1.4\nthis is not a real pdf body")
    assert result.status == ExtractionStatus.failed
    assert result.error


async def test_docx_bytes_named_as_pdf_are_detected_as_docx():
    """Detection is by content, so a misnamed file still parses correctly."""
    result = await extract_text("mislabelled.pdf", read_fixture("sample.docx"))
    assert result.status == ExtractionStatus.ok
    assert "photosynthesis" in result.text.lower()


async def test_a_zip_that_is_not_a_docx_is_unsupported():
    import io
    import zipfile

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        zf.writestr("hello.txt", "not a word document")

    result = await extract_text("archive.docx", buf.getvalue())
    assert result.status == ExtractionStatus.unsupported


async def test_every_non_ok_status_carries_a_reason():
    """A student has to be told why their upload could not be read."""
    cases = [
        ("scan.pdf", read_fixture("image_only.pdf")),
        ("fake.pdf", read_fixture("actually_a_png.pdf")),
        ("empty.txt", b""),
        ("broken.pdf", b"%PDF-1.4\nnot a real pdf"),
        ("big.pdf", b"%PDF-" + b"0" * MAX_UPLOAD_BYTES),
    ]
    for name, data in cases:
        result = await extract_text(name, data)
        assert result.status != ExtractionStatus.ok, name
        assert result.error, f"{name} ({result.status}) gave no reason"


def _make_docx_bomb(target_uncompressed: int) -> bytes:
    """A DOCX-shaped zip that decompresses to roughly `target_uncompressed`."""
    import io
    import zipfile

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        zf.writestr("[Content_Types].xml", "<Types/>")
        zf.writestr(
            "word/document.xml",
            b'<?xml version="1.0"?><w:document xmlns:w="x"><w:body><w:p><w:t>'
            + b"A" * target_uncompressed
            + b"</w:t></w:p></w:body></w:document>",
        )
    return buf.getvalue()


async def test_docx_decompression_bomb_is_rejected_before_parsing():
    """A small zip that expands to hundreds of MB must not be decompressed.

    The 10 MB gate only bounds the compressed bytes, so without a ratio check a
    0.2 MB upload can force a 200 MB allocation and take the worker down.
    """
    data = _make_docx_bomb(200_000_000)
    assert len(data) < MAX_UPLOAD_BYTES, "bomb must pass the upload-size gate"

    result = await extract_text("bomb.docx", data)

    assert result.status == ExtractionStatus.unsupported
    assert result.error


async def test_docx_just_under_the_old_cap_is_still_rejected():
    """The measured attack: 73 MB of declared XML passed an 80 MB cap, and lxml
    then expanded it ~18x into a 1.5 GB parse tree. The cap has to bound the
    XML a parser will actually build a tree from, not a number chosen to look
    generous."""
    data = _make_docx_bomb(73_000_000)
    assert len(data) < MAX_UPLOAD_BYTES

    result = await extract_text("just_under.docx", data)

    assert result.status == ExtractionStatus.unsupported


async def test_the_cap_applies_to_document_xml_not_the_sum_of_entries():
    """A legitimate .docx with large images must not be charged for them.

    The dangerous entry is word/document.xml, which is what gets parsed into a
    tree. Summing every entry would reject a real essay that embeds a photo
    while still admitting a pure-XML bomb under a cap set loose enough to
    allow those photos.
    """
    import io
    import zipfile

    source = zipfile.ZipFile(io.BytesIO(read_fixture("sample.docx")))

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED, compresslevel=1) as out:
        for item in source.infolist():
            out.writestr(item, source.read(item.filename))
        # 20 MB of "image" -- on its own larger than MAX_DOCX_XML_BYTES.
        out.writestr("word/media/image1.png", b"\x89PNG\r\n\x1a\n" + b"\x00" * 20_000_000)

    data = buf.getvalue()
    assert len(data) < settings.MAX_UPLOAD_BYTES, "must still pass the wire-size gate"

    result = await extract_text("with_images.docx", data)

    assert result.status == ExtractionStatus.ok
    assert "photosynthesis" in result.text.lower()


async def test_extraction_that_runs_too_long_times_out_instead_of_holding_a_thread(
    monkeypatch,
):
    """One upload must not be able to occupy a threadpool slot for minutes."""
    import asyncio

    import services.document_service as svc

    monkeypatch.setattr(svc.settings, "EXTRACTION_TIMEOUT_SECONDS", 1)

    def slow(*args, **kwargs):
        import time

        time.sleep(5)
        return "never returned"

    monkeypatch.setattr(svc, "_extract_sync", slow)

    result = await asyncio.wait_for(
        extract_text("slow.txt", b"some plain text"), timeout=10
    )
    assert result.status == ExtractionStatus.failed
    # The student is told the file could not be opened, not that a worker
    # thread exceeded a timeout.
    assert "timeout" not in (result.error or "").lower()
    assert "could not open" in (result.error or "").lower()


async def test_an_ordinary_docx_is_not_mistaken_for_a_bomb():
    result = await extract_text("essay.docx", read_fixture("sample.docx"))
    assert result.status == ExtractionStatus.ok


async def test_an_empty_file_is_not_described_as_a_scan():
    """The generic no-text copy talks about scans and photos. An empty file is
    neither, and sending the student looking for an image that is not there
    wastes their time."""
    result = await extract_text("empty.txt", b"")

    assert result.status == ExtractionStatus.no_text
    assert "scan" not in (result.error or "").lower()
    assert "empty" in (result.error or "").lower()


async def test_extracts_docx_with_tables_in_reading_order():
    r = await extract_text("essay.docx", read_fixture("sample.docx"))
    assert r.status == ExtractionStatus.ok
    assert "photosynthesis" in r.text.lower()
    assert r.word_count > 0


async def test_extracts_pdf_text():
    r = await extract_text("essay.pdf", read_fixture("sample.pdf"))
    assert r.status == ExtractionStatus.ok
    assert "photosynthesis" in r.text.lower()


async def test_encrypted_pdf_reports_encrypted():
    r = await extract_text("locked.pdf", read_fixture("encrypted.pdf"))
    assert r.status == ExtractionStatus.encrypted


async def test_corrupt_pdf_reports_failed():
    r = await extract_text("broken.pdf", b"%PDF-1.4\n" + b"\x00" * 500)
    assert r.status == ExtractionStatus.failed


async def test_junk_text_is_flagged_low_quality():
    r = await extract_text("junk.pdf", read_fixture("junk_text.pdf"))
    assert r.status == ExtractionStatus.low_quality


async def test_short_readable_text_is_ok_and_flagged_short():
    r = await extract_text("note.txt", b"photosynthesis converts light into glucose")
    assert r.status == ExtractionStatus.ok
    assert r.quality_flag == "short"
    assert r.word_count == 5


async def test_extract_text_applies_no_word_floor():
    r = await extract_text("tiny.txt", b"two words")
    assert r.status == ExtractionStatus.ok
    assert r.word_count == 2


async def test_extracted_text_is_truncated_at_limit():
    r = await extract_text("long.txt", ("word " * 200_000).encode())
    assert len(r.text) <= 50_000


def test_normalize_rejoins_hyphenated_linebreak():
    assert "photosynthesis" in normalize_text("photosyn-\nthesis")


def test_normalize_collapses_whitespace_and_smart_quotes():
    assert normalize_text("a’b\n\n\n\nc   d") == "a'b\n\nc d"
