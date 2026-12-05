# PLIXOR Assignments Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A dedicated Assignments feature where a teacher authors a rubric-backed task and students upload a text document whose text is extracted with pypdf/python-docx and graded in the background against that rubric by the existing LangGraph pipeline.

**Architecture:** Two new tables (`assignments`, `assignment_submissions`) for the two genuinely new concepts; `rubric_criteria`, `answer_attachments` and `evaluations` are generalized with a nullable second parent FK and a check constraint so rubrics, uploads and grading results stay single-sourced. Extraction is pure library work in `services/document_service.py` (`pypdf` + `python-docx`, no LLM, no OCR, no new dependencies) which *measures* and never *decides*; each feature applies its own policy to the measurements. Grading reuses the compiled LangGraph `workflow` and a shared guarded runner extracted from `ai_service`.

**Tech Stack:** FastAPI, async SQLAlchemy 2.x, Pydantic v2, Alembic, LangGraph + Gemini/Groq (grading only), `pypdf` + `python-docx` (both already present), pytest/pytest-asyncio, React 19 + TanStack Query.

**Spec:** `docs/superpowers/specs/2026-12-03-assignments-design.md`

## Global Constraints

- Python 3.12. All backend paths stay `async`; blocking parse work goes through `asyncio.to_thread`.
- **New code carries no comments and no docstrings.** Rationale lives in the spec. Do not strip comments from existing files.
- **No new runtime dependency may be added.** Extraction uses `pypdf` and `python-docx`, which `requirements.txt` already pins. No `torch`, `transformers`, CUDA package, OCR engine, `docling`, or `pandas` may enter `requirements.txt`, directly or transitively.
- Extraction never calls an LLM. LLMs are used only to evaluate a student's answer against teacher-authored questions and rubrics.
- Railway's filesystem is ephemeral. Uploaded bytes live in Postgres.
- Every schema change ships as an Alembic revision. `create_all` is not reintroduced outside tests.
- All user-facing copy goes in `core/messages.py`. No error strings inline in routers or components.
- Limits stay `Settings` fields: `MAX_UPLOAD_BYTES` 10 MB, `MAX_DOCX_XML_BYTES` 8 MB, `MAX_PDF_PAGES` 50, `MAX_EXTRACTED_CHARS` 50,000, `EXTRACTION_TIMEOUT_SECONDS` 20, plus the new `MIN_SUBMISSION_WORDS` 20, `MIN_RELIABLE_GRADING_WORDS` 300, `MIN_EXTRACTION_ALPHA_RATIO` 0.35, `MAX_EXTRACTION_REPLACEMENT_RATIO` 0.05.
- File type is determined by magic bytes, never by filename or client `Content-Type`.
- Allowlist: PDF, DOCX, TXT, MD.
- Existing exam behaviour must not regress: no change may cost a student marks they would have received before.

## Review Focus

Five failure modes the spec implies that no happy path exercises. Each has a test pinned to the task that owns the code.

1. **A `low_quality` exam attachment** must still contribute its text to an exam answer, or the new quality gate silently zeroes a student who would have been graded before — Task 2.
2. **A 5-word exam attachment** must still be accepted, because the 20-word floor is assignment policy, not extractor behaviour — Task 2.
3. **A password-protected PDF** must report a distinct, actionable failure rather than the generic "damaged file" copy — Task 1.
4. **Replacing a rubric after a submission is graded** must be refused, or `ON DELETE CASCADE` destroys the criterion scores behind marks a teacher already published — Task 5.
5. **A rubric totalling less than the assignment's marks** must normalise, so no student is shown a mark out of a denominator the rubric cannot reach — Task 7.

---

### Task 1: Extraction accuracy, validation and measurement

Keeps `pypdf` and `python-docx` as the engines and adds no dependency. What changes inside `services/document_service.py`: DOCX is read in true document order, every extraction is normalized, encryption is detected, and the result carries a word count and a quality verdict. The public `extract_text` signature is unchanged and its existing statuses keep their meanings.

**Files:**
- Modify: `backend/core/config.py`
- Modify: `backend/core/messages.py`
- Modify: `backend/models/enums.py`
- Modify: `backend/services/document_service.py`
- Test: `backend/tests/test_document_service.py`, `backend/tests/fixtures/` (add `encrypted.pdf`, `junk_text.pdf`)

**Interfaces:**
- Produces: `ExtractionResult` dataclass gaining `word_count: int` and `quality_flag: str | None`; `async def extract_text(filename: str, data: bytes) -> ExtractionResult` unchanged in signature. New `ExtractionStatus` members `low_quality`, `insufficient_text`, `encrypted`. New helpers in the same module: `normalize_text(text: str) -> str`, `count_words(text: str) -> int`, `assess_quality(text: str) -> str | None`.
- `extract_text` applies no word floor. It reports `word_count`; callers decide.

- [ ] **Step 1: Confirm the baseline is green before changing anything**

Run: `cd backend && source .venv/bin/activate && python -m pytest -q`
Expected: 394 passed. `requirements.txt` is not modified by this task.

- [ ] **Step 2: Add the new settings and enum members**

