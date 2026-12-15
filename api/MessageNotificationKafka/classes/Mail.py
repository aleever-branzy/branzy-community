from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from email.mime.base import MIMEBase
from email import encoders
import logging
import os
import smtplib
from email.utils import formataddr

log = logging.getLogger("notifier")


class Mail:
    def __init__(self, sender="TimeWeb"):
        if sender == "TimeWeb":
            self.MAIL_SENDER = os.environ.get("INFO_MAIL_SENDER", "info@branzy.app")
            self.MAIL_SENDER_NAME = os.environ.get("INFO_MAIL_SENDER_NAME", "Branzy")
            self.MAIL_PASSWORD = os.environ.get("INFO_MAIL_PASSWORD", "")
            self.SERVER_ADRESS = os.environ.get("INFO_MAIL_HOST", "smtp.timeweb.ru")
            # 587 + STARTTLS: исходящий 465 закрыт на хостинге бэка.
            self.SERVER_PORT = int(os.environ.get("INFO_MAIL_PORT", "587"))
            self.TIMEOUT = int(os.environ.get("INFO_MAIL_TIMEOUT", "20"))

    def _connect(self):
        """Соединение с SMTP. Без таймаута закрытый порт вешает процесс на минуты."""
        if not self.MAIL_PASSWORD:
            raise RuntimeError("INFO_MAIL_PASSWORD is not set")

        if self.SERVER_PORT == 465:
            server = smtplib.SMTP_SSL(
                self.SERVER_ADRESS, self.SERVER_PORT, timeout=self.TIMEOUT
            )
        else:
            server = smtplib.SMTP(
                self.SERVER_ADRESS, self.SERVER_PORT, timeout=self.TIMEOUT
            )
            server.ehlo()
            server.starttls()
            server.ehlo()

        server.login(self.MAIL_SENDER, self.MAIL_PASSWORD)
        return server

    def send_mail(self, to, subject, body):
        # create message object instance
        message = MIMEMultipart("alternative")

        message["Subject"] = subject
        message["From"] = formataddr((self.MAIL_SENDER_NAME, self.MAIL_SENDER))
        message["To"] = to
        message.attach(MIMEText(body, "html"))

        try:
            # create server
            server = self._connect()

            send_result = server.sendmail(self.MAIL_SENDER, to, message.as_string())
            server.close()
            # sendmail returns {} when delivery is accepted by SMTP server
            return not bool(send_result)
        except Exception:
            log.exception("Error sending mail to %s", to)
            return False

    def _build_ics_message(self, to, subject, body, ics_text, method):
        """
        Письмо-приглашение: HTML-тело + вложение text/calendar.
        Календарная часть в alternative заставляет Gmail/Outlook показать
        RSVP и авто-добавить событие; отдельное вложение .ics — для клиентов,
        которые ждут файл (напр. Outlook desktop).
        """
        message = MIMEMultipart("mixed")
        message["Subject"] = subject
        message["From"] = formataddr((self.MAIL_SENDER_NAME, self.MAIL_SENDER))
        message["To"] = to

        alternative = MIMEMultipart("alternative")
        alternative.attach(MIMEText(body, "html", "utf-8"))

        cal_part = MIMEText(ics_text, "calendar", "utf-8")
        cal_part.replace_header(
            "Content-Type", f'text/calendar; charset="utf-8"; method={method}'
        )
        alternative.attach(cal_part)
        message.attach(alternative)

        ics_attachment = MIMEBase("application", "ics")
        ics_attachment.set_payload(ics_text.encode("utf-8"))
        encoders.encode_base64(ics_attachment)
        ics_attachment.add_header(
            "Content-Disposition", "attachment", filename="invite.ics"
        )
        message.attach(ics_attachment)

        return message

    def send_mail_with_ics(self, recipients, subject, body, ics_text, method="REQUEST"):
        """Рассылает приглашение с .ics списку получателей одним соединением."""
        delivered = []
        if not recipients:
            return delivered

        server = None
        try:
            server = self._connect()

            for email in recipients:
                try:
                    message = self._build_ics_message(
                        email, subject, body, ics_text, method
                    )
                    send_result = server.sendmail(
                        self.MAIL_SENDER, email, message.as_string()
                    )
                    if not send_result:
                        delivered.append(email)
                except Exception:
                    log.exception("Error sending calendar invite to %s", email)
        except Exception:
            log.exception("Error sending calendar invite to %s", recipients)
        finally:
            if server is not None:
                try:
                    server.close()
                except Exception:
                    pass

        return delivered

    def send_multiple_mail(self, email_list, subject, body):
        delivered = []
        if not email_list:
            return delivered

        server = None
        try:
            # create server once and reuse connection for batch
            server = self._connect()

            for email in email_list:
                message = MIMEMultipart("alternative")
                message["Subject"] = subject
                message["From"] = formataddr((self.MAIL_SENDER_NAME, self.MAIL_SENDER))
                message["To"] = email
                message.attach(MIMEText(body, "html"))
                try:
                    send_result = server.sendmail(
                        self.MAIL_SENDER, email, message.as_string()
                    )
                    if not send_result:
                        delivered.append(email)
                except Exception:
                    log.exception("Error sending mail to %s", email)
        except Exception:
            log.exception("Error sending mail to %s", email_list)
        finally:
            if server is not None:
                try:
                    server.close()
                except Exception:
                    pass

        return delivered
