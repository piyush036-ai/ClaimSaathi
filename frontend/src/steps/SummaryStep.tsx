import React, { useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  FileDown,
  FileStack,
  IndianRupee,
  Loader2,
  MessageSquareText,
  RefreshCw,
  ShieldCheck,
  Trash2,
  XCircle,
} from "lucide-react";
import {
  downloadClaimSummaryPdf,
  downloadCompiledClaimPacketPdf,
} from "../api";
import type { CaseSummaryMetrics } from "../types";

interface SummaryStepProps {
  metrics: CaseSummaryMetrics | undefined;
  deletingCase: boolean;
  onOpenHospitalNote: () => void;
  onDeleteCase: () => void;
  onBackToChecks: () => void;
}

function formatInr(amount: number): string {
  return `₹ ${amount.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export const SummaryStep: React.FC<SummaryStepProps> = ({
  metrics,
  deletingCase,
  onOpenHospitalNote,
  onDeleteCase,
  onBackToChecks,
}) => {
  const [downloadingSummaryPdf, setDownloadingSummaryPdf] = useState(false);
  const [downloadingPacketPdf, setDownloadingPacketPdf] = useState(false);
  const [pdfError, setPdfError] = useState<{
    kind: "summary" | "packet";
    message: string;
  } | null>(null);

  const handleDownloadSummaryPdf = async () => {
    setDownloadingSummaryPdf(true);
    setPdfError(null);
    try {
      await downloadClaimSummaryPdf();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setPdfError({
        kind: "summary",
        message: `Summary PDF download failed: ${msg}`,
      });
    } finally {
      setDownloadingSummaryPdf(false);
    }
  };

  const handleDownloadPacketPdf = async () => {
    setDownloadingPacketPdf(true);
    setPdfError(null);
    try {
      await downloadCompiledClaimPacketPdf();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setPdfError({
        kind: "packet",
        message: `Claim Packet PDF merge failed: ${msg}`,
      });
    } finally {
      setDownloadingPacketPdf(false);
    }
  };

  if (!metrics || metrics.confirmed_count === 0) {
    return (
      <div className="soft-shadow rounded-xl border border-white bg-white p-10 text-center">
        <p className="text-sm text-slate-500">
          Confirm your documents and run checks first to view your claim
          summary.
        </p>
        <button
          type="button"
          onClick={onBackToChecks}
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#0F766E] px-6 py-3 text-xs font-bold text-white hover:bg-[#0D5E58]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Checks
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <h2 className="font-display text-2xl font-extrabold tracking-tight text-[#0F172A] sm:text-3xl">
            Pre-Submission Claim Summary
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            Checklist, confirmed totals, check summary PDF, and your one-click
            compiled claim packet for insurer/TPA portal upload.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onOpenHospitalNote}
            className="inline-flex items-center gap-2 rounded-xl border border-[#E8ECEF] bg-white px-4 py-3 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <MessageSquareText className="h-4 w-4 text-[#0F766E]" />
            Ask Hospital (EN / मराठी)
          </button>

          <button
            id="download-summary-pdf-btn"
            type="button"
            disabled={downloadingSummaryPdf || downloadingPacketPdf}
            onClick={() => void handleDownloadSummaryPdf()}
            className="inline-flex items-center gap-2 rounded-xl border border-[#E8ECEF] bg-white px-5 py-3 text-xs font-bold text-[#0F766E] hover:bg-teal-50 disabled:opacity-50"
          >
            {downloadingSummaryPdf ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <FileDown className="h-4 w-4" />
            )}
            Download Check Summary PDF
          </button>
        </div>
      </div>

      {pdfError && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900">
          <span className="break-words">{pdfError.message}</span>
          <button
            type="button"
            onClick={() =>
              void (pdfError.kind === "packet"
                ? handleDownloadPacketPdf()
                : handleDownloadSummaryPdf())
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 font-bold text-white hover:bg-rose-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        </div>
      )}

      {metrics.total_issues_left === 0 ? (
        <div className="soft-shadow rounded-2xl border border-emerald-200 bg-emerald-50/75 p-7 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <ShieldCheck className="h-7 w-7" />
          </div>
          <h3 className="font-display text-xl font-extrabold text-emerald-900">
            No issues found in our checks
          </h3>
          <p className="mx-auto mt-1.5 max-w-xl text-xs leading-relaxed text-emerald-800/90">
            All rule checks and policy clause reviews passed across your{" "}
            {metrics.confirmed_count} confirmed document(s). Final claim
            admissibility is always decided by your insurer.
          </p>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-rose-200 bg-rose-50/80 p-5">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            <div>
              <h3 className="text-sm font-bold text-rose-900">
                {metrics.total_issues_left} Open Issue(s) Left to Review
              </h3>
              <p className="mt-0.5 text-xs text-rose-800">
                Resolve missing papers on the Checks screen or use &ldquo;Ask
                Hospital&rdquo; to request corrections before submitting.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onBackToChecks}
            className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700"
          >
            Fix Issues on Checks Screen
          </button>
        </div>
      )}

      <section className="soft-shadow overflow-hidden rounded-2xl border border-teal-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-teal-100 bg-teal-50/45 px-6 py-5">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0F766E] text-white">
              <FileStack className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-base font-extrabold text-[#0F172A]">
                Ready-to-Submit Claim Packet (Single Merged PDF)
              </h3>
              <p className="mt-0.5 max-w-xl text-xs leading-relaxed text-slate-600">
                Compiles a pre-filled Claim Cover Sheet &amp; Page Index
                followed by all {metrics.confirmed_count} confirmed PDFs and
                phone photos (auto-converted to A4) in standard TPA submission
                order — privately on this server without third-party PDF tools.
              </p>
            </div>
          </div>

          <button
            id="download-packet-pdf-btn"
            type="button"
            disabled={downloadingPacketPdf || downloadingSummaryPdf}
            onClick={() => void handleDownloadPacketPdf()}
            className="soft-shadow inline-flex items-center gap-2 rounded-xl bg-[#0F766E] px-6 py-3.5 text-xs font-bold text-white hover:bg-[#0D5E58] disabled:opacity-50"
          >
            {downloadingPacketPdf ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <FileStack className="h-4 w-4" />
            )}
            Download Merged Claim Packet PDF
          </button>
        </div>

        <div className="p-6">
          {metrics.total_issues_left > 0 && (
            <div className="mb-4 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
              <span>
                Note: {metrics.total_issues_left} open issue(s) remain. The
                cover sheet will include a pre-check notice until resolved.
              </span>
            </div>
          )}

          <span className="mb-2.5 block text-[10px] font-bold tracking-widest text-slate-400 uppercase">
            Merged Packet Order (Cover Sheet + {metrics.packet_manifest.length}{" "}
            Attachments)
          </span>
          <div className="flex flex-wrap gap-2">
            <span className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-bold text-[#0F766E]">
              0. Cover Sheet &amp; Page Index
            </span>
            {metrics.packet_manifest.map((att) => (
              <span
                key={`${att.index}-${att.filename}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8ECEF] bg-slate-50 px-3 py-1.5 text-xs text-slate-700"
              >
                <strong className="text-[#0F766E]">{att.index}.</strong>
                <span className="font-semibold">{att.label}:</span>
                <span className="font-mono text-[11px] text-slate-500">
                  {att.filename}
                </span>
              </span>
            ))}
          </div>
        </div>
      </section>

      <section className="soft-shadow overflow-hidden rounded-xl border border-white bg-white">
        <div className="border-b border-[#E8ECEF] bg-slate-50/60 px-6 py-4">
          <h3 className="font-bold text-[#0F172A]">Case Overview</h3>
        </div>
        <div className="grid grid-cols-1 gap-6 p-6 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <span className="block text-[10px] font-bold tracking-widest text-slate-400 uppercase">
              Patient / Insured Name
            </span>
            <p className="mt-1 font-semibold text-[#0F172A]">
              {metrics.patient_name || "Please check (not set)"}
            </p>
          </div>
          <div>
            <span className="block text-[10px] font-bold tracking-widest text-slate-400 uppercase">
              Policy Number
            </span>
            <p className="font-mono mt-1 text-sm font-medium text-[#0F172A]">
              {metrics.policy_number || "—"}
            </p>
          </div>
          <div>
            <span className="block text-[10px] font-bold tracking-widest text-slate-400 uppercase">
              Primary Hospital
            </span>
            <p className="mt-1 font-semibold text-[#0F172A]">
              {metrics.hospital_name || "—"}
            </p>
          </div>
          <div>
            <span className="block text-[10px] font-bold tracking-widest text-slate-400 uppercase">
              Admission — Discharge
            </span>
            <p className="font-mono mt-1 text-xs font-medium text-[#0F172A]">
              {metrics.admission_date || "—"} &rarr;{" "}
              {metrics.discharge_date || "—"}
            </p>
          </div>
        </div>
      </section>

      <section className="soft-shadow overflow-hidden rounded-xl border border-white bg-white">
        <div className="flex items-center justify-between border-b border-[#E8ECEF] bg-slate-50/60 px-6 py-4">
          <h3 className="flex items-center gap-2 font-bold text-[#0F172A]">
            <ClipboardCheck className="h-4.5 w-4.5 text-[#0F766E]" />
            Document Checklist
          </h3>
          <span className="font-mono text-xs text-slate-400">
            {metrics.confirmed_count} confirmed file(s)
          </span>
        </div>

        <div className="divide-y divide-slate-100">
          {metrics.checklist.map((item) => (
            <div
              key={item.doc_type}
              className="flex flex-wrap items-center justify-between gap-3 px-6 py-4"
            >
              <div className="flex items-center gap-3">
                {item.present ? (
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                ) : (
                  <XCircle className="h-5 w-5 shrink-0 text-slate-300" />
                )}
                <div>
                  <p className="text-sm font-semibold text-[#0F172A]">
                    {item.label}
                  </p>
                  {item.files.length > 0 && (
                    <p className="font-mono mt-0.5 text-xs text-slate-400">
                      {item.files.join(", ")}
                    </p>
                  )}
                </div>
              </div>

              <span
                className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                  item.present
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-slate-100 text-slate-500"
                }`}
              >
                {item.present ? `Confirmed (${item.count})` : "Not Uploaded"}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="soft-shadow overflow-hidden rounded-xl border border-white bg-white">
        <div className="flex items-center justify-between border-b border-[#E8ECEF] bg-slate-50/60 px-6 py-4">
          <h3 className="flex items-center gap-2 font-bold text-[#0F172A]">
            <IndianRupee className="h-4.5 w-4.5 text-[#0F766E]" />
            Confirmed Financial Totals
          </h3>
        </div>

        <div className="p-6">
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-100 bg-slate-50/50 p-4">
              <span className="block text-[10px] font-bold tracking-widest text-slate-400 uppercase">
                Hospital Bills Total
              </span>
              <p className="font-mono mt-1.5 text-lg font-bold text-[#0F172A]">
                {formatInr(metrics.hospital_bills_total)}
              </p>
            </div>

            <div className="rounded-xl border border-slate-100 bg-slate-50/50 p-4">
              <span className="block text-[10px] font-bold tracking-widest text-slate-400 uppercase">
                Pharmacy Bills Total
              </span>
              <p className="font-mono mt-1.5 text-lg font-bold text-[#0F172A]">
                {formatInr(metrics.pharmacy_bills_total)}
              </p>
            </div>

            <div className="rounded-xl border border-teal-100 bg-teal-50/40 p-4">
              <span className="block text-[10px] font-bold tracking-widest text-[#0F766E] uppercase">
                Combined Billed Total
              </span>
              <p className="font-mono mt-1.5 text-lg font-extrabold text-[#0F766E]">
                {formatInr(metrics.combined_billed_total)}
              </p>
            </div>

            <div className="rounded-xl border border-slate-100 bg-slate-50/50 p-4">
              <span className="block text-[10px] font-bold tracking-widest text-slate-400 uppercase">
                Confirmed Paid Receipts
              </span>
              <p className="font-mono mt-1.5 text-lg font-bold text-[#0F172A]">
                {formatInr(metrics.confirmed_receipts_total)}
              </p>
            </div>
          </div>

          {metrics.bill_rows.length > 0 && (
            <div className="mt-6 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E8ECEF] text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                    <th className="py-2.5 pr-4">Category</th>
                    <th className="py-2.5 pr-4">Document File</th>
                    <th className="py-2.5 pr-4">Bill / Receipt #</th>
                    <th className="py-2.5 pr-4">Date</th>
                    <th className="py-2.5 text-right">Confirmed Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {metrics.bill_rows.map((row, idx) => (
                    <tr key={idx}>
                      <td className="py-3 pr-4 font-semibold text-slate-700">
                        {row.category}
                      </td>
                      <td className="font-mono py-3 pr-4 text-slate-600">
                        {row.file}
                      </td>
                      <td className="font-mono py-3 pr-4 text-slate-700">
                        {row.identifier}
                      </td>
                      <td className="font-mono py-3 pr-4 text-slate-500">
                        {row.date}
                      </td>
                      <td className="font-mono py-3 text-right font-bold text-[#0F172A]">
                        {formatInr(row.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {metrics.total_issues_left > 0 && (
        <section className="soft-shadow overflow-hidden rounded-xl border border-white bg-white">
          <div className="border-b border-[#E8ECEF] bg-slate-50/60 px-6 py-4">
            <h3 className="font-bold text-[#0F172A]">
              Open Issues Summary ({metrics.total_issues_left})
            </h3>
          </div>
          <div className="divide-y divide-slate-100">
            {metrics.code_flags.map((fl) => (
              <div key={fl.id} className="p-5 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  {fl.severity === "please_check" ? (
                    <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900 uppercase">
                      <AlertTriangle className="h-3 w-3" />
                      Please check
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800 uppercase">
                      <AlertCircle className="h-3 w-3" />
                      Action Required
                    </span>
                  )}
                  <span className="text-sm font-bold text-[#0F172A]">
                    {fl.title}
                  </span>
                  <span className="font-mono text-slate-400">
                    ({fl.source_file}
                    {fl.page !== null ? ` · Page ${fl.page}` : ""})
                  </span>
                </div>
                <p className="mt-1.5 text-slate-600">{fl.reason}</p>
                <p className="mt-1 font-medium text-[#0F766E]">
                  Next: {fl.next_action}
                </p>
              </div>
            ))}

            {metrics.policy_flags.map((pf) => (
              <div key={pf.id} className="p-5 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-[#0F766E]">
                    {pf.clause_reference}
                  </span>
                  <span className="text-sm font-bold text-[#0F172A]">
                    {pf.title}
                  </span>
                  <span className="font-mono text-slate-400">
                    ({pf.policy_source_file} · Page {pf.policy_page})
                  </span>
                </div>
                <p className="mt-1.5 text-slate-600">{pf.reason}</p>
                <p className="mt-1 font-medium text-[#0F766E]">
                  Next: {pf.next_action}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="rounded-xl border border-rose-200 bg-rose-50/50 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-bold text-rose-950">
              Privacy &amp; Data Removal
            </h3>
            <p className="mt-1 max-w-xl text-xs text-rose-800/90">
              Finished preparing your reimbursement packet? Click &ldquo;Delete
              my case&rdquo; to permanently remove all uploaded PDFs, photos,
              and extracted records from server storage and Firestore.
            </p>
          </div>
          <button
            type="button"
            disabled={deletingCase}
            onClick={onDeleteCase}
            className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-5 py-3 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
          >
            <Trash2 className="h-4 w-4" />
            {deletingCase ? "Deleting…" : "Delete my case"}
          </button>
        </div>
      </section>

      <div className="flex items-center justify-start border-t border-[#E8ECEF] pt-8">
        <button
          type="button"
          onClick={onBackToChecks}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#E8ECEF] bg-white px-8 py-4 text-sm font-bold text-slate-600 transition-colors hover:bg-slate-50 sm:w-auto"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Checks &amp; Policy
        </button>
      </div>
    </div>
  );
};
