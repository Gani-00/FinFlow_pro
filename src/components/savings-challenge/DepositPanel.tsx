import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  CalendarPlus,
  CheckCircle2,
  Clock,
  Info,
  Lock,
  Plus,
  RefreshCw,
  ShieldCheck,
  X,
  AlertCircle,
} from "lucide-react";
import { DayView } from "../../types/savingsChallenge";
import {
  formatINR,
  MAX_NOTE_LENGTH,
  QUICK_DEPOSIT_AMOUNTS,
  validateDepositAmount,
} from "../../utils/savingsChallengeMath";
import { createDepositRequestId } from "../../services/savingsChallengeService";

interface DepositPanelProps {
  day: DayView;
  unlocked: boolean;
  isSubmitting: boolean;
  submitError: string | null;
  onClearError: () => void;
  onConfirmDeposit: (params: {
    requestId: string;
    dayNumber: number;
    amount: number;
    note?: string;
  }) => Promise<boolean>;
  prefillAmount?: number | null;
  onPrefillConsumed?: () => void;
  isMobileOpen: boolean;
  onMobileClose: () => void;
  onSaveLaterNotice?: () => void;
}

interface PendingConfirmation {
  requestId: string;
  amount: number;
  note: string;
}

function DepositPanelContent({
  day,
  unlocked,
  isSubmitting,
  submitError,
  onClearError,
  onConfirmDeposit,
  prefillAmount,
  onPrefillConsumed,
  onSaveLater,
  isSheet = false,
}: Omit<DepositPanelProps, "isMobileOpen" | "onMobileClose" | "onSaveLaterNotice"> & {
  onSaveLater: () => void;
  isSheet?: boolean;
}) {
  const [customInput, setCustomInput] = useState("");
  const [note, setNote] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<PendingConfirmation | null>(null);

  // Reset form state whenever selected day changes
  useEffect(() => {
    setCustomInput("");
    setNote("");
    setValidationError(null);
    setConfirmation(null);
    onClearError();
  }, [day.dayNumber, onClearError]);

  // Apply smart finder prefill if requested
  useEffect(() => {
    if (prefillAmount && prefillAmount > 0 && day.remainingAmount > 0) {
      const capped = Math.min(prefillAmount, day.remainingAmount);
      setCustomInput(String(capped));
      setValidationError(null);
      setConfirmation(null);
      onPrefillConsumed?.();
    }
  }, [prefillAmount, day.remainingAmount, onPrefillConsumed]);

  const isCompleted = day.status === "completed" || day.remainingAmount <= 0;
  const actionsDisabled = !unlocked || isCompleted || isSubmitting;

  const openConfirmation = (amountToSave: number) => {
    if (!unlocked || isCompleted) return;
    onClearError();
    const check = validateDepositAmount(String(amountToSave), day.remainingAmount);
    if (!check.valid || !check.amount) {
      setValidationError(check.error || "Invalid amount.");
      return;
    }
    setValidationError(null);
    // Generate requestId ONCE per confirmation so retries / double-clicks cannot duplicate!
    setConfirmation({
      requestId: createDepositRequestId(),
      amount: check.amount,
      note: note.trim().slice(0, MAX_NOTE_LENGTH),
    });
  };

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!unlocked || isCompleted) return;
    onClearError();
    const check = validateDepositAmount(customInput, day.remainingAmount);
    if (!check.valid || !check.amount) {
      setValidationError(check.error || "Invalid amount.");
      return;
    }
    setValidationError(null);
    setConfirmation({
      requestId: createDepositRequestId(),
      amount: check.amount,
      note: note.trim().slice(0, MAX_NOTE_LENGTH),
    });
  };

  const handleExecuteConfirm = async () => {
    if (!confirmation || isSubmitting || !unlocked) return;
    const ok = await onConfirmDeposit({
      requestId: confirmation.requestId,
      dayNumber: day.dayNumber,
      amount: confirmation.amount,
      note: confirmation.note || undefined,
    });
    if (ok) {
      setConfirmation(null);
      setCustomInput("");
      setNote("");
      setValidationError(null);
    }
  };

  const handleSaveLaterClick = () => {
    setCustomInput("");
    setNote("");
    setValidationError(null);
    setConfirmation(null);
    onSaveLater();
  };

  const progressRounded = day.progressPercent.toFixed(2);
  const parsedCustom = /^\d+$/.test(customInput.trim()) ? Number(customInput.trim()) : 0;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-sm shadow-violet-500/25">
            <CalendarPlus size={19} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-violet-700 dark:text-violet-300">
                Add Savings
              </span>
              {!unlocked && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-200 text-[10px] font-bold">
                  <Lock size={10} />
                  Preview Mode
                </span>
              )}
              {unlocked && isCompleted && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                  <CheckCircle2 size={10} />
                  Completed
                </span>
              )}
            </div>
            <h3 className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight">
              Day {day.dayNumber}
            </h3>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {day.dateLabel}
            </p>
          </div>
        </div>

        {isSheet && (
          <button
            type="button"
            onClick={handleSaveLaterClick}
            aria-label="Close deposit sheet"
            className="min-w-[44px] min-h-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X size={20} />
          </button>
        )}
      </div>

      {/* Clear 3-Metric Summary: Required / Saved / Remaining */}
      <div className="grid grid-cols-3 gap-2">
        <div className="p-2.5 sm:p-3 rounded-2xl bg-violet-50/80 dark:bg-slate-800/80 border border-violet-100 dark:border-slate-700 min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Required
          </p>
          <p className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight truncate">
            {formatINR(day.requiredAmount)}
          </p>
        </div>
        <div className="p-2.5 sm:p-3 rounded-2xl bg-emerald-50/80 dark:bg-emerald-500/10 border border-emerald-100 dark:border-emerald-500/25 min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700/80 dark:text-emerald-300/80">
            Saved
          </p>
          <p className="text-base sm:text-lg font-extrabold text-emerald-600 dark:text-emerald-400 tracking-tight truncate">
            {formatINR(day.savedAmount)}
          </p>
        </div>
        <div className="p-2.5 sm:p-3 rounded-2xl bg-blue-50/80 dark:bg-blue-500/10 border border-blue-100 dark:border-blue-500/25 min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-wider text-blue-700/80 dark:text-blue-300/80">
            Remaining
          </p>
          <p className="text-base sm:text-lg font-extrabold text-violet-700 dark:text-violet-300 tracking-tight truncate">
            {formatINR(day.remainingAmount)}
          </p>
        </div>
      </div>

      {/* Day Progress Bar */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[11px] font-bold">
          <span className="text-slate-500 dark:text-slate-400">Day Progress</span>
          <span className="text-slate-800 dark:text-slate-200 tabular-nums">{progressRounded}%</span>
        </div>
        <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              isCompleted
                ? "bg-emerald-500"
                : day.status === "partial"
                ? "bg-gradient-to-r from-amber-400 to-orange-500"
                : "bg-slate-300 dark:bg-slate-600"
            }`}
            style={{ width: `${Math.min(100, day.progressPercent)}%` }}
          />
        </div>
      </div>

      {/* Preview Mode Banner (Shown BEFORE Jan 1, 2027 12:00 AM IST — form stays visible below!) */}
      {!unlocked && (
        <div className="p-3 rounded-2xl bg-indigo-50/95 dark:bg-indigo-500/15 border border-indigo-200/80 dark:border-indigo-500/30 flex items-start gap-2.5">
          <Lock size={15} className="text-indigo-700 dark:text-indigo-300 shrink-0 mt-0.5" />
          <p className="text-[11px] font-semibold leading-relaxed text-indigo-800 dark:text-indigo-200">
            Preview only — deposits unlock automatically on{" "}
            <strong>1 January 2027 at 12:00 AM IST</strong>. You can explore every day now; actions below turn active once unlocked.
          </p>
        </div>
      )}

      {/* Completed Day Banner */}
      {unlocked && isCompleted && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35 flex items-start gap-2.5">
          <CheckCircle2 size={18} className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="text-xs font-extrabold text-emerald-800 dark:text-emerald-200">
              Day {day.dayNumber} is Completed!
            </p>
            <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300/90">
              Full {formatINR(day.requiredAmount)} recorded. Completed days accept no additional deposits.
            </p>
          </div>
        </div>
      )}

      {/* Confirmation Step (when unlocked and user chose an amount) */}
      {unlocked && !isCompleted && confirmation ? (
        <div className="p-4 rounded-2xl bg-violet-50 dark:bg-violet-500/10 border-2 border-violet-300 dark:border-violet-500/50 space-y-3.5">
          <div className="flex items-center gap-2 text-violet-800 dark:text-violet-200 font-extrabold text-sm">
            <ShieldCheck size={18} />
            <span>Confirm Savings Deposit</span>
          </div>

          <div className="space-y-1.5 text-sm bg-white dark:bg-slate-800 rounded-xl p-3 border border-violet-100 dark:border-slate-700">
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400 font-medium">Day</span>
              <span className="font-bold text-slate-900 dark:text-white">Day {day.dayNumber}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400 font-medium">Date</span>
              <span className="font-bold text-slate-900 dark:text-white">{day.dateLabel}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400 font-medium">Deposit Amount</span>
              <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                {formatINR(confirmation.amount)}
              </span>
            </div>
            {confirmation.note && (
              <div className="pt-1.5 mt-1.5 border-t border-slate-100 dark:border-slate-700">
                <span className="text-[11px] font-semibold text-slate-400 block">Note</span>
                <span className="text-xs font-medium text-slate-700 dark:text-slate-200 break-words">
                  {confirmation.note}
                </span>
              </div>
            )}
          </div>

          {submitError && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/35 text-xs font-semibold text-rose-700 dark:text-rose-200 flex items-start gap-2"
            >
              <AlertCircle size={15} className="shrink-0 mt-0.5" />
              <span>{submitError}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => {
                setConfirmation(null);
                onClearError();
              }}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 cursor-pointer"
            >
              Back
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleExecuteConfirm}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#7c3aed] to-[#4f46e5] text-white text-xs font-extrabold shadow-md shadow-violet-500/20 hover:opacity-95 disabled:opacity-55 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <RefreshCw size={14} className="animate-spin" />
                  <span>Saving...</span>
                </>
              ) : submitError ? (
                <>
                  <RefreshCw size={14} />
                  <span>Retry Save</span>
                </>
              ) : (
                <span>Confirm {formatINR(confirmation.amount)}</span>
              )}
            </button>
          </div>
        </div>
      ) : (
        /* Entry Form (ALWAYS visible — disabled cleanly in Preview Mode or on Completed days) */
        <form onSubmit={handleCustomSubmit} className="space-y-3.5" noValidate>
          {/* Quick Deposit Buttons */}
          <div className="space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Quick Deposit
            </p>
            <div className="grid grid-cols-4 gap-2">
              {QUICK_DEPOSIT_AMOUNTS.map((amt) => {
                const disabled = actionsDisabled || amt > day.remainingAmount;
                return (
                  <button
                    key={amt}
                    type="button"
                    disabled={disabled}
                    onClick={() => openConfirmation(amt)}
                    className="min-h-[44px] rounded-xl border border-violet-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-violet-700 dark:text-violet-300 text-xs sm:text-sm font-extrabold hover:bg-violet-50 dark:hover:bg-violet-500/20 hover:border-violet-400 disabled:opacity-45 disabled:cursor-not-allowed transition-all cursor-pointer"
                  >
                    ₹{amt}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Whole Rupee Input */}
          <div className="space-y-1.5">
            <label
              htmlFor={isSheet ? "custom-deposit-mobile" : "custom-deposit-desktop"}
              className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block"
            >
              Custom Amount (Whole ₹)
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm">
                ₹
              </span>
              <input
                id={isSheet ? "custom-deposit-mobile" : "custom-deposit-desktop"}
                type="text"
                inputMode="numeric"
                disabled={actionsDisabled}
                placeholder={isCompleted ? "Day completed" : `1 to ${day.remainingAmount}`}
                value={customInput}
                onChange={(e) => {
                  setCustomInput(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                className="w-full min-h-[44px] pl-8 pr-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-white placeholder-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 outline-none transition-all disabled:opacity-60 disabled:cursor-not-allowed"
              />
            </div>
          </div>

          {/* Optional Note */}
          <div className="space-y-1.5">
            <label
              htmlFor={isSheet ? "deposit-note-mobile" : "deposit-note-desktop"}
              className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
            >
              <span>Note (Optional)</span>
              <span className="font-medium normal-case">{note.length}/{MAX_NOTE_LENGTH}</span>
            </label>
            <input
              id={isSheet ? "deposit-note-mobile" : "deposit-note-desktop"}
              type="text"
              maxLength={MAX_NOTE_LENGTH}
              disabled={actionsDisabled}
              placeholder="e.g., Cash in piggy bank, UPI jar"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-900 dark:text-white placeholder-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 outline-none transition-all disabled:opacity-60 disabled:cursor-not-allowed"
            />
          </div>

          {validationError && (
            <div
              role="alert"
              className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/35 text-xs font-semibold text-rose-700 dark:text-rose-200 flex items-center gap-2"
            >
              <AlertCircle size={14} className="shrink-0" />
              <span>{validationError}</span>
            </div>
          )}

          {/* Prominent Primary "Add Savings" Button */}
          <button
            type="submit"
            disabled={actionsDisabled}
            className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-gradient-to-r from-[#7c3aed] to-[#4f46e5] text-white text-sm font-extrabold shadow-lg shadow-violet-500/25 hover:opacity-95 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            {!unlocked ? <Lock size={16} /> : <Plus size={18} />}
            <span>
              {!unlocked
                ? "Add Savings (Unlocks 1 Jan)"
                : isCompleted
                ? "Add Savings (Completed)"
                : parsedCustom >= 1 && parsedCustom <= day.remainingAmount
                ? `Add Savings (${formatINR(parsedCustom)})`
                : "Add Savings"}
            </span>
          </button>

          {/* Secondary Actions: Full Deposit + Save Later */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={actionsDisabled}
              onClick={() => openConfirmation(day.remainingAmount)}
              className="min-h-[44px] px-3 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold hover:bg-emerald-100 dark:hover:bg-emerald-500/25 disabled:opacity-45 disabled:cursor-not-allowed flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <CheckCircle2 size={15} />
              <span>Full Deposit{!isCompleted ? ` (${formatINR(day.remainingAmount)})` : ""}</span>
            </button>

            <button
              type="button"
              onClick={handleSaveLaterClick}
              className="min-h-[44px] px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-200/80 dark:hover:bg-slate-700 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Clock size={14} />
              <span>Save Later</span>
            </button>
          </div>
        </form>
      )}

      {/* Savings Tracker Disclaimer */}
      <div className="p-3 rounded-2xl bg-blue-50/90 dark:bg-blue-500/10 border border-blue-100 dark:border-blue-500/25 flex items-start gap-2">
        <Info size={15} className="text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
        <p className="text-[11px] font-medium leading-relaxed text-blue-800 dark:text-blue-200">
          Savings tracker only — records money you say you saved. No money is moved, no payment gateway is used, and your FinFlow transactions remain unchanged.
        </p>
      </div>
    </div>
  );
}

export function DepositPanel(props: DepositPanelProps) {
  const { isMobileOpen, onMobileClose, onSaveLaterNotice } = props;

  useEffect(() => {
    if (!isMobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onMobileClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isMobileOpen, onMobileClose]);

  return (
    <>
      {/* Desktop Inline Card */}
      <section
        aria-label={`Add savings panel for Day ${props.day.dayNumber}`}
        className="hidden lg:block bg-white dark:bg-[#1E293B] rounded-3xl border-2 border-violet-200/80 dark:border-violet-500/30 shadow-[0_12px_36px_rgba(109,40,217,0.10)] dark:shadow-none p-5 min-w-0"
      >
        <DepositPanelContent
          {...props}
          onSaveLater={() => {
            props.onClearError();
            onSaveLaterNotice?.();
          }}
        />
      </section>

      {/* Mobile / Tablet Bottom Sheet */}
      <AnimatePresence>
        {isMobileOpen && (
          <div className="lg:hidden fixed inset-0 z-[70] flex items-end justify-center">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={onMobileClose}
              className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
              aria-hidden="true"
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={`Add savings panel for Day ${props.day.dayNumber}`}
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 280 }}
              className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white dark:bg-[#1E293B] rounded-t-3xl border-t-2 border-violet-200 dark:border-violet-500/40 p-5 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] shadow-2xl"
            >
              <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-600 mx-auto mb-4" aria-hidden="true" />
              <DepositPanelContent
                {...props}
                isSheet
                onSaveLater={() => {
                  props.onClearError();
                  onMobileClose();
                  onSaveLaterNotice?.();
                }}
              />
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
