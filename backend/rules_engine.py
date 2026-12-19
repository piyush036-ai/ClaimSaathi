from __future__ import annotations

import datetime as dt
import difflib
import re
from typing import Any

from backend.gemini_service import EXPECTED_FIELDS_BY_DOC_TYPE
from backend.schemas import (
    ChecksSummary,
    DocType,
    ExtractedLineItem,
    ExtractedMedicine,
    RuleFlag,
    StoredExtraction,
)

HONORIFICS_RE = re.compile(
    r"\b(mr|mrs|ms|miss|shri|smt|dr|master|baby|kumari|late)\.?\b",
    re.IGNORECASE,
)

MED_FORM_WORDS = frozenset(
    {
        "tab",
        "tablet",
        "tablets",
        "cap",
        "capsule",
        "capsules",
        "inj",
        "injection",
        "syp",
        "syrup",
        "susp",
        "suspension",
        "sachet",
        "sachets",
        "drop",
        "drops",
        "oint",
        "ointment",
        "cream",
        "gel",
        "iv",
        "im",
        "sc",
        "oral",
        "solution",
        "powder",
    }
)

STRENGTH_TOKEN_RE = re.compile(r"\b(\d+(?:\.\d+)?)\s*(mg|mcg|g|gm|ml|iu|%)\b", re.IGNORECASE)


def _utc_now_iso() -> str:
    return dt.datetime.now(dt.timezone.utc).isoformat()


def _slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", text.lower()).strip("_")[:48]


def normalize_person_name(raw: str | None) -> str:
    if not raw:
        return ""
    cleaned = HONORIFICS_RE.sub(" ", raw.lower())
    cleaned = re.sub(r"[^a-z\s]", " ", cleaned)
    return " ".join(cleaned.split())


def normalize_identifier(raw: str | None) -> str:
    if not raw:
        return ""
    return re.sub(r"[^a-z0-9]", "", raw.lower())


def parse_iso_date(raw: str | None) -> dt.date | None:
    if not raw:
        return None
    val = raw.strip()
    for fmt in ("%Y-%m-%d", "%d-%m-%Y", "%d/%m/%Y", "%Y/%m/%d"):
        try:
            return dt.datetime.strptime(val, fmt).date()
        except ValueError:
            continue
    return None


def parse_medicine_signature(name: str, extra_dosage: str | None = None) -> tuple[str, set[str]]:
    combined = f"{name} {extra_dosage or ''}".lower()
    strengths: set[str] = set()
    for match in STRENGTH_TOKEN_RE.finditer(combined):
        num_str, unit = match.group(1), match.group(2).lower()
        if unit == "gm":
            unit = "g"
        try:
            num_val = float(num_str)
            norm_num = str(int(num_val)) if num_val.is_integer() else str(num_val)
        except ValueError:
            norm_num = num_str
        strengths.add(f"{norm_num}{unit}")

    core = STRENGTH_TOKEN_RE.sub(" ", name.lower())
    core = re.sub(r"\b(od|bd|tds|qid|sos|hs|x\s*\d+\s*days?)\b", " ", core)
    core = re.sub(r"[^a-z0-9\s]", " ", core)
    tokens = [
        tok
        for tok in core.split()
        if tok not in MED_FORM_WORDS and not tok.isdigit()
    ]
    return " ".join(tokens), strengths


class _ConfirmedDoc:
    def __init__(self, doc_id: str, doc_type: DocType, filename: str, ext: StoredExtraction) -> None:
        self.doc_id = doc_id
        self.doc_type = doc_type
        self.filename = filename
        self.ext = ext


def _extract_confirmed_docs(documents: list[dict[str, Any]]) -> tuple[list[_ConfirmedDoc], int]:
    confirmed: list[_ConfirmedDoc] = []
    unconfirmed_count = 0

    for d in documents:
        if d.get("status") == "confirmed" and d.get("confirmed_extraction"):
            doc_type: DocType = d.get("doc_type") or "other"
            ext = StoredExtraction.model_validate(d["confirmed_extraction"])
            confirmed.append(
                _ConfirmedDoc(
                    doc_id=str(d.get("id", "")),
                    doc_type=doc_type,
                    filename=str(d.get("original_filename") or ext.source_file),
                    ext=ext,
                )
            )
        else:
            unconfirmed_count += 1

    return confirmed, unconfirmed_count


