import React, { useState } from "react";
import {
  AlertTriangle,
  Building2,
  ChevronDown,
  ChevronUp,
  FileText,
  IndianRupee,
  Pill,
  Plus,
  ReceiptText,
  Trash2,
  User,
} from "lucide-react";
import {
  EXPECTED_FIELDS_BY_DOC_TYPE,
  type DocType,
  type ExtractedLineItem,
  type ExtractedMedicine,
  type StoredExtraction,
  type TraceableField,
} from "../types";

interface Props {
  draft: StoredExtraction;
  docType: DocType;
  onChange: (updated: StoredExtraction) => void;
}

type ScalarKey =
  | "patient_name"
  | "policy_number"
  | "hospital_or_issuer_name"
  | "admission_date"
  | "discharge_date"
  | "document_date"
  | "bill_number"
  | "receipt_number"
  | "linked_bill_number"
  | "subtotal_amount"
  | "discount_amount"
  | "tax_amount"
  | "total_amount"
  | "paid_amount";

interface ScalarRowSpec {
  key: ScalarKey;
  label: string;
  section: "patient" | "provider" | "financial";
  kind: "string" | "number";
  placeholder?: string;
  isMono?: boolean;
}

const SCALAR_ROWS: ScalarRowSpec[] = [
  {
    key: "patient_name",
    label: "Patient / Insured Name",
    section: "patient",
    kind: "string",
    placeholder: "e.g. Aarav Kulkarni",
  },
  {
    key: "policy_number",
    label: "Policy Number",
    section: "patient",
    kind: "string",
    placeholder: "e.g. BSH-2026-884120",
    isMono: true,
  },
  {
    key: "hospital_or_issuer_name",
    label: "Hospital / Pharmacy / Insurer",
    section: "provider",
    kind: "string",
    placeholder: "Hospital, pharmacy, or insurer name",
  },
  {
    key: "admission_date",
    label: "Admission Date (YYYY-MM-DD)",
    section: "provider",
    kind: "string",
    placeholder: "YYYY-MM-DD",
    isMono: true,
  },
  {
    key: "discharge_date",
    label: "Discharge Date (YYYY-MM-DD)",
    section: "provider",
    kind: "string",
    placeholder: "YYYY-MM-DD",
    isMono: true,
  },
  {
    key: "document_date",
    label: "Document / Invoice Date (YYYY-MM-DD)",
    section: "provider",
    kind: "string",
    placeholder: "YYYY-MM-DD",
    isMono: true,
  },
  {
    key: "bill_number",
    label: "Bill / Invoice Number",
    section: "provider",
    kind: "string",
    placeholder: "Invoice / Bill #",
    isMono: true,
  },
  {
    key: "receipt_number",
    label: "Receipt Number",
    section: "provider",
    kind: "string",
    placeholder: "Receipt #",
    isMono: true,
  },
  {
    key: "linked_bill_number",
    label: "Linked Bill Number (on Receipt)",
    section: "provider",
    kind: "string",
    placeholder: "Referenced Bill #",
    isMono: true,
  },
  {
    key: "subtotal_amount",
    label: "Subtotal Amount (₹)",
    section: "financial",
    kind: "number",
    placeholder: "0.00",
    isMono: true,
  },
  {
    key: "discount_amount",
    label: "Discount Amount (₹)",
    section: "financial",
    kind: "number",
    placeholder: "0.00",
    isMono: true,
  },
  {
    key: "tax_amount",
    label: "Tax / GST (₹)",
    section: "financial",
    kind: "number",
    placeholder: "0.00",
    isMono: true,
  },
  {
    key: "total_amount",
    label: "Printed Bill Total (₹)",
    section: "financial",
    kind: "number",
    placeholder: "0.00",
    isMono: true,
  },
  {
    key: "paid_amount",
    label: "Paid Receipt Amount (₹)",
    section: "financial",
    kind: "number",
    placeholder: "0.00",
    isMono: true,
  },
];

const ITEM_CATEGORIES: ExtractedLineItem["category"][] = [
  "room_rent",
  "consultation",
  "procedure",
  "diagnostics",
  "medicine",
  "consumable",
  "other",
];

