# PLIXOR Assignments — Design

**Date:** 2026-12-03
**Status:** Awaiting approval
**Revision:** 2 — policy decisions re-grounded in prior art (see Prior art)

## Intent

PLIXOR can set exams. It cannot set assignments. A teacher who wants to
collect written work today has to create an *exam*, mark its type
"assignment" — a label that changes nothing — and then tell students to sit
a timed, proctored, fullscreen-locked session in order to upload a file.
`ExamType.assignment` exists in `models/enums.py:13` and is referenced in
exactly one place: a dropdown option in `Exams.jsx:401`. There is no
assignment feature; there is a word.

This work adds one: a teacher authors an assignment with a rubric, publishes
it to a section, and students upload a document against it. The document's
text is extracted at upload and graded against that rubric by the existing
LangGraph pipeline, in the background, with a visible status and a result a
teacher can override.

## Goals

1. A dedicated **Assignments** tab, separate from exams, for both roles.
2. Teacher-authored rubrics, structurally identical to the ones that grade
   subjective exam questions — same criteria, same keywords, same marks.
3. Upload → extract → grade, with grading in the background and a status the
   student and teacher can both see while it runs.
4. **Accuracy over coverage.** Text that cannot be read is refused at upload;
   text that reads as junk is graded only with a visible warning and a
   review flag. Neither is ever scored silently.
5. **Centralism.** One rubric concept, one attachment concept, one grading
   result concept, one grading graph, one extraction service, one place for
   user-facing copy. No parallel copy of logic that already exists.
6. **Follow convention.** Where an established platform has already settled
   a question, match it rather than inventing. Teachers arrive with habits
   from Classroom, Canvas, Moodle and Turnitin.

## Non-goals

- OCR, and image-based documents generally. Students upload text-based
  documents (PDF with a text layer, `.docx`, `.txt`, `.md`). A scanned or
  photographed page is refused at upload.
- MCQ or multi-question assignments. An assignment is one task with one
  rubric. Exams already cover multi-question papers.
- Proctoring, timers, fullscreen locking, cheating logs.
- Multiple files per submission. One document per assignment submission.
- Analytics and CSV/Excel export for assignments.
- Plagiarism detection, peer review, group submissions.
- Retroactive rescoring when a rubric changes (Gradescope does this; it is
  wrong here — re-running an LLM costs money and is not reproducible).
- A durable job queue. Grading runs in-process, as it does for exams.

## Anti-goals

Outcomes that mean this failed even if it ships:

- A mangled extraction graded as if it were the student's prose, with a
  score nobody can defend.
- A student's upload readable by another student.
- An assignment that grades to zero for a whole class because it was
  published with no rubric criteria.
- A submission stuck at "grading" forever because the background task died
  and nothing recorded that it did.
- A student shown a mark out of a denominator the rubric cannot reach.
- A second copy of the grading, idempotency, authorization or error-copy
  logic, so the next bug has two places to hide.

## Constraints

- Python 3.12, FastAPI, async SQLAlchemy 2.x, Pydantic v2, Alembic. All
  backend paths stay `async`; blocking parse work goes through
  `asyncio.to_thread`.
- Railway: **ephemeral filesystem**, and the buildpack installs Python
  wheels only. No system binaries — which is what rules out every
  tesseract/poppler-based tool. Uploaded bytes go to Postgres.
- The production database has real rows. Every schema change ships as an
  Alembic revision. `create_all` is not reintroduced.
- Existing exam behaviour must not regress. Where the shared extractor
  changes, it may only improve what text is read — never cost a student
  marks they would have received before.
- Licensing: this project is proprietary. New dependencies must be
  permissively licensed, which rules out PyMuPDF (AGPL).
- **New code carries no comments.** The reasoning lives in this document.
  Existing comments elsewhere in the codebase are left untouched.

## Prior art

Three questions were settled by looking at what established platforms do
rather than by preference. Each overturned or refined an earlier instinct.

