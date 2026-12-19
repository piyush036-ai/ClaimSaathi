from __future__ import annotations

import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas

ROOT = Path(__file__).resolve().parent.parent
FIXTURES_DIR = ROOT / "test_fixtures"


def _draw_pdf_lines(pdf_path: Path, pages: list[list[tuple[str, str, int]]]) -> None:
    pdf_path.parent.mkdir(parents=True, exist_ok=True)
    c = canvas.Canvas(str(pdf_path), pagesize=A4)
    width, height = A4

    for page_idx, lines in enumerate(pages):
        if page_idx > 0:
            c.showPage()

        c.setStrokeColor(colors.HexColor("#CBD5E1"))
        c.rect(36, 36, width - 72, height - 72)

        y = height - 64
        for style, text, gap in lines:
            if style == "title":
                c.setFont("Helvetica-Bold", 15)
                c.setFillColor(colors.HexColor("#0F172A"))
            elif style == "subtitle":
                c.setFont("Helvetica-Bold", 11)
                c.setFillColor(colors.HexColor("#1E3A8A"))
            elif style == "mono":
                c.setFont("Courier", 10)
                c.setFillColor(colors.HexColor("#111827"))
            elif style == "bold":
                c.setFont("Helvetica-Bold", 10)
                c.setFillColor(colors.HexColor("#111827"))
            else:
                c.setFont("Helvetica", 10)
                c.setFillColor(colors.HexColor("#1F2937"))

            c.drawString(54, y, text)
            y -= gap

        c.setFont("Helvetica", 8)
        c.setFillColor(colors.HexColor("#64748B"))
        c.drawString(54, 48, f"Fictional Test Document — Page {page_idx + 1} of {len(pages)}")

    c.save()


def _draw_photo_doc(img_path: Path, lines: list[tuple[str, str]], bg_rgb: tuple[int, int, int] = (252, 251, 247)) -> None:
    img_path.parent.mkdir(parents=True, exist_ok=True)
    img = Image.new("RGB", (1000, 1280), color=(226, 232, 240))
    draw = ImageDraw.Draw(img)

    draw.rectangle([48, 48, 952, 1232], fill=bg_rgb, outline=(180, 188, 198), width=3)

    font_title = ImageFont.load_default(size=26)
    font_sub = ImageFont.load_default(size=20)
    font_body = ImageFont.load_default(size=18)

    y = 92
    for kind, text in lines:
        if kind == "title":
            draw.text((88, y), text, fill=(15, 23, 42), font=font_title)
            y += 44
        elif kind == "sub":
            draw.text((88, y), text, fill=(30, 58, 138), font=font_sub)
            y += 34
        elif kind == "rule":
            draw.line([(88, y + 8), (912, y + 8)], fill=(203, 213, 225), width=2)
            y += 26
        else:
            draw.text((88, y), text, fill=(31, 41, 55), font=font_body)
            y += 30

    if img_path.suffix.lower() in (".jpg", ".jpeg"):
        img.save(str(img_path), format="JPEG", quality=92)
    else:
        img.save(str(img_path), format="PNG")


