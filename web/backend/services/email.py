import os
import smtplib
from email.message import EmailMessage
from typing import Optional
import asyncio
import html
import mimetypes
import re
from pathlib import Path
from email.utils import make_msgid


class EmailService:
    def __init__(self):
        self.smtp_email = os.environ.get("SMTP_EMAIL")
        self.smtp_password = os.environ.get("SMTP_PASSWORD")
        self.smtp_server = "smtp.gmail.com"
        self.smtp_port = 587
        self.frontend_url = os.environ.get("FRONTEND_URL", "http://localhost:3000").rstrip("/")

    def _strip_markdown_symbols(self, text: str) -> str:
        if not text:
            return ""
        cleaned = text
        cleaned = re.sub(r"^\s{0,3}#{1,6}\s*", "", cleaned, flags=re.MULTILINE)
        cleaned = re.sub(r"\*\*(.*?)\*\*", r"\1", cleaned)
        cleaned = re.sub(r"__(.*?)__", r"\1", cleaned)
        cleaned = re.sub(r"\*(.*?)\*", r"\1", cleaned)
        cleaned = re.sub(r"_(.*?)_", r"\1", cleaned)
        cleaned = re.sub(r"`([^`]*)`", r"\1", cleaned)
        cleaned = re.sub(r"^\s*[-*+]\s+", "• ", cleaned, flags=re.MULTILINE)
        cleaned = re.sub(r"^\s*\d+\.\s+", "• ", cleaned, flags=re.MULTILINE)
        cleaned = re.sub(r"\n{3,}", "\n\n", cleaned)
        return cleaned.strip()

    def _markdown_to_email_html(self, markdown_text: str) -> str:
        if not markdown_text:
            return ""

        lines = markdown_text.splitlines()
        out: list[str] = []
        in_ul = False
        in_ol = False

        def close_lists():
            nonlocal in_ul, in_ol
            if in_ul:
                out.append("</ul>")
                in_ul = False
            if in_ol:
                out.append("</ol>")
                in_ol = False

        def inline_format(s: str) -> str:
            escaped = html.escape(s)
            escaped = re.sub(r"\*\*(.*?)\*\*", r"<strong>\1</strong>", escaped)
            escaped = re.sub(r"__(.*?)__", r"<strong>\1</strong>", escaped)
            escaped = re.sub(r"\*(.*?)\*", r"<em>\1</em>", escaped)
            escaped = re.sub(r"_(.*?)_", r"<em>\1</em>", escaped)
            escaped = re.sub(r"`([^`]*)`", r"<code>\1</code>", escaped)
            return escaped

        for raw_line in lines:
            line = raw_line.rstrip()
            stripped = line.strip()

            if not stripped:
                close_lists()
                continue

            heading = re.match(r"^\s{0,3}(#{1,6})\s+(.*)$", line)
            if heading:
                close_lists()
                level = min(len(heading.group(1)), 4)
                out.append(f"<h{level} style=\"margin:10px 0 6px;\">{inline_format(heading.group(2).strip())}</h{level}>")
                continue

            ul_item = re.match(r"^\s*[-*+]\s+(.*)$", line)
            if ul_item:
                if in_ol:
                    out.append("</ol>")
                    in_ol = False
                if not in_ul:
                    out.append("<ul style=\"margin:6px 0 10px 18px;padding:0;\">")
                    in_ul = True
                out.append(f"<li style=\"margin:4px 0;\">{inline_format(ul_item.group(1).strip())}</li>")
                continue

            ol_item = re.match(r"^\s*\d+\.\s+(.*)$", line)
            if ol_item:
                if in_ul:
                    out.append("</ul>")
                    in_ul = False
                if not in_ol:
                    out.append("<ol style=\"margin:6px 0 10px 18px;padding:0;\">")
                    in_ol = True
                out.append(f"<li style=\"margin:4px 0;\">{inline_format(ol_item.group(1).strip())}</li>")
                continue

            close_lists()
            out.append(f"<p style=\"margin:0 0 10px;\">{inline_format(stripped)}</p>")

        close_lists()
        return "".join(out)

    def _resolve_local_logo_path(self, logo_path: str) -> Optional[Path]:
        if not logo_path:
            return None
        try:
            # email.py -> web/backend/services/email.py
            # parents[2] = web, so public root is web/frontend/public
            public_root = Path(__file__).resolve().parents[2] / "frontend" / "public"

            # Accept values like:
            # - /uploads/org-id/logo.jpg
            # - uploads/org-id/logo.jpg
            normalized_logo_rel_path = logo_path.strip().lstrip("/\\")
            if not normalized_logo_rel_path.startswith("uploads/"):
                return None

            candidate_path = (public_root / normalized_logo_rel_path).resolve()

            # Guard against path traversal escaping public_root
            try:
                candidate_path.relative_to(public_root.resolve())
            except ValueError:
                return None

            if candidate_path.exists() and candidate_path.is_file():
                return candidate_path
        except Exception:
            return None
        return None

    def _send_message_sync(self, msg: EmailMessage) -> bool:
        if not self.smtp_email or not self.smtp_password:
            print(f"WARNING: SMTP credentials not set. Simulated sending to {msg.get('To')}")
            return False

        try:
            with smtplib.SMTP(self.smtp_server, self.smtp_port) as server:
                server.starttls()
                server.login(self.smtp_email, self.smtp_password)
                server.send_message(msg)
            print(f"Successfully sent invite email to {msg.get('To')}")
            return True
        except Exception as e:
            print(f"Error sending email to {msg.get('To')}: {e}")
            return False

    async def send_invite_email(
        self,
        to_email: str,
        candidate_name: str,
        job_title: str,
        cal_link: str,
        custom_message: Optional[str] = None,
        job_description: Optional[str] = None,
        job_link: Optional[str] = None,
        organization_name: Optional[str] = None,
        organization_logo: Optional[str] = None,
        organization_website: Optional[str] = None,
        organization_linkedin_url: Optional[str] = None,
    ):
        """Sends an interview invitation email with rich HTML content asynchronously."""
        if not self.smtp_email or not self.smtp_password:
            print(f"WARNING: SMTP credentials not set. Simulated sending to {to_email}")
            return False

        safe_candidate_name = candidate_name.strip() or "Candidate"
        safe_job_title = job_title.strip() or "the role"
        safe_org_name = (organization_name or "Hiring Team").strip() or "Hiring Team"
        safe_job_link = (job_link or "").strip()
        safe_org_website = (organization_website or "").strip()
        safe_org_linkedin = (organization_linkedin_url or "").strip()
        safe_org_logo = (organization_logo or "").strip()

        description_snippet = (job_description or "").strip()
        if len(description_snippet) > 600:
            description_snippet = description_snippet[:600].rstrip() + "..."

        rendered_desc_text = self._strip_markdown_symbols(description_snippet)
        rendered_desc_html = self._markdown_to_email_html(description_snippet)

        msg = EmailMessage()
        msg['Subject'] = f"Interview Invitation: {safe_job_title}"
        msg['From'] = self.smtp_email
        msg['To'] = to_email

        # Default body if no custom message provided
        base_message = custom_message if custom_message else f"Hi {safe_candidate_name},\n\nWe would love to schedule an interview with you for the {safe_job_title} role."
        
        text_lines = [
            base_message,
            "",
            f"Role: {safe_job_title}",
            f"Company: {safe_org_name}",
        ]
        if rendered_desc_text:
            text_lines.extend(["", "Job Overview:", rendered_desc_text])
        if safe_job_link:
            text_lines.extend(["", f"Job Details: {safe_job_link}"])
        text_lines.extend([
            "",
            "Please use the following link to select a time that works best for you:",
            cal_link,
        ])
        if safe_org_website:
            text_lines.append(f"Company Website: {safe_org_website}")
        if safe_org_linkedin:
            text_lines.append(f"LinkedIn: {safe_org_linkedin}")
        text_lines.extend(["", "Best regards,", safe_org_name])
        text_body = "\n".join(text_lines)

        escaped_message_html = html.escape(base_message).replace("\n", "<br/>")
        escaped_title = html.escape(safe_job_title)
        escaped_org_name = html.escape(safe_org_name)
        escaped_desc = rendered_desc_html

        job_button_html = ""
        if safe_job_link:
            escaped_job_link = html.escape(safe_job_link, quote=True)
            job_button_html = (
                f'<a href="{escaped_job_link}" style="display:inline-block;background:#1d4ed8;color:#ffffff;text-decoration:none;padding:12px 18px;border-radius:8px;font-weight:600;margin-right:10px;">View Job Details</a>'
            )

        company_links_html = ""
        if safe_org_website or safe_org_linkedin:
            company_links_html += '<p style="margin:8px 0 0;">'
            if safe_org_website:
                company_links_html += f'<a href="{html.escape(safe_org_website, quote=True)}" style="color:#1d4ed8;text-decoration:none;margin-right:14px;">Website</a>'
            if safe_org_linkedin:
                company_links_html += f'<a href="{html.escape(safe_org_linkedin, quote=True)}" style="color:#1d4ed8;text-decoration:none;">LinkedIn</a>'
            company_links_html += '</p>'

        logo_html = ""
        inline_logo_path = self._resolve_local_logo_path(safe_org_logo)
        inline_logo_cid = "org-logo"
        if safe_org_logo:
            if inline_logo_path:
                logo_html = f'<img src="cid:{inline_logo_cid}" alt="{escaped_org_name}" style="width:54px;height:54px;border-radius:10px;object-fit:cover;border:1px solid #e5e7eb;" />'
            else:
                resolved_logo_url = safe_org_logo
                if safe_org_logo.startswith("/"):
                    resolved_logo_url = f"{self.frontend_url}{safe_org_logo}"
                logo_html = f'<img src="{html.escape(resolved_logo_url, quote=True)}" alt="{escaped_org_name}" style="width:54px;height:54px;border-radius:10px;object-fit:cover;border:1px solid #e5e7eb;" />'

        html_body = f"""
<html>
    <body style="margin:0;padding:0;background:#f8fafc;font-family:Arial,sans-serif;color:#111827;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:24px 0;">
            <tr>
                <td align="center">
                    <table role="presentation" width="640" cellspacing="0" cellpadding="0" style="max-width:640px;background:#ffffff;border:1px solid #e5e7eb;border-radius:14px;overflow:hidden;">
                        <tr>
                            <td style="padding:20px 24px;background:#eff6ff;border-bottom:1px solid #dbeafe;">
                                <table role="presentation" width="100%"><tr>
                                    <td style="vertical-align:middle;">{logo_html}</td>
                                    <td style="vertical-align:middle;padding-left:12px;">
                                        <p style="margin:0;font-size:13px;color:#1d4ed8;font-weight:700;">Interview Invitation</p>
                                        <h2 style="margin:4px 0 0;font-size:22px;color:#0f172a;">{escaped_title}</h2>
                                        <p style="margin:4px 0 0;color:#334155;">{escaped_org_name}</p>
                                    </td>
                                </tr></table>
                            </td>
                        </tr>
                        <tr>
                            <td style="padding:24px;">
                                <p style="margin:0 0 14px;line-height:1.6;">{escaped_message_html}</p>
                                {f'<div style="margin:0 0 14px;padding:14px;border:1px solid #e2e8f0;border-radius:10px;background:#f8fafc;line-height:1.55;"><strong>About the role:</strong>{escaped_desc}</div>' if escaped_desc else ''}
                                <div style="margin:10px 0 18px;">
                                    <a href="{html.escape(cal_link, quote=True)}" style="display:inline-block;background:#059669;color:#ffffff;text-decoration:none;padding:12px 18px;border-radius:8px;font-weight:600;">Choose Interview Time</a>
                                    {job_button_html}
                                </div>
                                {company_links_html}
                                <hr style="border:none;border-top:1px solid #e5e7eb;margin:20px 0;" />
                                <p style="margin:0;color:#64748b;font-size:12px;line-height:1.5;">If buttons are blocked, copy and paste these links into your browser:</p>
                                <p style="margin:6px 0 0;font-size:12px;word-break:break-all;color:#334155;">Interview link: {html.escape(cal_link)}</p>
                                {f'<p style="margin:4px 0 0;font-size:12px;word-break:break-all;color:#334155;">Job link: {html.escape(safe_job_link)}</p>' if safe_job_link else ''}
                            </td>
                        </tr>
                    </table>
                </td>
            </tr>
        </table>
    </body>
</html>
                """

        msg.set_content(text_body)
        msg.add_alternative(html_body, subtype="html")

        if inline_logo_path:
            mime_type, _ = mimetypes.guess_type(str(inline_logo_path))
            maintype, subtype = ("image", "jpeg")
            if mime_type and "/" in mime_type:
                maintype, subtype = mime_type.split("/", 1)
            with open(inline_logo_path, "rb") as logo_file:
                logo_bytes = logo_file.read()
            html_part = msg.get_payload()[-1]
            html_part.add_related(
                logo_bytes,
                maintype=maintype,
                subtype=subtype,
                cid=inline_logo_cid,
                filename=inline_logo_path.name,
            )

        loop = asyncio.get_running_loop()
        return await loop.run_in_executor(None, self._send_message_sync, msg)

    async def send_offer_email(
        self,
        to_email: str,
        candidate_name: str,
        job_title: str,
        organization_name: str,
        organization_logo: Optional[str] = None,
        organization_industry: Optional[str] = None,
        organization_domain: Optional[str] = None,
        organization_linkedin_url: Optional[str] = None,
        custom_message: Optional[str] = None,
        offer_markdown: Optional[str] = None,
        pdf_bytes: Optional[bytes] = None,
        pdf_filename: Optional[str] = None,
    ) -> bool:
        """Send offer email asynchronously with optional PDF offer-letter attachment."""
        if not self.smtp_email or not self.smtp_password:
            print(f"WARNING: SMTP credentials not set. Simulated sending offer to {to_email}")
            return False

        safe_candidate = (candidate_name or "Candidate").strip() or "Candidate"
        safe_job = (job_title or "Role").strip() or "Role"
        safe_org = (organization_name or "Hiring Team").strip() or "Hiring Team"
        safe_org_industry = (organization_industry or "").strip()
        safe_org_domain = (organization_domain or "").strip()
        safe_org_linkedin = (organization_linkedin_url or "").strip()
        base_message = (custom_message or f"Hi {safe_candidate},\n\nWe are excited to extend an offer for the {safe_job} role at {safe_org}.").strip()
        offer_md = (offer_markdown or "").strip()

        msg = EmailMessage()
        msg["Subject"] = f"Offer Letter: {safe_job}"
        msg["From"] = self.smtp_email
        msg["To"] = to_email

        text_body = base_message
        if offer_md:
            text_body += "\n\nOffer Summary:\n" + self._strip_markdown_symbols(offer_md)
        text_body += "\n\nBest regards,\n" + safe_org
        msg.set_content(text_body)

        escaped_org = html.escape(safe_org)
        escaped_job = html.escape(safe_job)
        escaped_message = html.escape(base_message).replace("\n", "<br/>")
        offer_html = self._markdown_to_email_html(offer_md) if offer_md else ""

        logo_html = ""
        inline_logo_path = self._resolve_local_logo_path((organization_logo or "").strip())
        logo_cid = make_msgid(domain="logo.local").strip("<>")
        if organization_logo:
            if inline_logo_path:
                logo_html = f'<img src="cid:{logo_cid}" alt="{escaped_org}" style="width:54px;height:54px;border-radius:10px;object-fit:cover;border:1px solid #e5e7eb;" />'
            else:
                resolved_logo_url = organization_logo
                if organization_logo.startswith("/"):
                    resolved_logo_url = f"{self.frontend_url}{organization_logo}"
                logo_html = f'<img src="{html.escape(resolved_logo_url, quote=True)}" alt="{escaped_org}" style="width:54px;height:54px;border-radius:10px;object-fit:cover;border:1px solid #e5e7eb;" />'

        html_body = f"""
<html>
    <body style="margin:0;padding:0;background:#f8fafc;font-family:Arial,sans-serif;color:#111827;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:24px 0;">
            <tr><td align="center">
                <table role="presentation" width="640" cellspacing="0" cellpadding="0" style="max-width:640px;background:#fff;border:1px solid #e5e7eb;border-radius:14px;overflow:hidden;">
                    <tr><td style="padding:20px 24px;background:#eff6ff;border-bottom:1px solid #dbeafe;">
                        <table role="presentation" width="100%"><tr>
                            <td>{logo_html}</td>
                            <td style="padding-left:12px;vertical-align:middle;">
                                <p style="margin:0;font-size:13px;color:#1d4ed8;font-weight:700;">Offer Letter</p>
                                <h2 style="margin:4px 0 0;font-size:22px;color:#0f172a;">{escaped_job}</h2>
                                <p style="margin:4px 0 0;color:#334155;">{escaped_org}</p>
                                {f'<p style="margin:2px 0 0;color:#64748b;font-size:12px;">{html.escape(safe_org_industry)}</p>' if safe_org_industry else ''}
                                {f'<p style="margin:2px 0 0;color:#64748b;font-size:12px;">Domain: {html.escape(safe_org_domain)}</p>' if safe_org_domain else ''}
                                {f'<p style="margin:2px 0 0;color:#64748b;font-size:12px;"><a href="{html.escape(safe_org_linkedin, quote=True)}" style="color:#1d4ed8;text-decoration:none;">LinkedIn</a></p>' if safe_org_linkedin else ''}
                            </td>
                        </tr></table>
                    </td></tr>
                    <tr><td style="padding:24px;">
                        <p style="margin:0 0 14px;line-height:1.6;">{escaped_message}</p>
                        {f'<div style="margin:0 0 14px;padding:14px;border:1px solid #e2e8f0;border-radius:10px;background:#f8fafc;line-height:1.55;">{offer_html}</div>' if offer_html else ''}
                        <p style="margin:14px 0 0;color:#64748b;font-size:12px;">The full offer letter is attached as a PDF document.</p>
                    </td></tr>
                </table>
            </td></tr>
        </table>
    </body>
</html>
                """
        msg.add_alternative(html_body, subtype="html")

        html_part = msg.get_payload()[-1]
        if inline_logo_path:
            mime_type, _ = mimetypes.guess_type(str(inline_logo_path))
            maintype, subtype = ("image", "jpeg")
            if mime_type and "/" in mime_type:
                maintype, subtype = mime_type.split("/", 1)
            with open(inline_logo_path, "rb") as logo_file:
                logo_bytes = logo_file.read()
            html_part.add_related(
                logo_bytes,
                maintype=maintype,
                subtype=subtype,
                cid=logo_cid,
                filename=inline_logo_path.name,
            )

        if pdf_bytes:
            msg.add_attachment(
                pdf_bytes,
                maintype="application",
                subtype="pdf",
                filename=pdf_filename or "offer-letter.pdf",
            )

        loop = asyncio.get_running_loop()
        return await loop.run_in_executor(None, self._send_message_sync, msg)


email_service = EmailService()
