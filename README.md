# PLIXOR
### AI-Powered Examination & Answer Evaluation Platform

> Automated grading. Proctored exams. Intelligent analytics. Built for the modern classroom.
---

## Overview

PLIXOR is a full-stack, production-grade platform that transforms how educators create, administer, and evaluate examinations. It combines a FastAPI backend, a LangGraph-driven AI grading engine, and a React 19 frontend to deliver a seamless experience for teachers and students alike.

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Backend** | FastAPI, SQLAlchemy (Async), AsyncPG, JWT Auth |
| **AI Engine** | LangGraph, Gemini or Groq, chosen by API key |
| **Documents** | pypdf, python-docx |
| **Frontend** | React 19, Vite, TailwindCSS v4, React Router v6, TanStack Query, Axios, Recharts |
| **Database** | Azure Database for PostgreSQL, schema managed by Alembic |
| **Deployment** | Microsoft Azure: App Service (backend), Static Web Apps (frontend) |

---

## Features

### Accounts
- Sign up with an emailed 6-digit code, and reset a forgotten password the same way (needs SMTP settings)
- Teachers and students can sign up; administrators are created from the command line

### For Teachers
- Create and manage classroom **sections** with CSV roster imports
- Build exams with **MCQ and subjective questions**, custom rubrics, and difficulty levels
- Trigger **AI-assisted question and rubric generation**
- View **analytics dashboards** with pass rates, average scores, and per-student breakdowns
- Export results to **CSV / Excel**

### For Students
- Take time-limited, **proctored exams** in a secure browser environment
- **Attach a PDF, Word or text document** to a written answer — the text is read at
  upload and graded against the rubric
- Auto-save answers with real-time progress
- Receive **AI-evaluated scores** with criterion-level feedback

### AI Grading Engine
- **MCQ matching** by exact comparison. A multiple-choice answer is right or wrong;
  there is no partial credit and no LLM call.
- **Subjective grading** through a LangGraph `StateGraph` that fans out one parallel
  LLM evaluation per rubric criterion and reduces the scores back together
- **Keyword coverage** per criterion: the fraction of the criterion's declared
  keywords present in the answer. Deterministic, reproducible across re-grades, and
  explainable to a student who challenges a mark.
- Grading runs as a background task and is idempotent — a retry cannot double a score

### Document Submissions
- Accepts **PDF, Word (.docx), and plain text**, up to 10 MB
- File type is detected from the **file's bytes**, not its name or the browser's
  Content-Type header
- Text is extracted **at upload**, so a student immediately learns if their scan has
  no text layer, and a re-grade never re-parses
- A document that cannot be read is reported to both student and teacher and
  **contributes nothing to the score** — it is never silently graded as a blank page
- No OCR: a scanned, image-only PDF is reported as unreadable rather than guessed at

---

## Proctoring Safeguards

PLIXOR enforces strict exam integrity controls during student sessions:

- **Fullscreen Locking** — requires full browser window coverage throughout the exam
- **Tab & Blur Monitoring** — logs every departure from the active exam screen
- **Lockdown Bindings** — disables right-click menus and keyboard shortcuts (Ctrl+C, Ctrl+V, Ctrl+A)
- **Auto-Submission** — automatically submits and triggers evaluation after 2 violations

---

## Project Structure

