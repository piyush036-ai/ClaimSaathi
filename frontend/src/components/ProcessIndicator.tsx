import React from "react";
import { Check, Loader2 } from "lucide-react";

export interface WorkflowStageItem {
  id: string;
  stepNumber: number;
  label: string;
  unlocked: boolean;
  completed: boolean;
  busy?: boolean;
}

interface ProcessIndicatorProps {
  stages: WorkflowStageItem[];
  activeStageId: string;
  onSelectStage: (stageId: string) => void;
}

export const ProcessIndicator: React.FC<ProcessIndicatorProps> = ({
  stages,
  activeStageId,
  onSelectStage,
}) => {
  const activeIdx = Math.max(
    0,
    stages.findIndex((s) => s.id === activeStageId)
  );
  const currentStep = activeIdx + 1;

  return (
    <div className="mx-auto mb-10 max-w-4xl sm:mb-14">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[10px] font-bold tracking-[0.1em] text-slate-400 uppercase">
          Agent Workflow
        </span>
        <span className="rounded-full bg-teal-50 px-3 py-1 text-[11px] font-bold text-[#0F766E]">
          Step {currentStep} of {stages.length}
        </span>
      </div>

      <div className="relative flex items-center justify-between">
        <div className="absolute top-4.5 left-0 -z-0 h-[1px] w-full bg-[#E8ECEF]" />

        {stages.map((stage) => {
          const isActive = stage.id === activeStageId;
          const isDone = stage.completed && !isActive;

          return (
            <button
              key={stage.id}
              type="button"
              disabled={!stage.unlocked}
              onClick={() => stage.unlocked && onSelectStage(stage.id)}
              className={`relative z-10 flex flex-col items-center focus:outline-none ${
                stage.unlocked
                  ? "cursor-pointer"
                  : "cursor-not-allowed opacity-60"
              }`}
            >
              <div
                className={`flex h-9 w-9 items-center justify-center rounded-full transition-all duration-300 ${
                  isActive
                    ? "bg-[#0F766E] text-white shadow-md shadow-teal-900/15"
                    : isDone
                      ? "border border-emerald-200 bg-emerald-50 text-emerald-600"
                      : "border border-[#CBD5E1] bg-white text-slate-400"
                }`}
              >
                {stage.busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : isDone ? (
                  <Check className="h-4 w-4 stroke-[2.5]" />
                ) : (
                  <span
                    className={`text-sm ${
                      isActive ? "font-bold" : "font-medium"
                    }`}
                  >
                    {stage.stepNumber}
                  </span>
                )}
              </div>
              <span
                className={`mt-2.5 bg-[#F8FAFC] px-2 text-[11px] ${
                  isActive
                    ? "font-bold text-[#0F766E]"
                    : isDone
                      ? "font-semibold text-emerald-700"
                      : "font-medium text-slate-400"
                }`}
              >
                {stage.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