export const EditableExtractionForm: React.FC<Props> = ({
  draft,
  docType,
  onChange,
}) => {
  const [showUnused, setShowUnused] = useState(false);
  const expectedSet = new Set(EXPECTED_FIELDS_BY_DOC_TYPE[docType] || []);

  const updateScalar = (row: ScalarRowSpec, rawInput: string) => {
    const current = draft[row.key] as TraceableField<string | number>;
    let nextValue: string | number | null = null;

    if (row.kind === "number") {
      const trimmed = rawInput.trim();
      if (trimmed !== "") {
        const parsed = Number(trimmed);
        nextValue = Number.isFinite(parsed) ? parsed : current.value;
      }
    } else {
      nextValue = rawInput === "" ? null : rawInput;
    }

    const nextStatus =
      nextValue !== null
        ? "read"
        : current.status === "unreadable"
          ? "unreadable"
          : "not_present";

    onChange({
      ...draft,
      [row.key]: {
        ...current,
        value: nextValue,
        status: nextStatus,
      },
    });
  };

  const updateLineItem = (
    idx: number,
    patch: Partial<ExtractedLineItem>
  ): void => {
    const nextItems = draft.items.map((item, i) =>
      i === idx ? { ...item, ...patch } : item
    );
    onChange({ ...draft, items: nextItems });
  };

  const addLineItem = () => {
    const newItem: ExtractedLineItem = {
      description: "",
      category: docType === "pharmacy_bill" ? "medicine" : "other",
      quantity: 1,
      unit_price: null,
      amount: 0,
      item_date: null,
      unreadable: false,
      page: 1,
      raw_line: "Manual entry",
    };
    onChange({ ...draft, items: [...draft.items, newItem] });
  };

  const removeLineItem = (idx: number) => {
    onChange({
      ...draft,
      items: draft.items.filter((_, i) => i !== idx),
    });
  };

  const updateMedicine = (
    idx: number,
    patch: Partial<ExtractedMedicine>
  ): void => {
    const nextMeds = draft.medicines.map((med, i) =>
      i === idx ? { ...med, ...patch } : med
    );
    onChange({ ...draft, medicines: nextMeds });
  };

  const addMedicine = () => {
    const newMed: ExtractedMedicine = {
      name: "",
      strength_or_dosage: null,
      quantity: 1,
      amount: null,
      role:
        docType === "pharmacy_bill" || docType === "hospital_bill"
          ? "billed"
          : "prescribed",
      unreadable: false,
      page: 1,
      raw_line: "Manual entry",
    };
    onChange({ ...draft, medicines: [...draft.medicines, newMed] });
  };

  const removeMedicine = (idx: number) => {
    onChange({
      ...draft,
      medicines: draft.medicines.filter((_, i) => i !== idx),
    });
  };

  const isFieldRelevant = (row: ScalarRowSpec) => {
    const field = draft[row.key] as TraceableField<string | number>;
    const needsCheck =
      field.status === "unreadable" ||
      (expectedSet.has(row.key) && field.value === null);
    return (
      field.value !== null ||
      needsCheck ||
      expectedSet.has(row.key) ||
      field.raw_line !== null
    );
  };

  const primaryRows = SCALAR_ROWS.filter(isFieldRelevant);
  const optionalRows = SCALAR_ROWS.filter((r) => !isFieldRelevant(r));

  const renderScalarInput = (row: ScalarRowSpec) => {
    const field = draft[row.key] as TraceableField<string | number>;
    const needsCheck =
      field.status === "unreadable" ||
      (expectedSet.has(row.key) &&
        (field.value === null || field.value === ""));

    return (
      <div
        key={row.key}
        className={`relative rounded-lg border p-4 pl-5 transition-colors ${
          needsCheck
            ? "border-amber-300 bg-amber-50/40"
            : "border-slate-100 bg-white focus-within:border-[#0F766E]/40"
        }`}
      >
        <div
          className={`confidence-indicator ${
            needsCheck ? "bg-amber-500" : "bg-emerald-500"
          }`}
        />

        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor={`field-${row.key}`}
            className={`text-[10px] font-bold tracking-widest uppercase ${
              needsCheck ? "text-amber-800" : "text-slate-400"
            }`}
          >
            {row.label}
          </label>
          {needsCheck && (
            <span className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
              <AlertTriangle className="h-3 w-3" />
              Please check
            </span>
          )}
        </div>

        <input
          id={`field-${row.key}`}
          type={row.kind === "number" ? "number" : "text"}
          step={row.kind === "number" ? "0.01" : undefined}
          value={field.value === null ? "" : String(field.value)}
          placeholder={
            needsCheck
              ? `null — verify & enter ${row.placeholder || "value"}`
              : `null (${row.placeholder || "not set"})`
          }
          onChange={(e) => updateScalar(row, e.target.value)}
          className={`w-full border-b border-slate-200 bg-transparent py-1.5 text-sm font-semibold text-[#0F172A] placeholder:font-normal placeholder:text-slate-400 placeholder:italic focus:border-[#0F766E] focus:outline-none ${
            row.isMono ? "font-mono" : ""
          }`}
        />

        {(field.page !== null || field.raw_line) && (
          <div className="mt-2.5 rounded border border-slate-100 bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-500">
            <div className="font-mono flex flex-wrap items-center gap-1.5 text-[10px] text-slate-400">
              <FileText className="h-3 w-3 shrink-0" />
              <span>src: {draft.source_file}</span>
              {field.page !== null && <span>&bull; Page {field.page}</span>}
            </div>
            {field.raw_line && (
              <div className="font-mono mt-1 text-[11px] text-slate-700 break-words">
                Line read: &ldquo;{field.raw_line}&rdquo;
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const patientRows = primaryRows.filter((r) => r.section === "patient");
  const providerRows = primaryRows.filter((r) => r.section === "provider");
  const financialRows = primaryRows.filter((r) => r.section === "financial");

  return (
    <div className="space-y-6">
      {draft.quality_warning && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div>
            <strong className="font-bold">Document Readability Note: </strong>
            {draft.quality_warning}
          </div>
        </div>
      )}

      {patientRows.length > 0 && (
        <section className="soft-shadow overflow-hidden rounded-xl border border-white bg-white">
          <div className="flex items-center justify-between border-b border-[#E8ECEF] bg-slate-50/50 px-6 py-4">
            <h3 className="flex items-center gap-2 font-bold text-slate-800">
              <User className="h-4.5 w-4.5 text-[#0F766E]" />
              Patient &amp; Policy Details
            </h3>
            <span className="text-[10px] font-bold tracking-widest text-slate-400 uppercase">
              Editable
            </span>
          </div>
          <div className="grid grid-cols-1 gap-4 p-6 md:grid-cols-2">
            {patientRows.map(renderScalarInput)}
          </div>
        </section>
      )}

      {providerRows.length > 0 && (
        <section className="soft-shadow overflow-hidden rounded-xl border border-white bg-white">
          <div className="flex items-center justify-between border-b border-[#E8ECEF] bg-slate-50/50 px-6 py-4">
            <h3 className="flex items-center gap-2 font-bold text-slate-800">
              <Building2 className="h-4.5 w-4.5 text-[#0F766E]" />
              Provider, Dates &amp; Document Numbers
            </h3>
            <span className="text-[10px] font-bold tracking-widest text-slate-400 uppercase">
              Editable
            </span>
          </div>
          <div className="grid grid-cols-1 gap-4 p-6 md:grid-cols-2">
            {providerRows.map(renderScalarInput)}
          </div>
        </section>
      )}

      {financialRows.length > 0 && (
        <section className="soft-shadow overflow-hidden rounded-xl border border-white bg-white">
          <div className="flex items-center justify-between border-b border-[#E8ECEF] bg-slate-50/50 px-6 py-4">
            <h3 className="flex items-center gap-2 font-bold text-slate-800">
              <IndianRupee className="h-4.5 w-4.5 text-[#0F766E]" />
              Totals &amp; Receipts (INR)
            </h3>
            <span className="text-[10px] font-bold tracking-widest text-slate-400 uppercase">
              Editable
            </span>
          </div>
          <div className="grid grid-cols-1 gap-4 p-6 md:grid-cols-2">
            {financialRows.map(renderScalarInput)}
          </div>
        </section>
      )}

      {(draft.items.length > 0 ||
        docType === "hospital_bill" ||
        docType === "pharmacy_bill") && (
        <section className="soft-shadow overflow-hidden rounded-xl border border-white bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8ECEF] bg-slate-50/50 px-6 py-4">
            <h3 className="flex items-center gap-2 font-bold text-slate-800">
              <ReceiptText className="h-4.5 w-4.5 text-[#0F766E]" />
              Billed Line Items ({draft.items.length})
            </h3>
            <button
              type="button"
              onClick={addLineItem}
              className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-bold text-[#0F766E] hover:bg-teal-100"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Line Item
            </button>
          </div>

          <div className="space-y-3 p-6">
            {draft.items.length === 0 ? (
              <p className="text-xs text-slate-400">
                No itemized rows extracted. Click &ldquo;Add Line Item&rdquo; if
                your invoice has itemized charges.
              </p>
            ) : (
              draft.items.map((item, idx) => {
                const needsCheck =
                  item.unreadable ||
                  !item.description ||
                  item.description.trim() === "" ||
                  item.amount === null;

                return (
                  <div
                    key={idx}
                    className={`relative rounded-lg border p-4 pl-5 ${
                      needsCheck
                        ? "border-amber-300 bg-amber-50/40"
                        : "border-slate-100 bg-white"
                    }`}
                  >
                    <div
                      className={`confidence-indicator ${
                        needsCheck ? "bg-amber-500" : "bg-emerald-500"
                      }`}
                    />
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                      <div className="sm:col-span-5">
                        <label className="mb-1 block text-[10px] font-bold text-slate-400 uppercase">
                          Description
                        </label>
                        <input
                          type="text"
                          value={item.description ?? ""}
                          placeholder="null — item description"
                          onChange={(e) =>
                            updateLineItem(idx, {
                              description:
                                e.target.value === "" ? null : e.target.value,
                            })
                          }
                          className="w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-[10px] font-bold text-slate-400 uppercase">
                          Category
                        </label>
                        <select
                          value={item.category}
                          onChange={(e) =>
                            updateLineItem(idx, {
                              category: e.target
                                .value as ExtractedLineItem["category"],
                            })
                          }
                          className="w-full rounded border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                        >
                          {ITEM_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-[10px] font-bold text-slate-400 uppercase">
                          Qty
                        </label>
                        <input
                          type="number"
                          step="any"
                          value={item.quantity ?? ""}
                          placeholder="null"
                          onChange={(e) =>
                            updateLineItem(idx, {
                              quantity:
                                e.target.value.trim() === ""
                                  ? null
                                  : Number(e.target.value),
                            })
                          }
                          className="font-mono w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-[10px] font-bold text-slate-400 uppercase">
                          Amount (₹)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          value={item.amount ?? ""}
                          placeholder="null"
                          onChange={(e) =>
                            updateLineItem(idx, {
                              amount:
                                e.target.value.trim() === ""
                                  ? null
                                  : Number(e.target.value),
                            })
                          }
                          className="font-mono w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                        />
                      </div>

                      <div className="flex items-end justify-end sm:col-span-1">
                        <button
                          type="button"
                          onClick={() => removeLineItem(idx)}
                          title="Remove line item"
                          className="rounded p-1.5 text-slate-300 hover:bg-rose-50 hover:text-rose-500"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span className="font-mono text-slate-400">
                        src: {draft.source_file} &bull; Page {item.page} &bull;
                        Line read: &ldquo;{item.raw_line}&rdquo;
                      </span>
                      {needsCheck && (
                        <span className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                          <AlertTriangle className="h-3 w-3" />
                          Please check
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      )}

      {(draft.medicines.length > 0 ||
        docType === "prescription" ||
        docType === "discharge_summary" ||
        docType === "pharmacy_bill") && (
        <section className="soft-shadow overflow-hidden rounded-xl border border-white bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8ECEF] bg-slate-50/50 px-6 py-4">
            <h3 className="flex items-center gap-2 font-bold text-slate-800">
              <Pill className="h-4.5 w-4.5 text-[#0F766E]" />
              Medicines ({draft.medicines.length})
            </h3>
            <button
              type="button"
              onClick={addMedicine}
              className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-bold text-[#0F766E] hover:bg-teal-100"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Medicine
            </button>
          </div>

          <div className="space-y-3 p-6">
            {draft.medicines.length === 0 ? (
              <p className="text-xs text-slate-400">
                No medicines listed on this document.
              </p>
            ) : (
              draft.medicines.map((med, idx) => {
                const needsCheck =
                  med.unreadable || !med.name || med.name.trim() === "";

                return (
                  <div
                    key={idx}
                    className={`relative rounded-lg border p-4 pl-5 ${
                      needsCheck
                        ? "border-amber-300 bg-amber-50/40"
                        : "border-slate-100 bg-white"
                    }`}
                  >
                    <div
                      className={`confidence-indicator ${
                        needsCheck ? "bg-amber-500" : "bg-emerald-500"
                      }`}
                    />

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                      <div className="sm:col-span-4">
                        <label className="mb-1 block text-[10px] font-bold text-slate-400 uppercase">
                          Medicine Name
                        </label>
                        <input
                          type="text"
                          value={med.name ?? ""}
                          placeholder="null — medicine name"
                          onChange={(e) =>
                            updateMedicine(idx, {
                              name:
                                e.target.value === "" ? null : e.target.value,
                            })
                          }
                          className="w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                        />
                      </div>

                      <div className="sm:col-span-3">
                        <label className="mb-1 block text-[10px] font-bold text-slate-400 uppercase">
                          Strength / Dosage
                        </label>
                        <input
                          type="text"
                          value={med.strength_or_dosage ?? ""}
                          placeholder="e.g. 500mg"
                          onChange={(e) =>
                            updateMedicine(idx, {
                              strength_or_dosage:
                                e.target.value === "" ? null : e.target.value,
                            })
                          }
                          className="w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-[10px] font-bold text-slate-400 uppercase">
                          Role
                        </label>
                        <select
                          value={med.role}
                          onChange={(e) =>
                            updateMedicine(idx, {
                              role: e.target
                                .value as ExtractedMedicine["role"],
                            })
                          }
                          className="w-full rounded border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                        >
                          <option value="prescribed">prescribed</option>
                          <option value="billed">billed</option>
                          <option value="administered">administered</option>
                        </select>
                      </div>

                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-[10px] font-bold text-slate-400 uppercase">
                          Amount (₹)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          value={med.amount ?? ""}
                          placeholder="null"
                          onChange={(e) =>
                            updateMedicine(idx, {
                              amount:
                                e.target.value.trim() === ""
                                  ? null
                                  : Number(e.target.value),
                            })
                          }
                          className="font-mono w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                        />
                      </div>

                      <div className="flex items-end justify-end sm:col-span-1">
                        <button
                          type="button"
                          onClick={() => removeMedicine(idx)}
                          title="Remove medicine"
                          className="rounded p-1.5 text-slate-300 hover:bg-rose-50 hover:text-rose-500"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span className="font-mono text-slate-400">
                        src: {draft.source_file} &bull; Page {med.page} &bull;
                        Line read: &ldquo;{med.raw_line}&rdquo;
                      </span>
                      {needsCheck && (
                        <span className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                          <AlertTriangle className="h-3 w-3" />
                          Please check
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      )}

      {optionalRows.length > 0 && (
        <div className="pt-1">
          <button
            type="button"
            onClick={() => setShowUnused((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-[#0F766E]"
          >
            {showUnused ? (
              <>
                <ChevronUp className="h-4 w-4" />
                Hide {optionalRows.length} optional fields not on this document
              </>
            ) : (
              <>
                <ChevronDown className="h-4 w-4" />
                Show {optionalRows.length} optional fields (add Policy #, Linked
                Bill #, Discount, etc.)
              </>
            )}
          </button>

          {showUnused && (
            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
              {optionalRows.map(renderScalarInput)}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