def _check_missing_documents(docs: list[_ConfirmedDoc]) -> list[RuleFlag]:
    flags: list[RuleFlag] = []
    by_type: dict[str, list[_ConfirmedDoc]] = {}
    for d in docs:
        by_type.setdefault(d.doc_type, []).append(d)

    anchor_file = docs[0].filename if docs else "Claim Folder"

    required_core: list[tuple[DocType, str, str]] = [
        (
            "policy",
            "Missing Insurance Policy Document",
            "Upload your health insurance policy schedule/wordings PDF or photo so policy number, insured name, and clauses can be checked.",
        ),
        (
            "discharge_summary",
            "Missing Hospital Discharge Summary",
            "Upload the signed hospital discharge summary showing admission date, discharge date, diagnosis, and discharge advice.",
        ),
        (
            "hospital_bill",
            "Missing Final Hospital Bill",
            "Upload the itemized final hospital inpatient invoice showing bill number, room/service charges, and total amount.",
        ),
    ]

    for req_type, title, next_action in required_core:
        if not by_type.get(req_type):
            flags.append(
                RuleFlag(
                    id=f"missing_doc_{req_type}",
                    check_type="missing_required_document",
                    severity="action_required",
                    title=title,
                    source_file=anchor_file,
                    page=None,
                    extracted_line=f"No confirmed '{req_type}' document found among {len(docs)} confirmed file(s).",
                    reason=f"Reimbursement claims require a {title.replace('Missing ', '').lower()}, which is not present in your confirmed files.",
                    next_action=next_action,
                    missing_doc_type=req_type,
                )
            )

    receipts = by_type.get("receipt", [])
    for hbill in by_type.get("hospital_bill", []):
        bill_no_norm = normalize_identifier(hbill.ext.bill_number.value)
        bill_total = hbill.ext.total_amount.value
        paid_on_bill = hbill.ext.paid_amount.value

        matched_receipt = False
        for rcpt in receipts:
            linked_norm = normalize_identifier(rcpt.ext.linked_bill_number.value)
            rcpt_bill_norm = normalize_identifier(rcpt.ext.bill_number.value)
            rcpt_amt = (
                rcpt.ext.paid_amount.value
                if rcpt.ext.paid_amount.value is not None
                else rcpt.ext.total_amount.value
            )
            if bill_no_norm and bill_no_norm in (linked_norm, rcpt_bill_norm):
                matched_receipt = True
                break
            if (
                bill_total is not None
                and rcpt_amt is not None
                and abs(bill_total - rcpt_amt) <= 1.0
                and not linked_norm
            ):
                matched_receipt = True
                break

        if not matched_receipt and not (
            paid_on_bill is not None
            and bill_total is not None
            and abs(paid_on_bill - bill_total) <= 1.0
            and hbill.ext.receipt_number.value
        ):
            bill_label = hbill.ext.bill_number.value or hbill.filename
            amt_str = f" (₹ {bill_total:,.2f})" if bill_total is not None else ""
            flags.append(
                RuleFlag(
                    id=f"missing_hosp_receipt_{_slug(bill_label)}",
                    check_type="missing_required_document",
                    severity="action_required",
                    title=f"Missing Payment Receipt for Hospital Bill {bill_label}",
                    source_file=hbill.filename,
                    page=hbill.ext.total_amount.page or hbill.ext.bill_number.page or 1,
                    extracted_line=(
                        hbill.ext.total_amount.raw_line
                        or hbill.ext.bill_number.raw_line
                        or f"Hospital Bill {bill_label}{amt_str}"
                    ),
                    reason=f"Hospital bill {bill_label}{amt_str} has no matching official payment receipt confirming settlement.",
                    next_action="Upload the hospital payment receipt or paid voucher referencing this bill, or request a stamped receipt from the billing counter.",
                    missing_doc_type="receipt",
                )
            )

    return flags


