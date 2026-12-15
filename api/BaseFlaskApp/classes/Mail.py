from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
import os
import smtplib
from email.utils import formataddr
from routes.logger import log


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
        """Соединение с SMTP. Без таймаута закрытый порт вешает воркер на минуты."""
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

    def _build_message(self, to, subject, body):
        message = MIMEMultipart("alternative")
        message["Subject"] = subject
        message["From"] = formataddr((self.MAIL_SENDER_NAME, self.MAIL_SENDER))
        message["To"] = to
        message.attach(MIMEText(body, "html"))
        return message

    def send_mail(self, to, subject, body):
        """Возвращает True, если SMTP-сервер принял письмо."""
        server = None
        try:
            server = self._connect()
            send_result = server.sendmail(
                self.MAIL_SENDER, to, self._build_message(to, subject, body).as_string()
            )
            # sendmail возвращает {}, когда сервер принял письмо
            if send_result:
                log.warning("Mail refused for %s: %s", to, send_result)
                return False
            log.info("Mail sent to %s", to)
            return True
        except Exception:
            log.exception("Error sending mail to %s", to)
            return False
        finally:
            if server is not None:
                try:
                    server.close()
                except Exception:
                    pass

    def send_multiple_mail(self, email_list, subject, body):
        """Возвращает список адресов, которые SMTP-сервер принял."""
        delivered = []
        if not email_list:
            return delivered

        server = None
        try:
            # одно соединение на всю пачку
            server = self._connect()
            for email in email_list:
                try:
                    send_result = server.sendmail(
                        self.MAIL_SENDER,
                        email,
                        self._build_message(email, subject, body).as_string(),
                    )
                    if send_result:
                        log.warning("Mail refused for %s: %s", email, send_result)
                    else:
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

        if len(delivered) != len(email_list):
            failed = [e for e in email_list if e not in delivered]
            log.error("MAIL SEND | incomplete: failed=%s subject=%s", failed, subject)
        return delivered
