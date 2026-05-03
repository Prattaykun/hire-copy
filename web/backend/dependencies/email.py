import smtplib
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
import os
import logging
import asyncio

logger = logging.getLogger(__name__)

SMTP_SERVER = "smtp.gmail.com"
SMTP_PORT = 587
# You may adjust this default string to fit your branding.
SENDER_NAME = "HiringAssistant AI"

class EmailSender:
    def __init__(self):
        self.email_address = os.getenv("SMTP_EMAIL")
        self.password = os.getenv("SMTP_PASSWORD")
        self.frontend_url = os.getenv("FRONTEND_URL", "http://localhost:3000")

    def _send_email_sync(self, to_email: str, subject: str, html_content: str):
        if not self.email_address or not self.password:
            logger.error("SMTP credentials are not configured in .env.")
            raise ValueError("SMTP variables not set.")

        msg = MIMEMultipart("alternative")
        msg["Subject"] = subject
        msg["From"] = f"{SENDER_NAME} <{self.email_address}>"
        msg["To"] = to_email

        part = MIMEText(html_content, "html")
        msg.attach(part)

        try:
            with smtplib.SMTP(SMTP_SERVER, SMTP_PORT) as server:
                server.starttls()
                server.login(self.email_address, self.password)
                server.sendmail(self.email_address, to_email, msg.as_string())
            logger.info(f"Email successfully sent to {to_email}")
        except Exception as e:
            logger.error(f"Failed to send email to {to_email}: {e}")
            raise e

    async def send_team_invitation(self, to_email: str, org_name: str, role: str, token: str):
        """
        Sends an HTML email inviting the user to join a specific organization.
        We run the synchronous smtplib code in an executor to avoid blocking the event loop.
        """
        invite_link = f"{self.frontend_url}/invite?token={token}"
        
        subject = f"You're invited to join {org_name} on HiringAssistant"
        html_content = f"""
        <html>
            <body style="font-family: Arial, sans-serif; color: #333; line-height: 1.6; max-width: 600px; margin: 0 auto; padding: 20px;">
                <h2 style="color: #2563eb;">Welcome to HiringAssistant!</h2>
                <p>Hello,</p>
                <p>You have been invited to join the organization <strong>{org_name}</strong> as a <strong>{role}</strong>.</p>
                <p>Please click the button below to review your invitation and join the team.</p>
                <div style="text-align: center; margin: 30px 0;">
                    <a href="{invite_link}" style="background-color: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">Accept Invitation</a>
                </div>
                <p style="font-size: 0.9em; color: #666;">If the button doesn't work, you can copy and paste the following link into your browser:</p>
                <p style="font-size: 0.9em; color: #2563eb; word-break: break-all;">{invite_link}</p>
                <hr style="border: none; border-top: 1px solid #eaeaea; margin: 30px 0;" />
                <p style="font-size: 0.8em; color: #999;">If you didn't expect this invitation, you can simply ignore this email.</p>
            </body>
        </html>
        """
        
        # Run the blocking SMTP call off the main thread.
        loop = asyncio.get_running_loop()
        await loop.run_in_executor(None, self._send_email_sync, to_email, subject, html_content)
