import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileCheck,
  FileCheck2,
  FileStack,
  Filter,
  Lock,
  Microscope,
  ScanEye,
  ShieldAlert,
  Sparkles,
  UploadCloud,
} from "lucide-react";

interface LandingPageProps {
  existingDocCount: number;
  onStartWorkspace: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  existingDocCount,
  onStartWorkspace,
}) => {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 40);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const primaryLabel =
    existingDocCount > 0
      ? `Resume Claim Check (${existingDocCount} file${existingDocCount > 1 ? "s" : ""})`
      : "Start Claim Check";

  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC] text-[#0F172A]">
      <header
        style={{ viewTransitionName: "app-header" }}
        className={`glass sticky top-8 z-40 flex items-center justify-between border-b border-slate-100 px-5 transition-all duration-300 sm:px-8 ${
          scrolled ? "soft-shadow py-3" : "py-4"
        }`}
      >
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0F766E] shadow-lg shadow-teal-900/10">
            <FileCheck2 className="h-5 w-5 text-white" />
          </div>
          <span className="font-display text-2xl font-extrabold tracking-tight text-[#0F766E]">
            ClaimSaathi
          </span>
        </div>

        <nav className="hidden items-center gap-8 md:flex">
          <a
            href="#features"
            className="text-sm font-semibold text-slate-600 transition-colors hover:text-[#0F766E]"
          >
            Features
          </a>
          <a
            href="#how-it-works"
            className="text-sm font-semibold text-slate-600 transition-colors hover:text-[#0F766E]"
          >
            How It Works
          </a>
          <a
            href="#privacy"
            className="text-sm font-semibold text-slate-600 transition-colors hover:text-[#0F766E]"
          >
            Privacy &amp; Scope
          </a>
        </nav>

        <div className="flex items-center gap-3">
          <button
            type="button"
            id="header-get-started"
            onClick={onStartWorkspace}
            className="soft-shadow rounded-xl bg-[#0F766E] px-5 py-2.5 text-xs font-bold text-white transition-all hover:scale-[1.02] hover:bg-[#0D5E58] active:scale-[0.98] sm:px-6 sm:text-sm"
          >
            {existingDocCount > 0 ? "Open Workspace" : "Get Started"}
          </button>
        </div>
      </header>

      <main style={{ viewTransitionName: "main-content" }} className="flex-1">
        <section className="hero-gradient overflow-hidden px-5 py-16 sm:px-8 sm:py-24">
          <div className="mx-auto flex max-w-7xl flex-col items-center gap-14 lg:flex-row lg:gap-16">
            <div className="animate-fade-in flex-1 text-center lg:text-left">
              <span className="mb-7 inline-flex items-center gap-2 rounded-full border border-teal-100 bg-teal-50 px-4 py-1.5 text-xs font-bold text-[#0F766E]">
                <Sparkles className="h-3.5 w-3.5" />
                AI reads, code checks, you decide.
              </span>

              <h1 className="font-display mb-7 text-4xl leading-[1.1] font-extrabold tracking-tight text-[#0F172A] sm:text-5xl lg:text-6xl">
                AI Reads Your Bills,
                <br />
                <span className="text-[#0F766E]">Code Checks,</span> You
                Decide.
              </h1>

              <p className="mx-auto mb-9 max-w-2xl text-base leading-relaxed text-slate-500 sm:text-lg lg:mx-0 lg:text-xl">
                Check your health insurance reimbursement file before submitting
                it. Spot missing receipts, name or date mismatches, unprescribed
                medicines, billing math errors, and policy sub-limits — then
                export one ordered PDF claim packet.
              </p>

              <div className="flex flex-col items-center justify-center gap-4 sm:flex-row lg:justify-start">
                <button
                  type="button"
                  id="hero-cta-primary"
                  onClick={onStartWorkspace}
                  className="soft-shadow flex w-full items-center justify-center gap-3 rounded-xl bg-[#0F766E] px-9 py-4 font-bold text-white transition-all hover:bg-[#0D5E58] sm:w-auto"
                >
                  {primaryLabel}
                  <ArrowRight className="h-5 w-5" />
                </button>

                <a
                  href="#how-it-works"
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-9 py-4 font-bold text-slate-600 transition-all hover:bg-slate-50 sm:w-auto"
                >
                  How It Works
                </a>
              </div>

              <div className="mt-9 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-semibold text-slate-400 lg:justify-start">
                <span>PDF, JPG &amp; PNG + Live Camera</span>
                <span>&bull;</span>
                <span>English &amp; मराठी Hospital Notes</span>
                <span>&bull;</span>
                <span>One-Click Delete Case</span>
              </div>
            </div>

            <div
              className="animate-fade-in relative w-full max-w-xl flex-1"
              style={{ animationDelay: "0.15s" }}
            >
              <div className="soft-shadow relative z-10 rounded-2xl border border-white bg-white p-4 transition-transform duration-500 lg:rotate-1 lg:p-6 lg:hover:rotate-0">
                <div className="overflow-hidden rounded-xl border border-slate-100 bg-slate-50">
                  <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3.5">
                    <div className="flex gap-1.5">
                      <div className="h-3 w-3 rounded-full bg-rose-400" />
                      <div className="h-3 w-3 rounded-full bg-amber-400" />
                      <div className="h-3 w-3 rounded-full bg-emerald-400" />
                    </div>
                    <div className="font-mono text-[10px] font-bold tracking-widest text-slate-400 uppercase">
                      PRE-SUBMISSION CHECK PREVIEW
                    </div>
                    <div className="w-8" />
                  </div>

                  <div className="space-y-3.5 p-5">
                    <div className="rounded-lg border border-rose-200 bg-white p-3.5 border-l-4 border-l-rose-500">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#0F172A]">
                          Pharmacy Bill Has No Payment Receipt
                        </span>
                        <span className="rounded bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700 uppercase">
                          Action Required
                        </span>
                      </div>
                      <p className="font-mono mt-1.5 text-[11px] text-slate-500">
                        pharmacy_bill.pdf &bull; Page 1 &bull; &ldquo;Total
                        Amount: INR 870.00&rdquo;
                      </p>
                    </div>

                    <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-3.5 border-l-4 border-l-amber-500">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#0F172A]">
                          Near-Match Medicine Spelling
                        </span>
                        <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                          <AlertTriangle className="h-3 w-3" />
                          Please check
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-600">
                        Near matches are never auto-confirmed — you review and
                        decide.
                      </p>
                    </div>

                    <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50/80 p-3.5">
                      <div className="flex items-center gap-2.5">
                        <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600" />
                        <span className="text-xs font-bold text-emerald-900">
                          Merged Claim Packet PDF (TPA Order)
                        </span>
                      </div>
                      <FileStack className="h-4 w-4 text-[#0F766E]" />
                    </div>
                  </div>
                </div>
              </div>

              <div className="pointer-events-none absolute -top-6 -right-6 h-32 w-32 rounded-full bg-teal-500/10 blur-3xl" />
              <div className="pointer-events-none absolute -bottom-10 -left-10 h-40 w-40 rounded-full bg-emerald-500/10 blur-3xl" />
            </div>
          </div>
        </section>

        <section id="features" className="bg-white px-5 py-20 sm:px-8 sm:py-24">
          <div className="mx-auto max-w-7xl">
            <div className="mb-16 text-center">
              <h2 className="font-display mb-4 text-3xl font-extrabold text-[#0F172A] sm:text-4xl">
                Built for Indian Reimbursement Paperwork
              </h2>
              <p className="mx-auto max-w-2xl text-slate-500">
                Every extracted value is confirmed by you before rule-based code
                checks run — with exact file, page, and line traceability.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
              <div className="soft-shadow-hover group rounded-2xl border-l-4 border-l-emerald-500 bg-slate-50 p-8 transition-all">
                <div className="soft-shadow mb-6 flex h-12 w-12 items-center justify-center rounded-xl bg-white text-[#0F766E] transition-transform group-hover:scale-110">
                  <Microscope className="h-6 w-6" />
                </div>
                <h3 className="mb-3 text-xl font-bold text-[#0F172A]">
                  Traceable Multimodal Extraction
                </h3>
                <p className="leading-relaxed text-slate-500">
                  Reads PDFs and phone photos of policies, hospital bills,
                  discharge summaries, prescriptions, and receipts. Unreadable
                  text stays <code className="font-mono text-xs">null</code> and
                  is marked <strong>Please check</strong> — never guessed.
                </p>
              </div>

              <div className="soft-shadow-hover group rounded-2xl border-l-4 border-l-emerald-500 bg-slate-50 p-8 transition-all">
                <div className="soft-shadow mb-6 flex h-12 w-12 items-center justify-center rounded-xl bg-white text-[#0F766E] transition-transform group-hover:scale-110">
                  <ShieldAlert className="h-6 w-6" />
                </div>
                <h3 className="mb-3 text-xl font-bold text-[#0F172A]">
                  Deterministic Code Checks &amp; Policy Quotes
                </h3>
                <p className="leading-relaxed text-slate-500">
                  Code checks catch missing receipts, name/date mismatches,
                  unprescribed medicines, double billing, and total math errors,
                  while direct policy review quotes relevant sub-limit or
                  exclusion clauses with page numbers.
                </p>
              </div>

              <div className="soft-shadow-hover group rounded-2xl border-l-4 border-l-emerald-500 bg-slate-50 p-8 transition-all">
                <div className="soft-shadow mb-6 flex h-12 w-12 items-center justify-center rounded-xl bg-white text-[#0F766E] transition-transform group-hover:scale-110">
                  <FileStack className="h-6 w-6" />
                </div>
                <h3 className="mb-3 text-xl font-bold text-[#0F172A]">
                  Inline Fix, Hospital Notes &amp; Merged PDF Packet
                </h3>
                <p className="leading-relaxed text-slate-500">
                  Upload missing papers directly inside a flag to recheck only
                  what changed, draft polite correction notes in English or
                  मराठी, and compile all confirmed files into one TPA-ordered
                  PDF packet.
                </p>
              </div>

              <div className="soft-shadow-hover group rounded-2xl border-l-4 border-l-emerald-500 bg-slate-50 p-8 transition-all">
                <div className="soft-shadow mb-6 flex h-12 w-12 items-center justify-center rounded-xl bg-white text-[#0F766E] transition-transform group-hover:scale-110">
                  <Lock className="h-6 w-6" />
                </div>
                <h3 className="mb-3 text-xl font-bold text-[#0F172A]">
                  Session Isolation &amp; One-Click Delete
                </h3>
                <p className="leading-relaxed text-slate-500">
                  Anonymous sign-in isolates your case so only your session can
                  access your files. Document contents are never logged, and{" "}
                  <strong>Delete my case</strong> permanently removes your files
                  and records.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section
          id="how-it-works"
          className="bg-[#F8FAFC] px-5 py-20 sm:px-8 sm:py-24"
        >
          <div className="mx-auto max-w-7xl">
            <div className="mb-16 text-center">
              <h2 className="font-display mb-4 text-3xl font-extrabold text-[#0F172A] sm:text-4xl">
                How It Works
              </h2>
              <p className="text-slate-500">
                From scattered hospital papers to an indexed claim packet in 4
                steps.
              </p>
            </div>

            <div className="relative flex flex-col justify-between gap-12 md:flex-row">
              <div className="absolute top-12 left-0 hidden h-1 w-full bg-slate-200 md:block" />

              <div className="group relative flex flex-1 flex-col items-center text-center">
                <div className="soft-shadow z-10 mb-6 flex h-24 w-24 items-center justify-center rounded-full border-4 border-slate-50 bg-white transition-all group-hover:border-[#0F766E]">
                  <UploadCloud className="h-8 w-8 text-slate-400 transition-colors group-hover:text-[#0F766E]" />
                </div>
                <h4 className="mb-2 text-lg font-bold text-[#0F172A]">
                  1. Upload &amp; Classify
                </h4>
                <p className="text-sm text-slate-500">
                  Drop PDFs or capture photos of your policy, bills, summary,
                  prescriptions, and receipts.
                </p>
              </div>

              <div className="group relative flex flex-1 flex-col items-center text-center">
                <div className="soft-shadow z-10 mb-6 flex h-24 w-24 items-center justify-center rounded-full border-4 border-slate-50 bg-white transition-all group-hover:border-[#0F766E]">
                  <Filter className="h-8 w-8 text-slate-400 transition-colors group-hover:text-[#0F766E]" />
                </div>
                <h4 className="mb-2 text-lg font-bold text-[#0F172A]">
                  2. Review &amp; Confirm
                </h4>
                <p className="text-sm text-slate-500">
                  Verify extracted fields, edit any misread values, and check
                  items marked Please check.
                </p>
              </div>

              <div className="group relative flex flex-1 flex-col items-center text-center">
                <div className="soft-shadow z-10 mb-6 flex h-24 w-24 items-center justify-center rounded-full border-4 border-slate-50 bg-white transition-all group-hover:border-[#0F766E]">
                  <ScanEye className="h-8 w-8 text-slate-400 transition-colors group-hover:text-[#0F766E]" />
                </div>
                <h4 className="mb-2 text-lg font-bold text-[#0F172A]">
                  3. Check &amp; Fix Inline
                </h4>
                <p className="text-sm text-slate-500">
                  Inspect traceable flags, upload missing papers inside the
                  flag, or copy an English/Marathi hospital note.
                </p>
              </div>

              <div className="group relative flex flex-1 flex-col items-center text-center">
                <div className="soft-shadow z-10 mb-6 flex h-24 w-24 items-center justify-center rounded-full border-4 border-slate-50 bg-white transition-all group-hover:border-[#0F766E]">
                  <FileCheck className="h-8 w-8 text-slate-400 transition-colors group-hover:text-[#0F766E]" />
                </div>
                <h4 className="mb-2 text-lg font-bold text-[#0F172A]">
                  4. Export &amp; Delete
                </h4>
                <p className="text-sm text-slate-500">
                  Download your Check Summary or single Merged Claim Packet PDF,
                  then delete your case when done.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section
          id="privacy"
          className="bg-[#0F766E] px-5 py-20 sm:px-8 sm:py-24"
        >
          <div className="mx-auto max-w-4xl text-center text-white">
            <h2 className="font-display mb-6 text-3xl font-extrabold sm:text-4xl">
              Ready to check your medical claim file?
            </h2>
            <p className="mx-auto mb-10 max-w-2xl text-base text-teal-50 opacity-90 sm:text-lg">
              No account registration required. Upload your claim files in an
              isolated session, verify every flag yourself, and delete your data
              anytime.
            </p>
            <div className="flex flex-col items-center justify-center gap-4 sm:flex-row">
              <button
                type="button"
                id="cta-bottom-primary"
                onClick={onStartWorkspace}
                className="soft-shadow w-full rounded-xl bg-white px-10 py-4 font-bold text-[#0F766E] transition-all hover:bg-teal-50 sm:w-auto"
              >
                {primaryLabel}
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-100 bg-white px-5 pt-14 pb-10 sm:px-8">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-8 pb-10 md:flex-row md:items-center">
          <div>
            <div className="mb-3 flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0F766E]">
                <FileCheck2 className="h-4.5 w-4.5 text-white" />
              </div>
              <span className="font-display text-xl font-extrabold tracking-tight text-[#0F766E]">
                ClaimSaathi
              </span>
            </div>
            <p className="max-w-md text-xs leading-relaxed text-slate-500">
              AI reads, code checks, you decide. Pre-submission health insurance
              reimbursement paperwork checker for families.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs font-semibold text-slate-500">
            <a href="#features" className="hover:text-[#0F766E]">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-[#0F766E]">
              How It Works
            </a>
            <a href="#privacy" className="hover:text-[#0F766E]">
              Privacy
            </a>
            <button
              type="button"
              onClick={onStartWorkspace}
              className="font-bold text-[#0F766E] hover:underline"
            >
              Open Claim Checker
            </button>
          </div>
        </div>

        <div className="mx-auto max-w-7xl border-t border-slate-100 pt-6">
          <p className="text-center text-xs text-slate-400">
            &copy; 2026 ClaimSaathi
          </p>
          <p className="mx-auto mt-3 max-w-4xl text-center text-[11px] leading-relaxed text-slate-400">
            Disclaimer: ClaimSaathi is a pre-submission paperwork verification
            tool. We are not an insurance company, TPA, broker, or hospital.
            ClaimSaathi never approves claims, predicts payout amounts, or
            provides medical advice; final submission and insurer decisions rest
            with you and your insurer.
          </p>
        </div>
      </footer>
    </div>
  );
};
