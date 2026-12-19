export type DocType =
  | "policy"
  | "hospital_bill"
  | "pharmacy_bill"
  | "discharge_summary"
  | "prescription"
  | "receipt"
  | "other";

export const DOC_TYPE_OPTIONS: { value: DocType; label: string }[] = [
  { value: "policy", label: "Insurance Policy" },
  { value: "hospital_bill", label: "Hospital Bill" },
  { value: "pharmacy_bill", label: "Pharmacy Bill" },
  { value: "discharge_summary", label: "Discharge Summary" },
  { value: "prescription", label: "Prescription" },
  { value: "receipt", label: "Payment Receipt" },
  { value: "other", label: "Other Document" },
];

export const EXPECTED_FIELDS_BY_DOC_TYPE: Record<DocType, string[]> = {
  policy: ["patient_name", "policy_number"],
  hospital_bill: [
    "patient_name",
    "hospital_or_issuer_name",
    "admission_date",
    "discharge_date",
    "bill_number",
    "total_amount",
  ],
  pharmacy_bill: [
    "patient_name",
    "hospital_or_issuer_name",
    "document_date",
    "bill_number",
    "total_amount",
  ],
  discharge_summary: [
    "patient_name",
    "hospital_or_issuer_name",
    "admission_date",
    "discharge_date",
  ],
  prescription: ["patient_name", "document_date"],
  receipt: ["patient_name", "document_date", "receipt_number", "paid_amount"],
  other: ["patient_name", "document_date"],
};

export type FieldStatus = "read" | "unreadable" | "not_present";

export interface TraceableField<T> {
  value: T | null;
  status: FieldStatus;
  page: number | null;
  raw_line: string | null;
}

export interface ExtractedLineItem {
  description: string | null;
  category:
    | "room_rent"
    | "consultation"
    | "procedure"
    | "diagnostics"
    | "medicine"
    | "consumable"
    | "other";
  quantity: number | null;
  unit_price: number | null;
  amount: number | null;
  item_date: string | null;
  unreadable: boolean;
  page: number;
  raw_line: string;
}

export interface ExtractedMedicine {
  name: string | null;
  strength_or_dosage: string | null;
  quantity: number | null;
  amount: number | null;
  role: "prescribed" | "billed" | "administered";
  unreadable: boolean;
  page: number;
  raw_line: string;
}

export interface StoredExtraction {
  source_file: string;
  please_check_count: number;
  patient_name: TraceableField<string>;
  hospital_or_issuer_name: TraceableField<string>;
  admission_date: TraceableField<string>;
  discharge_date: TraceableField<string>;
  document_date: TraceableField<string>;
  bill_number: TraceableField<string>;
  receipt_number: TraceableField<string>;
  linked_bill_number: TraceableField<string>;
  policy_number: TraceableField<string>;
  subtotal_amount: TraceableField<number>;
  discount_amount: TraceableField<number>;
  tax_amount: TraceableField<number>;
  total_amount: TraceableField<number>;
  paid_amount: TraceableField<number>;
  items: ExtractedLineItem[];
  medicines: ExtractedMedicine[];
  quality_warning: string | null;
}

export type DocumentStageStatus =
  | "uploaded"
  | "classifying"
  | "classified"
  | "extracting"
  | "extracted"
  | "confirmed"
  | "error";

export interface ClaimDocument {
  id: string;
  uid: string;
  original_filename: string;
  stored_filename: string;
  mime_type: string;
  size_bytes: number;
  status: DocumentStageStatus;
  detected_doc_type: DocType | null;
  doc_type: DocType | null;
  classification_confidence: "high" | "medium" | "low" | null;
  summary_label: string | null;
  user_corrected_type: boolean;
  extraction: StoredExtraction | null;
  confirmed_extraction: StoredExtraction | null;
  confirmed_at: string | null;
  error_message: string | null;
  failed_stage: "classify" | "extract" | null;
  created_at: string;
  updated_at: string;
}

export type RuleCheckType =
  | "missing_required_document"
  | "name_mismatch"
  | "date_mismatch"
  | "unprescribed_medicine"
  | "fuzzy_medicine_match"
  | "pharmacy_bill_no_receipt"
  | "possible_double_billing"
  | "item_sum_mismatch"
  | "unreadable_field_remaining";

export interface RuleFlag {
  id: string;
  check_type: RuleCheckType;
  severity: "action_required" | "please_check";
  title: string;
  source_file: string;
  page: number | null;
  extracted_line: string;
  comparison_source_file: string | null;
  comparison_page: number | null;
  comparison_line: string | null;
  reason: string;
  next_action: string;
  missing_doc_type: DocType | null;
}

export interface ChecksSummary {
  ran_at: string;
  confirmed_document_count: number;
  unconfirmed_document_count: number;
  issues_left: number;
  action_required_count: number;
  please_check_count: number;
  status_message: string;
  flags: RuleFlag[];
  last_rechecked_domains?: string[] | null;
}

export interface PolicyClauseFlag {
  id: string;
  policy_source_file: string;
  title: string;
  severity: "action_required" | "please_check";
  clause_reference: string;
  policy_page: number;
  quoted_clause: string;
  billed_source_file: string;
  billed_page: number;
  billed_line: string;
  reason: string;
  next_action: string;
}

export interface PolicyCheckSummary {
  ran_at: string;
  status: "completed" | "no_policy_uploaded" | "error";
  policy_source_file: string | null;
  summary_note: string;
  flags: PolicyClauseFlag[];
  error_message: string | null;
}

export interface TargetedRecheckResponse {
  target_flag_cleared: boolean;
  rechecked_domains: string[];
  policy_rechecked: boolean;
  total_issues_left: number;
  checks_summary: ChecksSummary;
  policy_check: PolicyCheckSummary | null;
  case: CaseState;
}

export type NoteLanguage = "en" | "mr";

export interface HospitalNoteResponse {
  language: NoteLanguage;
  note_text: string;
  included_issue_count: number;
}

export interface SummaryChecklistItem {
  doc_type: DocType;
  label: string;
  count: number;
  present: boolean;
  files: string[];
}

export interface SummaryBillRow {
  category: string;
  file: string;
  identifier: string;
  date: string;
  amount: number;
}

export interface PacketManifestItem {
  index: number;
  doc_type: DocType;
  label: string;
  filename: string;
}

export interface CaseSummaryMetrics {
  patient_name: string | null;
  policy_number: string | null;
  hospital_name: string | null;
  admission_date: string | null;
  discharge_date: string | null;
  confirmed_count: number;
  total_uploaded_count: number;
  checklist: SummaryChecklistItem[];
  packet_manifest: PacketManifestItem[];
  hospital_bills_total: number;
  pharmacy_bills_total: number;
  combined_billed_total: number;
  confirmed_receipts_total: number;
  bill_rows: SummaryBillRow[];
  code_flags: RuleFlag[];
  policy_flags: PolicyClauseFlag[];
  total_issues_left: number;
  clean_status_text: string | null;
}

export interface CaseState {
  uid: string;
  exists: boolean;
  created_at: string | null;
  updated_at: string | null;
  workflow_step: string;
  documents: ClaimDocument[];
  checks_summary: ChecksSummary | null;
  policy_check: PolicyCheckSummary | null;
  summary_metrics?: CaseSummaryMetrics;
  total_issues_left: number;
  checks_stale: boolean;
}
