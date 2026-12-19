from __future__ import annotations

import firebase_admin
from firebase_admin import auth as fb_auth
from firebase_admin import credentials, firestore
from fastapi import Header, HTTPException, Query, status

from backend.config import settings

_firebase_app: firebase_admin.App | None = None


def get_firebase_app() -> firebase_admin.App:
    global _firebase_app
    if _firebase_app is not None:
        return _firebase_app

    sa_path = settings.service_account_path()
    options: dict[str, str] = {}
    if settings.FIREBASE_PROJECT_ID:
        options["projectId"] = settings.FIREBASE_PROJECT_ID
    if settings.FIREBASE_STORAGE_BUCKET:
        options["storageBucket"] = settings.FIREBASE_STORAGE_BUCKET

    if sa_path.exists():
        cred = credentials.Certificate(str(sa_path))
        _firebase_app = firebase_admin.initialize_app(cred, options=options or None)
    else:
        _firebase_app = firebase_admin.initialize_app(options=options or None)

    return _firebase_app


def get_firestore_client() -> firestore.firestore.Client:
    get_firebase_app()
    return firestore.client()


def verify_bearer_uid(
    authorization: str | None = Header(default=None),
    token: str | None = Query(default=None),
) -> str:
    get_firebase_app()

    id_token: str | None = None
    if authorization and authorization.lower().startswith("bearer "):
        id_token = authorization[7:].strip()
    elif token:
        id_token = token.strip()

    if not id_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing Firebase authentication token.",
        )

    try:
        decoded = fb_auth.verify_id_token(id_token)
        uid = decoded.get("uid")
        if not uid:
            raise ValueError("Token missing uid claim.")
        return str(uid)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid or expired authentication token: {exc}",
        ) from exc