```
plixor/
├── backend/
│   ├── main.py                  # FastAPI entry point
│   ├── core/
│   │   ├── config.py            # Pydantic settings
│   │   ├── database.py          # Async SQLAlchemy engine
│   │   ├── security.py          # JWT & password hashing
│   │   └── dependencies.py      # Auth middlewares
│   ├── models/
│   │   ├── enums.py             # UserRole, ExamType, QuestionType, etc.
│   │   └── models.py            # SQLAlchemy domain models
│   ├── schemas/
│   │   ├── schemas.py           # Pydantic v2 validation schemas
│   │   └── ai_schemas.py        # LangGraph I/O schemas
│   ├── routers/
│   │   ├── auth.py              # Login, registration, email codes, password reset
│   │   ├── admin.py             # Admin console API
│   │   ├── assignments.py       # Assignments and their submissions
│   │   ├── flashcards.py        # Study decks from uploaded material
│   │   ├── sections.py          # Classroom & student management
│   │   ├── exams.py             # Exam & question CRUD + AI generation
│   │   ├── submissions.py       # Exam sessions, answers, cheating logs
│   │   └── analytics.py        # Results, statistics, exports
│   ├── services/
│   │   ├── ai_service.py        # LLM orchestration, grading pipeline
│   │   ├── email_service.py     # SMTP delivery
│   │   ├── email_codes.py       # one-time codes
│   │   ├── document_service.py  # PDF / DOCX / text extraction
│   │   ├── answer_resolution.py # what text actually gets graded
│   │   ├── scoring.py           # keyword coverage
│   │   └── export_service.py    # CSV / Excel report generation
│   ├── graph/
│   │   ├── state.py             # LangGraph state structures
│   │   ├── nodes.py             # Grading, routing, aggregation nodes
│   │   └── graph.py             # StateGraph compilation
│   ├── migrations/              # Alembic revisions (see its README)
│   ├── tests/                   # pytest suite
│   ├── scripts/                 # migrations bootstrap, admin creation
│   └── requirements.txt
└── frontend/
    ├── src/
    │   ├── pages/               # Landing, Login, Dashboard, Sections, Exams,
    │   │                        # TakeExam, Results, Analytics
    │   └── components/          # Layout, ExamBuilder, AnswerAttachment
    ├── vite.config.js
    └── package.json
```

---

## Getting Started

### Prerequisites

- Python 3.12
- Node.js 18+
- A PostgreSQL database (local, or Azure Database for PostgreSQL)

---

### Backend Setup

```bash
cd backend
cp .env.example .env
# Set DATABASE_URL in .env to your asyncpg connection string
# e.g. postgresql+asyncpg://user:password@host/dbname

pip install -r requirements.txt

# Schema is managed by Alembic, not create_all. This inspects the database
# and either stamps-then-upgrades (if it predates migrations) or just
# upgrades. Idempotent; pass --dry-run to see what it would do.
python -m scripts.bootstrap_migrations

uvicorn main:app --reload
```

The API will be available at `http://localhost:8000`.

Health check: `GET /health`

Run the tests:

```bash
cd backend
python -m pytest
```

---

### Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

The app will be available at `http://localhost:5173`.

---

## Environment Variables

Create a `.env` file in the `backend/` directory:

```env
DATABASE_URL=postgresql+asyncpg://<user>:<password>@<host>/<dbname>
SECRET_KEY=your-secret-key

# Fill exactly ONE of these. Both are optional.
GEMINI_API_KEY=            # https://aistudio.google.com/apikey
GROQ_API_KEY=              # https://console.groq.com/keys
AI_PROVIDER=               # optional: force "gemini" or "groq"
```

### Choosing an AI provider

The provider is whichever key you fill — no code change, no redeploy:

| Key set | Grading model | Generation model |
|---|---|---|
| `GEMINI_API_KEY` | `gemini-2.5-pro` | `gemini-2.5-flash` |
| `GROQ_API_KEY` | `openai/gpt-oss-120b` | `openai/gpt-oss-20b` |

Fill both and Groq is used first with Gemini as the backup; `AI_PROVIDER` swaps them. `GROQ_API_KEYS` and `GEMINI_API_KEYS` take several comma-separated keys, and submissions are graded `GRADING_CONCURRENCY` (default 5) at a time. Set neither and the app
still runs — login, sections, exam building, exam-taking and document upload all
work; only AI generation and subjective grading are unavailable, and they say so
rather than failing silently. The active provider is logged at startup.

Grading never runs on a smaller model than generation.

`DATABASE_URL` is used exactly as given. There is no local-SQLite fallback —
a missing or wrong URL fails loudly at startup rather than quietly writing to a
file that disappears on the next deploy.

### Email (sign-up codes and password reset)

| Variable | Default |
|---|---|
| `SMTP_HOST` | `smtp.gmail.com` |
| `SMTP_PORT` | `587` |
| `SMTP_USERNAME` | empty |
| `SMTP_PASSWORD` | empty (for Gmail, an app password) |
| `SMTP_FROM_NAME` | `PLIXOR` |