`core/config.py`: `MIN_SUBMISSION_WORDS: int = 20`, `MIN_RELIABLE_GRADING_WORDS: int = 300`, `MIN_EXTRACTION_ALPHA_RATIO: float = 0.35`, `MAX_EXTRACTION_REPLACEMENT_RATIO: float = 0.05`.
`models/enums.py`: add `low_quality`, `insufficient_text`, `encrypted` to `ExtractionStatus`.
`core/messages.py`: add `UPLOAD` entries for `insufficient_text` (names the word count and the minimum), `low_quality`, and `encrypted` ("This document is password protected. Please remove the password and upload it again.").

- [ ] **Step 3: Generate the two new fixtures**

Using `pypdf`: `encrypted.pdf` is `sample.pdf` re-written through `PdfWriter` with `.encrypt("secret")`; `junk_text.pdf` carries text whose alphabetic ratio is below 0.35 (e.g. a page of `#### %%%% @@@@ ++++`). Commit both.

- [ ] **Step 4: Write the failing tests**

```python
async def test_extracts_docx_with_tables_in_reading_order():
    r = await extract_text("essay.docx", read_fixture("sample.docx"))
    assert r.status == ExtractionStatus.ok
    assert "photosynthesis" in r.text.lower()
    assert r.word_count > 0

async def test_extracts_pdf_text():
    r = await extract_text("essay.pdf", read_fixture("sample.pdf"))
    assert r.status == ExtractionStatus.ok
    assert "photosynthesis" in r.text.lower()

async def test_image_only_pdf_reports_no_text():
    r = await extract_text("scan.pdf", read_fixture("image_only.pdf"))
    assert r.status == ExtractionStatus.no_text
    assert r.text == "" and r.word_count == 0

async def test_encrypted_pdf_reports_encrypted():
    r = await extract_text("locked.pdf", read_fixture("encrypted.pdf"))
    assert r.status == ExtractionStatus.encrypted

async def test_png_renamed_to_pdf_is_rejected_by_magic_bytes():
    r = await extract_text("fake.pdf", read_fixture("actually_a_png.pdf"))
    assert r.status == ExtractionStatus.unsupported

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

async def test_oversized_file_is_rejected():
    r = await extract_text("big.pdf", b"%PDF-" + b"0" * (10 * 1024 * 1024 + 1))
    assert r.status == ExtractionStatus.too_large

async def test_extracted_text_is_truncated_at_limit():
    r = await extract_text("long.txt", ("word " * 200_000).encode())
    assert len(r.text) <= 50_000

def test_normalize_rejoins_hyphenated_linebreak():
    assert "photosynthesis" in normalize_text("photosyn-\nthesis")

def test_normalize_collapses_whitespace_and_smart_quotes():
    assert normalize_text("a’b\n\n\n\nc   d") == "a'b\n\nc d"
```

- [ ] **Step 5: Run to verify they fail**

Run: `cd backend && python -m pytest tests/test_document_service.py -v`
Expected: FAIL — new statuses and helpers undefined, Docling not yet wired.

- [ ] **Step 6: Implement the extraction changes**

In `services/document_service.py`, keep `_detect_type`, the size check and the empty check exactly as they are — they already satisfy the signature/MIME requirement and the DOCX zip-bomb bound.

- `_extract_pdf`: construct `PdfReader`; if `reader.is_encrypted`, signal `encrypted` (do not attempt text); otherwise join `page.extract_text() or ""` over at most `MAX_PDF_PAGES` pages. `PdfReadError`/`PdfStreamError` and any other parser exception propagate to the existing handler, which maps them to `failed`.
- `_extract_docx`: walk `document.element.body` with `iterchildren()`, emitting a `Paragraph`'s text for `}p` children and a `Table`'s rows (cells joined by a separator) for `}tbl` children, so order follows the document rather than paragraphs-then-tables.
- Both stay inside the existing `asyncio.to_thread` + `asyncio.wait_for` wrapper.
- Signalling `encrypted` out of the sync helper: raise a module-private exception that `extract_text` catches and maps, so the status decision stays in `extract_text` with the others.

Then add `normalize_text` (NFKC, de-hyphenate `-\n`, collapse blank-line runs to one blank line and intra-line whitespace to single spaces, smart quotes and bullet glyphs to ASCII), `count_words` (whitespace tokenisation), and `assess_quality` (returns `"junk"` when either ratio in Global Constraints is breached, `"short"` when `word_count < MIN_RELIABLE_GRADING_WORDS`, else `None`). `extract_text` normalizes, truncates to `MAX_EXTRACTED_CHARS`, counts words, assesses quality, and returns `low_quality` for `"junk"` or `ok` carrying `quality_flag` otherwise.

- [ ] **Step 7: Run the full suite**

Run: `cd backend && python -m pytest -q`
Expected: PASS — 394 existing plus the new extraction tests.

- [ ] **Step 8: Commit**

```bash
git add backend/core backend/models/enums.py backend/services/document_service.py backend/tests
git commit -m "feat: document-order DOCX, encryption detection, word count and quality gate"
```

---

### Task 2: Extraction policy and the exam-path consequence

Owns Review Focus items 1 and 2. `low_quality` is new, so the exam path must be taught about it before any assignment code depends on it.

**Files:**
- Modify: `backend/services/answer_resolution.py`
- Modify: `backend/services/ai_service.py`
- Modify: `backend/models/models.py`
- Create: `backend/migrations/versions/<rev>_extraction_quality_columns.py`
- Test: `backend/tests/test_answer_resolution.py`, `backend/tests/test_attachment_api.py`

