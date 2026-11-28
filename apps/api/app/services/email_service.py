
import json
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from app.core.config import settings


class EmailDeliveryError(Exception):
    pass


class EmailService:

    @classmethod
    def send_email_change_verification(
        cls,
        recipient: str,
        code: str,
    ) -> None:
        cls._send(
            recipient=recipient,
            subject="Verify your new Hotelix account email",
            text_content=(
                "You requested to change the email address "
                "associated with your Hotelix account.\n\n"
                f"Your verification code is: {code}\n\n"
                "This code expires in 5 minutes. "
                "If you did not request this change, "
                "you can safely ignore this email."
            ),
        )



    @staticmethod
    def _send(
        *,
        recipient: str,
        subject: str,
        text_content: str,
    ) -> None:
        if not settings.BREVO_API_KEY or not settings.EMAIL_FROM:
            raise EmailDeliveryError(
                "Email delivery is not configured."
            )

        payload = {
            "sender": {
                "email": settings.EMAIL_FROM,
                "name": settings.EMAIL_FROM_NAME,
            },
            "to": [{"email": recipient}],
            "subject": subject,
            "textContent": text_content,
        }

        request = Request(
            "https://api.brevo.com/v3/smtp/email",
            data=json.dumps(payload).encode("utf-8"),
            headers={
                "api-key": settings.BREVO_API_KEY,
                "Content-Type": "application/json",
                "Accept": "application/json",
            },
            method="POST",
        )

        try:
            with urlopen(request, timeout=10) as response:
                if response.status not in (200, 201, 202):
                    raise EmailDeliveryError(
                        "Email provider rejected the request."
                    )
        except (HTTPError, URLError, TimeoutError) as exc:
            raise EmailDeliveryError(
                "Could not deliver email."
            ) from exc


    @classmethod
    def send_account_change_verification(cls, *, recipient: str, code: str, change_label: str) -> None:
        cls._send(
            recipient=recipient,
            subject=f"Verify your Hotelix {change_label} change",
            text_content=(
                f"A request was made to change your Hotelix {change_label}.\n\n"
                f"Your verification code is: {code}\n\n"
                "This code expires in 5 minutes and can only be used once. "
                "If you did not request this change, ignore this email."
            ),
        )

    @classmethod
    def send_login_otp(
        cls,
        *,
        recipient: str,
        code: str,
    ) -> None:
        cls._send(
            recipient=recipient,
            subject="Your login verification code",
            text_content=(
                f"Your login verification code is {code}.\n\n"
                "This code expires in 5 minutes. "
                "If you did not request it, ignore this email."
            ),
        )

    @classmethod
    def send_staff_invitation(cls, *, recipient: str, invitation_url: str) -> None:
        cls._send(
            recipient=recipient,
            subject="You have been invited to Hotelix",
            text_content=(
                "You have been invited to join a Hotelix hotel workspace.\n\n"
                f"Accept your invitation using this secure link: {invitation_url}\n\n"
                "The link expires in 7 days and can only be used once."
            ),
        )

    @classmethod
    def send_password_reset(
        cls,
        *,
        recipient: str,
        token: str,
    ) -> None:
        reset_url = (
            f"{settings.PASSWORD_RESET_URL}?token={token}"
        )

        cls._send(
            recipient=recipient,
            subject="Reset your password",
            text_content=(
                "A password reset was requested for your account.\n\n"
                f"Use this link to reset your password:\n{reset_url}\n\n"
                "This link expires in 30 minutes and can only be used once. "
                "If you did not request this, ignore this email."
            ),
        )