def _check_pharmacy_bills_have_receipts(docs: list[_ConfirmedDoc]) -> list[RuleFlag]:
    flags: list[RuleFlag] = []
    pharmacy_bills = [d for d in docs if d.doc_type == "pharmacy_bill"]
    receipts = [d for d in docs if d.doc_type == "receipt"]

    for pbill in pharmacy_bills:
        bill_no = pbill.ext.bill_number.value
        bill_no_norm = normalize_identifier(bill_no)
        bill_total = pbill.ext.total_amount.value

        matched = False
        for rcpt in receipts:
            linked_norm = normalize_identifier(rcpt.ext.linked_bill_number.value)
            rcpt_bill_norm = normalize_identifier(rcpt.ext.bill_number.value)
            rcpt_amt = (
                rcpt.ext.paid_amount.value
                if rcpt.ext.paid_amount.value is not None
                else rcpt.ext.total_amount.value
            )

            if bill_no_norm and bill_no_norm in (linked_norm, rcpt_bill_norm):
                if bill_total is None or rcpt_amt is None or abs(bill_total - rcpt_amt) <= 1.0:
                    matched = True
                    break
            elif (
                not linked_norm
                and bill_total is not None
                and rcpt_amt is not None
                and abs(bill_total - rcpt_amt) <= 1.0
            ):
                matched = True
                break

        if not matched:
            label = bill_no or pbill.filename
            amt_str = f" for ₹ {bill_total:,.2f}" if bill_total is not None else ""
            flags.append(
                RuleFlag(
                    id=f"pharm_no_receipt_{_slug(label)}",
                    check_type="pharmacy_bill_no_receipt",
                    severity="action_required",
                    title=f"Pharmacy Bill {label} Has No Payment Receipt",
                    source_file=pbill.filename,
                    page=pbill.ext.total_amount.page or pbill.ext.bill_number.page or 1,
                    extracted_line=(
                        pbill.ext.total_amount.raw_line
                        or pbill.ext.bill_number.raw_line
                        or f"Pharmacy Bill {label}{amt_str}"
                    ),
                    reason=f"Pharmacy invoice {label}{amt_str} does not have a matching payment receipt confirming payment.",
                    next_action="Upload the payment receipt or UPI/card slip for this pharmacy bill, or request a stamped paid receipt from the pharmacy.",
                    missing_doc_type="receipt",
                )
            )

    return flags