**Interfaces:**
- Produces: `AnswerAttachment.word_count: int` (default 0) and `AnswerAttachment.quality_flag: str | None`; `resolve_effective_answer` admits `ok` and `low_quality`; `GRADEABLE_STATUSES: frozenset[ExtractionStatus]` exported from `services/answer_resolution.py` as the single definition of "this text may be graded".

- [ ] **Step 1: Write the failing tests**

```python
def test_low_quality_attachment_still_contributes():
    a = answer(text="note", extracted="essay body", status=ExtractionStatus.low_quality)
    assert resolve_effective_answer(a) == "note\n\nessay body"

def test_failed_extraction_contributes_nothing():
    a = answer(text="note", extracted="garbage", status=ExtractionStatus.failed)
    assert resolve_effective_answer(a) == "note"

def test_insufficient_text_contributes_nothing():
    a = answer(text="", extracted="two words", status=ExtractionStatus.insufficient_text)
    assert resolve_effective_answer(a) == ""

async def test_short_exam_attachment_is_accepted(client, make_submission, make_question):
    sub = await make_submission()
    q = await make_question(exam=sub.exam, question_type=QuestionType.subjective)
    res = await client.post(url(sub, q), files={"file": ("a.txt", b"two words")},
                            headers=auth_headers(sub.student.user))
    assert res.status_code == 201
    assert res.json()["extraction_status"] == "ok"
    assert res.json()["word_count"] == 2
```

- [ ] **Step 2: Run to verify they fail**

Run: `cd backend && python -m pytest tests/test_answer_resolution.py tests/test_attachment_api.py -v`
Expected: FAIL — `low_quality` not admitted; `word_count` absent from the response.

- [ ] **Step 3: Add the two attachment columns and their migration**

`word_count` (`Integer`, default 0, `server_default="0"`, not null), `quality_flag` (`String(32)`, nullable). Autogenerate, then verify the revision alters only `answer_attachments` and adds the three `ExtractionStatus` values (`ALTER TYPE ... ADD VALUE` on Postgres; the enum is VARCHAR on SQLite).

- [ ] **Step 4: Widen `resolve_effective_answer` and plumb review flagging into exam grading**

Define `GRADEABLE_STATUSES = frozenset({ExtractionStatus.ok, ExtractionStatus.low_quality})` and test against it. In `ai_service._do_evaluate`, when a graded subjective answer's attachment status is `low_quality`, append a review note and set `evaluation.needs_review = True`, reusing the existing `review_notes` list.

- [ ] **Step 5: Persist the measurements at upload**

In `routers/submissions.py::upload_attachment`, store `word_count` and `quality_flag` from the `ExtractionResult`, and add both to `AttachmentResponse` in `schemas/schemas.py`.

- [ ] **Step 6: Run the full suite**

Run: `cd backend && python -m pytest -q`
Expected: PASS

- [ ] **Step 7: Commit**

```bash
git add backend/services backend/models backend/migrations backend/routers/submissions.py backend/schemas/schemas.py backend/tests
git commit -m "fix: low-quality extractions still grade and flag for review"
```

---

### Task 3: Assignment models and schema generalization

**Files:**
- Modify: `backend/models/enums.py`, `backend/models/models.py`
- Create: `backend/migrations/versions/<rev>_assignments.py`
- Test: `backend/tests/test_assignment_model.py`

**Interfaces:**
- Produces: `AssignmentStatus` enum (`draft`, `active`, `closed`); models `Assignment` and `AssignmentSubmission` exactly as tabulated in the spec's Data model section; `RubricCriterion.assignment_id`, `AnswerAttachment.assignment_submission_id` and `Evaluation.assignment_submission_id`, each nullable with a `CheckConstraint` named `ck_<table>_one_parent` requiring exactly one parent; `Assignment.criteria`, `AssignmentSubmission.attachment` and `AssignmentSubmission.evaluation` relationships with `cascade="all, delete-orphan"`.

- [ ] **Step 1: Write the failing tests**

```python
async def test_assignment_submission_is_unique_per_student(db, make_assignment, make_student):
    a = await make_assignment(); s = await make_student(section=a.section)
    db.add(AssignmentSubmission(assignment_id=a.id, student_id=s.id)); await db.flush()
    db.add(AssignmentSubmission(assignment_id=a.id, student_id=s.id))
    with pytest.raises(IntegrityError):
        await db.flush()

async def test_criterion_requires_exactly_one_parent(db, make_assignment, make_question):
    a = await make_assignment(); q = await make_question()
    db.add(RubricCriterion(question_id=q.id, assignment_id=a.id, criterion_name="x",
                           description="x", keywords="x", marks=1.0, weight=1.0))
    with pytest.raises(IntegrityError):
        await db.flush()

async def test_criterion_with_no_parent_is_rejected(db):
    db.add(RubricCriterion(criterion_name="x", description="x", keywords="x", marks=1.0, weight=1.0))
    with pytest.raises(IntegrityError):
        await db.flush()

async def test_evaluation_requires_exactly_one_parent(db, make_submission, make_assignment_submission):
    ...  # both parents set -> IntegrityError

async def test_attachment_content_is_deferred(db, make_assignment_submission):
    ...  # assert "content" in inspect(loaded).unloaded
```

