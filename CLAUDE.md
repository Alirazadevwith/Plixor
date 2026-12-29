# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

PLIXOR grades exams and assignments against teacher-authored rubrics using an
LLM. FastAPI + async SQLAlchemy backend, LangGraph-driven grading engine
(ChatGroq or Gemini, picked by whichever API key is set), React 19 frontend.
Deployed on Microsoft Azure: App Service (backend), Static Web Apps (frontend)
and Azure Database for PostgreSQL. See the Deployment section of `README.md`.

## Commands

### Backend (`backend/`)
```bash
cd backend
source .venv/bin/activate        # project venv already has deps installed
python -m pytest -v              # full suite
python -m pytest tests/test_scoring.py -v          # one file
python -m pytest tests/test_scoring.py::test_keyword_coverage -v   # one test
python -c "import main"          # fastest way to check the app still imports

python -m scripts.bootstrap_migrations --dry-run   # inspect pending migrations
python -m scripts.bootstrap_migrations             # apply (idempotent; run by the Azure startup command)
alembic revision --autogenerate -m "message"        # new migration after a model change

uvicorn main:app --reload        # dev server, http://localhost:8000
```
Tests run against in-memory SQLite (`StaticPool`), not Postgres — see
`tests/conftest.py`. The app itself never uses `create_all`; only tests do.
`pyrightconfig.json` points at `.venv` with `typeCheckingMode: basic`.

### Frontend (`frontend/`)
```bash
cd frontend
npm run dev      # http://localhost:5173
npm run build    # must exit 0 before any PR — no test suite exists on this side
```
There is no frontend test runner or linter configured. "Verified" for
frontend work means `npm run build` succeeds and the flow was clicked through.

## Architecture

### The grading pipeline is the core of the system

`services/ai_service.py::_do_evaluate` loops over an exam's questions and
drives `graph/graph.py`'s compiled LangGraph `workflow` once per question.
The graph is five nodes, read top to bottom in `graph/nodes.py`:

- **MCQ**: `mcq_exact_match_node` — exact string comparison of the selected
  option id against the correct one. No LLM, no partial credit. Full marks or
  zero.
- **Subjective**: `subjective_retrieval_node` pulls the model answer and
  rubric criteria straight from Postgres, then fans out via `Send` into one
  parallel `evaluate_criterion_node` call per criterion (LLM scores the
  criterion; `services/scoring.py::keyword_coverage` independently computes
  deterministic coverage), then `subjective_aggregate_node` reduces
  `criterion_scores` (via `operator.add` in `graph/state.py`) into a final
  score.

Grading is **idempotent**: `_do_evaluate` returns early if an `Evaluation`
already exists for the submission, unless the submission is `grading_failed`
(a retryable state — stale evaluation rows are deleted first). This is what
makes `/submissions/{id}/regrade` and the auto-submit-on-cheating path safe to
call more than once. A grading exception never leaves a submission stuck:
`_evaluate_guarded` catches everything, rolls back, and opens a **fresh** DB
session to flip `SubmissionStatus.grading_failed` and attach a review-visible
`Evaluation` with the failure reason — the original session may already be in
a failed transaction state.

An exam's own `ExamStatus` (draft → active → completed → evaluated) is
independent of any individual submission's status — these used to be
conflated (one student submitting flipped the whole exam to `evaluated`),
which was a review-flagged bug. Don't reintroduce that coupling.

### Assignments are a separate feature sharing one set of tables

`Assignment` and `AssignmentSubmission` are the only tables the feature
added. Everything else it needs was generalized rather than duplicated:
`rubric_criteria`, `answer_attachments` and `evaluations` each carry a
nullable parent FK per owner plus a `ck_*_one_parent` check constraint that
the database enforces. So `CriterionScore`, score override, `needs_review`
and the idempotency guarantees serve assignments with no second
implementation — and a row with two parents, or none, is rejected outright.

