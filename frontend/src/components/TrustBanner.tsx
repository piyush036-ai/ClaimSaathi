import React from "react";
import { ShieldCheck } from "lucide-react";

export const TrustBanner: React.FC = () => {
  return (
    <div
      style={{ viewTransitionName: "trust-banner" }}
      className="sticky top-0 z-50 flex items-center justify-center gap-2 bg-[#0F172A] px-4 py-2 text-center text-xs font-medium text-white sm:px-6"
    >
      <ShieldCheck className="h-4 w-4 shrink-0 text-teal-400" />
      <span className="tracking-wide opacity-90">
        Pre-submission paperwork check only — ClaimSaathi never approves claims,
        predicts payouts, or gives medical advice.
      </span>
    </div>
  );
};
