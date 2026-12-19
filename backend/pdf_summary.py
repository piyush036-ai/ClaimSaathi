from __future__ import annotations

import datetime as dt
import io
from pathlib import Path
from typing import Any
from xml.sax.saxutils import escape

from PIL import Image, ImageOps
from pypdf import PdfReader, PdfWriter
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas
from reportlab.platypus import (
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from backend.schemas import DOC_TYPE_LABELS, StoredExtraction

PACKET_DOC_ORDER: dict[str, int] = {
    "policy": 0,
    "discharge_summary": 1,
    "hospital_bill": 2,
    "prescription": 3,
    "pharmacy_bill": 4,
    "receipt": 5,
    "other": 6,
}


def compute_case_summary_metrics(case_state: dict[str, Any]) -> dict[str, Any]:
    documents: list[dict[str, Any]] = case_state.get("documents", [])
    confirmed_docs = [
        d for d in documents if d.get("status") == "confirmed" and d.get("confirmed_extraction")
    ]

    checklist_order = [
        "policy",
        "discharge_summary",
        "hospital_bill",
        "prescription",
        "pharmacy_bill",
        "receipt",
    ]

    by_type: dict[str, list[dict[str, Any]]] = {}
    for d in confirmed_docs:
        dt_key = d.get("doc_type") or "other"
        by_type.setdefault(dt_key, []).append(d)

    checklist: list[dict[str, Any]] = []
    for key in checklist_order:
        matched = by_type.get(key, [])
        checklist.append(
            {
                "doc_type": key,
                "label": DOC_TYPE_LABELS.get(key, key),
                "count": len(matched),
                "present": len(matched) > 0,
                "files": [m["original_filename"] for m in matched],
            }
        )

    other_matched = by_type.get("other", [])
    if other_matched:
        checklist.append(
            {
                "doc_type": "other",
                "label": DOC_TYPE_LABELS["other"],
                "count": len(other_matched),
                "present": True,
                "files": [m["original_filename"] for m in other_matched],
            }
        )

    hospital_total = 0.0
    pharmacy_total = 0.0
    receipts_total = 0.0
    patient_name: str | None = None
    policy_number: str | None = None
    hospital_name: str | None = None
    admission_date: str | None = None
    discharge_date: str | None = None
    bill_rows: list[dict[str, Any]] = []

    for d in confirmed_docs:
        ext = StoredExtraction.model_validate(d["confirmed_extraction"])
        dtype = d.get("doc_type") or "other"

        if not patient_name and ext.patient_name.value:
            patient_name = ext.patient_name.value
        if dtype == "policy" and not policy_number and ext.policy_number.value:
            policy_number = ext.policy_number.value
        if dtype in ("discharge_summary", "hospital_bill"):
            if not hospital_name and ext.hospital_or_issuer_name.value:
                hospital_name = ext.hospital_or_issuer_name.value
            if not admission_date and ext.admission_date.value:
                admission_date = ext.admission_date.value
            if not discharge_date and ext.discharge_date.value:
                discharge_date = ext.discharge_date.value

        if dtype == "hospital_bill":
            amt = ext.total_amount.value or 0.0
            hospital_total += amt
            bill_rows.append(
                {
                    "category": "Hospital Bill",
                    "file": d["original_filename"],
                    "identifier": ext.bill_number.value or "—",
                    "date": ext.document_date.value or ext.discharge_date.value or "—",
                    "amount": amt,
                }
            )
        elif dtype == "pharmacy_bill":
            amt = ext.total_amount.value or 0.0
            pharmacy_total += amt
            bill_rows.append(
                {
                    "category": "Pharmacy Bill",
                    "file": d["original_filename"],
                    "identifier": ext.bill_number.value or "—",
                    "date": ext.document_date.value or "—",
                    "amount": amt,
                }
            )
        elif dtype == "receipt":
            amt = (
                ext.paid_amount.value
                if ext.paid_amount.value is not None
                else (ext.total_amount.value or 0.0)
            )
            receipts_total += amt
            bill_rows.append(
                {
                    "category": "Payment Receipt",
                    "file": d["original_filename"],
                    "identifier": ext.receipt_number.value or ext.linked_bill_number.value or "—",
                    "date": ext.document_date.value or "—",
                    "amount": amt,
                }
            )

    ordered_packet_docs = sorted(
        confirmed_docs,
        key=lambda d: (
            PACKET_DOC_ORDER.get(d.get("doc_type") or "other", 99),
            d.get("created_at") or "",
        ),
    )
    packet_manifest = [
        {
            "index": idx + 1,
            "doc_type": d.get("doc_type") or "other",
            "label": DOC_TYPE_LABELS.get(d.get("doc_type") or "other", "Document"),
            "filename": d["original_filename"],
        }
        for idx, d in enumerate(ordered_packet_docs)
    ]

    checks_summary = case_state.get("checks_summary") or {}
    policy_check = case_state.get("policy_check") or {}
    code_flags: list[dict[str, Any]] = checks_summary.get("flags", [])
    policy_flags: list[dict[str, Any]] = policy_check.get("flags", [])
    total_issues = len(code_flags) + len(policy_flags)

    return {
        "patient_name": patient_name,
        "policy_number": policy_number,
        "hospital_name": hospital_name,
        "admission_date": admission_date,
        "discharge_date": discharge_date,
        "confirmed_count": len(confirmed_docs),
        "total_uploaded_count": len(documents),
        "checklist": checklist,
        "packet_manifest": packet_manifest,
        "hospital_bills_total": round(hospital_total, 2),
        "pharmacy_bills_total": round(pharmacy_total, 2),
        "combined_billed_total": round(hospital_total + pharmacy_total, 2),
        "confirmed_receipts_total": round(receipts_total, 2),
        "bill_rows": bill_rows,
        "code_flags": code_flags,
        "policy_flags": policy_flags,
        "total_issues_left": total_issues,
        "clean_status_text": "No issues found in our checks" if total_issues == 0 else None,
    }


def _inr(amount: float) -> str:
    return f"INR {amount:,.2f}"


def generate_claim_summary_pdf(case_state: dict[str, Any]) -> bytes:
    metrics = compute_case_summary_metrics(case_state)
    buf = io.BytesIO()

    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=16 * mm,
        rightMargin=16 * mm,
        topMargin=16 * mm,
        bottomMargin=16 * mm,
        title="ClaimSaathi Pre-Submission Claim Summary",
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "CSTitle",
        parent=styles["Heading1"],
        fontName="Helvetica-Bold",
        fontSize=17,
        leading=21,
        textColor=colors.HexColor("#0F766E"),
        spaceAfter=4,
    )
    sub_style = ParagraphStyle(
        "CSSub",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=9,
        leading=13,
        textColor=colors.HexColor("#475569"),
        spaceAfter=10,
    )
    h2_style = ParagraphStyle(
        "CSH2",
        parent=styles["Heading2"],
        fontName="Helvetica-Bold",
        fontSize=12,
        leading=16,
        textColor=colors.HexColor("#0F172A"),
        spaceBefore=12,
        spaceAfter=6,
    )
    body_style = ParagraphStyle(
        "CSBody",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=9,
        leading=13,
        textColor=colors.HexColor("#1E293B"),
    )
    disclaimer_style = ParagraphStyle(
        "CSDisc",
        parent=styles["Normal"],
        fontName="Helvetica-Oblique",
        fontSize=8.5,
        leading=12,
        textColor=colors.HexColor("#334155"),
    )
    clean_banner_style = ParagraphStyle(
        "CSClean",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=11,
        leading=15,
        textColor=colors.HexColor("#065F46"),
    )

    story: list[Any] = []
    generated_ts = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d %H:%M UTC")

    story.append(Paragraph("ClaimSaathi — Pre-Submission Claim Summary", title_style))
    story.append(
        Paragraph(
            f"AI reads, code checks, you decide. &nbsp;|&nbsp; Generated: {generated_ts}",
            sub_style,
        )
    )

    disc_table = Table(
        [
            [
                Paragraph(
                    "Important: Pre-submission paperwork check only. ClaimSaathi never approves "
                    "claims, predicts payouts, or gives medical advice.",
                    disclaimer_style,
                )
            ]
        ],
        colWidths=[178 * mm],
    )
    disc_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#F1F5F9")),
                ("BOX", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
                ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    story.append(disc_table)
    story.append(Spacer(1, 8))

    meta_rows = [
        [
            Paragraph("<b>Patient / Insured:</b>", body_style),
            Paragraph(escape(metrics["patient_name"] or "Please check (not set)"), body_style),
            Paragraph("<b>Policy Number:</b>", body_style),
            Paragraph(escape(metrics["policy_number"] or "—"), body_style),
        ],
        [
            Paragraph("<b>Primary Hospital:</b>", body_style),
            Paragraph(escape(metrics["hospital_name"] or "—"), body_style),
            Paragraph("<b>Confirmed Files:</b>", body_style),
            Paragraph(
                f"{metrics['confirmed_count']} of {metrics['total_uploaded_count']}",
                body_style,
            ),
        ],
    ]
    meta_table = Table(meta_rows, colWidths=[34 * mm, 55 * mm, 34 * mm, 55 * mm])
    meta_table.setStyle(
        TableStyle(
            [
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#E2E8F0")),
                ("BACKGROUND", (0, 0), (-1, -1), colors.white),
                ("PADDING", (0, 0), (-1, -1), 6),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ]
        )
    )
    story.append(meta_table)

    story.append(Paragraph("1. Document Checklist", h2_style))
    chk_data: list[list[Any]] = [
        [
            Paragraph("<b>Document Category</b>", body_style),
            Paragraph("<b>Status</b>", body_style),
            Paragraph("<b>Confirmed Files</b>", body_style),
        ]
    ]
    for item in metrics["checklist"]:
        status_str = f"Confirmed ({item['count']})" if item["present"] else "Missing (0)"
        files_str = ", ".join(item["files"]) if item["files"] else "—"
        chk_data.append(
            [
                Paragraph(escape(item["label"]), body_style),
                Paragraph(escape(status_str), body_style),
                Paragraph(escape(files_str), body_style),
            ]
        )

    chk_table = Table(chk_data, colWidths=[50 * mm, 36 * mm, 92 * mm])
    chk_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#F8FAFC")),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
                ("PADDING", (0, 0), (-1, -1), 5),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ]
        )
    )
    story.append(chk_table)

    story.append(Paragraph("2. Confirmed Financial Totals", h2_style))
    totals_data = [
        [
            Paragraph("<b>Hospital Bills Total</b>", body_style),
            Paragraph(_inr(metrics["hospital_bills_total"]), body_style),
        ],
        [
            Paragraph("<b>Pharmacy Bills Total</b>", body_style),
            Paragraph(_inr(metrics["pharmacy_bills_total"]), body_style),
        ],
        [
            Paragraph("<b>Combined Billed Total</b>", body_style),
            Paragraph(f"<b>{_inr(metrics['combined_billed_total'])}</b>", body_style),
        ],
        [
            Paragraph("<b>Confirmed Paid Receipts Total</b>", body_style),
            Paragraph(_inr(metrics["confirmed_receipts_total"]), body_style),
        ],
    ]
    totals_table = Table(totals_data, colWidths=[90 * mm, 88 * mm])
    totals_table.setStyle(
        TableStyle(
            [
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
                ("BACKGROUND", (0, 2), (-1, 2), colors.HexColor("#F0FDFA")),
                ("PADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    story.append(totals_table)

    story.append(
        Paragraph(
            f"3. Open Issues ({metrics['total_issues_left']})",
            h2_style,
        )
    )

    if metrics["total_issues_left"] == 0:
        clean_box = Table(
            [[Paragraph("No issues found in our checks", clean_banner_style)]],
            colWidths=[178 * mm],
        )
        clean_box.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#ECFDF5")),
                    ("BOX", (0, 0), (-1, -1), 0.6, colors.HexColor("#A7F3D0")),
                    ("PADDING", (0, 0), (-1, -1), 8),
                ]
            )
        )
        story.append(clean_box)
    else:
        issue_rows: list[list[Any]] = [
            [
                Paragraph("<b>Issue &amp; Source</b>", body_style),
                Paragraph("<b>Reason &amp; Next Action</b>", body_style),
            ]
        ]
        for fl in metrics["code_flags"]:
            page_txt = f"Page {fl['page']}" if fl.get("page") is not None else "Case-level"
            left = (
                f"<b>[{escape(fl['severity'].upper())}] {escape(fl['title'])}</b><br/>"
                f"File: {escape(fl['source_file'])} ({page_txt})<br/>"
                f"Line: \"{escape(str(fl.get('extracted_line', ''))[:140])}\""
            )
            right = (
                f"<b>Reason:</b> {escape(fl['reason'])}<br/>"
                f"<b>Next action:</b> {escape(fl['next_action'])}"
            )
            issue_rows.append([Paragraph(left, body_style), Paragraph(right, body_style)])

        for pf in metrics["policy_flags"]:
            left = (
                f"<b>[POLICY CLAUSE] {escape(pf['title'])}</b><br/>"
                f"{escape(pf['clause_reference'])} ({escape(pf['policy_source_file'])} Page {pf['policy_page']})<br/>"
                f"Clause: \"{escape(str(pf.get('quoted_clause', ''))[:140])}\""
            )
            right = (
                f"<b>Comparison:</b> {escape(pf['reason'])}<br/>"
                f"<b>Next action:</b> {escape(pf['next_action'])}"
            )
            issue_rows.append([Paragraph(left, body_style), Paragraph(right, body_style)])

        issues_table = Table(issue_rows, colWidths=[80 * mm, 98 * mm], repeatRows=1)
        issues_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#FFF1F2")),
                    ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
                    ("PADDING", (0, 0), (-1, -1), 6),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ]
            )
        )
        story.append(issues_table)

    doc.build(story)
    return buf.getvalue()