- [ ] **Step 2: Run to verify they fail**

Run: `cd backend && python -m pytest tests/test_assignment_model.py -v`
Expected: FAIL with ImportError

- [ ] **Step 3: Add the enum, the two models and the three generalizations**

Make `RubricCriterion.question_id`, `AnswerAttachment.answer_id` and `Evaluation.submission_id` nullable, add the new parent columns, and add each `CheckConstraint`. Add `UniqueConstraint("assignment_id", "student_id")` to `assignment_submissions` and unique constraints on both new `_submission_id` columns.

- [ ] **Step 4: Add the fixtures**

In `backend/tests/conftest.py`:

- `make_assignment(teacher=None, section=None, status=AssignmentStatus.active, **kw)` — accepts `total_marks`, `due_at`, `cutoff_at`, `instructions`, and two rubric controls used by later tasks: `criteria` (a list; `[]` means create none) and `criteria_marks` (a list of marks, one criterion each). Default: two criteria whose marks sum to `total_marks`. Sets `assignment.teacher` and `assignment.section` on the returned instance, and `assignment.criteria`, as `make_exam` does.
- `make_assignment_submission(assignment=None, student=None, status=SubmissionStatus.in_progress, with_document=False, **kw)` — when `with_document` is true, attaches an `AnswerAttachment` with `extraction_status=ok`, extracted text containing the fixture rubric's keywords, and a `word_count` above `MIN_SUBMISSION_WORDS`. Accepts `extraction_status` and `quality_flag` so Task 7 can build a `low_quality` submission.

- [ ] **Step 5: Autogenerate and verify the migration**

Run: `cd backend && alembic revision --autogenerate -m "assignments" && DATABASE_URL=sqlite+aiosqlite:///./_tmp.db alembic upgrade head && rm _tmp.db`
Expected: exit 0; the revision creates two tables and alters three, touching nothing else.

- [ ] **Step 6: Run the full suite**

Run: `cd backend && python -m pytest -q`
Expected: PASS

- [ ] **Step 7: Commit**

```bash
git add backend/models backend/migrations backend/tests
git commit -m "feat: add Assignment models; generalize rubric, attachment and evaluation parents"
```

---

### Task 4: Authorization dependencies

**Files:**
- Modify: `backend/core/dependencies.py`, `backend/core/messages.py`
- Test: `backend/tests/test_assignment_authorization.py`

**Interfaces:**
- Produces, all in `core/dependencies.py`: `get_owned_assignment(id, current_user, db) -> Assignment`; `get_accessible_assignment(id, current_user, db) -> Assignment`; `get_accessible_assignment_submission(sid, current_user, db) -> AssignmentSubmission`. Messages: `ASSIGNMENT_NOT_FOUND`, `NO_ACCESS_ASSIGNMENT`.

- [ ] **Step 1: Write the failing tests**

These call the dependencies directly rather than through HTTP, so this task
leaves a green suite — no route exists yet. The end-to-end 403 checks belong
to the tasks that add the routes (Task 5 and Task 8).

```python
async def test_owned_assignment_rejects_another_teacher(db, make_teacher, make_assignment):
    a = await make_assignment(); other = await make_teacher()
    with pytest.raises(HTTPException) as exc:
        await get_owned_assignment(a.id, other, db)
    assert exc.value.status_code == 403

async def test_owned_assignment_allows_admin(db, make_user, make_assignment):
    a = await make_assignment(); admin = await make_user(role=UserRole.admin)
    assert (await get_owned_assignment(a.id, admin, db)).id == a.id

async def test_missing_assignment_is_404(db, make_teacher):
    with pytest.raises(HTTPException) as exc:
        await get_owned_assignment(uuid.uuid4(), await make_teacher(), db)
    assert exc.value.status_code == 404

async def test_accessible_assignment_rejects_draft_for_student(db, make_student, make_assignment):
    a = await make_assignment(status=AssignmentStatus.draft)
    s = await make_student(section=a.section)
    with pytest.raises(HTTPException) as exc:
        await get_accessible_assignment(a.id, s.user, db)
    assert exc.value.status_code == 403

async def test_accessible_assignment_rejects_other_section(db, make_student, make_assignment):
    a = await make_assignment(); s = await make_student()
    with pytest.raises(HTTPException) as exc:
        await get_accessible_assignment(a.id, s.user, db)
    assert exc.value.status_code == 403

async def test_accessible_assignment_allows_own_section_student(db, make_student, make_assignment):
    a = await make_assignment(); s = await make_student(section=a.section)
    assert (await get_accessible_assignment(a.id, s.user, db)).id == a.id

async def test_submission_dependency_rejects_other_student(db, make_assignment_submission, make_student):
    sub = await make_assignment_submission(); intruder = await make_student()
    with pytest.raises(HTTPException) as exc:
        await get_accessible_assignment_submission(sub.id, intruder.user, db)
    assert exc.value.status_code == 403

async def test_submission_dependency_allows_owning_student_and_teacher(db, make_assignment_submission):
    ...  # owning student and the assignment's teacher both resolve the submission
```

- [ ] **Step 2: Run to verify they fail**

