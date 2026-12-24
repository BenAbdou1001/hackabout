"""Send emails over SMTP, so with any provider."""

import asyncio
import smtplib
import ssl
from email.message import EmailMessage

from app.config import settings
from app.logger import logger


def _send(message: EmailMessage) -> None:
    context = ssl.create_default_context()
    if settings.SMTP_PORT == 465:
        server = smtplib.SMTP_SSL(settings.SMTP_HOST, 465, timeout=20, context=context)
    else:
        server = smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=20)
    with server:
        if settings.SMTP_PORT != 465:
            server.starttls(context=context)
        if settings.SMTP_USER:
            server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
        server.send_message(message)


async def send(to: str, subject: str, body: str) -> None:
    """Called after the response: a failure is logged, never shown to the visitor."""
    if not (settings.SMTP_HOST and settings.MAIL_FROM):
        if settings.ENV == "development":
            logger.info("Email not sent (SMTP_HOST is empty): %s\n%s", subject, body)
        else:
            logger.error("Email not sent: SMTP_HOST or MAIL_FROM is missing")
        return
    message = EmailMessage()
    message["From"], message["To"], message["Subject"] = settings.MAIL_FROM, to, subject
    message.set_content(body)
    try:
        await asyncio.to_thread(_send, message)
    except (OSError, smtplib.SMTPException) as exc:
        # The error text may contain the recipient's address.
        logger.error("Email not sent: %s", type(exc).__name__)
