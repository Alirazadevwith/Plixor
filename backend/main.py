import asyncio
from contextlib import asynccontextmanager
from fastapi import Depends, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

import logging

from core.config import settings
from core.messages import Messages
from core.database import engine

logger = logging.getLogger(__name__)
from core.dependencies import require_admin


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Schema is owned by Alembic (see Procfile's release command), not by
    create_all -- create_all cannot alter an existing table, so it would
    silently skip every change after the first deploy."""
    from services.llm_provider import describe_configuration
    from services.exam_lifecycle import exam_lifecycle_worker
    from services.grading_queue import grading_queue

    # Say which provider is live. Without this, a deployment with no key looks
    # healthy until the first student submits and grading quietly does nothing.
    print(describe_configuration(), flush=True)
    try:
        waiting = await grading_queue.recover()
        print(f"Grading queue: {waiting} submission(s) waiting", flush=True)
    except Exception:
        logging.getLogger(__name__).exception("Could not reload the grading queue")
    lifecycle_task = asyncio.create_task(exam_lifecycle_worker())
    try:
        yield
    finally:
        lifecycle_task.cancel()
        try:
            await lifecycle_task
        except asyncio.CancelledError:
            pass
        await grading_queue.stop()
        await engine.dispose()


app = FastAPI(
    title="PLIXOR",
    description="AI-Powered Examination & Answer Evaluation Platform",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Verification-Required", "X-Student-Record-Missing", "X-Approval-Required"],
)


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    """Log the failure; tell the caller something they can act on.

    The previous version returned str(exc) in development, which is how an
    internal message ends up quoted in a bug report or a screenshot. The
    traceback goes to the log either way, which is where it is useful.
    """
    logger.exception("Unhandled error on %s %s", request.method, request.url.path)
    return JSONResponse(
        status_code=500,
        content={"success": False, "detail": Messages.UNEXPECTED},
    )


from routers import admin, auth, sections, exams, submissions, analytics, assignments, flashcards

app.include_router(auth.router, prefix="/api/auth", tags=["auth"])
app.include_router(admin.router, prefix="/api/admin", tags=["admin"])
app.include_router(sections.router, prefix="/api/sections", tags=["sections"])
app.include_router(exams.router, prefix="/api/exams", tags=["exams"])
app.include_router(submissions.router, prefix="/api/submissions", tags=["submissions"])
app.include_router(analytics.router, prefix="/api/analytics", tags=["analytics"])
app.include_router(assignments.router, prefix="/api/assignments", tags=["assignments"])
app.include_router(flashcards.router, prefix="/api", tags=["flashcards"])


@app.get("/")
async def root():
    return {"success": True, "message": "PLIXOR API is running", "version": "1.0.0"}


@app.get("/health")
async def health():
    return {"success": True, "status": "healthy"}


@app.get("/health/ai", dependencies=[Depends(require_admin)])
async def ai_health():
    from services.ai_service import ai_service
    from services.llm_provider import describe_configuration

    configuration = describe_configuration()
    if "none configured" in configuration.lower():
        return {
            "success": True,
            "status": "not_configured",
            "configuration": configuration,
        }

    try:
        questions = await ai_service.generate_questions(
            topic="Databases",
            difficulty="easy",
            bloom_level="remember",
            num_questions=1,
            marks=5,
        )
        return {
            "success": True,
            "status": "working",
            "configuration": configuration,
            "probe_questions_generated": len(questions),
        }
    except Exception:
        logger.exception("AI health generation probe failed")
        return {
            "success": False,
            "status": "provider_error",
            "configuration": configuration,
            "detail": "The AI provider did not complete a generation probe.",
        }