Run: `cd backend && python -m pytest tests/test_assignment_authorization.py -v`
Expected: FAIL with ImportError — the dependencies are undefined.

- [ ] **Step 3: Implement the three dependencies**

Reuse `_owns`. `get_accessible_assignment_submission` loads the submission, then authorizes the owning student, the assignment's teacher, or an admin — the dependency form of `submissions.py::_authorize_submission_read`.

- [ ] **Step 4: Run the full suite**

Run: `cd backend && python -m pytest -q`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add backend/core backend/tests/test_assignment_authorization.py
git commit -m "feat: add assignment authorization dependencies"
```

---

### Task 5: Teacher authoring, rubric and publish validation

Owns Review Focus item 4.

**Files:**
- Create: `backend/routers/assignments.py`
- Modify: `backend/main.py`, `backend/schemas/schemas.py`, `backend/core/messages.py`, `backend/frontend-facing nothing`
- Test: `backend/tests/test_assignment_authoring.py`

**Interfaces:**
- Produces: `validate_assignment_is_publishable(assignment, db) -> list[str]` returning warnings and raising `HTTPException(400)` on refusal; routes `GET /`, `POST /`, `GET /{id}`, `PUT /{id}`, `DELETE /{id}`, `PUT /{id}/criteria`, `PATCH /{id}/criteria`, `POST /{id}/generate-rubric`, `POST /{id}/publish`, `POST /{id}/close`; schemas `AssignmentCreate`, `AssignmentResponse`, `AssignmentCriterionIn`, `AssignmentDetailResponse`, `PublishResponse`.
- Consumes: `get_owned_assignment` (Task 4), `ai_service.generate_rubric`.

- [ ] **Step 1: Write the failing tests**

```python
async def test_publish_refused_without_criteria(client, make_assignment):
    a = await make_assignment(status=AssignmentStatus.draft, criteria=[])
    res = await client.post(f"/api/assignments/{a.id}/publish", headers=auth_headers(a.teacher))
    assert res.status_code == 400

async def test_publish_warns_when_criteria_total_differs(client, make_assignment):
    a = await make_assignment(status=AssignmentStatus.draft, total_marks=100.0, criteria_marks=[30.0, 30.0])
    res = await client.post(f"/api/assignments/{a.id}/publish", headers=auth_headers(a.teacher))
    assert res.status_code == 200
    assert res.json()["status"] == "active"
    assert res.json()["warnings"]

async def test_replacing_rubric_refused_after_grading(client, db, make_assignment, make_assignment_submission):
    a = await make_assignment()
    await make_assignment_submission(assignment=a, status=SubmissionStatus.evaluated)
    res = await client.put(f"/api/assignments/{a.id}/criteria", json={"criteria": []},
                           headers=auth_headers(a.teacher))
    assert res.status_code == 400

async def test_text_only_criterion_edit_allowed_after_grading(client, db, make_assignment, make_assignment_submission):
    a = await make_assignment()
    await make_assignment_submission(assignment=a, status=SubmissionStatus.evaluated)
    cid = a.criteria[0].id
    res = await client.patch(f"/api/assignments/{a.id}/criteria",
                             json={"edits": [{"id": str(cid), "criterion_name": "Clarity"}]},
                             headers=auth_headers(a.teacher))
    assert res.status_code == 200
    scores = await db.scalar(select(func.count(CriterionScore.id)).where(CriterionScore.criterion_id == cid))
    assert scores > 0

async def test_instructions_locked_once_active(client, make_assignment):
    ...  # PUT changing instructions on an active assignment -> 400
```

- [ ] **Step 2: Run to verify they fail**

Run: `cd backend && python -m pytest tests/test_assignment_authoring.py -v`
Expected: FAIL with 404

- [ ] **Step 3: Add the schemas**

`AssignmentCreate` validates `due_at` in the future on create, `cutoff_at >= due_at` when present, and `total_marks > 0`. `AssignmentResponse` never exposes criterion `keywords` to students — the student detail response carries criterion name, description and marks only, mirroring how `get_exam_questions` withholds answer keys.

- [ ] **Step 4: Implement the router and mount it**

`validate_assignment_is_publishable` refuses on empty `instructions`, zero criteria, or criteria marks summing to zero; returns a warning naming both figures when the sum differs from `total_marks`. `PUT /{id}/criteria` refuses when any submission for the assignment is `evaluated`. `PATCH /{id}/criteria` updates only `criterion_name` and `description`. Mount at `/api/assignments` in `main.py`.

- [ ] **Step 5: Run tests**

Run: `cd backend && python -m pytest tests/test_assignment_authoring.py -v`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add backend/routers/assignments.py backend/main.py backend/schemas backend/core/messages.py backend/tests
git commit -m "feat: assignment authoring, rubric editing rules and publish validation"
```

---

### Task 6: Student upload and turn-in

**Files:**
- Modify: `backend/routers/assignments.py`, `backend/core/messages.py`, `backend/schemas/schemas.py`
- Create: `backend/routers/uploads.py`
- Modify: `backend/routers/submissions.py`
- Test: `backend/tests/test_assignment_upload.py`

