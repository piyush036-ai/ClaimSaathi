import React from "react";
import {
  AlertCircle,
  AlertTriangle,
  BookOpenCheck,
  CheckCircle2,
  FileText,
  Loader2,
  RefreshCw,
} from "lucide-react";
import type { PolicyCheckSummary } from "../types";

interface PolicyClauseSectionProps {
  policyCheck: PolicyCheckSummary | null;
  hasConfirmedPolicy: boolean;
  runningPolicyCheck: boolean;
  onRunPolicyCheck: () => Promise<void>;
}

export const PolicyClauseSection: React.FC<PolicyClauseSectionProps> = ({
  policyCheck,
  hasConfirmedPolicy,
  runningPolicyCheck,
  onRunPolicyCheck,
}) => {
  return (
    <section className="mt-10 border-t border-[#E8ECEF] pt-10">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="mb-1 flex items-center gap-2">
            <BookOpenCheck className="h-5 w-5 text-[#0F766E]" />
            <h3 className="font-display text-xl font-extrabold text-[#0F172A]">
              Policy Clause Flags (Direct Policy Read)
            </h3>
          </div>
          <p className="text-xs text-slate-500">
            Reviews confirmed claim items directly against your uploaded policy
            document and quotes relevant sub-limits or exclusions with page
            numbers.
          </p>
        </div>

        {hasConfirmedPolicy && (
          <button
            type="button"
            disabled={runningPolicyCheck}
            onClick={() => void onRunPolicyCheck()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8ECEF] bg-white px-4 py-2 text-xs font-bold text-[#0F766E] hover:bg-teal-50 disabled:opacity-50"
          >
            {runningPolicyCheck ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            {policyCheck ? "Re-run Policy Check" : "Check Policy Clauses"}
          </button>
        )}
      </div>

      {runningPolicyCheck ? (
        <div className="soft-shadow flex items-center justify-center gap-3 rounded-xl border border-white bg-white p-8 text-sm font-semibold text-[#0F766E]">
          <Loader2 className="h-5 w-5 animate-spin" />
          Reading your uploaded policy document…
        </div>
      ) : !hasConfirmedPolicy ||
        policyCheck?.status === "no_policy_uploaded" ? (
        <div className="soft-shadow rounded-xl border border-white bg-white p-6 text-xs text-slate-500">
          No confirmed Insurance Policy document is in this case yet. Upload and
          confirm your policy schedule/wordings to check room-rent caps,
          consumable exclusions, and waiting-period clauses.
        </div>
      ) : policyCheck?.status === "error" ? (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-rose-200 bg-rose-50 p-5 text-xs text-rose-900">
          <div className="max-w-2xl break-words">
            <strong className="font-bold">Policy Check Error: </strong>
            {policyCheck.error_message || "Failed to read policy clauses."}
          </div>
          <button
            type="button"
            onClick={() => void onRunPolicyCheck()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 font-bold text-white hover:bg-rose-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry Policy Check
          </button>
        </div>
      ) : !policyCheck ? (
        <div className="soft-shadow flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white bg-white p-6 text-xs text-slate-500">
          <span>
            Your policy document is confirmed and ready for direct clause
            checking.
          </span>
          <button
            type="button"
            onClick={() => void onRunPolicyCheck()}
            className="rounded-lg bg-[#0F766E] px-4 py-2 font-bold text-white hover:bg-[#0D5E58]"
          >
            Run Policy Clause Check
          </button>
        </div>
      ) : policyCheck.flags.length === 0 ? (
        <div className="soft-shadow flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-6">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
          <div>
            <h4 className="text-sm font-bold text-emerald-900">
              No matching restrictive clause found in the uploaded policy
            </h4>
            <p className="mt-1 text-xs text-emerald-800/90">
              Checked <code className="font-mono">{policyCheck.policy_source_file}</code>{" "}
              against your confirmed claim items — no room-rent cap overrun,
              consumable exclusion, or waiting-period conflict was flagged.
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {policyCheck.flags.map((pf) => {
            const isPleaseCheck = pf.severity === "please_check";
            return (
              <article
                key={pf.id}
                className={`soft-shadow rounded-xl border border-white bg-white p-6 border-l-4 ${
                  isPleaseCheck ? "border-l-amber-500" : "border-l-rose-500"
                }`}
              >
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
                        Policy Clause Flag
                      </>
                    )}
                  </span>

                  <span className="rounded bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-[#0F766E]">
                    {pf.clause_reference}
                  </span>
                </div>

                <h4 className="font-display text-base font-bold text-[#0F172A]">
                  {pf.title}
                </h4>

                <div className="mt-4 space-y-2.5 rounded-lg border border-slate-100 bg-slate-50 p-3.5 text-xs">
                  <div>
                    <div className="font-mono flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-[#0F766E]">
                      <FileText className="h-3.5 w-3.5" />
                      <span>Policy: {pf.policy_source_file}</span>
                      <span>&bull; Page {pf.policy_page}</span>
                    </div>
                    <div className="font-mono mt-1 text-[11px] text-[#0F172A] break-words">
                      Quoted clause: &ldquo;{pf.quoted_clause}&rdquo;
                    </div>
                  </div>

                  <div className="border-t border-slate-200/80 pt-2">
                    <div className="font-mono flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                      <FileText className="h-3.5 w-3.5 text-slate-400" />
                      <span>Billed File: {pf.billed_source_file}</span>
                      <span>&bull; Page {pf.billed_page}</span>
                    </div>
                    <div className="font-mono mt-1 text-[11px] text-slate-700 break-words">
                      Billed line: &ldquo;{pf.billed_line}&rdquo;
                    </div>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                  <div className="rounded-lg bg-slate-50/60 p-3">
                    <span className="block text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                      Clause Comparison
                    </span>
                    <p className="mt-1 leading-relaxed text-slate-700">
                      {pf.reason}
                    </p>
                  </div>

                  <div className="rounded-lg bg-teal-50/40 p-3">
                    <span className="block text-[10px] font-bold tracking-wider text-[#0F766E] uppercase">
                      Next Action (You Decide)
                    </span>
                    <p className="mt-1 leading-relaxed text-slate-700">
                      {pf.next_action}
                    </p>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