def _image_to_a4_pdf_bytes(
    image_path: Path, attachment_index: int, doc_label: str, filename: str
) -> bytes:
    with Image.open(image_path) as raw_img:
        transposed = ImageOps.exif_transpose(raw_img)
        rgb_img = transposed.convert("RGB")
        img_buf = io.BytesIO()
        rgb_img.save(img_buf, format="JPEG", quality=92)
        img_w, img_h = rgb_img.size

    img_buf.seek(0)
    pdf_buf = io.BytesIO()
    page_w, page_h = A4
    c = canvas.Canvas(pdf_buf, pagesize=A4)

    c.setFillColor(colors.HexColor("#F8FAFC"))
    c.rect(0, page_h - 32, page_w, 32, fill=1, stroke=0)
    c.setFont("Helvetica-Bold", 8.5)
    c.setFillColor(colors.HexColor("#0F766E"))
    c.drawString(
        14 * mm,
        page_h - 20,
        f"Attachment #{attachment_index}: {doc_label}  |  {filename}",
    )

    avail_w = page_w - 24 * mm
    avail_h = page_h - 56
    scale = min(avail_w / max(img_w, 1), avail_h / max(img_h, 1), 1.0)
    draw_w = img_w * scale
    draw_h = img_h * scale
    x = (page_w - draw_w) / 2.0
    y = 14 + (avail_h - draw_h) / 2.0

    c.drawImage(ImageReader(img_buf), x, y, width=draw_w, height=draw_h)
    c.save()
    return pdf_buf.getvalue()