def _check_name_and_date_mismatches(docs: list[_ConfirmedDoc]) -> list[RuleFlag]:
    flags: list[RuleFlag] = []

    priority_order = {
        "discharge_summary": 0,
        "policy": 1,
        "prescription": 2,
        "hospital_bill": 3,
        "pharmacy_bill": 4,
        "receipt": 5,
        "other": 6,
    }
    named_docs = [
        d for d in docs if d.ext.patient_name.value and normalize_person_name(d.ext.patient_name.value)
    ]
    named_docs.sort(key=lambda d: priority_order.get(d.doc_type, 99))

    if len(named_docs) >= 2:
        ref = named_docs[0]
        ref_raw = ref.ext.patient_name.value or ""
        ref_norm = normalize_person_name(ref_raw)

        for other in named_docs[1:]:
            other_raw = other.ext.patient_name.value or ""
            other_norm = normalize_person_name(other_raw)
            if other_norm == ref_norm:
                continue

            ratio = difflib.SequenceMatcher(None, ref_norm, other_norm).ratio()
            is_near = ratio >= 0.82
            flags.append(
                RuleFlag(
                    id=f"name_mismatch_{_slug(other.filename)}",
                    check_type="name_mismatch",
                    severity="please_check" if is_near else "action_required",
                    title=(
                        f"Patient Name Spelling Variation on {other.filename}"
                        if is_near
                        else f"Patient Name Mismatch on {other.filename}"
                    ),
                    source_file=other.filename,
                    page=other.ext.patient_name.page or 1,
                    extracted_line=other.ext.patient_name.raw_line or f"Patient Name: {other_raw}",
                    comparison_source_file=ref.filename,
                    comparison_page=ref.ext.patient_name.page or 1,
                    comparison_line=ref.ext.patient_name.raw_line or f"Patient Name: {ref_raw}",
                    reason=(
                        f"'{other_raw}' on {other.filename} does not match '{ref_raw}' on {ref.filename}."
                    ),
                    next_action="Ask the hospital or pharmacy to issue a corrected document or name endorsement matching the insured patient's exact name.",
                )
            )

    for d in docs:
        adm = parse_iso_date(d.ext.admission_date.value)
        dis = parse_iso_date(d.ext.discharge_date.value)
        if adm and dis and adm > dis:
            flags.append(
                RuleFlag(
                    id=f"date_order_{_slug(d.filename)}",
                    check_type="date_mismatch",
                    severity="action_required",
                    title=f"Admission Date Is After Discharge Date on {d.filename}",
                    source_file=d.filename,
                    page=d.ext.discharge_date.page or d.ext.admission_date.page or 1,
                    extracted_line=(
                        f"{d.ext.admission_date.raw_line or adm.isoformat()} | "
                        f"{d.ext.discharge_date.raw_line or dis.isoformat()}"
                    ),
                    reason=f"Admission date ({adm.isoformat()}) is later than discharge date ({dis.isoformat()}) on the same document.",
                    next_action="Verify whether a date was misread or ask the hospital to correct the admission and discharge dates.",
                )
            )

    adm_docs = [d for d in docs if d.ext.admission_date.value]
    adm_docs.sort(key=lambda d: priority_order.get(d.doc_type, 99))
    if len(adm_docs) >= 2:
        ref_adm_doc = adm_docs[0]
        ref_adm_val = ref_adm_doc.ext.admission_date.value or ""
        ref_adm_dt = parse_iso_date(ref_adm_val)

        for other in adm_docs[1:]:
            other_val = other.ext.admission_date.value or ""
            other_dt = parse_iso_date(other_val)
            mismatch = (
                (ref_adm_dt != other_dt)
                if (ref_adm_dt and other_dt)
                else (ref_adm_val.strip() != other_val.strip())
            )
            if mismatch:
                flags.append(
                    RuleFlag(
                        id=f"adm_date_mismatch_{_slug(other.filename)}",
                        check_type="date_mismatch",
                        severity="action_required",
                        title=f"Admission Date Mismatch on {other.filename}",
                        source_file=other.filename,
                        page=other.ext.admission_date.page or 1,
                        extracted_line=other.ext.admission_date.raw_line or f"Admission Date: {other_val}",
                        comparison_source_file=ref_adm_doc.filename,
                        comparison_page=ref_adm_doc.ext.admission_date.page or 1,
                        comparison_line=(
                            ref_adm_doc.ext.admission_date.raw_line
                            or f"Admission Date: {ref_adm_val}"
                        ),
                        reason=(
                            f"Admission date '{other_val}' on {other.filename} differs from "
                            f"'{ref_adm_val}' on {ref_adm_doc.filename}."
                        ),
                        next_action="Ask the hospital billing or medical records desk to align the admission date across the bill and discharge summary.",
                    )
                )

    dis_docs = [d for d in docs if d.ext.discharge_date.value]
    dis_docs.sort(key=lambda d: priority_order.get(d.doc_type, 99))
    if len(dis_docs) >= 2:
        ref_dis_doc = dis_docs[0]
        ref_dis_val = ref_dis_doc.ext.discharge_date.value or ""
        ref_dis_dt = parse_iso_date(ref_dis_val)

        for other in dis_docs[1:]:
            other_val = other.ext.discharge_date.value or ""
            other_dt = parse_iso_date(other_val)
            mismatch = (
                (ref_dis_dt != other_dt)
                if (ref_dis_dt and other_dt)
                else (ref_dis_val.strip() != other_val.strip())
            )
            if mismatch:
                flags.append(
                    RuleFlag(
                        id=f"dis_date_mismatch_{_slug(other.filename)}",
                        check_type="date_mismatch",
                        severity="action_required",
                        title=f"Discharge Date Mismatch on {other.filename}",
                        source_file=other.filename,
                        page=other.ext.discharge_date.page or 1,
                        extracted_line=other.ext.discharge_date.raw_line or f"Discharge Date: {other_val}",
                        comparison_source_file=ref_dis_doc.filename,
                        comparison_page=ref_dis_doc.ext.discharge_date.page or 1,
                        comparison_line=(
                            ref_dis_doc.ext.discharge_date.raw_line
                            or f"Discharge Date: {ref_dis_val}"
                        ),
                        reason=(
                            f"Discharge date '{other_val}' on {other.filename} differs from "
                            f"'{ref_dis_val}' on {ref_dis_doc.filename}."
                        ),
                        next_action="Request a corrected hospital bill or discharge summary so discharge dates match.",
                    )
                )

    return flags


def _collect_prescribed_medicines(
    docs: list[_ConfirmedDoc],
) -> list[tuple[_ConfirmedDoc, ExtractedMedicine, str, set[str]]]:
    prescribed: list[tuple[_ConfirmedDoc, ExtractedMedicine, str, set[str]]] = []
    for d in docs:
        if d.doc_type in ("prescription", "discharge_summary"):
            for med in d.ext.medicines:
                if med.name and med.role in ("prescribed", "administered"):
                    core, strengths = parse_medicine_signature(med.name, med.strength_or_dosage)
                    if core:
                        prescribed.append((d, med, core, strengths))
    return prescribed


