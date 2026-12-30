from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import func, select
from core.database import get_db
from core.messages import Messages
from core.security import hash_password, verify_password, create_access_token
from core.dependencies import get_current_user, pending_approval
from models.enums import UserRole
from models.models import Student, User
from schemas.schemas import (
    EmailRequest,
    MessageResponse,
    RegisterResponse,
    ResetPasswordRequest,
    TokenResponse,
    UserLogin,
    UserRegister,
    UserResponse,
    UserUpdate,
    VerifyEmailRequest,
)
from services import email_codes, email_service

router = APIRouter()


async def _find_user(db: AsyncSession, email: str) -> User | None:
    normalized = str(email).strip().lower()
    return await db.scalar(
        select(User).where(func.lower(func.trim(User.email)) == normalized)
    )


async def _send_in_background(
    db: AsyncSession, tasks: BackgroundTasks, user: User, purpose: str
) -> None:
    code = await email_codes.issue(db, user, purpose)
    await db.commit()
    if code:
        tasks.add_task(email_service.send_code, user.email, user.full_name, purpose, code)


def _token_for(user: User) -> TokenResponse:
    return TokenResponse(
        access_token=create_access_token(data={"sub": str(user.id)}),
        token_type="bearer",
        user=UserResponse.model_validate(user),
    )


@router.post("/register", response_model=RegisterResponse, status_code=status.HTTP_201_CREATED)
async def register(user_in: UserRegister, db: AsyncSession = Depends(get_db)):
    verify = email_service.is_configured()
    user_in.email = str(user_in.email).strip().lower()
    user = await _find_user(db, user_in.email)
    if user and (user.email_verified or not verify):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=Messages.EMAIL_TAKEN,
        )

    if user is None:
        user = User(email=user_in.email)
        db.add(user)
    user.password_hash = hash_password(user_in.password)
    user.role = user_in.role
    user.is_approved = user_in.role != UserRole.teacher
    user.full_name = user_in.full_name
    user.email_verified = not verify
    await db.flush()

    if verify:
        code = await email_codes.issue(db, user, email_codes.VERIFY)
        if code and not await email_service.send_code(
            user.email, user.full_name, email_codes.VERIFY, code
        ):
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=Messages.EMAIL_SEND_FAILED,
            )

    response = RegisterResponse.model_validate(user)
    response.verification_required = verify
    return response


@router.post("/verify-email", response_model=TokenResponse)
async def verify_email(payload: VerifyEmailRequest, db: AsyncSession = Depends(get_db)):
    user = await _find_user(db, payload.email)
    if (
        not user
        or user.email_verified
        or not user.is_active
        or not await email_codes.consume(db, user, email_codes.VERIFY, payload.code)
    ):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=Messages.CODE_INVALID)
    user.email_verified = True
    await db.flush()
    if not user.is_approved:
        await db.commit()
        raise pending_approval()
    return _token_for(user)


@router.post("/resend-code", response_model=MessageResponse)
async def resend_code(
    payload: EmailRequest, tasks: BackgroundTasks, db: AsyncSession = Depends(get_db)
):
    user = await _find_user(db, payload.email)
    if user and not user.email_verified and email_service.is_configured():
        await _send_in_background(db, tasks, user, email_codes.VERIFY)
    return MessageResponse(message=Messages.CODE_RESENT)


@router.post("/forgot-password", response_model=MessageResponse)
async def forgot_password(
    payload: EmailRequest, tasks: BackgroundTasks, db: AsyncSession = Depends(get_db)
):
    if not email_service.is_configured():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=Messages.EMAIL_UNAVAILABLE
        )
    user = await _find_user(db, payload.email)
    if user and user.is_active:
        await _send_in_background(db, tasks, user, email_codes.RESET)
    return MessageResponse(message=Messages.RESET_SENT)


@router.post("/reset-password", response_model=MessageResponse)
async def reset_password(payload: ResetPasswordRequest, db: AsyncSession = Depends(get_db)):
    user = await _find_user(db, payload.email)
    if (
        not user
        or not user.is_active
        or not await email_codes.consume(db, user, email_codes.RESET, payload.code)
    ):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=Messages.CODE_INVALID)
    user.password_hash = hash_password(payload.password)
    user.email_verified = True
    students_result = await db.execute(select(Student).where(Student.user_id == user.id))
    for student in students_result.scalars().all():
        student.temporary_password = None
    await db.commit()
    return MessageResponse(message=Messages.PASSWORD_RESET_DONE)


@router.post("/login", response_model=TokenResponse)
async def login(
    credentials: UserLogin, tasks: BackgroundTasks, db: AsyncSession = Depends(get_db)
):
    user = await _find_user(db, credentials.email)
    if not user or not verify_password(credentials.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=Messages.INVALID_CREDENTIALS,
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=Messages.ACCOUNT_INACTIVE,
        )

    if not user.email_verified and email_service.is_configured():
        code = await email_codes.issue(db, user, email_codes.VERIFY)
        await db.commit()
        if code:
            await email_service.send_code(user.email, user.full_name, email_codes.VERIFY, code)
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=Messages.EMAIL_NOT_VERIFIED,
            headers={"X-Verification-Required": "true"},
        )

    if not user.is_approved:
        raise pending_approval()

    return _token_for(user)


@router.get("/me", response_model=UserResponse)
async def get_me(current_user: User = Depends(get_current_user)):
    return current_user


@router.put("/me", response_model=UserResponse)
async def update_me(
    user_in: UserUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if user_in.email is not None:
        normalized_email = str(user_in.email).strip().lower()
    else:
        normalized_email = None

    if normalized_email is not None and normalized_email != str(current_user.email).strip().lower():
        existing_user = await _find_user(db, normalized_email)
        if existing_user:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=Messages.EMAIL_TAKEN,
            )
        current_user.email = str(user_in.email).strip().lower()

    if user_in.full_name is not None:
        current_user.full_name = user_in.full_name

    if user_in.password is not None:
        if not user_in.current_password or not verify_password(user_in.current_password, current_user.password_hash):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=Messages.CURRENT_PASSWORD_INCORRECT,
            )
        current_user.password_hash = hash_password(user_in.password)
        student_result = await db.execute(select(Student).where(Student.user_id == current_user.id))
        for student in student_result.scalars().all():
            student.temporary_password = None

    db.add(current_user)
    await db.flush()
    await db.commit()
    await db.refresh(current_user)
    return current_user
