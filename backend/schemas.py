from __future__ import annotations

from typing import Literal, Optional
from pydantic import BaseModel, Field

DocType = Literal[
    "policy",
    "hospital_bill",
    "pharmacy_bill",
    "discharge_summary",
    "prescription",
    "receipt",
    "other",
]

DOC_TYPE_LABELS: dict[str, str] = {
    "policy": "Insurance Policy",
    "hospital_bill": "Hospital Bill",
    "pharmacy_bill": "Pharmacy Bill",
    "discharge_summary": "Discharge Summary",
    "prescription": "Prescription",
    "receipt": "Payment Receipt",
    "other": "Other Document",
}

FieldStatus = Literal["read", "unreadable", "not_present"]

DocumentStageStatus = Literal[
    "uploaded",
    "classifying",
    "classified",
    "extracting",
    "extracted",
    "confirmed",
    "error",
]


class DocumentClassificationResult(BaseModel):
    doc_type: DocType = Field(
        description=(
            "Document category: 'policy', 'hospital_bill', 'pharmacy_bill', "
            "'discharge_summary', 'prescription', 'receipt', or 'other'."
        )
    )
    confidence: Literal["high", "medium", "low"] = Field(
        description="Confidence in the detected document category."
    )
    summary_label: str = Field(
        description="Short factual 3-8 word label describing the document."
    )


class TraceableStringField(BaseModel):
    value: Optional[str] = Field(
        default=None,
        description=(
            "Exact extracted value, or null if unreadable or not present. "
            "Normalize unambiguous dates to YYYY-MM-DD; if ambiguous or illegible, return null."
        ),
    )
    status: FieldStatus = Field(
        description=(
            "'read' if clearly legible; 'unreadable' if visible on page but blurry, smudged, "
            "cut off, or ambiguous (value must be null); 'not_present' if absent from document."
        )
    )
    page: Optional[int] = Field(
        default=None,
        description="1-based page number where this field appears.",
    )
    raw_line: Optional[str] = Field(
        default=None,
        description="Verbatim text line read from the document for this field, or null if absent.",
    )


class TraceableNumberField(BaseModel):
    value: Optional[float] = Field(
        default=None,
        description="Numeric value without currency symbols or commas, or null if unreadable or absent.",
    )
    status: FieldStatus = Field(
        description=(
            "'read' if clearly legible; 'unreadable' if visible on page but blurry, smudged, "
            "cut off, or ambiguous (value must be null); 'not_present' if absent from document."
        )
    )
    page: Optional[int] = Field(
        default=None,
        description="1-based page number where this amount appears.",
    )
    raw_line: Optional[str] = Field(
        default=None,
        description="Verbatim text line read from the document for this amount, or null if absent.",
    )


class ExtractedLineItem(BaseModel):
    description: Optional[str] = Field(
        default=None,
        description="Item, service, room, test, or medicine description, or null if unreadable.",
    )
    category: Literal[
        "room_rent",
        "consultation",
        "procedure",
        "diagnostics",
        "medicine",
        "consumable",
        "other",
    ] = Field(default="other")
    quantity: Optional[float] = Field(
        default=None,
        description="Numeric quantity if shown on the line, otherwise null.",
    )
    unit_price: Optional[float] = Field(
        default=None,
        description="Numeric unit rate if shown on the line, otherwise null.",
    )
    amount: Optional[float] = Field(
        default=None,
        description="Numeric line total amount, or null if unreadable.",
    )
    item_date: Optional[str] = Field(
        default=None,
        description="Service date in YYYY-MM-DD if shown on the line, otherwise null.",
    )
    unreadable: bool = Field(
        default=False,
        description="True if any part of this line item was blurry, smudged, cut off, or uncertain.",
    )
    page: int = Field(
        default=1,
        description="1-based page number where this line item was read.",
    )
    raw_line: str = Field(
        description="Verbatim text line read from the document for this item."
    )


class ExtractedMedicine(BaseModel):
    name: Optional[str] = Field(
        default=None,
        description="Exact medicine name read from the page, or null if illegible.",
    )
    strength_or_dosage: Optional[str] = Field(
        default=None,
        description="Strength, form, frequency, or duration if legible, else null.",
    )
    quantity: Optional[float] = Field(
        default=None,
        description="Numeric quantity prescribed or billed if shown, otherwise null.",
    )
    amount: Optional[float] = Field(
        default=None,
        description="Numeric billed amount if on an invoice, otherwise null.",
    )
    role: Literal["prescribed", "billed", "administered"] = Field(
        description="'prescribed' on prescriptions/discharge advice, 'billed' on bills, 'administered' on clinical notes."
    )
    unreadable: bool = Field(
        default=False,
        description="True if handwriting or print is blurry, ambiguous, or unreadable.",
    )
    page: int = Field(
        default=1,
        description="1-based page number where this medicine entry appears.",
    )
    raw_line: str = Field(
        description="Verbatim text line read from the document."
    )