Without a username and password, sign-up works without a code and password reset is unavailable.

### Everything else is configuration

No limit or rule is hardcoded. Each of these is a `Settings` field with a
working default, overridable from the environment:

| Variable | Default | Guards against |
|---|---|---|
| `MAX_UPLOAD_BYTES` | 10 MB | Unbounded request bodies |
| `MAX_DOCX_XML_BYTES` | 8 MB | A `.docx` zip bomb — 8 MB of XML, not 8 MB on the wire |
| `MAX_PDF_PAGES` | 50 | A PDF with tens of thousands of pages |
| `MAX_EXTRACTED_CHARS` | 50,000 | Unbounded LLM context and cost |
| `EXTRACTION_TIMEOUT_SECONDS` | 20 | One upload holding a worker thread |
| `CHEATING_WARNING_LIMIT` | 2 | — (exam rule) |
| `PASS_MARK_FRACTION` | 0.5 | — (analytics rule) |
| `GEMINI_*_MODEL`, `GROQ_*_MODEL` | see table above | A renamed or retired model id |

Only `DATABASE_URL` and `SECRET_KEY` are required; a test asserts that.

---

## Database Models

`User` · `EmailCode` · `Student` · `Section` · `Exam` · `Question` · `MCQOption` · `RubricCriterion` · `Submission` · `StudentAnswer` · `Assignment` · `AssignmentSubmission` · `AnswerAttachment` · `Evaluation` · `CriterionScore` · `MCQResult` · `CheatingLog` · `FlashcardDeck` · `Flashcard`

---

## Deployment on Microsoft Azure

| Part | Azure service |
|---|---|
| Database | Azure Database for PostgreSQL, flexible server |
| Backend | App Service on Linux, Python 3.12 |
| Frontend | Static Web Apps |

### 1. Database

Create the server and a database, and allow the App Service to reach it. Connections need TLS:

```
DATABASE_URL=postgresql+asyncpg://<user>:<password>@<server>.postgres.database.azure.com:5432/<dbname>?ssl=require
```

URL-encode any special characters in the password.

### 2. Backend (App Service)

Deploy the `backend/` directory. Under the app's environment variables set:

- `SCM_DO_BUILD_DURING_DEPLOYMENT=true`
- `DATABASE_URL`, `SECRET_KEY`
- `ALLOWED_ORIGINS` set to the frontend URL
- `GEMINI_API_KEY` or `GROQ_API_KEY`
- `SMTP_USERNAME`, `SMTP_PASSWORD`

Startup command:

```
python -m scripts.bootstrap_migrations && python -m uvicorn main:app --host 0.0.0.0 --port 8000
```

- Turn on **Always On**. Grading and the exam clock run inside the web process.
- Run one instance, so migrations are not applied twice at the same time.
- Keep `SECRET_KEY` unchanged between deployments. Stored temporary passwords are encrypted with it.
- Create the first administrator from the App Service SSH console: `python -m scripts.create_admin`
- Uploaded documents are stored in Postgres, not on the app's disk.
- `Procfile` and `runtime.txt` are not needed on Azure.

### 3. Frontend (Static Web Apps)

| Setting | Value |
|---|---|
| App location | `frontend` |
| Output location | `dist` |
| Build variable | `VITE_API_BASE_URL=https://<backend-app>.azurewebsites.net/api` |

`VITE_API_BASE_URL` is read at build time, so set it in the build workflow, not on the running site.

`frontend/public/staticwebapp.config.json` provides the fallback rule, so refreshing a page such as `/login` works.

### 4. Check after deploying

- `GET /health` on the backend returns healthy
- Sign up with a real email address and confirm the code arrives
- Refresh `/login` on the frontend

---
## Demo data

Fill a database with sample sections, students, exams, assignments and results:

```bash
cd backend
python -m scripts.seed_demo
python -m scripts.seed_demo --remove
```

It asks for one password for the demo accounts, then you can sign in as
`demo.teacher@example.com` or `demo.student@example.com`. It uses
`DATABASE_URL`, needs no AI key, and does nothing if the demo data is already
there. `--remove` deletes only the demo accounts and what belongs to them.

## License

This project is proprietary. All rights reserved.