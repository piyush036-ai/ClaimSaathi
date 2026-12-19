import React, { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Check,
  Copy,
  Loader2,
  MessageSquareText,
  RefreshCw,
  X,
} from "lucide-react";
import { generateHospitalNote } from "../api";
import type { NoteLanguage } from "../types";

interface HospitalNoteModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const HospitalNoteModal: React.FC<HospitalNoteModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [language, setLanguage] = useState<NoteLanguage>("en");
  const [notesByLang, setNotesByLang] = useState<{
    en?: string;
    mr?: string;
  }>({});
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const fetchNote = useCallback(async (lang: NoteLanguage) => {
    setLoading(true);
    setErrorMsg(null);
    setCopied(false);
    try {
      const res = await generateHospitalNote(lang);
      setNotesByLang((prev) => ({ ...prev, [lang]: res.note_text }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    if (notesByLang[language] === undefined && !loading) {
      void fetchNote(language);
    }
  }, [isOpen, language, notesByLang, loading, fetchNote]);

  const currentText = notesByLang[language] ?? "";

  const handleCopy = async () => {
    if (!currentText) return;
    try {
      await navigator.clipboard.writeText(currentText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(`Clipboard copy failed: ${msg}`);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Ask Hospital or Pharmacy"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4 backdrop-blur-xs"
    >
      <div className="soft-shadow w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-[#E8ECEF] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <MessageSquareText className="h-5 w-5 text-[#0F766E]" />
            <div>
              <h3 className="font-display text-base font-bold text-[#0F172A]">
                Ask Hospital / Pharmacy
              </h3>
              <p className="text-xs text-slate-400">
                Editable request note based on your confirmed claim issues
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-xl border border-[#E8ECEF] bg-slate-50 p-1">
              <button
                type="button"
                disabled={loading}
                onClick={() => setLanguage("en")}
                className={`rounded-lg px-4 py-1.5 text-xs font-bold transition-colors ${
                  language === "en"
                    ? "bg-[#0F766E] text-white shadow-xs"
                    : "text-slate-600 hover:text-[#0F172A]"
                }`}
              >
                English
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => setLanguage("mr")}
                className={`rounded-lg px-4 py-1.5 text-xs font-bold transition-colors ${
                  language === "mr"
                    ? "bg-[#0F766E] text-white shadow-xs"
                    : "text-slate-600 hover:text-[#0F172A]"
                }`}
              >
                मराठी (Marathi)
              </button>
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={() => void fetchNote(language)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8ECEF] bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
              />
              Regenerate
            </button>
          </div>

          {errorMsg && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-900">
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span className="break-words">{errorMsg}</span>
              </div>
              <button
                type="button"
                onClick={() => void fetchNote(language)}
                className="rounded-lg bg-rose-600 px-3 py-1.5 font-bold text-white hover:bg-rose-700"
              >
                Retry
              </button>
            </div>
          )}

          {loading ? (
            <div className="flex h-56 flex-col items-center justify-center gap-2 rounded-xl border border-[#E8ECEF] bg-slate-50 text-xs font-semibold text-[#0F766E]">
              <Loader2 className="h-6 w-6 animate-spin" />
              Drafting {language === "mr" ? "Marathi" : "English"} request note…
            </div>
          ) : (
            <div>
              <label
                htmlFor="hospital-note-textarea"
                className="mb-1.5 block text-[10px] font-bold tracking-widest text-slate-400 uppercase"
              >
                Request Note (Edit freely before copying)
              </label>
              <textarea
                id="hospital-note-textarea"
                rows={9}
                value={currentText}
                onChange={(e) =>
                  setNotesByLang((prev) => ({
                    ...prev,
                    [language]: e.target.value,
                  }))
                }
                className="w-full rounded-xl border border-[#E8ECEF] bg-slate-50/40 p-4 text-sm leading-relaxed text-[#0F172A] focus:border-[#0F766E] focus:bg-white focus:outline-none"
              />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E8ECEF] bg-slate-50 px-6 py-4">
          <span className="text-xs text-slate-400">
            Share at the hospital billing/records desk, pharmacy, or via
            WhatsApp/email.
          </span>

          <div className="ml-auto flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#E8ECEF] bg-white px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100"
            >
              Close
            </button>
            <button
              type="button"
              disabled={loading || !currentText.trim()}
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0F766E] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#0D5E58] disabled:opacity-40"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4" />
                  Copied!
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  Copy Note
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