def _build_packet_cover_pdf(
    metrics: dict[str, Any],
    attachment_spans: list[tuple[int, str, str, int]],
    start_page_offset: int,
) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=16 * mm,
        rightMargin=16 * mm,
        topMargin=16 * mm,
        bottomMargin=16 * mm,
        title="Health Reimbursement Claim Submission Packet",
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "PktTitle",
        parent=styles["Heading1"],
        fontName="Helvetica-Bold",
        fontSize=16,
        leading=20,
        textColor=colors.HexColor("#0F766E"),
        spaceAfter=3,
    )
    sub_style = ParagraphStyle(
        "PktSub",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=9,
        leading=13,
        textColor=colors.HexColor("#475569"),
        spaceAfter=10,
    )
    h2_style = ParagraphStyle(
        "PktH2",
        parent=styles["Heading2"],
        fontName="Helvetica-Bold",
        fontSize=11,
        leading=15,
        textColor=colors.HexColor("#0F172A"),
        spaceBefore=11,
        spaceAfter=5,
    )
    body_style = ParagraphStyle(
        "PktBody",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=9,
        leading=13,
        textColor=colors.HexColor("#1E293B"),
    )
    note_style = ParagraphStyle(
        "PktNote",
        parent=styles["Normal"],
        fontName="Helvetica-Oblique",
        fontSize=8,
        leading=11.5,
        textColor=colors.HexColor("#475569"),
    )

    generated_ts = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    story: list[Any] = [
        Paragraph("REIMBURSEMENT CLAIM SUBMISSION PACKET", title_style),
        Paragraph(
            f"Cover Sheet &amp; Indexed Supporting Documents &nbsp;|&nbsp; Compiled: {generated_ts}",
            sub_style,
        ),
    ]

    if metrics["total_issues_left"] == 0:
        status_banner = Table(
            [
                [
                    Paragraph(
                        "<b>Pre-Check Status:</b> No issues found in our checks "
                        "(paperwork consistency check only — not an insurer approval).",
                        body_style,
                    )
                ]
            ],
            colWidths=[178 * mm],
        )
        status_banner.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#ECFDF5")),
                    ("BOX", (0, 0), (-1, -1), 0.5, colors.HexColor("#A7F3D0")),
                    ("PADDING", (0, 0), (-1, -1), 7),
                ]
            )
        )
    else:
        status_banner = Table(
            [
                [
                    Paragraph(
                        f"<b>Pre-Check Notice:</b> {metrics['total_issues_left']} open item(s) "
                        "remained when this packet was compiled. Please verify before portal submission.",
                        body_style,
                    )
                ]
            ],
            colWidths=[178 * mm],
        )
        status_banner.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#FFFBEB")),
                    ("BOX", (0, 0), (-1, -1), 0.5, colors.HexColor("#FDE68A")),
                    ("PADDING", (0, 0), (-1, -1), 7),
                ]
            )
        )
    story.append(status_banner)

    story.append(Paragraph("Section A — Insured &amp; Hospitalization Details", h2_style))
    meta_rows = [
        [
            Paragraph("<b>Patient / Insured Name</b>", body_style),
            Paragraph(escape(metrics["patient_name"] or "—"), body_style),
            Paragraph("<b>Policy Number</b>", body_style),
            Paragraph(escape(metrics["policy_number"] or "—"), body_style),
        ],
        [
            Paragraph("<b>Hospital Name</b>", body_style),
            Paragraph(escape(metrics["hospital_name"] or "—"), body_style),
            Paragraph("<b>Admission / Discharge</b>", body_style),
            Paragraph(
                escape(
                    f"{metrics['admission_date'] or '—'} to {metrics['discharge_date'] or '—'}"
                ),
                body_style,
            ),
        ],
    ]
    meta_table = Table(meta_rows, colWidths=[38 * mm, 51 * mm, 38 * mm, 51 * mm])
    meta_table.setStyle(
        TableStyle(
            [
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
                ("PADDING", (0, 0), (-1, -1), 5),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ]
        )
    )
    story.append(meta_table)

    story.append(Paragraph("Section B — Confirmed Bills &amp; Payment Summary", h2_style))
    fin_rows: list[list[Any]] = [
        [
            Paragraph("<b>Category</b>", body_style),
            Paragraph("<b>Bill / Receipt #</b>", body_style),
            Paragraph("<b>Date</b>", body_style),
            Paragraph("<b>Confirmed Amount</b>", body_style),
        ]
    ]
    for br in metrics["bill_rows"]:
        fin_rows.append(
            [
                Paragraph(escape(br["category"]), body_style),
                Paragraph(escape(br["identifier"]), body_style),
                Paragraph(escape(br["date"]), body_style),
                Paragraph(_inr(br["amount"]), body_style),
            ]
        )
    fin_rows.append(
        [
            Paragraph("<b>Combined Billed Total</b>", body_style),
            Paragraph("", body_style),
            Paragraph("", body_style),
            Paragraph(f"<b>{_inr(metrics['combined_billed_total'])}</b>", body_style),
        ]
    )
    fin_rows.append(
        [
            Paragraph("<b>Confirmed Paid Receipts Total</b>", body_style),
            Paragraph("", body_style),
            Paragraph("", body_style),
            Paragraph(f"<b>{_inr(metrics['confirmed_receipts_total'])}</b>", body_style),
        ]
    )
    fin_table = Table(fin_rows, colWidths=[46 * mm, 50 * mm, 36 * mm, 46 * mm], repeatRows=1)
    fin_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#F8FAFC")),
                ("BACKGROUND", (0, -2), (-1, -1), colors.HexColor("#F0FDFA")),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
                ("PADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    story.append(fin_table)

    story.append(Paragraph("Section C — Attached Documents Index (Merged in This PDF)", h2_style))
    idx_rows: list[list[Any]] = [
        [
            Paragraph("<b>#</b>", body_style),
            Paragraph("<b>Document Type</b>", body_style),
            Paragraph("<b>Source File</b>", body_style),
            Paragraph("<b>Packet Pages</b>", body_style),
        ]
    ]
    cursor_page = start_page_offset
    for att_idx, doc_label, fname, page_count in attachment_spans:
        end_page = cursor_page + page_count - 1
        page_str = (
            f"Page {cursor_page}"
            if page_count == 1
            else f"Pages {cursor_page}–{end_page}"
        )
        cursor_page = end_page + 1
        idx_rows.append(
            [
                Paragraph(str(att_idx), body_style),
                Paragraph(escape(doc_label), body_style),
                Paragraph(escape(fname), body_style),
                Paragraph(page_str, body_style),
            ]
        )

    idx_table = Table(idx_rows, colWidths=[12 * mm, 46 * mm, 84 * mm, 36 * mm], repeatRows=1)
    idx_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#F8FAFC")),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
                ("PADDING", (0, 0), (-1, -1), 5),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ]
        )
    )
    story.append(idx_table)
    story.append(Spacer(1, 8))
    story.append(
        Paragraph(
            "Note: Compiled from claimant-confirmed data and uploaded scans. Check your insurer or "
            "TPA portal for any mandatory signed Part-A / hospital-stamped Part-B forms.",
            note_style,
        )
    )

    doc.build(story)
    return buf.getvalue()


