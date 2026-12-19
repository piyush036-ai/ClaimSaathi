from __future__ import annotations

import pathlib
import sys

import requests
from dotenv import dotenv_values
from fastapi.testclient import TestClient
from firebase_admin import auth as fb_auth

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from backend.main import app  # noqa: E402


def evaluate_claim_folder(
    client: TestClient, web_key: str, folder: pathlib.Path, label: str
) -> None:
    r_auth = requests.post(
        f"https://identitytoolkit.googleapis.com/v1/accounts:signUp?key={web_key}",
        json={"returnSecureToken": True},
        timeout=15,
    )
    r_auth.raise_for_status()
    id_token = r_auth.json()["idToken"]
    uid = r_auth.json()["localId"]
    headers = {"Authorization": f"Bearer {id_token}"}

    try:
        files = sorted(p for p in folder.iterdir() if p.is_file())
        for p in files:
            ext = p.suffix.lower()
            mime = (
                "application/pdf"
                if ext == ".pdf"
                else "image/png"
                if ext == ".png"
                else "image/jpeg"
            )
            with p.open("rb") as fh:
                up = client.post(
                    "/api/documents/upload",
                    files={"file": (p.name, fh, mime)},
                    headers=headers,
                )
            assert up.status_code == 200, up.text
            doc_id = up.json()["document"]["id"]

            cls_res = client.post(f"/api/documents/{doc_id}/classify", headers=headers)
            assert cls_res.status_code == 200, cls_res.text

            ext_res = client.post(f"/api/documents/{doc_id}/extract", headers=headers)
            assert ext_res.status_code == 200, ext_res.text
            doc_data = ext_res.json()["document"]
            print(
                f"  {p.name} -> {doc_data['doc_type']} "
                f"(please_check={doc_data['extraction']['please_check_count']})",
                flush=True,
            )

        conf = client.post("/api/case/confirm-all", headers=headers)
        assert conf.status_code == 200, conf.text

        chk = client.post("/api/case/run-checks", headers=headers)
        assert chk.status_code == 200, chk.text
        summary = chk.json()["checks_summary"]

        pol = client.post("/api/case/run-policy-check", headers=headers)
        assert pol.status_code == 200, pol.text
        pol_summary = pol.json()["policy_check"]

        print(
            f"\n[{label}] code_flags={summary['issues_left']}, "
            f"policy_flags={len(pol_summary['flags'])}",
            flush=True,
        )
        for fl in summary["flags"]:
            print(
                f"  - [{fl['severity']}] {fl['check_type']}: {fl['title']} "
                f"({fl['source_file']} p.{fl['page']})",
                flush=True,
            )
        for pf in pol_summary["flags"]:
            print(
                f"  - [policy:{pf['severity']}] {pf['clause_reference']}: {pf['title']} "
                f"({pf['policy_source_file']} p.{pf['policy_page']})",
                flush=True,
            )
        print(flush=True)
    finally:
        client.delete("/api/case", headers=headers)
        fb_auth.delete_user(uid)


def main() -> None:
    env = dotenv_values(ROOT / ".env")
    web_key = env["VITE_FIREBASE_API_KEY"]
    assert web_key, "Missing VITE_FIREBASE_API_KEY"
    client = TestClient(app)

    evaluate_claim_folder(
        client, web_key, ROOT / "test_fixtures" / "clean_claim", "CLEAN CLAIM"
    )
    evaluate_claim_folder(
        client, web_key, ROOT / "test_fixtures" / "error_claim", "ERROR CLAIM"
    )


if __name__ == "__main__":
    main()
