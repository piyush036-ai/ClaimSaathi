import React, { useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FileText,
  FileUp,
  Loader2,
  MessageSquareText,
  Pencil,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { FixAndRecheckDrawer } from "../components/FixAndRecheckDrawer";
import { PolicyClauseSection } from "../components/PolicyClauseSection";
import type {
  ChecksSummary,
  ClaimDocument,
  PolicyCheckSummary,
  RuleFlag,
  TargetedRecheckResponse,
} from "../types";

interface ChecksStepProps {
  checksSummary: ChecksSummary | null;
  policyCheck: PolicyCheckSummary | null;
  totalIssuesLeft: number;
  checksStale: boolean;
  documents: ClaimDocument[];
  runningChecks: boolean;
  runningPolicyCheck: boolean;
  onRerunChecks: () => Promise<void>;
  onRunPolicyCheck: () => Promise<void>;
  onPreviewDoc: (docId: string) => void;
  onTargetedRecheckSuccess: (res: TargetedRecheckResponse) => void;
  onJumpToDocumentConfirm: (filename: string) => void;
  onOpenHospitalNote: () => void;
  onContinueToSummary: () => void;
  onBack: () => void;
}

type FilterKey =
  | "all"
  | "missing"
  | "mismatches"
  | "medicines"
  | "billing"
  | "please_check";

const CHECK_TYPE_LABELS: Record<string, string> = {
  missing_required_document: "Missing Document",
  name_mismatch: "Name Mismatch",
  date_mismatch: "Date Mismatch",
  unprescribed_medicine: "Unprescribed Medicine",
  fuzzy_medicine_match: "Fuzzy Medicine Near-Match",
  pharmacy_bill_no_receipt: "Pharmacy Receipt Missing",
  possible_double_billing: "Possible Double Billing",
  item_sum_mismatch: "Bill Total Math Mismatch",
  unreadable_field_remaining: "Unreadable Field",
};

function matchesFilter(flag: RuleFlag, filter: FilterKey): boolean {
  if (filter === "all") return true;
  if (filter === "please_check") return flag.severity === "please_check";
  if (filter === "missing") {
    return (
      flag.check_type === "missing_required_document" ||
      flag.check_type === "pharmacy_bill_no_receipt"
    );
  }
  if (filter === "mismatches") {
    return (
      flag.check_type === "name_mismatch" || flag.check_type === "date_mismatch"
    );
  }
  if (filter === "medicines") {
    return (
      flag.check_type === "unprescribed_medicine" ||
      flag.check_type === "fuzzy_medicine_match"
    );
  }
  if (filter === "billing") {
    return (
      flag.check_type === "possible_double_billing" ||
      flag.check_type === "item_sum_mismatch"
    );
  }
  return true;
}

export const ChecksStep: React.FC<ChecksStepProps> = ({
  checksSummary,
  policyCheck,
  totalIssuesLeft,
  checksStale,
  documents,
  runningChecks,
  runningPolicyCheck,
  onRerunChecks,
  onRunPolicyCheck,
  onPreviewDoc,
  onTargetedRecheckSuccess,
  onJumpToDocumentConfirm,
  onOpenHospitalNote,
  onContinueToSummary,
  onBack,
}) => {
  const [filter, setFilter] = useState<FilterKey>("all");
  const [openFixFlagId, setOpenFixFlagId] = useState<string | null>(null);
  const [recheckBanner, setRecheckBanner] = useState<{
    cleared: boolean;
    flagTitle: string;
    domains: string[];
  } | null>(null);

  if (!checksSummary) {
    return (
      <div className="soft-shadow rounded-xl border border-white bg-white p-10 text-center">
        <p className="text-sm text-slate-500">
          Checks have not been run yet. Confirm your extracted documents first,
          then run checks.
        </p>
        <button
          type="button"
          onClick={onBack}
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#0F766E] px-6 py-3 text-xs font-bold text-white hover:bg-[#0D5E58]"
        >
          <ArrowLeft className="h-4 w-4" />
          Go to Confirmation
        </button>
      </div>
    );
  }

  const visibleFlags = checksSummary.flags.filter((f) =>
    matchesFilter(f, filter)
  );
  const docFilenames = new Set(documents.map((d) => d.original_filename));
  const hasConfirmedPolicy = documents.some(
    (d) => d.doc_type === "policy" && d.status === "confirmed"
  );
  const policyFlagCount = policyCheck?.flags.length ?? 0;

  return (
    <div>
      <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <h2 className="font-display text-2xl font-extrabold tracking-tight text-[#0F172A] sm:text-3xl">
            Claim Verification &amp; Policy Clauses
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            Rule-based consistency checks and policy clause review across{" "}
            {checksSummary.confirmed_document_count} confirmed document(s).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-extrabold ${
              totalIssuesLeft === 0
                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                : "border-rose-200 bg-rose-50 text-rose-700"
            }`}
          >
            {totalIssuesLeft === 0 ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : (
              <AlertCircle className="h-4 w-4" />
            )}
            Issues Left: {totalIssuesLeft}
            {policyFlagCount > 0 && (
              <span className="font-normal opacity-80">
                ({checksSummary.issues_left} code · {policyFlagCount} policy)
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenHospitalNote}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8ECEF] bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <MessageSquareText className="h-3.5 w-3.5 text-[#0F766E]" />
            Ask Hospital (EN / मराठी)
          </button>

          <button
            type="button"
            disabled={runningChecks || runningPolicyCheck}
            onClick={() => void onRerunChecks()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8ECEF] bg-white px-4 py-2 text-xs font-bold text-[#0F766E] hover:bg-teal-50 disabled:opacity-50"
          >
            {runningChecks ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            Re-run All Checks
          </button>
        </div>
      </div>

      {recheckBanner && recheckBanner.cleared && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <div>
              <strong className="font-bold">
                Issue Cleared: &ldquo;{recheckBanner.flagTitle}&rdquo;
              </strong>
              <p className="mt-0.5 text-emerald-800/90">
                Rechecked affected domains only:{" "}
                {recheckBanner.domains.join(" · ")}.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setRecheckBanner(null)}
            className="font-bold text-emerald-800 hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {checksStale && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
            <span>
              Your confirmed documents changed after checks ran. Re-run checks
              to refresh results.
            </span>
          </div>
          <button
            type="button"
            disabled={runningChecks}
            onClick={() => void onRerunChecks()}
            className="rounded-lg bg-amber-700 px-3 py-1.5 font-bold text-white hover:bg-amber-800"
          >
            Refresh Checks
          </button>
        </div>
      )}

      {checksSummary.issues_left === 0 &&
      policyFlagCount === 0 &&
      policyCheck?.status !== "error" ? (
        <div className="soft-shadow rounded-2xl border border-emerald-200 bg-emerald-50/70 p-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <ShieldCheck className="h-8 w-8" />
          </div>
          <h3 className="font-display text-xl font-extrabold text-emerald-900">
            No issues found in our checks
          </h3>
          <p className="mx-auto mt-2 max-w-xl text-xs leading-relaxed text-emerald-800/90">
            All deterministic code checks passed across your{" "}
            {checksSummary.confirmed_document_count} confirmed document(s).
            Note: this is a pre-submission paperwork check only, never a claim
            approval or payout guarantee.
          </p>
        </div>
      ) : checksSummary.issues_left === 0 ? (
        <div className="soft-shadow rounded-xl border border-emerald-200 bg-emerald-50/60 p-5 text-xs font-semibold text-emerald-900">
          Deterministic code checks found 0 issues. Review the Policy Clause
          section below for policy-specific flags.
        </div>
      ) : (
        <>
          <div className="mb-6 flex flex-wrap gap-2">
            {(
              [
                {
                  id: "all",
                  label: `All Code Flags (${checksSummary.flags.length})`,
                },
                { id: "missing", label: "Missing Docs / Receipts" },
                { id: "mismatches", label: "Name & Date Mismatches" },
                { id: "medicines", label: "Medicines & Fuzzy Matches" },
                { id: "billing", label: "Double Billing & Math" },
                {
                  id: "please_check",
                  label: `Please Check (${checksSummary.please_check_count})`,
                },
              ] as { id: FilterKey; label: string }[]
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setFilter(pill.id)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                  filter === pill.id
                    ? "bg-[#0F766E] text-white"
                    : "border border-[#E8ECEF] bg-white text-slate-600 hover:border-teal-200"
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>

          <div className="space-y-4">
            {visibleFlags.length === 0 ? (
              <div className="soft-shadow rounded-xl border border-white bg-white p-8 text-center text-xs text-slate-400">
                No code flags in this filter category.
              </div>
            ) : (
              visibleFlags.map((flag) => {
                const isPleaseCheck = flag.severity === "please_check";
                const isDrawerOpen = openFixFlagId === flag.id;

                return (
                  <article
                    key={flag.id}
                    className={`soft-shadow rounded-xl border border-white bg-white p-6 border-l-4 ${
                      isPleaseCheck
                        ? "border-l-amber-500"
                        : "border-l-rose-500"
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="mb-1.5 flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                              isPleaseCheck
                                ? "bg-amber-100 text-amber-900"
                                : "bg-rose-100 text-rose-800"
                            }`}
                          >
                            {isPleaseCheck ? (
                              <>
                                <AlertTriangle className="h-3 w-3" />
                                Please check
                              </>
                            ) : (
                              <>
                                <AlertCircle className="h-3 w-3" />
                                Action Required
                              </>
                            )}
                          </span>

                          <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                            {CHECK_TYPE_LABELS[flag.check_type] ||
                              flag.check_type}
                          </span>
                        </div>

                        <h3 className="font-display text-base font-bold text-[#0F172A]">
                          {flag.title}
                        </h3>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {flag.missing_doc_type && (
                          <button
                            type="button"
                            onClick={() =>
                              setOpenFixFlagId(isDrawerOpen ? null : flag.id)
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#0D5E58]"
                          >
                            <FileUp className="h-3.5 w-3.5" />
                            {isDrawerOpen
                              ? "Close Upload"
                              : "Fix & Recheck (Upload Paper)"}
                          </button>
                        )}
                        {docFilenames.has(flag.source_file) && (
                          <button
                            type="button"
                            onClick={() =>
                              onJumpToDocumentConfirm(flag.source_file)
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-[#E8ECEF] bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                          >
                            <Pencil className="h-3 w-3" />
                            Review Value
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 space-y-2 rounded-lg border border-slate-100 bg-slate-50 p-3.5 text-xs">
                      <div>
                        <div className="font-mono flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                          <FileText className="h-3.5 w-3.5 text-[#0F766E]" />
                          <span>File: {flag.source_file}</span>
                          <span>
                            &bull;{" "}
                            {flag.page !== null
                              ? `Page ${flag.page}`
                              : "Case-level check"}
                          </span>
                        </div>
                        <div className="font-mono mt-1 text-[11px] text-[#0F172A] break-words">
                          Extracted line: &ldquo;{flag.extracted_line}&rdquo;
                        </div>
                      </div>

                      {flag.comparison_source_file && (
                        <div className="border-t border-slate-200/80 pt-2">
                          <div className="font-mono flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                            <FileText className="h-3.5 w-3.5 text-slate-400" />
                            <span>
                              Compared with: {flag.comparison_source_file}
                            </span>
                            {flag.comparison_page !== null && (
                              <span>&bull; Page {flag.comparison_page}</span>
                            )}
                          </div>
                          {flag.comparison_line && (
                            <div className="font-mono mt-1 text-[11px] text-slate-700 break-words">
                              Reference line: &ldquo;{flag.comparison_line}
                              &rdquo;
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                      <div className="rounded-lg bg-slate-50/60 p-3">
                        <span className="block text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                          Why This Was Flagged
                        </span>
                        <p className="mt-1 leading-relaxed text-slate-700">
                          {flag.reason}
                        </p>
                      </div>

                      <div className="rounded-lg bg-teal-50/40 p-3">
                        <span className="block text-[10px] font-bold tracking-wider text-[#0F766E] uppercase">
                          Recommended Next Action
                        </span>
                        <p className="mt-1 leading-relaxed text-slate-700">
                          {flag.next_action}
                        </p>
                      </div>
                    </div>

                    {isDrawerOpen && flag.missing_doc_type && (
                      <FixAndRecheckDrawer
                        flag={flag}
                        onClose={() => setOpenFixFlagId(null)}
                        onPreviewDoc={onPreviewDoc}
                        onRecheckCompleted={(res, title) => {
                          onTargetedRecheckSuccess(res);
                          if (res.target_flag_cleared) {
                            setOpenFixFlagId(null);
                            setRecheckBanner({
                              cleared: true,
                              flagTitle: title,
                              domains: res.rechecked_domains,
                            });
                          }
                        }}
                      />
                    )}
                  </article>
                );
              })
            )}
          </div>
        </>
      )}

      <PolicyClauseSection
        policyCheck={policyCheck}
        hasConfirmedPolicy={hasConfirmedPolicy}
        runningPolicyCheck={runningPolicyCheck}
        onRunPolicyCheck={onRunPolicyCheck}
      />

      <div className="mt-14 flex flex-col items-center justify-between gap-6 border-t border-[#E8ECEF] pt-8 sm:mt-20 sm:flex-row sm:pt-10">
        <button
          type="button"
          onClick={onBack}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#E8ECEF] bg-white px-8 py-4 text-sm font-bold text-slate-600 transition-colors hover:bg-slate-50 sm:w-auto"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Confirmation
        </button>

        <button
          id="cta-continue-summary"
          type="button"
          onClick={onContinueToSummary}
          className="soft-shadow flex w-full items-center justify-center gap-3 rounded-xl bg-[#0F766E] px-10 py-4 font-bold text-white transition-all hover:bg-[#0D5E58] sm:w-auto"
        >
          Continue to Claim Summary
          <ArrowRight className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
};