def build_clean_claim() -> None:
    clean_dir = FIXTURES_DIR / "clean_claim"

    _draw_pdf_lines(
        clean_dir / "01_policy_schedule.pdf",
        [
            [
                ("title", "BHARATSHIELD HEALTH INSURANCE CO. LTD.", 24),
                ("subtitle", "INDIVIDUAL HEALTH SHIELD — POLICY SCHEDULE", 26),
                ("normal", "Policy Number: BSH-2026-884120", 18),
                ("normal", "Insured Member Name: Aarav Kulkarni", 18),
                ("normal", "Policy Period: 2026-01-01 to 2026-12-31", 18),
                ("normal", "Base Sum Insured: INR 500000.00", 24),
                ("bold", "Insured Member Coverage Summary:", 18),
                ("normal", "Member ID: BSH-MEM-4491 | Age: 34 | Relationship: Self", 18),
                ("normal", "Status: Active — Waiting periods waived (4th continuous renewal)", 18),
            ],
            [
                ("subtitle", "POLICY TERMS, SUB-LIMITS & EXCLUSIONS (EXTRACT)", 26),
                ("bold", "Clause 3.1 — Room Rent & Boarding Eligibility:", 18),
                ("normal", "Room Rent including nursing charges is covered up to INR 5,000 per day", 16),
                ("normal", "for normal ward/private room, and up to INR 10,000 per day for ICU.", 24),
                ("bold", "Clause 4.2 — Pharmacy & Pre/Post Hospitalization:", 18),
                ("normal", "All inpatient and discharge medicines must be supported by a valid doctor", 16),
                ("normal", "prescription and a paid pharmacy receipt.", 24),
                ("bold", "Clause 5.4 — Non-Payable Consumables:", 18),
                ("normal", "Non-medical toiletries, examination gloves, and hand sanitizers are not payable.", 20),
            ],
        ],
    )

    _draw_pdf_lines(
        clean_dir / "02_discharge_summary.pdf",
        [
            [
                ("title", "SAHYADRI CARE HOSPITAL, PUNE", 22),
                ("subtitle", "DEPARTMENT OF INTERNAL MEDICINE — DISCHARGE SUMMARY", 26),
                ("normal", "Patient Name: Aarav Kulkarni", 18),
                ("normal", "IPD Registration No: IPD-2026-1104", 18),
                ("normal", "Date of Admission: 2026-11-10", 18),
                ("normal", "Date of Discharge: 2026-11-13", 24),
                ("bold", "Final Diagnosis:", 18),
                ("normal", "Acute Dengue Fever (NS1 Positive) with mild dehydration — Recovered.", 24),
                ("bold", "Course in Hospital:", 18),
                ("normal", "Managed with IV fluids, Inj Ceftriaxone 1g IV, antipyretics, and platelet monitoring.", 24),
                ("bold", "Medications Advised on Discharge:", 18),
                ("mono", "1. Tab Paracetamol 650mg — 1 tab SOS/TDS — Qty: 15", 16),
                ("mono", "2. Cap Pantoprazole 40mg — 1 cap OD before breakfast — Qty: 10", 16),
                ("mono", "3. ORS Sachet 21g — Dissolve in 1L water — Qty: 5", 24),
                ("normal", "Treating Consultant: Dr. R. Deshpande (Reg No. MMC-78412)", 18),
            ]
        ],
    )

    _draw_photo_doc(
        clean_dir / "03_doctor_prescription.png",
        [
            ("title", "SAHYADRI CARE HOSPITAL, PUNE"),
            ("sub", "INPATIENT / DISCHARGE MEDICATION PRESCRIPTION"),
            ("rule", ""),
            ("body", "Patient Name: Aarav Kulkarni"),
            ("body", "Prescription Date: 2026-11-10"),
            ("body", "Doctor: Dr. R. Deshpande (MD Medicine)"),
            ("rule", ""),
            ("sub", "Rx (Prescribed Medicines):"),
            ("body", "1. Inj Ceftriaxone 1g IV — BD x 3 days — Qty: 6"),
            ("body", "2. Tab Paracetamol 650mg — TDS/SOS — Qty: 15"),
            ("body", "3. Cap Pantoprazole 40mg — OD x 10 days — Qty: 10"),
            ("body", "4. ORS Sachet 21g — As directed — Qty: 5"),
            ("rule", ""),
            ("body", "Signed: Dr. R. Deshpande | Reg. MMC-78412"),
        ],
    )

    _draw_pdf_lines(
        clean_dir / "04_hospital_final_bill.pdf",
        [
            [
                ("title", "SAHYADRI CARE HOSPITAL, PUNE", 22),
                ("subtitle", "FINAL INPATIENT HOSPITAL BILL", 26),
                ("normal", "Bill Number: SCH-INV-2026-4410", 18),
                ("normal", "Bill Date: 2026-11-13", 18),
                ("normal", "Patient Name: Aarav Kulkarni", 18),
                ("normal", "Admission Date: 2026-11-10", 18),
                ("normal", "Discharge Date: 2026-11-13", 24),
                ("bold", "Itemized Hospital Charges (INR):", 20),
                ("mono", "1. Private Ward Room Rent        | Qty: 3  | Rate: 4500.00 | Amount: 13500.00", 18),
                ("mono", "2. Specialist Consultation       | Qty: 3  | Rate:  800.00 | Amount:  2400.00", 18),
                ("mono", "3. CBC & Dengue NS1 Lab Panel    | Qty: 1  | Rate: 1850.00 | Amount:  1850.00", 18),
                ("mono", "4. IV Fluid & Nursing Care       | Qty: 3  | Rate:  600.00 | Amount:  1800.00", 24),
                ("bold", "Subtotal Amount: INR 19550.00", 18),
                ("bold", "Discount Amount: INR 0.00", 18),
                ("bold", "Total Bill Amount: INR 19550.00", 18),
            ]
        ],
    )

    _draw_pdf_lines(
        clean_dir / "05_hospital_payment_receipt.pdf",
        [
            [
                ("title", "SAHYADRI CARE HOSPITAL, PUNE", 22),
                ("subtitle", "OFFICIAL PAYMENT RECEIPT", 26),
                ("normal", "Receipt Number: SCH-RCPT-9012", 18),
                ("normal", "Receipt Date: 2026-11-13", 18),
                ("normal", "Patient Name: Aarav Kulkarni", 18),
                ("normal", "Against Hospital Bill Number: SCH-INV-2026-4410", 18),
                ("normal", "Payment Mode: UPI (Ref #631899041221)", 22),
                ("bold", "Total Paid Amount: INR 19550.00", 20),
                ("normal", "Status: Paid in Full", 18),
            ]
        ],
    )

    _draw_pdf_lines(
        clean_dir / "06_pharmacy_bill.pdf",
        [
            [
                ("title", "SAHYADRI MEDPLUS PHARMACY, PUNE", 22),
                ("subtitle", "PHARMACY TAX INVOICE / CASH MEMO", 26),
                ("normal", "Bill Number: SMP-PH-7721", 18),
                ("normal", "Invoice Date: 2026-11-13", 18),
                ("normal", "Patient Name: Aarav Kulkarni", 18),
                ("normal", "Prescribed By: Dr. R. Deshpande", 24),
                ("bold", "Dispensed Medicines (INR):", 20),
                ("mono", "1. Inj Ceftriaxone 1g IV     | Qty: 6  | Rate: 120.00 | Amount: 720.00", 18),
                ("mono", "2. Tab Paracetamol 650mg     | Qty: 15 | Rate:   4.00 | Amount:  60.00", 18),
                ("mono", "3. Cap Pantoprazole 40mg     | Qty: 10 | Rate:  12.00 | Amount: 120.00", 18),
                ("mono", "4. ORS Sachet 21g            | Qty: 5  | Rate:  22.00 | Amount: 110.00", 24),
                ("bold", "Total Amount: INR 1010.00", 18),
            ]
        ],
    )

    _draw_photo_doc(
        clean_dir / "07_pharmacy_receipt.jpg",
        [
            ("title", "SAHYADRI MEDPLUS PHARMACY, PUNE"),
            ("sub", "PAYMENT RECEIPT VOUCHER"),
            ("rule", ""),
            ("body", "Receipt Number: SMP-RCPT-3309"),
            ("body", "Receipt Date: 2026-11-13"),
            ("body", "Patient Name: Aarav Kulkarni"),
            ("body", "Against Pharmacy Bill Number: SMP-PH-7721"),
            ("body", "Payment Mode: UPI Paid"),
            ("rule", ""),
            ("sub", "Paid Amount: INR 1010.00"),
            ("body", "Received with thanks — Paid in Full."),
        ],
    )