def _collect_billed_medicines(
    docs: list[_ConfirmedDoc],
) -> list[tuple[_ConfirmedDoc, str, str | None, float | None, int, str]]:
    billed: list[tuple[_ConfirmedDoc, str, str | None, float | None, int, str]] = []

    for d in docs:
        if d.doc_type not in ("pharmacy_bill", "hospital_bill"):
            continue

        seen_cores_on_doc: set[str] = set()
        for med in d.ext.medicines:
            if med.name and (d.doc_type == "pharmacy_bill" or med.role == "billed"):
                core, _ = parse_medicine_signature(med.name, med.strength_or_dosage)
                dedup_key = f"{core}|{med.page}|{med.raw_line.strip().lower()}"
                if dedup_key not in seen_cores_on_doc:
                    seen_cores_on_doc.add(dedup_key)
                    if core:
                        seen_cores_on_doc.add(core)
                    billed.append(
                        (d, med.name, med.strength_or_dosage, med.amount, med.page, med.raw_line)
                    )

        for item in d.ext.items:
            if item.description and (
                d.doc_type == "pharmacy_bill" or item.category == "medicine"
            ):
                core, _ = parse_medicine_signature(item.description, None)
                if core and core not in seen_cores_on_doc:
                    if d.doc_type == "hospital_bill" and "nursing" in core:
                        continue
                    seen_cores_on_doc.add(core)
                    billed.append(
                        (d, item.description, None, item.amount, item.page, item.raw_line)
                    )

    return billed


def _check_medicines_against_prescriptions(docs: list[_ConfirmedDoc]) -> list[RuleFlag]:
    flags: list[RuleFlag] = []
    billed_meds = _collect_billed_medicines(docs)
    if not billed_meds:
        return flags

    prescribed_meds = _collect_prescribed_medicines(docs)
    has_any_rx_doc = any(d.doc_type in ("prescription", "discharge_summary") for d in docs)

    if not has_any_rx_doc:
        first_doc, first_name, _, _, first_page, first_line = billed_meds[0]
        flags.append(
            RuleFlag(
                id="missing_prescription_for_billed_meds",
                check_type="missing_required_document",
                severity="action_required",
                title="Medicines Billed Without Any Uploaded Prescription",
                source_file=first_doc.filename,
                page=first_page,
                extracted_line=first_line,
                reason=(
                    f"{len(billed_meds)} billed medicine(s) (including '{first_name}') were found, "
                    "but no doctor's prescription or discharge medication list is confirmed."
                ),
                next_action="Upload the doctor's prescription slip(s) covering all billed medicines.",
                missing_doc_type="prescription",
            )
        )
        return flags

    for b_doc, b_name, b_dosage, b_amt, b_page, b_line in billed_meds:
        b_core, b_strengths = parse_medicine_signature(b_name, b_dosage)
        if not b_core:
            continue

        exact_matched = False
        best_ratio = 0.0
        best_rx: tuple[_ConfirmedDoc, ExtractedMedicine, str, set[str]] | None = None

        for rx_entry in prescribed_meds:
            _, _, p_core, p_strengths = rx_entry
            if b_core == p_core:
                if not b_strengths or not p_strengths or (b_strengths == p_strengths):
                    exact_matched = True
                    break
                best_ratio = 0.96
                best_rx = rx_entry
                continue

            ratio = difflib.SequenceMatcher(None, b_core, p_core).ratio()
            if ratio > best_ratio:
                best_ratio = ratio
                best_rx = rx_entry

        if exact_matched:
            continue

        amt_note = f" (₹ {b_amt:,.2f})" if b_amt is not None else ""

        if best_rx is not None and best_ratio >= 0.72:
            rx_doc, rx_med, p_core, p_strengths = best_rx
            strength_diff = (
                b_core == p_core and bool(b_strengths) and bool(p_strengths) and b_strengths != p_strengths
            )
            reason_detail = (
                f"Billed medicine '{b_name}'{amt_note} has the same base name as prescribed "
                f"'{rx_med.name}' ({rx_med.strength_or_dosage or 'strength not specified'}), "
                f"but strengths differ ({', '.join(sorted(b_strengths))} vs {', '.join(sorted(p_strengths))})."
                if strength_diff
                else f"Billed medicine '{b_name}'{amt_note} is a near spelling/brand match to prescribed "
                f"'{rx_med.name}' on {rx_doc.filename} — near matches are never auto-confirmed."
            )
            flags.append(
                RuleFlag(
                    id=f"fuzzy_med_{_slug(b_doc.filename)}_{_slug(b_name)}",
                    check_type="fuzzy_medicine_match",
                    severity="please_check",
                    title=f"Please Check Near-Match Medicine: {b_name}",
                    source_file=b_doc.filename,
                    page=b_page,
                    extracted_line=b_line,
                    comparison_source_file=rx_doc.filename,
                    comparison_page=rx_med.page,
                    comparison_line=rx_med.raw_line,
                    reason=reason_detail,
                    next_action="Verify whether this billed medicine is the exact item prescribed by the doctor, or upload a clarifying prescription note.",
                )
            )
        else:
            flags.append(
                RuleFlag(
                    id=f"unprescribed_med_{_slug(b_doc.filename)}_{_slug(b_name)}",
                    check_type="unprescribed_medicine",
                    severity="action_required",
                    title=f"Billed Medicine Has No Matching Prescription: {b_name}",
                    source_file=b_doc.filename,
                    page=b_page,
                    extracted_line=b_line,
                    reason=f"'{b_name}'{amt_note} is billed on {b_doc.filename}, but no matching prescription entry was found.",
                    next_action="Upload the doctor's prescription ordering this medicine, or ask the hospital or doctor for a prescription endorsement.",
                    missing_doc_type="prescription",
                )
            )

    return flags


