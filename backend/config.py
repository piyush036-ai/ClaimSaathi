from __future__ import annotations

import os
import tempfile
from pathlib import Path
from dotenv import load_dotenv

ROOT_DIR = Path(__file__).resolve().parent.parent
load_dotenv(ROOT_DIR / ".env")


class Settings:
    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "").strip()
    GEMINI_EXTRACTION_MODEL: str = os.getenv("GEMINI_EXTRACTION_MODEL", "").strip()
    GEMINI_POLICY_MODEL: str = os.getenv("GEMINI_POLICY_MODEL", "").strip()
    GEMINI_FLASH_MODEL: str = os.getenv("GEMINI_FLASH_MODEL", "").strip()

    FIREBASE_PROJECT_ID: str = os.getenv("FIREBASE_PROJECT_ID", "").strip()
    FIREBASE_STORAGE_BUCKET: str = os.getenv("FIREBASE_STORAGE_BUCKET", "").strip()
    USE_CLOUD_STORAGE: bool = os.getenv("USE_CLOUD_STORAGE", "false").strip().lower() in (
        "1",
        "true",
        "yes",
    )
    GOOGLE_APPLICATION_CREDENTIALS: str = os.getenv(
        "GOOGLE_APPLICATION_CREDENTIALS", "./serviceAccount.json"
    ).strip()

    VITE_FIREBASE_API_KEY: str = os.getenv("VITE_FIREBASE_API_KEY", "").strip()
    VITE_FIREBASE_AUTH_DOMAIN: str = os.getenv("VITE_FIREBASE_AUTH_DOMAIN", "").strip()
    VITE_FIREBASE_PROJECT_ID: str = os.getenv("VITE_FIREBASE_PROJECT_ID", "").strip()
    VITE_FIREBASE_STORAGE_BUCKET: str = os.getenv("VITE_FIREBASE_STORAGE_BUCKET", "").strip()
    VITE_FIREBASE_MESSAGING_SENDER_ID: str = os.getenv(
        "VITE_FIREBASE_MESSAGING_SENDER_ID", ""
    ).strip()
    VITE_FIREBASE_APP_ID: str = os.getenv("VITE_FIREBASE_APP_ID", "").strip()

    PORT: int = int(os.getenv("PORT", "8000"))

    MAX_FILE_SIZE_BYTES: int = 15 * 1024 * 1024
    ALLOWED_MIME_TYPES: frozenset[str] = frozenset(
        {"application/pdf", "image/jpeg", "image/png"}
    )
    ALLOWED_EXTENSIONS: frozenset[str] = frozenset(
        {".pdf", ".jpg", ".jpeg", ".png"}
    )

    UPLOAD_ROOT: Path = (
        Path(tempfile.gettempdir()) / "claimsaathi_uploads"
        if os.getenv("K_SERVICE")
        else ROOT_DIR / "data" / "uploads"
    )

    @classmethod
    def service_account_path(cls) -> Path:
        cred_path = Path(cls.GOOGLE_APPLICATION_CREDENTIALS)
        if not cred_path.is_absolute():
            cred_path = (ROOT_DIR / cred_path).resolve()
        return cred_path


settings = Settings()