`answer_attachments` has three possible parents: a `StudentAnswer` (exam
attachment), an `AssignmentSubmission` (a student's solution), or an
`Assignment` (the worksheet a teacher uploads for students to download).

Grading reuses the compiled LangGraph `workflow` unchanged.
`subjective_retrieval_node` uses criteria supplied in state when present
and falls back to its query otherwise, which is the whole integration
point. `ai_service.evaluate_assignment_submission` mirrors `_do_evaluate`'s
subjective branch and shares the guarded-runner behaviour, so a provider
outage records `grading_failed` the same way for both.

Marks normalise Moodle-style: `AssignmentSubmission` stores `raw_score` (the
rubric's own scale) and `total_score` (scaled to the assignment's
`total_marks`), and both are shown, so a rubric that doesn't add up to the
assignment total never shows a student an unreachable denominator.

Nothing auto-submits. An uploaded document is a draft until the student
turns it in, following Google Classroom and Moodle; closing an assignment
leaves drafts ungraded rather than sweeping them in.

### Answer resolution: what actually gets graded

`services/answer_resolution.py::resolve_effective_answer` is the single place
that decides the text behind a subjective answer: typed `answer_text` and a
successfully-extracted attachment are concatenated (typed first). What counts
as gradeable is `GRADEABLE_STATUSES` in that module — `ok` and `low_quality`.
`low_quality` text is still graded and flags the evaluation for review;
excluding it would silently zero a student whose document used to grade fine. MCQ answers
never go through this — `_do_evaluate` reads `selected_option_id` directly,
because an uploaded document must never substitute for the option the student
clicked.

### Attachments: eager extraction, deferred bytes

`AnswerAttachment` is one-to-one with `StudentAnswer`. Its `content` column
(`LargeBinary`) is `deferred()` — a plain `select(AnswerAttachment)` must
never pull the file bytes into memory, since attachment metadata is queried
far more often than the payload.

Text is extracted at **upload time** (`routers/submissions.py::upload_attachment`
→ `services/document_service.py::extract_text`), not at grading time: the
student learns immediately if their scan has no text layer, grading never
blocks on parsing, and a re-grade never re-parses. `extract_text` never
raises — every failure mode is a return value, because an attachment the
pipeline can't read must surface to the student and teacher, never grade
silently as a blank page.

**The extractor measures; each feature decides.** `extract_text` returns a
status, the text, a `word_count` and a `quality_flag`, and applies no policy
of its own. That is what lets an assignment refuse a sub-20-word upload
(Turnitin's convention) while a one-line exam answer stays valid, and lets a
teacher's worksheet be accepted with no extractable text at all while a
student's submission is not. Do not move a policy into `extract_text`.


Extraction uses `pypdf`, `python-docx`, and the standard-library zip/XML
parsers — no LLM, no OCR, no new dependency. Text-based PDFs, DOCX, PPTX,
notebooks, and UTF-8 text/source files can be extracted; legacy binary `.doc`
and `.ppt` files must be saved as DOCX/PPTX first. IBM Docling was evaluated
and rejected: its PDF pipeline
mandatorily loads an ML layout model (`import torch`, ~3-6 GB with the CUDA
stack), and its torch-free path yields only text in reading order, which
`pypdf` already provides. A scanned PDF is therefore `no_text` by
construction. DOCX is read by walking `document.element.body` so tables stay
in document order; PPTX extracts slide text in slide and paragraph order.
Every extraction is normalized (NFKC, de-hyphenation across line breaks,
whitespace collapse) before `keyword_coverage` scores it.

File type is decided by **magic bytes**, not filename or
`Content-Type` (client-controlled). DOCX and PPTX XML entries are central-
directory size-checked against `MAX_DOCX_XML_BYTES` *before* decompression —
a small zip can declare huge uncompressed XML and OOM the parser otherwise.
Uploads are read in
1 MB chunks up to `MAX_UPLOAD_BYTES` (`_read_within_limit`) rather than
materialized in one `await upload.read()`, so an oversized body is rejected
without ever being fully buffered.

Attachment bytes live in Postgres (`bytea`), independent of the host
filesystem, not on disk or in object storage. This is a deliberate, documented
tradeoff for the current scale (see `docs/superpowers/specs/2026-11-16-plixor-cleanup-design.md`)
— revisit only if upload volume grows past a few hundred MB.

### AI provider selection is config, not code

`services/llm_provider.py` uses Groq first and Gemini as the backup (`AI_PROVIDER`
swaps them), rotating across every key in `GROQ_API_KEY(S)` / `GEMINI_API_KEY(S)`
when one is limited or rejected. `services/grading_queue.py` grades
`GRADING_CONCURRENCY` submissions at a time and reloads `submitted` rows at startup.
Model ids are `Settings` fields
(`core/config.py`), not hardcoded, because providers rename/retire models.
Grading is never given a weaker model than generation — this was previously
inverted and is load-bearing: grading decides a student's actual marks. With
no provider key, the app boots fine and serves everything except AI
generation/grading, which fail with a message naming what's missing
(`Messages.GRADING_NOT_CONFIGURED`) rather than crashing at import time.

### Email codes

`services/email_codes.py` issues and checks the 6-digit sign-up and password
reset codes; `services/email_service.py` sends them over SMTP. With no SMTP
credentials, sign-up skips verification and password reset is unavailable.

### Authorization is centralized in `core/dependencies.py`

Four dependencies cover every route's access control — don't hand-roll
another ownership check in a router body:
- `get_current_student` — 404 if the caller has no `Student` row.
- `get_owned_exam` / `get_owned_section` — teacher/admin ownership, 403
  otherwise.
- `get_accessible_exam` — ownership for teachers/admins; for students, the
  exam must be in their section and not `draft`.

`_authorize_submission_read` in `routers/submissions.py` is the analogous
rule for submissions (owning student, the exam's own teacher, or admin) and
is reused across `get_submission`, `get_evaluation`, attachment download, and
`regrade` — previously some of these checked ownership inconsistently.

### User-facing errors are centralized in `core/messages.py`

Every string a student or teacher can see lives in `Messages` (or the
`upload_message`/`upload_too_large` builders). The rules there are explicit:
plain language, never name a library/provider/status code/exception, and the
technical detail goes to `logger.exception` instead. When adding a new
failure path, add the copy there — don't inline an error string in a router.
The global exception handler in `main.py` returns `Messages.UNEXPECTED` for
anything unhandled; it used to leak `str(exc)` in "development" mode, which
is how an internal message ends up in a screenshot.

### Database

Schema is owned entirely by Alembic (`backend/migrations/`); `main.py`'s
lifespan does **not** call `create_all` — see the comment there and in
`core/database.py::build_engine_url` (which deliberately does zero URL
rewriting; an earlier version silently swapped any `neon.tech` URL for a
throwaway local SQLite file). `scripts/bootstrap_migrations.py` is what the
Azure App Service startup command runs — it detects whether a database
predates Alembic (has domain tables but no `alembic_version` row) and stamps
before upgrading, so a pre-migrations production database doesn't break on
first deploy.

### Frontend structure

Routes are lazy-loaded per page (`App.jsx`) so a student sitting an exam
doesn't pull in the teacher analytics/section-management bundle. State is
split between `hooks/useApp.js` (auth/user context) and TanStack Query for
server data. `lib/errors.js::friendlyError` is the single place that turns an
axios error into user-facing copy — server `detail` strings are trusted
as-is (they're already written for the reader per `core/messages.py`); only
network-level failures (offline, timeout) get client-side copy. Reuse it
rather than writing another error-to-string mapping.

Styling is Tailwind v4 utility classes over CSS variables defined in
`styles/theme.css`, with shared components in `components/ui/` and user theme
choices handled by `hooks/useTheme.jsx`. Use those components and variables
rather than hardcoded colors.

## Design history worth knowing before changing the grading path

`docs/superpowers/specs/2026-11-16-plixor-cleanup-design.md` and
`docs/superpowers/plans/2026-11-16-plixor-cleanup.md` document a full purge-
and-extend rewrite: a RAG layer (`rag/`, Chroma, BM25) that was dead code
(nothing ever called `index_model_answer`, so every "retrieved chunk" was
always empty) was deleted entirely; MCQ grading collapsed from a three-tier
exact→embedding→LLM cascade to exact match only; rubric similarity moved from
an embedding cosine to the deterministic `keyword_coverage`. If you find code
that looks like it's reaching for embeddings, semantic similarity, or a
vector store anywhere in the grading path, it's almost certainly a
regression toward the deleted design, not a missing feature.
