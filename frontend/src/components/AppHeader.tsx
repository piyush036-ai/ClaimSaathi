import React from "react";
import { FileCheck2, Trash2 } from "lucide-react";

interface AppHeaderProps {
  uid: string | null;
  pageTitle: string;
  hasCaseData: boolean;
  deletingCase: boolean;
  onDeleteCase: () => void;
  onLogoClick?: () => void;
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  uid,
  pageTitle,
  hasCaseData,
  deletingCase,
  onDeleteCase,
  onLogoClick,
}) => {
  return (
    <header
      style={{ viewTransitionName: "app-header" }}
      className="sticky top-8 z-40 flex flex-wrap items-center justify-between gap-3 border-b border-[#E8ECEF] bg-white/95 px-4 py-4 shadow-xs backdrop-blur-md sm:px-8 sm:py-5"
    >
      <button
        type="button"
        title="Back to Home"
        onClick={onLogoClick}
        className="flex cursor-pointer items-center gap-3 text-left focus:outline-none"
      >
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0F766E] shadow-lg shadow-teal-900/10">
          <FileCheck2 className="h-5 w-5 text-white" />
        </div>
        <div>
          <span className="font-display block text-xl font-extrabold tracking-tight text-[#0F766E] sm:text-2xl leading-none">
            ClaimSaathi
          </span>
          <span className="mt-0.5 block text-[11px] font-medium text-slate-400">
            AI reads, code checks, you decide.
          </span>
        </div>
      </button>

      <div className="hidden lg:block">
        <h1 className="font-display text-base font-semibold text-[#0F172A]">
          {pageTitle}
        </h1>
      </div>

      <div className="flex items-center gap-3 sm:gap-5">
        {uid && (
          <div
            title={`Anonymous Firebase UID: ${uid}`}
            className="hidden items-center gap-2 rounded-full border border-[#E8ECEF] bg-slate-50 px-3.5 py-1.5 md:flex"
          >
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            <span className="font-mono text-[11px] font-medium tracking-tight text-slate-500">
              anon_{uid.slice(0, 8)}
            </span>
          </div>
        )}

        {hasCaseData && (
          <button
            type="button"
            id="header-delete-case"
            disabled={deletingCase}
            onClick={onDeleteCase}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-rose-500 transition-colors hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50 sm:text-sm"
          >
            <Trash2 className="h-4 w-4" />
            {deletingCase ? "Deleting…" : "Delete my case"}
          </button>
        )}
      </div>
    </header>
  );
};