**Draft versus turned in.** No platform auto-submits uploaded work. Moodle
has the closest analogue — the per-assignment *"Require students to click
the submit button"* setting — and deliberately leaves drafts ungraded while
still showing the teacher that a file exists. Google Classroom behaves the
same way: attaching a file leaves the work in *Assigned*, not *Turned in*,
and separately gives past-due work a *draft* zero the teacher may change.
The fairness worry is answered by visibility, not by grading work the
student never declared finished.
([Moodle assignment settings](https://docs.moodle.org/503/en/Assignment_settings),
[Classroom — view student work](https://support.google.com/edu/classroom/answer/9157286?hl=en))

**Two dates, not a boolean.** Moodle and Canvas both split the deadline: a
due date after which work is accepted but flagged late, and a separate
optional cut-off/lock date that actually blocks submission. This replaces
the `allow_late_submissions` flag from revision 1.
([Moodle](https://docs.moodle.org/503/en/Assignment_settings))

**Rubric edits after grading.** Google Classroom is strictest and clearest:
once grading has started, only *text* edits to criterion and level titles
and descriptions are allowed; structural and point changes are blocked.
Canvas permits edits with a warning; Gradescope rescores retroactively. We
take Classroom's rule.
([Classroom rubrics limitations](https://developers.google.com/workspace/classroom/rubrics/limitations))

**Rubric total versus assignment total.** No platform refuses a mismatch.
Canvas warns and offers to align; Moodle normalises, computing
`sum(criteria) / max_possible × grademax`. We warn at publish and normalise
Moodle-style, showing both numbers — which overturns revision 1's plan to
refuse a mismatch outright.
([Moodle rubrics](https://docs.moodle.org/503/en/Rubrics),
[Canvas rubrics](https://kb.wisc.edu/page.php?id=83106))

**Unreadable uploads are refused, not accepted.** Turnitin enforces a floor
of 20 words of extractable text and rejects at the submission point —
*"Your submission must contain 20 words or more"* — which is also how
scanned PDFs fail there. Its AI-writing analysis separately declines to run
under ~300 words. Turnitin also previews the extracted text and requires an
explicit Confirm before a submission counts.
([Turnitin word floor](https://helpcenter.turnitin.com/hc/en-us/articles/28130591814157-File-upload-error-Error-message-Your-submission-must-contain-20-words-or-more),
[Turnitin AI detection requirements](https://bue.libguides.com/Turnitin-Guide-Instructors/AI-Writing-Detection))

**Bulk re-grade.** Gradescope instructors re-run the autograder across every
submission at once rather than one at a time, and treat grader crashes as an
expected failure mode. Worth having.
([Gradescope help](https://www.gradescope.com/help))

**File limits.** Our `.pdf/.docx/.txt/.md` allowlist is Turnitin's
text-readable core minus legacy formats, and 10 MB matches Google Classroom
while sitting far below Turnitin's and Gradescope's 100 MB. Both stay.

## Approaches considered

### 1. Reuse `Exam`/`Submission`, special-case `exam_type == assignment`

Rejected. Cheapest in new code, but it drags exam-only baggage into every
assignment row (`duration_minutes`, `is_randomized`, `start_time`/`end_time`,
`warning_count`) and forces `if exam_type == assignment` branches through
`TakeExam.jsx`, the submissions router and the proctoring path. Two
different products sharing one table, distinguished by a flag, is how both
become hard to change.

### 2. Wholly separate models, parallel to everything

Rejected. A new `Assignment`, `AssignmentSubmission`,
`AssignmentRubricCriterion`, `AssignmentAttachment`, `AssignmentEvaluation`
and `AssignmentCriterionScore` is clean in isolation and duplicates six
concepts that already exist. The override, `needs_review`, idempotency and
failure-recording semantics on `Evaluation` were hard-won; a second copy
would drift from the first.

### 3. Dedicated assignment entities, generalized shared records — **chosen**

Two genuinely new tables for the two genuinely new concepts: the assignment
a teacher authors, and a student's submission against it. Everything that is
*not* new — a rubric criterion, an uploaded document, a grading result —
keeps its single existing table, generalized to point at either parent.

A rubric is a rubric whether it grades an exam answer or an assignment; a
grading result carries the same score, feedback, override and review fields
either way. One `keyword_coverage`, one grading graph, one extraction
service, one set of error copy.

The cost is three tables gaining a nullable second parent FK with a check
constraint enforcing exactly one. That is a well-understood pattern, it is
enforced in the database rather than by convention, and it is the price of
not having two of everything.

## Data model

### New: `assignments`

| Column | Type | Notes |
|---|---|---|
| `id` | `Uuid` PK | |
| `title` | `String(255)` | |
| `instructions` | `Text` | The task. Plays the role `Question.question_text` plays for exams and is what the grading prompt receives. |
| `model_answer` | `Text` nullable | Optional reference answer; feeds the rubric generator and grading context. |
| `total_marks` | `Float` | The scale students are marked out of. |
| `section_id` | FK `sections.id` CASCADE | |
| `teacher_id` | FK `users.id` CASCADE | |
| `due_at` | `DateTime(tz)` | Past this, turn-in is accepted and flagged late. |
| `cutoff_at` | `DateTime(tz)` nullable | Past this, turn-in is blocked. Null means no hard stop. |
| `status` | `SQLEnum(AssignmentStatus)` | `draft` → `active` → `closed` |
| `created_at` | `DateTime(tz)` | |

`AssignmentStatus` is new and deliberately not `ExamStatus`: there is no
`evaluated` state for an assignment as a whole, because assignments grade
per submission and an exam-wide `evaluated` state was itself a bug this
codebase already removed.

### New: `assignment_submissions`

| Column | Type | Notes |
|---|---|---|
| `id` | `Uuid` PK | |
| `assignment_id` | FK `assignments.id` CASCADE | |
| `student_id` | FK `students.id` CASCADE | |
| `status` | `SQLEnum(SubmissionStatus)` | **Reused**: `in_progress` (a draft — document uploaded, not turned in) → `submitted` (turned in, grading running) → `evaluated`, or `grading_failed`. |
| `submitted_at` | `DateTime(tz)` nullable | Set at turn-in. Null means still a draft. |
| `raw_score` | `Float` nullable | Sum of criterion scores, on the rubric's own scale. |
| `total_score` | `Float` nullable | `raw_score` normalised to `total_marks`. What the student is marked. |
| `is_late` | `Boolean` default `False` | Recorded at turn-in against `due_at`. Informational; never an automatic penalty. |
| `created_at` | `DateTime(tz)` | |

`UniqueConstraint(assignment_id, student_id)` — one submission per student
per assignment, enforced by the database rather than by a read-then-write.

### Generalized: `rubric_criteria`

`question_id` becomes nullable; `assignment_id` (FK `assignments.id`
CASCADE, nullable) is added; a `CheckConstraint` requires exactly one of the
two. Existing rows keep their `question_id`, and existing queries
(`graph/nodes.py::subjective_retrieval_node`, the exam routers) filter on
`question_id` and are unaffected.

### Generalized: `answer_attachments`

`answer_id` becomes nullable; `assignment_submission_id` (FK, nullable,
unique) is added; a `CheckConstraint` requires exactly one. `content` stays
`deferred()` — a submissions roster must not drag every student's document
into memory. Two columns are added for the quality work below:
`word_count` (`Integer`) and `quality_flag` (`String(32)` nullable). The
table name is kept; renaming it would churn a migration, three queries and
a model for no behavioural gain.

### Generalized: `evaluations`

`submission_id` becomes nullable; `assignment_submission_id` (FK, nullable,
unique) is added; a `CheckConstraint` requires exactly one. `CriterionScore`
hangs off `Evaluation` unchanged, so criterion scores, feedback,
`similarity_score`, `needs_review`, `review_reason`, `is_overridden`,
`override_by` and `override_reason` all serve assignments with no new code.
`MCQResult` stays exam-only.

The uniqueness that makes one-evaluation-per-parent hold becomes two unique
constraints, one per parent column, each permitting many NULLs.

### Enum changes

`ExtractionStatus` gains `low_quality` and `insufficient_text`. On Postgres
each is `ALTER TYPE ... ADD VALUE` in the migration; SQLite stores enums as
VARCHAR, so the test suite is unaffected.

## Extraction: accuracy instead of OCR

Students upload text-based documents, so the work is not reading images — it
is reading text-bearing files correctly and refusing to pretend when the
result is junk. All of it lives in `services/document_service.py`, which
stays the single extraction service for both exam attachments and
assignments.

**A principle that resolves the exam/assignment tension:** the extractor
*measures* and never *decides*. It returns status, text, word count and a
quality verdict. Each feature applies its own policy to those facts. That is
why a 20-word floor can refuse an assignment without refusing a one-line
exam answer, from one shared implementation.

### The extraction stack: `pypdf` and `python-docx`, no new dependencies

Extraction is library work, never an LLM call. The engine is the pair this
project already depends on: **`pypdf`** for PDF and **`python-docx`** for
DOCX. No dependency is added.

**Why not Docling, having measured it.** IBM Docling was the first choice
and was rejected on evidence. Its PDF pipeline is not optional-ML: a plain
`DocumentConverter.convert()` on a PDF instantiates
`layout_object_detection_model`, whose `transformers_engine` calls
`import torch`, and neither `do_ocr=False` nor `do_table_structure=False`
avoids it. The full `docling` package resolves to 83 packages — `torch`,
`torchvision`, `transformers`, `triton`, the NVIDIA CUDA stack, and
`rapidocr`, an OCR engine this design forbids — roughly 3–6 GB, which
cannot ship to Railway.

The torch-free alternative was `docling-slim` driving
`DoclingParseV4DocumentBackend` directly, and that was measured too: it
yields **text in reading order and nothing more**, because recovering
heading and table semantics from a PDF is precisely the job of the layout
model that needs torch. `pypdf` already produces that same output. So the
slim path would have cost 21 packages, the reintroduction of `pandas`
(deliberately purged from this project once), and forced upgrades to
`pydantic-settings`, `python-dotenv` and `python-docx` in a working
application, in exchange for nothing measurable on the PDF side.

The accuracy gains this design actually depends on — normalization,
de-hyphenation, document-order DOCX reading, word counting, the quality
gate — are first-party code and are independent of the parser underneath.

| Format | Engine | Structure recovered |
|---|---|---|
| DOCX | `python-docx`, walking `document.element.body` in document order | Paragraphs and tables in true document order. Headings are paragraphs and keep their position. |
| PDF | `pypdf` `page.extract_text()` over at most `MAX_PDF_PAGES` pages | Text in reading order, per page. Heading and table *semantics* are not recovered; no pure-Python parser does that. |
| TXT / MD | UTF-8 decode | n/a |

Verified against the existing fixtures: `sample.pdf` extracts correctly in
0.001s, `sample.docx` extracts in document order, `image_only.pdf` yields
zero words — so a scanned PDF becomes `no_text` by construction, since no
OCR engine exists anywhere in the dependency tree — a PNG renamed `.pdf`
and a truncated PDF both raise and map to their statuses, and an encrypted
PDF is detected natively by `PdfReader.is_encrypted` before any text is
read.

Because extraction is fast, `MAX_PDF_PAGES` and
`EXTRACTION_TIMEOUT_SECONDS` keep their current values with no
re-measurement, alongside `MAX_UPLOAD_BYTES`, `MAX_DOCX_XML_BYTES` and the
magic-byte type detection.

The extractor is shared, so **exam attachments use the same engine**, and
the DOCX document-order fix improves them too. Two extractors of differing
quality behind one upload feature is the inconsistency this design exists
to avoid.

### Validation before parsing

In order, so an expensive step never runs on a file that cannot pass an
earlier one:

1. Size against `MAX_UPLOAD_BYTES`.
2. Emptiness.
3. **Signature and real MIME type** from magic bytes — `%PDF-` for PDF,
   `PK\x03\x04` plus a `word/document.xml` member for DOCX — never the
   client's filename or `Content-Type`. The declared uncompressed size of
   `word/document.xml` is checked against `MAX_DOCX_XML_BYTES` from the zip
   central directory, so a decompression bomb is refused without being
   decompressed.
4. **Encrypted or corrupt**: `PdfReader.is_encrypted` yields
   `ExtractionStatus.encrypted`, which gets its own copy because a password
   is something the student can actually remove; any parser exception
   (`PdfReadError`, `PdfStreamError`, a `python-docx` failure) yields
   `failed`.
5. Parse, in a worker thread under `EXTRACTION_TIMEOUT_SECONDS`.

### Normalization

One function applied to every extraction result whatever the format:
Unicode NFKC normalization, de-hyphenation of words broken across line
endings, collapse of blank-line runs and intra-line whitespace,
normalization of smart quotes and bullet glyphs to ASCII. Both the LLM and
`keyword_coverage` score the normalized text, so a keyword split by a
line-break hyphen is no longer silently missed. This is a grading-accuracy
fix, not cosmetics.

### Two tiers, following Turnitin

| Condition | Status | Effect |
|---|---|---|
| Nothing extracted | `no_text` | Assignment upload refused. Exam attachment contributes nothing, as today. |
| Fewer than `MIN_SUBMISSION_WORDS` (default 20) | `insufficient_text` | Assignment upload refused with the word count. Exam attachments exempt — a short answer is legitimate. |
| Junk ratios (below) | `low_quality` | Accepted and graded, with a warning to the student and `needs_review=True` on the evaluation. |
| Readable, under `MIN_RELIABLE_GRADING_WORDS` (default 300) | `ok`, `quality_flag="short"` | Graded, flagged `needs_review` — the LLM's judgement on very short prose is not reliable enough to stand unreviewed. |
| Otherwise | `ok` | Graded. |

Junk is judged by two conservative ratios, both `Settings` fields:
replacement/control characters above `MAX_EXTRACTION_REPLACEMENT_RATIO`
(default `0.05`), or alphabetic characters below
`MIN_EXTRACTION_ALPHA_RATIO` (default `0.35`). Thresholds are deliberately
loose so a maths- or code-heavy answer is not flagged.

### Preview before confirm

Upload returns the extracted word count, and the student sees it — "we read
412 words from this file" — before pressing Turn in, with the file still
replaceable. This is Turnitin's preview-and-confirm pattern and it is what
makes the accuracy promise legible rather than asserted.

### Consequence for exam attachments

`low_quality` is new, and `services/answer_resolution.py::resolve_effective_answer`
currently admits only `ExtractionStatus.ok`. Left alone, a document that
grades fine today and trips the new ratios tomorrow would contribute
*nothing* to an exam answer — a silent zero, and a regression. So
`resolve_effective_answer` admits `ok` and `low_quality` alike, and the
per-answer extraction status is plumbed into `ai_service._do_evaluate` so an
exam evaluation is flagged `needs_review` when any graded answer came from a
`low_quality` document. `AnswerAttachment.jsx` gains `low_quality` copy, and
its `onAttachmentChange` predicate stops treating anything but `ok` as "no
usable attachment". `tests/test_answer_resolution.py` and
`test_attachment_api.py` are updated accordingly — they are not claimed to
pass untouched.

## Grading

### One pipeline, fed differently

`graph/graph.py`'s compiled `workflow` is reused unchanged. Its subjective
path already takes plain dicts — `question_text`, `model_answer`,
`criteria`, `student_answer` — and returns `criterion_scores`, so an
assignment feeds it `question_text = assignment.instructions` and its own
criteria. No new graph, no new node, no second prompt.

`subjective_retrieval_node` gains the ability to use criteria already
supplied in state (which the assignment path provides), falling back to its
existing query when they are absent, so the exam path is untouched.

### One guarded runner

`ai_service._evaluate_guarded` and `_mark_grading_failed` hold the
behaviour that keeps a dead provider from leaving a submission silently
ungraded: catch, roll back, open a *fresh* session, record `grading_failed`
plus a review-visible `Evaluation` carrying the reason. That logic is
extracted so both the exam and assignment paths run through one
implementation.

`evaluate_assignment_submission(assignment_submission_id)` mirrors
`_do_evaluate`'s subjective branch:

1. Early return if already `evaluated` — idempotent, so a double turn-in or
   a re-run of the background task cannot create a second `Evaluation` or
   restate a score.
2. On `grading_failed`, delete the stale marker `Evaluation` first, so a
   transient outage stays retryable rather than being blocked forever by the
   row that recorded it.
3. Score each criterion through the graph, persist `CriterionScore` rows,
   set `raw_score` and the normalised `total_score`, move to `evaluated`.
4. `needs_review=True` with a reason when extraction was `low_quality`, when
   the text was under `MIN_RELIABLE_GRADING_WORDS`, or when the rubric total
   does not equal `total_marks`.

### Normalisation of the mark

`Evaluation.total_score` holds the raw rubric sum. `AssignmentSubmission`
holds both: `raw_score` and `total_score`, where

```
total_score = raw_score / sum(criterion marks) × assignment.total_marks
```

Student and teacher both see the raw rubric figure and the normalised mark,
so the arithmetic is explainable and the denominator is always reachable.
The divisor cannot be zero: publish requires at least one criterion with
marks above zero. A teacher who wants to mark part of the work by hand uses
the existing override.

### What text is graded

`services/answer_resolution.py` gains a sibling for assignments, in the same
module, so the rules for "what actually gets graded" stay in one file: the
extracted text of an attachment whose status is `ok` or `low_quality`,
nothing otherwise. There is no typed-text field on an assignment submission
— the document *is* the submission — so there is nothing to concatenate.

### Background, same as exams

Turn-in schedules grading through FastAPI `BackgroundTasks`, exactly as
`submit_exam` already does. No Celery, no Redis: the existing pattern is
proven here, and idempotency plus the `grading_failed` retry path is what
makes it safe.

An in-process background task does not survive a container restart
mid-grade; the submission is then left at `submitted`. Gradescope treats
grader crashes as an expected failure mode and gives instructors a re-run,
so we do the same: **per-submission regrade and bulk regrade** for the whole
assignment are the recovery mechanism. Bulk regrade iterates submissions and
schedules each through the same idempotent entry point.

### Publish validation

`publish_assignment` refuses to activate an assignment that cannot grade
correctly, mirroring `validate_exam_is_publishable`:

- no `instructions` text → refused;
- no rubric criteria, or criteria totalling zero → refused, because every
  submission would score zero;
- criteria total ≠ `total_marks` → **allowed, with a warning in the
  response** naming both figures and stating that marks will be normalised.
  Canvas warns and Moodle scales; neither refuses.

## API

New router `routers/assignments.py` at `/api/assignments`. Authorization
goes through three new dependencies in `core/dependencies.py`, so no router
body hand-rolls an ownership check:

- `get_owned_assignment` — teacher/admin ownership, 403 otherwise.
- `get_accessible_assignment` — ownership for teachers/admins; for students,
  the assignment must be in their section and not `draft`.
- `get_accessible_assignment_submission` — resolves a submission by id and
  authorizes the owning student, the assignment's teacher, or an admin. This
  is the dependency form of `submissions.py::_authorize_submission_read`,
  which is today a plain helper, and it serves every submission-scoped
  route.

**Teacher**

| Route | Purpose |
|---|---|
| `GET /` | Assignments owned (admin: all) |
| `POST /` | Create, as `draft` |
| `GET /{id}` | Detail |
| `PUT /{id}` | Update. Once `active`, `instructions` and `total_marks` are locked. |
| `DELETE /{id}` | Delete |
| `PUT /{id}/criteria` | Replace the rubric. Refused once any submission is `evaluated`. |
| `PATCH /{id}/criteria` | Text-only edits to criterion names and descriptions, allowed at any time — Classroom's rule. |
| `POST /{id}/generate-rubric` | Reuses `ai_service.generate_rubric` |
| `POST /{id}/publish` | Validation above, then `active` |
| `POST /{id}/close` | `closed`. Blocks further turn-in. Does **not** auto-submit drafts. |
| `GET /{id}/submissions` | Roster: every student in the section, with state `not_started` / `draft` / `submitted` / `evaluated` / `grading_failed`, late flag, raw and normalised score |
| `POST /{id}/regrade-all` | Bulk re-run across the assignment's submissions |
| `GET /submissions/{sid}` | One submission with its evaluation and criterion scores |
| `GET /submissions/{sid}/document` | Download the original bytes |
| `POST /submissions/{sid}/override` | Reuses the `Evaluation` override fields |
| `POST /submissions/{sid}/regrade` | Refuses an already-`evaluated` submission, as the exam one does |

**Student**

| Route | Purpose |
|---|---|
| `GET /available` | `active` assignments in their section with their own state and due date |
| `GET /{id}` | Instructions, due/cut-off dates, rubric criteria (names, descriptions and marks — the keywords are withheld, as the exam path withholds answer keys from students) |
| `POST /{id}/document` | Upload (multipart). Creates the draft submission if absent, replaces any previous document, extracts eagerly. Refused when `no_text` or `insufficient_text`. Draft only. |
| `DELETE /{id}/document` | Remove. Draft only. |
| `POST /{id}/turn-in` | Draft → `submitted`, sets `is_late`, schedules grading. Refused with no document, and refused past `cutoff_at`. |
| `GET /{id}/my-submission` | Own state, word count, extraction outcome, and the evaluation once `evaluated` |
| `GET /submissions/{sid}/document` | Download own document |

Upload reuses `_read_within_limit` (chunked, so an oversized body is refused
without being buffered) and returns the `AttachmentResponse` shape extended
with `word_count` and `quality_flag` — never the extracted text or the
bytes. Downloads reuse `_content_disposition` so a non-ASCII filename cannot
500 the response. Both helpers move from `routers/submissions.py` into a
shared module so the two routers call one implementation.

### Retiring the misleading exam type

`ExamType.assignment` keeps its enum value — production has rows using it,
and a data migration remapping them is out of scope — but the option is
removed from the exam-creation dropdown in `Exams.jsx`, so no teacher is
offered a proctored "assignment" again.

## Frontend

- `Layout.jsx` gains an **Assignments** nav entry; `App.jsx` gains
  lazy-loaded `/assignments` and `/assignments/:id` routes, matching the
  existing per-route code splitting.
- **Teacher**: list with status, due date and submission counts; a create
  form (title, instructions, model answer, total marks, section, due date,
  optional cut-off); a rubric editor shaped like `ExamBuilder`'s plus the
  AI-generate action, with structural fields disabled once a submission is
  graded and an explanation of why; publish (surfacing the
  mismatch warning), close, bulk regrade; a submissions roster with state,
  late flag, raw and normalised score, document download, override and
  per-submission regrade.
- **Student**: list of active assignments with due dates and their own
  state, including a clear *not turned in* warning while a draft exists and
  the deadline is approaching — the fairness guarantee, since nothing
  auto-submits. Detail view shows the instructions, the rubric as criteria
  and marks, the upload control, the extraction outcome and word count in
  plain language, and a Turn in action that states it is final. Once graded:
  the normalised mark, the raw rubric figure, and per-criterion feedback.
- Reuse, not re-implement: `SubmissionStatusBadge` for state, `ErrorNotice`
  and `lib/errors.js::friendlyError` for failures, and the inline-style
  convention of the file being edited. The upload widget generalizes
  `AnswerAttachment` to take an endpoint rather than a submission/question
  pair, so one component serves both features.
- All new user-facing copy goes in `core/messages.py`.

## Testing

Pytest, extending the existing suite and fixtures (`make_teacher`,
`make_student`, `make_section`) with `make_assignment` and
`make_assignment_submission`. Beyond the happy path, these are required
because each is a stated anti-goal or a failure this design implies:

1. One student cannot download another student's assignment document (403).
2. A second turn-in, or a background task that runs twice, produces exactly
   one `Evaluation` and does not double the score.
3. Publishing with no criteria, or criteria totalling zero, is refused;
   publishing with a mismatched total succeeds and returns the warning.
4. A junk extraction yields `low_quality`, is still graded, and its
   evaluation has `needs_review=True`.
5. An image-only PDF and a 5-word document are both refused at assignment
   upload, with their own distinct messages.
6. A 5-word *exam* attachment is still accepted — the word floor is
   assignment policy, not extractor behaviour.
7. A `low_quality` exam attachment still contributes its text, and flags the
   exam evaluation for review. This is the regression guard for the shared
   extractor.
8. A file renamed `.pdf` that is not a PDF is rejected by magic bytes.
9. Replacing the rubric is refused once a submission is graded; a text-only
   PATCH succeeds, and no `CriterionScore` row is destroyed.
10. Normalisation: a 60-mark rubric scoring 48 on a 100-mark assignment
    yields `raw_score=48`, `total_score=80`.
11. Turn-in past `due_at` is accepted and flags `is_late`; past `cutoff_at`
    it is refused. Closing the assignment leaves drafts ungraded.
12. The check constraints hold: a `rubric_criteria`, `answer_attachments` or
    `evaluations` row with both parents set, or neither, is rejected.
13. The whole existing exam suite passes, with only the two files named
    above updated.

## Left to the builder

- Alembic revision identifiers and the ordering of the schema revisions
  (two new tables, three generalizations, two enum values, two new
  attachment columns).
- Whether PDF page text is joined with newlines or spaces between pages,
  provided reading order is preserved and a test pins it.
- The precise de-hyphenation and whitespace-collapse rules, provided they
  are covered by tests.
- Word-counting rule (whitespace tokenisation is sufficient; state it in a
  test).
- Pydantic schema naming within the established style of `schemas/schemas.py`.
- Component decomposition within each new page, following the convention of
  the file it renders into.