**Interfaces:**
- Produces: `read_within_limit(upload, limit) -> bytes | None` and `content_disposition(filename) -> str` moved verbatim into `backend/routers/uploads.py` and imported by both routers; routes `GET /available`, `POST /{id}/document`, `DELETE /{id}/document`, `POST /{id}/turn-in`, `GET /{id}/my-submission`.
- Consumes: `extract_text` (Task 1), `get_accessible_assignment` (Task 4).

- [ ] **Step 1: Write the failing tests**

```python
async def test_upload_creates_draft_and_returns_word_count(client, make_assignment, make_student):
    a = await make_assignment(); s = await make_student(section=a.section)
    res = await client.post(f"/api/assignments/{a.id}/document",
                            files={"file": ("essay.docx", read_fixture("sample.docx"))},
                            headers=auth_headers(s.user))
    assert res.status_code == 201
    assert res.json()["extraction_status"] == "ok"
    assert res.json()["word_count"] > 0

async def test_upload_refused_below_word_floor(client, make_assignment, make_student):
    a = await make_assignment(); s = await make_student(section=a.section)
    res = await client.post(f"/api/assignments/{a.id}/document",
                            files={"file": ("tiny.txt", b"only three words")},
                            headers=auth_headers(s.user))
    assert res.status_code == 400

async def test_scanned_pdf_refused_at_upload(client, make_assignment, make_student):
    ...  # image_only.pdf -> 400

async def test_turn_in_requires_a_document(client, make_assignment, make_student):
    ...  # POST /turn-in with no document -> 400

async def test_turn_in_after_due_flags_late(client, make_assignment, make_student):
    a = await make_assignment(due_at=past(), cutoff_at=None)
    ...  # 200 and is_late is True

async def test_turn_in_after_cutoff_refused(client, make_assignment, make_student):
    a = await make_assignment(due_at=past(), cutoff_at=past())
    ...  # 400

async def test_upload_refused_after_turn_in(client, make_assignment_submission):
    ...  # submitted submission -> 400

async def test_reupload_replaces_previous_document(db, client, make_assignment, make_student):
    ...  # two POSTs, exactly one AnswerAttachment row for the submission

async def test_other_student_cannot_download_document(client, make_assignment_submission, make_student):
    ...  # 403
```

- [ ] **Step 2: Run to verify they fail**

Run: `cd backend && python -m pytest tests/test_assignment_upload.py -v`
Expected: FAIL with 404

- [ ] **Step 3: Extract the two shared upload helpers**

Move `_read_within_limit` and `_content_disposition` from `routers/submissions.py` into `routers/uploads.py` under the public names above, and import them in `submissions.py`. Behaviour must not change; the existing attachment tests are the guard.

- [ ] **Step 4: Implement the student routes**

Upload refuses when `result.status` is not in `GRADEABLE_STATUSES`, and refuses `ok`/`low_quality` results whose `word_count < MIN_SUBMISSION_WORDS` with the `insufficient_text` copy. It creates the draft submission when absent, deletes any previous attachment, and stores bytes, text, status, word count and quality flag. `POST /{id}/turn-in` refuses without a document, refuses past `cutoff_at`, sets `submitted_at`, sets `is_late` from `due_at`, and moves the submission to `submitted`.

Turn-in does **not** schedule grading in this task — Task 7 owns the grading entry point and adds the `BackgroundTasks` call. This task's tests assert the state transition only, so they pass without a grader.

- [ ] **Step 5: Run tests**

Run: `cd backend && python -m pytest tests/test_assignment_upload.py -v`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add backend/routers backend/schemas backend/core/messages.py backend/tests
git commit -m "feat: assignment document upload, word floor and turn-in"
```

---

### Task 7: Assignment grading

Owns Review Focus item 5.

**Files:**
- Modify: `backend/services/ai_service.py`, `backend/services/answer_resolution.py`, `backend/graph/nodes.py`
- Test: `backend/tests/test_assignment_grading.py`

**Interfaces:**
- Produces: `resolve_assignment_answer(submission: AssignmentSubmission) -> str` in `services/answer_resolution.py`; `AIService.evaluate_assignment_submission(assignment_submission_id: uuid.UUID, db: AsyncSession | None = None)`; `normalise_mark(raw: float, criteria_total: float, total_marks: float) -> float`.
- Consumes: the compiled `workflow` from `graph/graph.py`, `GRADEABLE_STATUSES` (Task 2).

- [ ] **Step 1: Write the failing tests**

```python
def test_normalise_mark_scales_to_total():
    assert normalise_mark(48.0, 60.0, 100.0) == 80.0

def test_normalise_mark_is_identity_when_totals_match():
    assert normalise_mark(7.5, 10.0, 10.0) == 7.5

async def test_grades_from_uploaded_document(db, make_assignment_submission):
    sub = await make_assignment_submission(status=SubmissionStatus.submitted, with_document=True)
    await ai_service.evaluate_assignment_submission(sub.id, db)
    await db.refresh(sub)
    assert sub.status == SubmissionStatus.evaluated
    assert sub.raw_score is not None and sub.total_score is not None

async def test_double_grade_creates_one_evaluation(db, make_assignment_submission):
    sub = await make_assignment_submission(status=SubmissionStatus.submitted, with_document=True)
    await ai_service.evaluate_assignment_submission(sub.id, db)
    await ai_service.evaluate_assignment_submission(sub.id, db)
    count = await db.scalar(select(func.count(Evaluation.id))
                            .where(Evaluation.assignment_submission_id == sub.id))
    assert count == 1