def _check_double_billing(docs: list[_ConfirmedDoc]) -> list[RuleFlag]:
    flags: list[RuleFlag] = []
    bills = [d for d in docs if d.doc_type in ("hospital_bill", "pharmacy_bill")]

    seen_bills: dict[str, _ConfirmedDoc] = {}
    for b in bills:
        bno = normalize_identifier(b.ext.bill_number.value)
        if bno:
            if bno in seen_bills:
                first = seen_bills[bno]
                flags.append(
                    RuleFlag(
                        id=f"dup_bill_doc_{_slug(b.filename)}",
                        check_type="possible_double_billing",
                        severity="action_required",
                        title=f"Duplicate Bill Number ({b.ext.bill_number.value}) Uploaded Twice",
                        source_file=b.filename,
                        page=b.ext.bill_number.page or 1,
                        extracted_line=b.ext.bill_number.raw_line or f"Bill Number: {b.ext.bill_number.value}",
                        comparison_source_file=first.filename,
                        comparison_page=first.ext.bill_number.page or 1,
                        comparison_line=(
                            first.ext.bill_number.raw_line
                            or f"Bill Number: {first.ext.bill_number.value}"
                        ),
                        reason=f"Both {first.filename} and {b.filename} carry the same bill number '{b.ext.bill_number.value}'.",
                        next_action="Remove the duplicate bill file if uploaded twice by mistake.",
                    )
                )
            else:
                seen_bills[bno] = b

    for b in bills:
        seen_lines: dict[tuple[str, float, str], ExtractedLineItem] = {}
        flagged_keys: set[tuple[str, float, str]] = set()

        for item in b.ext.items:
            if not item.description or item.amount is None:
                continue
            norm_desc = " ".join(re.sub(r"[^a-z0-9\s]", " ", item.description.lower()).split())
            if not norm_desc:
                continue
            key = (norm_desc, round(item.amount, 2), (item.item_date or "").strip())
            if key in seen_lines and key not in flagged_keys:
                first_item = seen_lines[key]
                flagged_keys.add(key)
                flags.append(
                    RuleFlag(
                        id=f"double_item_{_slug(b.filename)}_{_slug(norm_desc)}",
                        check_type="possible_double_billing",
                        severity="action_required",
                        title=f"Possible Double Billing: {item.description}",
                        source_file=b.filename,
                        page=item.page,
                        extracted_line=item.raw_line,
                        comparison_source_file=b.filename,
                        comparison_page=first_item.page,
                        comparison_line=first_item.raw_line,
                        reason=(
                            f"'{item.description}' for ₹ {item.amount:,.2f} appears multiple times "
                            f"on {b.filename}."
                        ),
                        next_action="Check with the hospital or pharmacy billing desk whether this charge was billed twice in error, or obtain clinical notes if performed twice.",
                    )
                )
            else:
                seen_lines[key] = item

    return flags


def _check_bill_item_sums(docs: list[_ConfirmedDoc]) -> list[RuleFlag]:
    flags: list[RuleFlag] = []
    bills = [d for d in docs if d.doc_type in ("hospital_bill", "pharmacy_bill")]

    for b in bills:
        total = b.ext.total_amount.value
        priced_items = [it for it in b.ext.items if it.amount is not None]
        if total is None or not priced_items:
            continue

        items_sum = round(sum(it.amount or 0.0 for it in priced_items), 2)
        discount = b.ext.discount_amount.value or 0.0
        tax = b.ext.tax_amount.value or 0.0
        subtotal = b.ext.subtotal_amount.value

        candidate_totals = {
            round(items_sum, 2),
            round(items_sum - discount + tax, 2),
            round(items_sum - discount, 2),
            round(items_sum + tax, 2),
        }
        if subtotal is not None and abs(items_sum - subtotal) <= 1.0:
            candidate_totals.add(round(subtotal - discount + tax, 2))

        if any(abs(cand - total) <= 1.0 for cand in candidate_totals):
            continue

        diff = round(total - items_sum, 2)
        bill_label = b.ext.bill_number.value or b.filename
        flags.append(
            RuleFlag(
                id=f"sum_mismatch_{_slug(b.filename)}",
                check_type="item_sum_mismatch",
                severity="action_required",
                title=f"Itemized Charges Do Not Match Bill Total on {bill_label}",
                source_file=b.filename,
                page=b.ext.total_amount.page or 1,
                extracted_line=(
                    b.ext.total_amount.raw_line
                    or f"Printed Total: ₹ {total:,.2f} vs Sum of {len(priced_items)} items: ₹ {items_sum:,.2f}"
                ),
                reason=(
                    f"The {len(priced_items)} billed line item(s) sum to ₹ {items_sum:,.2f} "
                    f"(discount ₹ {discount:,.2f}, tax ₹ {tax:,.2f}), which differs from the printed "
                    f"total of ₹ {total:,.2f} by ₹ {abs(diff):,.2f}."
                ),
                next_action="Verify whether a page or item of the bill is missing or unreadable, or ask the billing desk for a corrected itemized invoice.",
            )
        )

    return flags


