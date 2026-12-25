import asyncio
import logging
import smtplib
import ssl
from email.message import EmailMessage
from email.utils import formataddr
from html import escape

from core.config import settings

logger = logging.getLogger(__name__)

SUBJECTS = {
    "verify": ("Verify your PLIXOR email", "Use this code to finish creating your account."),
    "reset": ("Reset your PLIXOR password", "Use this code to choose a new password."),
}


def is_configured() -> bool:
    return bool(settings.SMTP_USERNAME and settings.SMTP_PASSWORD)


def build_message(recipient: str, full_name: str, purpose: str, code: str) -> EmailMessage:
    subject, intro = SUBJECTS[purpose]
    expiry = f"The code expires in {settings.OTP_EXPIRE_MINUTES} minutes."
    ignore = "If you did not request this, you can ignore this email."
    message = EmailMessage()
    message["Subject"] = subject
    message["From"] = formataddr((settings.SMTP_FROM_NAME, settings.SMTP_USERNAME))
    message["To"] = recipient
    message.set_content(f"Hello {full_name},\n\n{intro}\n\n{code}\n\n{expiry}\n{ignore}\n")
    message.add_alternative(
        "<div style=\"font-family:Arial,sans-serif;max-width:480px;margin:auto;color:#243044\">"
        f"<h2>{subject}</h2><p>Hello {escape(full_name)},</p><p>{intro}</p>"
        "<p style=\"font-size:32px;font-weight:700;letter-spacing:8px;background:#eef5ff;"
        f"border-radius:8px;padding:16px;text-align:center\">{code}</p>"
        f"<p style=\"color:#718096;font-size:13px\">{expiry} {ignore}</p></div>",
        subtype="html",
    )
    return message


def _deliver(message: EmailMessage) -> None:
    with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=20) as server:
        server.starttls(context=ssl.create_default_context())
        server.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD.replace(" ", ""))
        server.send_message(message)


async def send_code(recipient: str, full_name: str, purpose: str, code: str) -> bool:
    try:
        await asyncio.to_thread(_deliver, build_message(recipient, full_name, purpose, code))
        return True
    except Exception:
        logger.exception("Could not send %s code", purpose)
        return False