def generate_compiled_claim_packet_pdf(
    case_state: dict[str, Any],
    confirmed_files: list[tuple[dict[str, Any], Path]],
) -> bytes:
    metrics = compute_case_summary_metrics(case_state)
    ordered_pairs = sorted(
        confirmed_files,
        key=lambda pair: (
            PACKET_DOC_ORDER.get(pair[0].get("doc_type") or "other", 99),
            pair[0].get("created_at") or "",
        ),
    )

    prepared_pdfs: list[bytes] = []
    attachment_spans: list[tuple[int, str, str, int]] = []

    for idx, (doc_meta, file_path) in enumerate(ordered_pairs, start=1):
        fname = doc_meta["original_filename"]
        dtype = doc_meta.get("doc_type") or "other"
        label = DOC_TYPE_LABELS.get(dtype, "Document")
        mime = doc_meta.get("mime_type") or ""

        try:
            if mime == "application/pdf" or file_path.suffix.lower() == ".pdf":
                raw_pdf = file_path.read_bytes()
                reader = PdfReader(io.BytesIO(raw_pdf))
                page_count = len(reader.pages)
                if page_count == 0:
                    raise ValueError("PDF has 0 pages.")
                prepared_pdfs.append(raw_pdf)
            else:
                img_pdf = _image_to_a4_pdf_bytes(file_path, idx, label, fname)
                reader = PdfReader(io.BytesIO(img_pdf))
                page_count = len(reader.pages)
                prepared_pdfs.append(img_pdf)

            attachment_spans.append((idx, label, fname, page_count))
        except Exception as exc:
            raise RuntimeError(f"Failed to include '{fname}' in claim packet: {exc}") from exc

    draft_cover = _build_packet_cover_pdf(metrics, attachment_spans, start_page_offset=2)
    cover_pages = len(PdfReader(io.BytesIO(draft_cover)).pages)
    final_cover = (
        draft_cover
        if cover_pages == 1
        else _build_packet_cover_pdf(
            metrics, attachment_spans, start_page_offset=cover_pages + 1
        )
    )

    writer = PdfWriter()
    writer.append(io.BytesIO(final_cover))
    for pdf_chunk in prepared_pdfs:
        writer.append(io.BytesIO(pdf_chunk))

    out = io.BytesIO()
    writer.write(out)
    return out.getvalue()
