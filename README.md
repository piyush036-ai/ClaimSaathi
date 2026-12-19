# ClaimSaathi

**AI reads, code checks, you decide.**

ClaimSaathi is a pre-submission verification web application that helps families audit a health insurance reimbursement claim folder before submitting it to an insurer or TPA.

> **Scope Disclaimer:** ClaimSaathi checks paperwork completeness and consistency only. It **never approves claims, predicts payouts, or provides medical advice**.

---

## Core Capabilities

- **Upload & Auto-Classification:** Accepts PDFs, JPGs, PNGs, and live camera captures (up to 15 MB per file, validated via file headers). Automatically classifies documents (`policy`, `hospital_bill`, `pharmacy_bill`, `discharge_summary`, `prescription`, `receipt`, `other`) with manual override and re-extraction.
- **Structured Multimodal Extraction:** Extracts patient/insured name, hospital/issuer, admission & discharge dates, bill/receipt/policy numbers, itemized charges, and prescribed/billed medicines into a strict JSON schema. Every extracted field records its **source file, page number, and verbatim text line read**. Unreadable values remain `null` and are marked **Please check**.
- **Human Confirmation Gate:** Users inspect and edit extracted values side-by-side with the original document. Downstream checks execute **strictly on human-confirmed data**.
- **Deterministic Rule Checks:**
  - Missing required documents (policy, discharge summary, hospital bill, hospital receipt, prescription)
  - Patient name mismatches and admission/discharge date mismatches
  - Billed medicines without a matching prescription
  - **Fuzzy medicine matching:** Near-spelling or strength differences are flagged **Please check**, never auto-confirmed
  - Pharmacy bills missing a matching payment receipt
  - Duplicate bills and double-billed line items
  - Itemized line sums that do not reconcile with the printed bill total
- **Policy Clause Review:** Reviews confirmed claim items directly against the uploaded policy document, quoting relevant sub-limits or exclusions with exact page numbers (or reporting when no restrictive clause applies).
- **Inline Fix & Targeted Recheck:** Upload a missing receipt or prescription directly inside an open flag card, confirm its extracted fields inline, and re-run **only the affected check domains**.
- **Bilingual "Ask Hospital" Notes (`EN` & `मराठी`):** Drafts concise, polite correction or document request notes in **English** or **Marathi**, fully editable with one-click clipboard copy.
- **Check Summary PDF & Merged Claim Packet PDF:**
  - **Check Summary PDF:** Checklist, confirmed INR totals, and open issues (or `"No issues found in our checks"` when clean).
  - **Merged Claim Packet PDF:** Compiles a pre-filled Claim Cover Sheet & Page Index followed by all confirmed PDFs and phone photos (auto-rotated and converted to A4) in standard TPA submission order — locally on the server without third-party PDF mergers.
- **Session Isolation & One-Click Delete:** Firebase Anonymous Sign-In + Bearer token verification isolates each user's records and files (`cases/{uid}`). Document contents are never logged, upstream AI calls disable default retention (`store=False`), and **Delete my case** permanently wipes all files and database records.

---

## Architecture

```mermaid
flowchart LR
  Browser["React + TypeScript SPA\n(Anonymous Auth)"]
  API["FastAPI Backend"]
  FS["Cloud Firestore\n(cases/{uid}/documents)"]
  Storage["Cloud Storage / Local Disk\n(cases/{uid}/*)"]
  AI["Multimodal AI Service\n(Env-Configured Models, store=False)"]
  Rules["Python Rules Engine\n& Local PDF Compiler"]

  Browser -->|"Bearer Token + HTTPS"| API
  API --> FS
  API --> Storage
  API --> AI
  API --> Rules
```

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 6, Tailwind CSS v4, Lucide Icons, Firebase Web SDK, View Transitions API
- **Backend:** Python 3.12+, FastAPI, Uvicorn, Pydantic v2, `google-genai`, `firebase-admin`
- **PDF & Image Processing:** `reportlab`, `pypdf`, `Pillow`
- **Cloud & Security:** Google Cloud Run, Google Secret Manager, Cloud Firestore (`firestore.rules`), Cloud Storage (`storage.rules`)
- **Testing:** `pytest` + FastAPI `TestClient`

---

## Local Setup

### 1. Configure Environment
Copy `.env.example` to `.env` and populate your API credentials, model identifiers, and Firebase project configuration:

```powershell
Copy-Item .env.example .env
```

### 2. Install Dependencies & Build Frontend
```powershell
uv pip install --python .\.venv\Scripts\python.exe -r requirements.txt
cd frontend
npm install
npm run build
cd ..
```

### 3. Run the Server
Single-port mode (`http://localhost:8000`):
```powershell
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --port 8000
```

Or two-terminal development mode with hot reload (`http://localhost:5173`):
```powershell
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --reload --port 8000
```
```powershell
cd frontend
npm run dev
```

---

## Testing

Run the unit test suite:
```powershell
.\.venv\Scripts\python.exe -m pytest -v
```

Standalone synthetic test claims (excluded from application runtime and Docker builds) are provided in `test_fixtures/clean_claim/` and `test_fixtures/error_claim/`.

---

## Cloud Deployment

1. Store `GEMINI_API_KEY` in Google Secret Manager and grant `roles/secretmanager.secretAccessor` to the Cloud Run runtime service account.
2. Deploy Firestore and Cloud Storage security rules:
   ```bash
   npx firebase-tools deploy --project <PROJECT_ID> --only firestore:rules,storage
   ```
3. Deploy the container to Cloud Run with `--source .`, injecting `GEMINI_API_KEY` via `--set-secrets` and non-secret configuration via `--set-env-vars`.
4. Add the deployed `.run.app` hostname under **Firebase Authentication → Settings → Authorized domains**.