def _check_remaining_unreadable_fields(docs: list[_ConfirmedDoc]) -> list[RuleFlag]:
    flags: list[RuleFlag] = []
    for d in docs:
        expected = EXPECTED_FIELDS_BY_DOC_TYPE.get(d.doc_type, ())
        for field_name in expected:
            field_obj = getattr(d.ext, field_name)
            if field_obj.status == "unreadable" or field_obj.value is None:
                pretty = field_name.replace("_", " ").title()
                flags.append(
                    RuleFlag(
                        id=f"unreadable_{_slug(d.filename)}_{field_name}",
                        check_type="unreadable_field_remaining",
                        severity="please_check",
                        title=f"Please Check Missing/Unreadable {pretty} on {d.filename}",
                        source_file=d.filename,
                        page=field_obj.page or 1,
                        extracted_line=field_obj.raw_line or f"{pretty}: null",
                        reason=f"'{pretty}' is still null or unreadable on confirmed document {d.filename}.",
                        next_action="Open Confirmation for this document and enter the exact value if legible on your paper copy, or upload a clearer scan.",
                    )
                )
    return flags


def run_deterministic_checks(documents: list[dict[str, Any]]) -> ChecksSummary:
    confirmed_docs, unconfirmed_count = _extract_confirmed_docs(documents)

    if not confirmed_docs:
        return ChecksSummary(
            ran_at=_utc_now_iso(),
            confirmed_document_count=0,
            unconfirmed_document_count=unconfirmed_count,
            issues_left=0,
            action_required_count=0,
            please_check_count=0,
            status_message="No confirmed documents yet. Please confirm extracted values before running checks.",
            flags=[],
        )

    all_flags: list[RuleFlag] = []
    all_flags.extend(_check_missing_documents(confirmed_docs))
    all_flags.extend(_check_name_and_date_mismatches(confirmed_docs))
    all_flags.extend(_check_medicines_against_prescriptions(confirmed_docs))
    all_flags.extend(_check_pharmacy_bills_have_receipts(confirmed_docs))
    all_flags.extend(_check_double_billing(confirmed_docs))
    all_flags.extend(_check_bill_item_sums(confirmed_docs))
    all_flags.extend(_check_remaining_unreadable_fields(confirmed_docs))

    action_count = sum(1 for f in all_flags if f.severity == "action_required")
    please_check_count = sum(1 for f in all_flags if f.severity == "please_check")
    issues_left = len(all_flags)

    status_message = (
        "No issues found in our checks"
        if issues_left == 0
        else f"{issues_left} issue(s) flagged across {len(confirmed_docs)} confirmed document(s)."
    )

    return ChecksSummary(
        ran_at=_utc_now_iso(),
        confirmed_document_count=len(confirmed_docs),
        unconfirmed_document_count=unconfirmed_count,
        issues_left=issues_left,
        action_required_count=action_count,
        please_check_count=please_check_count,
        status_message=status_message,
        flags=all_flags,
        last_rechecked_domains=None,
    )


