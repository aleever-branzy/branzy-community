"""
Обратимое шифрование секретов интеграций (OAuth access/refresh токены) для
хранения в БД. Ключ берётся из env INTEGRATIONS_ENC_KEY.

Сгенерировать ключ один раз:
    python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
и положить в окружение как INTEGRATIONS_ENC_KEY.
"""
import os


class TokenCipher:
    def __init__(self):
        self._fernet = None

    def _get(self):
        if self._fernet is None:
            key = (os.environ.get("INTEGRATIONS_ENC_KEY") or "").strip()
            if not key:
                raise RuntimeError(
                    "INTEGRATIONS_ENC_KEY is not set — cannot encrypt/decrypt integration tokens"
                )
            from cryptography.fernet import Fernet

            self._fernet = Fernet(key.encode("utf-8"))
        return self._fernet

    def encrypt(self, plaintext):
        if plaintext is None:
            return None
        return self._get().encrypt(plaintext.encode("utf-8")).decode("utf-8")

    def decrypt(self, ciphertext):
        if ciphertext is None:
            return None
        return self._get().decrypt(ciphertext.encode("utf-8")).decode("utf-8")


# Единый экземпляр на приложение
token_cipher = TokenCipher()