class GeminiDocumentExtraction(BaseModel):
    patient_name: TraceableStringField
    hospital_or_issuer_name: TraceableStringField
    admission_date: TraceableStringField
    discharge_date: TraceableStringField
    document_date: TraceableStringField
    bill_number: TraceableStringField
    receipt_number: TraceableStringField
    linked_bill_number: TraceableStringField = Field(
        description="Invoice or bill number referenced by a payment receipt, if applicable."
    )
    policy_number: TraceableStringField
    subtotal_amount: TraceableNumberField
    discount_amount: TraceableNumberField
    tax_amount: TraceableNumberField
    total_amount: TraceableNumberField
    paid_amount: TraceableNumberField
    items: list[ExtractedLineItem] = Field(default_factory=list)
    medicines: list[ExtractedMedicine] = Field(default_factory=list)
    quality_warning: Optional[str] = Field(
        default=None,
        description="Brief factual note if parts of the page are blurry, rotated, cut off, or illegible; otherwise null.",
    )


class StoredExtraction(GeminiDocumentExtraction):
    source_file: str
    please_check_count: int = 0


class UpdateDocTypeRequest(BaseModel):
    doc_type: DocType
    re_extract: bool = True


class ConfirmDocumentRequest(BaseModel):
    confirmed_extraction: StoredExtraction


RuleCheckType = Literal[
    "missing_required_document",
    "name_mismatch",
    "date_mismatch",
    "unprescribed_medicine",
    "fuzzy_medicine_match",
    "pharmacy_bill_no_receipt",
    "possible_double_billing",
    "item_sum_mismatch",
    "unreadable_field_remaining",
]


class RuleFlag(BaseModel):
    id: str
    check_type: RuleCheckType
    severity: Literal["action_required", "please_check"]
    title: str
    source_file: str
    page: Optional[int] = None
    extracted_line: str
    comparison_source_file: Optional[str] = None
    comparison_page: Optional[int] = None
    comparison_line: Optional[str] = None
    reason: str
    next_action: str
    missing_doc_type: Optional[DocType] = None


class ChecksSummary(BaseModel):
    ran_at: str
    confirmed_document_count: int
    unconfirmed_document_count: int
    issues_left: int
    action_required_count: int
    please_check_count: int
    status_message: str
    flags: list[RuleFlag]
    last_rechecked_domains: Optional[list[str]] = None


class GeminiPolicyClauseItem(BaseModel):
    title: str = Field(
        description="Short factual title of the policy sub-limit, exclusion, co-pay, or waiting-period flag."
    )
    severity: Literal["action_required", "please_check"] = Field(
        description="'action_required' if a confirmed billed item exceeds a stated cap or hits an explicit exclusion; 'please_check' if conditional."
    )
    clause_reference: str = Field(
        description="Clause number or heading as printed in the policy."
    )
    policy_page: int = Field(
        description="1-based page number in the policy document where this clause appears."
    )
    quoted_clause: str = Field(
        description="Brief verbatim quote (max 240 chars) from the policy page."
    )
    billed_source_file: str = Field(
        description="Exact filename of the confirmed bill/document containing the affected item."
    )
    billed_page: int = Field(
        default=1,
        description="1-based page number on the confirmed bill/document.",
    )
    billed_line: str = Field(
        description="Verbatim line from the confirmed bill/document that triggered this clause check."
    )
    reason: str = Field(
        description="Factual comparison between the confirmed billed item and the quoted policy clause."
    )
    next_action: str = Field(
        description="Practical pre-submission verification step for the family."
    )


class GeminiPolicyCheckOutput(BaseModel):
    summary_note: str = Field(
        description="Short factual note summarizing the policy clause check result."
    )
    flags: list[GeminiPolicyClauseItem] = Field(default_factory=list)


class PolicyClauseFlag(GeminiPolicyClauseItem):
    id: str
    policy_source_file: str


class PolicyCheckSummary(BaseModel):
    ran_at: str
    status: Literal["completed", "no_policy_uploaded", "error"]
    policy_source_file: Optional[str] = None
    summary_note: str
    flags: list[PolicyClauseFlag] = Field(default_factory=list)
    error_message: Optional[str] = None


class TargetedRecheckRequest(BaseModel):
    doc_id: str
    target_flag_id: Optional[str] = None


NoteLanguage = Literal["en", "mr"]


class HospitalNoteRequest(BaseModel):
    language: NoteLanguage = "en"


class HospitalNoteResponse(BaseModel):
    language: NoteLanguage
    note_text: str
    included_issue_count: int