async def test_mark_is_normalised_when_rubric_total_differs(db, make_assignment, make_assignment_submission):
    a = await make_assignment(total_marks=100.0, criteria_marks=[30.0, 30.0])
    sub = await make_assignment_submission(assignment=a, status=SubmissionStatus.submitted, with_document=True)
    await ai_service.evaluate_assignment_submission(sub.id, db)
    await db.refresh(sub)
    assert sub.total_score == pytest.approx(sub.raw_score / 60.0 * 100.0)

async def test_grading_failure_is_recorded_and_retryable(file_db, make_assignment_submission, monkeypatch):
    ...  # provider raises -> status grading_failed and an Evaluation with needs_review; a retry then succeeds

async def test_low_quality_document_flags_review(db, make_assignment_submission):
    ...  # needs_review is True with a reason
```

- [ ] **Step 2: Run to verify they fail**

Run: `cd backend && python -m pytest tests/test_assignment_grading.py -v`
Expected: FAIL with AttributeError

- [ ] **Step 3: Let the graph accept criteria supplied in state**

In `graph/nodes.py::subjective_retrieval_node`, use `state["criteria"]` when it is non-empty and fall back to the existing query otherwise. The exam path passes `[]` today, so its behaviour is unchanged.

- [ ] **Step 4: Extract the guarded runner and implement assignment grading**

Generalise `_evaluate_guarded`/`_mark_grading_failed` to take the work callable and a status-setter so both paths share the catch-rollback-fresh-session-record behaviour. `evaluate_assignment_submission` follows the spec's four numbered steps: early return when `evaluated`; delete the stale marker `Evaluation` when `grading_failed`; score each criterion through `workflow` with `question_text = assignment.instructions`; persist `CriterionScore` rows, `raw_score`, the normalised `total_score`, and `needs_review` with a reason for `low_quality`, a `short` quality flag, or a criteria/total mismatch.

- [ ] **Step 4b: Wire turn-in to schedule grading**

In `routers/assignments.py`, `POST /{id}/turn-in` takes `background_tasks: BackgroundTasks` and schedules `ai_service.evaluate_assignment_submission(submission.id)` after the state transition Task 6 built, exactly as `submit_exam` does. Add a test asserting the task is registered:

```python
async def test_turn_in_schedules_grading(client, make_assignment, make_student, monkeypatch):
    calls = []
    monkeypatch.setattr(ai_service, "evaluate_assignment_submission",
                        lambda sid, db=None: calls.append(sid))
    ...  # upload then POST /turn-in
    assert len(calls) == 1
```

- [ ] **Step 5: Run the full suite**

Run: `cd backend && python -m pytest -q`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add backend/services backend/graph backend/tests
git commit -m "feat: grade assignment submissions against their rubric in the background"
```

---

### Task 8: Teacher roster, override, regrade and bulk regrade

**Files:**
- Modify: `backend/routers/assignments.py`, `backend/schemas/schemas.py`, `backend/core/messages.py`
- Test: `backend/tests/test_assignment_results.py`

**Interfaces:**
- Produces: routes `GET /{id}/submissions`, `POST /{id}/regrade-all`, `GET /submissions/{sid}`, `GET /submissions/{sid}/document`, `POST /submissions/{sid}/override`, `POST /submissions/{sid}/regrade`; schema `AssignmentRosterRow` with `student_id`, `roll_number`, `full_name`, `state`, `is_late`, `raw_score`, `total_score`, `word_count`, `needs_review`.
- Consumes: `get_owned_assignment`, `get_accessible_assignment_submission` (Task 4), `content_disposition` (Task 6).

- [ ] **Step 1: Write the failing tests**

```python
async def test_roster_lists_every_student_including_not_started(client, db, make_assignment, make_student):
    a = await make_assignment()
    await make_student(section=a.section); await make_student(section=a.section)
    res = await client.get(f"/api/assignments/{a.id}/submissions", headers=auth_headers(a.teacher))
    assert len(res.json()) == 2
    assert {r["state"] for r in res.json()} == {"not_started"}

async def test_roster_distinguishes_draft_from_submitted(client, make_assignment, make_assignment_submission):
    ...  # one in_progress with a document -> "draft"; one submitted -> "submitted"

async def test_teacher_can_download_student_document(client, make_assignment_submission):
    ...  # 200

async def test_override_sets_score_and_marks_overridden(client, db, make_assignment_submission):
    ...  # total_score updated, is_overridden True, override_by set

async def test_regrade_refuses_evaluated_submission(client, make_assignment_submission):
    ...  # 400

async def test_regrade_all_reschedules_every_gradeable_submission(client, db, make_assignment, make_assignment_submission):
    ...  # two submitted/grading_failed submissions -> 200 and a count of 2 in the response

async def test_student_cannot_regrade(client, make_assignment_submission):
    ...  # 403
```

- [ ] **Step 2: Run to verify they fail**

Run: `cd backend && python -m pytest tests/test_assignment_results.py -v`
Expected: FAIL with 404

- [ ] **Step 3: Implement the routes**