def build_error_claim() -> None:
    err_dir = FIXTURES_DIR / "error_claim"
    recheck_dir = FIXTURES_DIR / "error_claim_recheck_fixes"

    _draw_pdf_lines(
        err_dir / "01_policy_schedule.pdf",
        [
            [
                ("title", "SURAKSHA CARE HEALTH INSURANCE LTD.", 24),
                ("subtitle", "CLASSIC FAMILY HEALTH POLICY — SCHEDULE", 26),
                ("normal", "Policy Number: SCHI-2026-551902", 18),
                ("normal", "Insured Member Name: Meera Deshmukh", 18),
                ("normal", "Policy Period: 2026-04-01 to 2027-03-31", 18),
                ("normal", "Sum Insured: INR 300000.00", 24),
            ],
            [
                ("subtitle", "BENEFIT SUB-LIMITS & EXCLUSION CLAUSES", 26),
                ("bold", "Clause 4.1 — Room Rent Sub-Limit:", 18),
                ("normal", "Room Rent and boarding charges are capped at INR 4,000 per day for", 16),
                ("normal", "non-ICU inpatient stays. Higher room categories attract proportionate deduction.", 24),
                ("bold", "Clause 6.3 — Non-Medical Consumables Exclusion:", 18),
                ("normal", "Nitrile examination gloves, masks, and hand sanitizers billed separately", 16),
                ("normal", "are non-payable items under IRDAI Annexure-I.", 22),
            ],
        ],
    )

    _draw_pdf_lines(
        err_dir / "02_discharge_summary.pdf",
        [
            [
                ("title", "LOTUS MULTISPECIALITY HOSPITAL, MUMBAI", 22),
                ("subtitle", "INPATIENT DISCHARGE SUMMARY", 26),
                ("normal", "Patient Name: Meera Deshmukh", 18),
                ("normal", "IPD No: LMH-IPD-772", 18),
                ("normal", "Date of Admission: 2026-10-05", 18),
                ("normal", "Date of Discharge: 2026-10-08", 24),
                ("bold", "Diagnosis:", 18),
                ("normal", "Acute Lower Respiratory Tract Infection — Treated & Stabilized.", 24),
                ("bold", "Discharge Prescription:", 18),
                ("mono", "1. Tab Azithromycin 500mg — OD x 5 days — Qty: 5", 16),
                ("mono", "2. Tab Cetirizine 10mg — HS x 10 days — Qty: 10", 16),
                ("mono", "3. Syp Ambroxol 100ml — 5ml TDS — Qty: 1", 20),
            ]
        ],
    )

    _draw_photo_doc(
        err_dir / "03_doctor_prescription.jpg",
        [
            ("title", "LOTUS MULTISPECIALITY HOSPITAL, MUMBAI"),
            ("sub", "DOCTOR PRESCRIPTION SLIP"),
            ("rule", ""),
            ("body", "Patient Name: Meera Deshmukh"),
            ("body", "Prescription Date: 2026-10-05"),
            ("body", "Consultant: Dr. S. Kulkarni (MD Pulmonology)"),
            ("rule", ""),
            ("sub", "Rx:"),
            ("body", "1. Tab Azithromycin 500mg — 1 tab OD — Qty: 5"),
            ("body", "2. Tab Cetirizine 10mg — 1 tab at night — Qty: 10"),
            ("body", "3. Syp Ambroxol 100ml — 5ml TDS — Qty: 1"),
        ],
    )

    _draw_pdf_lines(
        err_dir / "04_hospital_final_bill.pdf",
        [
            [
                ("title", "LOTUS MULTISPECIALITY HOSPITAL, MUMBAI", 22),
                ("subtitle", "FINAL INPATIENT BILL", 26),
                ("normal", "Bill Number: LMH-2026-9981", 18),
                ("normal", "Bill Date: 2026-10-10", 18),
                ("normal", "Patient Name: Meena Sharma", 18),
                ("normal", "Admission Date: 2026-10-05", 18),
                ("normal", "Discharge Date: 2026-10-10", 24),
                ("bold", "Billed Line Items (INR):", 20),
                ("mono", "1. Deluxe Room Rent (2026-10-05)     | Qty: 3 | Rate: 7500.00 | Amount: 22500.00", 18),
                ("mono", "2. Chest X-Ray PA View (2026-10-06)  | Qty: 1 | Rate: 1200.00 | Amount:  1200.00", 18),
                ("mono", "3. Chest X-Ray PA View (2026-10-06)  | Qty: 1 | Rate: 1200.00 | Amount:  1200.00", 18),
                ("mono", "4. Nitrile Examination Gloves Box    | Qty: 2 | Rate:  450.00 | Amount:   900.00", 24),
                ("bold", "Total Bill Amount: INR 28800.00", 18),
            ]
        ],
    )

    _draw_pdf_lines(
        err_dir / "05_pharmacy_bill.pdf",
        [
            [
                ("title", "LOTUS CARE PHARMACY, MUMBAI", 22),
                ("subtitle", "PHARMACY INVOICE", 26),
                ("normal", "Bill Number: LCP-8820", 18),
                ("normal", "Invoice Date: 2026-10-08", 18),
                ("normal", "Patient Name: Meera Deshmukh", 24),
                ("bold", "Billed Medicines (INR):", 20),
                ("mono", "1. Tab Azithromycin 500mg   | Qty: 5  | Rate: 27.00 | Amount: 135.00", 18),
                ("mono", "2. Tab Cetrizine 10mg       | Qty: 10 | Rate:  4.50 | Amount:  45.00", 18),
                ("mono", "3. Cap Rosuvastatin 20mg    | Qty: 30 | Rate: 23.00 | Amount: 690.00", 24),
                ("bold", "Total Amount: INR 870.00", 18),
            ]
        ],
    )

    _draw_pdf_lines(
        recheck_dir / "missing_pharmacy_receipt_LCP-8820.pdf",
        [
            [
                ("title", "LOTUS CARE PHARMACY, MUMBAI", 22),
                ("subtitle", "PAYMENT RECEIPT", 26),
                ("normal", "Receipt Number: LCP-RCPT-504", 18),
                ("normal", "Receipt Date: 2026-10-08", 18),
                ("normal", "Patient Name: Meera Deshmukh", 18),
                ("normal", "Against Pharmacy Bill Number: LCP-8820", 18),
                ("bold", "Paid Amount: INR 870.00", 20),
                ("normal", "Payment Mode: Card Paid in Full", 18),
            ]
        ],
    )

    manifest = {
        "description": "Standalone fictional test claims for ClaimSaathi evaluation (never wired into app).",
        "clean_claim_folder": "test_fixtures/clean_claim",
        "error_claim_folder": "test_fixtures/error_claim",
        "planted_errors_in_error_claim": [
            {
                "id": "ERR-1",
                "check": "name_mismatch",
                "detail": "04_hospital_final_bill.pdf has Patient Name 'Meena Sharma' vs 'Meera Deshmukh' on Policy/Discharge/Prescription.",
            },
            {
                "id": "ERR-2",
                "check": "date_mismatch",
                "detail": "04_hospital_final_bill.pdf has Discharge Date '2026-10-10' vs '2026-10-08' on 02_discharge_summary.pdf.",
            },
            {
                "id": "ERR-3",
                "check": "item_sum_mismatch",
                "detail": "04_hospital_final_bill.pdf line items sum to INR 25,800.00 (22500+1200+1200+900), while Total Bill Amount is INR 28,800.00.",
            },
            {
                "id": "ERR-4",
                "check": "possible_double_billing",
                "detail": "04_hospital_final_bill.pdf bills 'Chest X-Ray PA View (2026-10-06)' for INR 1,200.00 twice.",
            },
            {
                "id": "ERR-5",
                "check": "unprescribed_medicine",
                "detail": "05_pharmacy_bill.pdf bills 'Cap Rosuvastatin 20mg' (INR 690.00) with no matching prescription.",
            },
            {
                "id": "ERR-6",
                "check": "fuzzy_medicine_near_match",
                "detail": "05_pharmacy_bill.pdf bills 'Tab Cetrizine 10mg' vs prescribed 'Tab Cetirizine 10mg' (near match -> 'Please check', never auto-confirmed).",
            },
            {
                "id": "ERR-7",
                "check": "pharmacy_bill_without_receipt",
                "detail": "05_pharmacy_bill.pdf (Bill LCP-8820) has no corresponding payment receipt uploaded.",
            },
            {
                "id": "ERR-8",
                "check": "missing_required_document",
                "detail": "No payment receipt uploaded for Hospital Final Bill LMH-2026-9981.",
            },
            {
                "id": "ERR-9",
                "check": "policy_clause_flags",
                "detail": "Deluxe Room Rent INR 7,500/day exceeds Clause 4.1 cap (INR 4,000/day, Page 2) and Nitrile Examination Gloves (INR 900) hit Clause 6.3 exclusion (Page 2).",
            },
        ],
    }
    (FIXTURES_DIR / "PLANTED_ERRORS_MANIFEST.json").write_text(
        json.dumps(manifest, indent=2), encoding="utf-8"
    )


if __name__ == "__main__":
    build_clean_claim()
    build_error_claim()
    print(f"Generated test fixtures in: {FIXTURES_DIR}")