AFFECTED_CHECK_TYPES_BY_DOC_TYPE: dict[str, tuple[set[str], list[str]]] = {
    "receipt": (
        {
            "missing_required_document",
            "pharmacy_bill_no_receipt",
            "name_mismatch",
            "unreadable_field_remaining",
        },
        ["Payment Receipt Matching", "Missing Required Documents", "Name Consistency"],
    ),
    "prescription": (
        {
            "missing_required_document",
            "unprescribed_medicine",
            "fuzzy_medicine_match",
            "name_mismatch",
            "unreadable_field_remaining",
        },
        ["Medicine & Prescription Matching", "Missing Required Documents", "Name Consistency"],
    ),
    "policy": (
        {
            "missing_required_document",
            "name_mismatch",
            "unreadable_field_remaining",
        },
        ["Policy Document Presence", "Insured Name Consistency", "Policy Clause Analysis"],
    ),
    "discharge_summary": (
        {
            "missing_required_document",
            "name_mismatch",
            "date_mismatch",
            "unprescribed_medicine",
            "fuzzy_medicine_match",
            "unreadable_field_remaining",
        },
        ["Discharge Dates & Name", "Discharge Medications", "Missing Required Documents"],
    ),
}


def run_targeted_recheck(
    documents: list[dict[str, Any]],
    changed_doc_type: DocType,
    previous_summary: ChecksSummary | None,
) -> tuple[ChecksSummary, list[str]]:
    if previous_summary is None or changed_doc_type in ("hospital_bill", "pharmacy_bill", "other"):
        full = run_deterministic_checks(documents)
        labels = ["All Billing, Receipt, Medicine & Consistency Checks"]
        full.last_rechecked_domains = labels
        return full, labels

    confirmed_docs, unconfirmed_count = _extract_confirmed_docs(documents)
    affected_types, domain_labels = AFFECTED_CHECK_TYPES_BY_DOC_TYPE[changed_doc_type]

    recomputed_flags: list[RuleFlag] = []
    if "missing_required_document" in affected_types:
        recomputed_flags.extend(_check_missing_documents(confirmed_docs))
    if "name_mismatch" in affected_types or "date_mismatch" in affected_types:
        nd_flags = _check_name_and_date_mismatches(confirmed_docs)
        recomputed_flags.extend([f for f in nd_flags if f.check_type in affected_types])
    if "unprescribed_medicine" in affected_types or "fuzzy_medicine_match" in affected_types:
        recomputed_flags.extend(_check_medicines_against_prescriptions(confirmed_docs))
    if "pharmacy_bill_no_receipt" in affected_types:
        recomputed_flags.extend(_check_pharmacy_bills_have_receipts(confirmed_docs))
    if "unreadable_field_remaining" in affected_types:
        recomputed_flags.extend(_check_remaining_unreadable_fields(confirmed_docs))

    preserved_flags = [
        f for f in previous_summary.flags if f.check_type not in affected_types
    ]
    merged_flags = recomputed_flags + preserved_flags

    action_count = sum(1 for f in merged_flags if f.severity == "action_required")
    please_check_count = sum(1 for f in merged_flags if f.severity == "please_check")
    issues_left = len(merged_flags)
    status_message = (
        "No issues found in our checks"
        if issues_left == 0
        else f"{issues_left} issue(s) flagged across {len(confirmed_docs)} confirmed document(s)."
    )

    updated = ChecksSummary(
        ran_at=_utc_now_iso(),
        confirmed_document_count=len(confirmed_docs),
        unconfirmed_document_count=unconfirmed_count,
        issues_left=issues_left,
        action_required_count=action_count,
        please_check_count=please_check_count,
        status_message=status_message,
        flags=merged_flags,
        last_rechecked_domains=domain_labels,
    )
    return updated, domain_labels


def build_confirmed_policy_context(documents: list[dict[str, Any]]) -> dict[str, Any]:
    confirmed_docs, _ = _extract_confirmed_docs(documents)
    context_docs: list[dict[str, Any]] = []

    for d in confirmed_docs:
        if d.doc_type == "policy":
            continue
        context_docs.append(
            {
                "source_file": d.filename,
                "doc_type": d.doc_type,
                "patient_name": d.ext.patient_name.value,
                "admission_date": d.ext.admission_date.value,
                "discharge_date": d.ext.discharge_date.value,
                "document_date": d.ext.document_date.value,
                "bill_number": d.ext.bill_number.value,
                "total_amount": d.ext.total_amount.value,
                "items": [
                    {
                        "description": it.description,
                        "category": it.category,
                        "quantity": it.quantity,
                        "unit_price": it.unit_price,
                        "amount": it.amount,
                        "page": it.page,
                        "raw_line": it.raw_line,
                    }
                    for it in d.ext.items
                ],
                "medicines": [
                    {
                        "name": m.name,
                        "strength_or_dosage": m.strength_or_dosage,
                        "quantity": m.quantity,
                        "amount": m.amount,
                        "role": m.role,
                        "page": m.page,
                        "raw_line": m.raw_line,
                    }
                    for m in d.ext.medicines
                ],
            }
        )

    return {"confirmed_claim_documents": context_docs}