The roster is one query over the assignment's section students left-joined to their submission and evaluation — not a per-student loop. `state` derives from the submission's status plus whether a document exists: no row → `not_started`; `in_progress` → `draft`; otherwise the status value. `regrade-all` selects submissions whose status is `submitted` or `grading_failed`, deletes stale evaluations, and schedules each through `evaluate_assignment_submission`.

- [ ] **Step 4: Run the full suite including the authorization tests from Task 4**

Run: `cd backend && python -m pytest -q`
Expected: PASS — `tests/test_assignment_authorization.py` now has its routes.

- [ ] **Step 5: Commit**

```bash
git add backend/routers/assignments.py backend/schemas backend/core/messages.py backend/tests
git commit -m "feat: assignment roster, override, regrade and bulk regrade"
```

---

### Task 9: Frontend — Assignments tab and teacher views

**Files:**
- Create: `frontend/src/pages/Assignments.jsx`, `frontend/src/pages/AssignmentDetail.jsx`, `frontend/src/components/AssignmentRubricEditor.jsx`
- Modify: `frontend/src/App.jsx`, `frontend/src/components/Layout.jsx`

**Interfaces:**
- Consumes: every route from Tasks 5, 6 and 8.
- Produces: routes `/assignments` and `/assignments/:id`, lazy-loaded, matching the existing per-route code splitting.

- [ ] **Step 1: Add the nav entry and the lazy routes**

`Layout.jsx` gains an **Assignments** item using a `lucide-react` icon, visible to all roles. `App.jsx` lazy-imports both pages; `/assignments/:id` renders the teacher or student view from `useApp().user.role`.

- [ ] **Step 2: Build the teacher list and create form in `Assignments.jsx`**

Title, instructions, model answer, total marks, section, due date, optional cut-off. Status, due date and submission counts per row, with links to the detail page. Use TanStack Query, `friendlyError` for failures and `ErrorNotice` to display them.

- [ ] **Step 3: Build the rubric editor**

Criterion name, description, keywords, marks and weight per row, with a running total against the assignment's marks, plus the AI-generate action. Structural fields and the delete control are disabled once any submission is graded, with a sentence saying why; name and description stay editable and save through `PATCH /{id}/criteria`.

- [ ] **Step 4: Build the teacher detail view in `AssignmentDetail.jsx`**

Publish (surfacing the mismatch warning returned by the API), close, bulk regrade, and the roster table: state, late flag, word count, raw and normalised score, review flag, document download, override form and per-submission regrade. Reuse `SubmissionStatusBadge`.

- [ ] **Step 5: Retire the misleading exam type**

Remove the `<option value="assignment">Assignment</option>` line from `frontend/src/pages/Exams.jsx:401`, so no teacher is offered a timed, proctored "assignment" again. `ExamType.assignment` stays in the backend enum — production rows use it and remapping them is out of scope.

- [ ] **Step 6: Verify the build**

Run: `cd frontend && npm run build`
Expected: exit 0

- [ ] **Step 7: Commit**

```bash
git add frontend/src
git commit -m "feat: add Assignments tab with teacher authoring and results views"
```

---

### Task 10: Frontend — student upload and result

**Files:**
- Create: `frontend/src/components/DocumentUpload.jsx`
- Modify: `frontend/src/pages/Assignments.jsx`, `frontend/src/pages/AssignmentDetail.jsx`, `frontend/src/components/AnswerAttachment.jsx`

**Interfaces:**
- Produces: `<DocumentUpload endpoint accept maxBytes disabled onResult />` — the generalized upload widget, taking an endpoint rather than a submission/question pair. `AnswerAttachment.jsx` becomes a thin wrapper over it so the exam path keeps its current props and one implementation serves both features.

- [ ] **Step 1: Generalize the upload widget**

Extract `AnswerAttachment.jsx`'s file-picker, size guard, mutation and status rendering into `DocumentUpload.jsx`. Add `low_quality`, `insufficient_text` and `encrypted` to the status copy, and show the word count on success — "we read 412 words from this file". Rewrite `AnswerAttachment.jsx` to delegate, passing the exam endpoint, and fix its `onAttachmentChange` call so `low_quality` counts as a usable attachment.

- [ ] **Step 2: Build the student assignment list**

Active assignments with due dates and the student's own state, with a visible *not turned in* warning wherever a draft exists, since nothing auto-submits.

- [ ] **Step 3: Build the student detail view**

Instructions, the rubric as criterion names, descriptions and marks, `DocumentUpload`, the extraction outcome and word count in plain language, and a Turn in action that states it is final and is disabled without a readable document. Once evaluated: the normalised mark out of the assignment total, the raw rubric figure, and per-criterion feedback.

- [ ] **Step 4: Verify the build and that the exam attachment flow still works**

Run: `cd frontend && npm run build && cd ../backend && python -m pytest -q`
Expected: exit 0, PASS

- [ ] **Step 5: Manually exercise both flows in the browser**

Start the backend and frontend, sign in as a teacher, create and publish an assignment, then as a student upload a `.docx`, confirm the word count appears, turn it in, and confirm a mark and per-criterion feedback appear. Then open an exam with a subjective question and confirm its attachment upload still works. Type checking and tests do not prove a UI works.

- [ ] **Step 6: Commit**

```bash
git add frontend/src
git commit -m "feat: student assignment upload, turn-in and results"
```
