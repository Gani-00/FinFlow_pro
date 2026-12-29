import { useState, useMemo, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Calendar,
  CheckCircle2,
  Clock,
  RotateCcw,
  Search,
  X,
  AlertCircle,
  Ban,
  ArrowRight,
  RefreshCw,
} from "lucide-react";
import { DayView, DepositStatus, SavingsDepositDoc } from "../../types/savingsChallenge";
import {
  formatChallengeDate,
  formatINR,
  MONTH_NAMES,
} from "../../utils/savingsChallengeMath";

interface DepositHistoryProps {
  deposits: SavingsDepositDoc[];
  days: DayView[];
  unlocked: boolean;
  isVoidingId: string | null;
  voidError: string | null;
  onClearVoidError: () => void;
  onVoidDeposit: (requestId: string) => Promise<boolean>;
  onSelectDay: (dayNumber: number) => void;
}

export function DepositHistory({
  deposits,
  days,
  unlocked,
  isVoidingId,
  voidError,
  onClearVoidError,
  onVoidDeposit,
  onSelectDay,
}: DepositHistoryProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<"all" | DepositStatus>("all");
  const [monthFilter, setMonthFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [confirmVoidItem, setConfirmVoidItem] = useState<SavingsDepositDoc | null>(null);

  useEffect(() => {
    if (!isModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsModalOpen(false);
        setConfirmVoidItem(null);
        onClearVoidError();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isModalOpen, onClearVoidError]);

  const recentDeposits = useMemo(() => deposits.slice(0, 3), [deposits]);

  const filteredDeposits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return deposits.filter((dep) => {
      if (statusFilter !== "all" && dep.status !== statusFilter) return false;
      const dayInfo = days[dep.dayNumber - 1];
      if (monthFilter !== "all" && dayInfo && String(dayInfo.monthIndex) !== monthFilter) {
        return false;
      }
      if (q) {
        const dayStr = `day ${dep.dayNumber}`;
        const dateStr = dayInfo ? dayInfo.dateLabel.toLowerCase() : "";
        const noteStr = (dep.note || "").toLowerCase();
        if (!dayStr.includes(q) && !String(dep.dayNumber).includes(q) && !dateStr.includes(q) && !noteStr.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [deposits, statusFilter, monthFilter, searchQuery, days]);

  const handleConfirmVoid = async () => {
    if (!confirmVoidItem || isVoidingId) return;
    const ok = await onVoidDeposit(confirmVoidItem.id);
    if (ok) {
      setConfirmVoidItem(null);
    }
  };

  const renderBadge = (dep: SavingsDepositDoc) => {
    if (dep.status === "voided") {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 text-[10px] font-bold">
          <Ban size={11} />
          Voided
        </span>
      );
    }
    const dayInfo = days[dep.dayNumber - 1];
    if (dayInfo?.status === "completed") {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
          <CheckCircle2 size={11} />
          Confirmed
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
        <Clock size={11} />
        Partial
      </span>
    );
  };

  return (
    <>
      {/* Recent Deposits Card */}
      <section
        aria-label="Recent savings deposits"
        className="bg-white dark:bg-[#1E293B] rounded-3xl border border-violet-100 dark:border-slate-700/80 shadow-[0_8px_30px_rgba(109,40,217,0.06)] dark:shadow-none p-5 space-y-3.5"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Calendar size={16} className="text-violet-600 dark:text-violet-400" />
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              Recent Deposits
            </h2>
          </div>

          <button
            type="button"
            onClick={() => {
              onClearVoidError();
              setIsModalOpen(true);
            }}
            className="min-h-[36px] px-2.5 rounded-xl text-xs font-bold text-violet-700 dark:text-violet-300 hover:bg-violet-50 dark:hover:bg-violet-500/15 flex items-center gap-1 transition-colors cursor-pointer"
          >
            <span>View All</span>
            <ArrowRight size={13} />
          </button>
        </div>

        {recentDeposits.length === 0 ? (
          <div className="py-6 text-center rounded-2xl bg-slate-50/80 dark:bg-slate-800/50 border border-dashed border-slate-200 dark:border-slate-700 px-3">
            <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
              No deposits recorded yet
            </p>
            <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
              {unlocked
                ? "Select any day on the calendar to log your first rupee."
                : "Your deposits will appear here once 2027 begins."}
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {recentDeposits.map((dep) => (
              <button
                key={dep.id}
                type="button"
                onClick={() => onSelectDay(dep.dayNumber)}
                className="w-full flex items-center justify-between gap-2.5 p-2.5 rounded-2xl bg-slate-50/70 dark:bg-slate-800/60 hover:bg-violet-50/70 dark:hover:bg-slate-700/60 border border-slate-100 dark:border-slate-700/80 transition-colors text-left cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                    Day {dep.dayNumber}
                  </div>
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                    {formatChallengeDate(dep.dayNumber, "short")}
                    {dep.note ? ` · ${dep.note}` : ""}
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1 shrink-0">
                  <span
                    className={`text-xs font-extrabold tabular-nums ${
                      dep.status === "voided"
                        ? "line-through text-slate-400"
                        : "text-emerald-600 dark:text-emerald-400"
                    }`}
                  >
                    {formatINR(dep.depositedAmount)}
                  </span>
                  {renderBadge(dep)}
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Full History Modal */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-6">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => {
                setIsModalOpen(false);
                setConfirmVoidItem(null);
                onClearVoidError();
              }}
              className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs"
              aria-hidden="true"
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Complete savings deposit history"
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              className="relative w-full max-w-2xl max-h-[88vh] flex flex-col bg-white dark:bg-[#1E293B] rounded-3xl border border-violet-100 dark:border-slate-700 shadow-2xl overflow-hidden"
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-700">
                <div>
                  <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                    Deposit History
                  </h3>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {filteredDeposits.length} of {deposits.length} entries · Wrong entries are voided, never deleted
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsModalOpen(false);
                    setConfirmVoidItem(null);
                    onClearVoidError();
                  }}
                  aria-label="Close deposit history"
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>

              {/* Filters */}
              <div className="p-4 bg-slate-50/70 dark:bg-slate-800/50 border-b border-slate-100 dark:border-slate-700 space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="relative">
                    <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search day, date, or note..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full min-h-[40px] pl-9 pr-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-violet-500"
                    />
                  </div>
                  <select
                    aria-label="Filter by challenge month"
                    value={monthFilter}
                    onChange={(e) => setMonthFilter(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white outline-none focus:border-violet-500"
                  >
                    <option value="all">All 2027 Months</option>
                    {MONTH_NAMES.map((m, idx) => (
                      <option key={m} value={String(idx)}>
                        {m} 2027
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-1.5">
                  {(
                    [
                      { id: "all", label: "All" },
                      { id: "confirmed", label: "Confirmed" },
                      { id: "voided", label: "Voided" },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setStatusFilter(st.id)}
                      className={`min-h-[34px] px-3 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                        statusFilter === st.id
                          ? "bg-violet-600 text-white border-violet-600"
                          : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Error banner */}
              {voidError && (
                <div role="alert" className="mx-4 mt-3 p-3 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/35 text-xs font-semibold text-rose-700 dark:text-rose-200 flex items-start gap-2">
                  <AlertCircle size={15} className="shrink-0 mt-0.5" />
                  <span>{voidError}</span>
                </div>
              )}

              {/* Void Confirmation Bar */}
              {confirmVoidItem && (
                <div className="mx-4 mt-3 p-4 rounded-2xl bg-rose-50 dark:bg-rose-500/15 border-2 border-rose-200 dark:border-rose-500/40 space-y-2.5">
                  <p className="text-xs sm:text-sm font-extrabold text-rose-800 dark:text-rose-200">
                    Void {formatINR(confirmVoidItem.depositedAmount)} deposit on Day {confirmVoidItem.dayNumber} ({formatChallengeDate(confirmVoidItem.dayNumber, "long")})?
                  </p>
                  <p className="text-[11px] font-medium text-rose-700/90 dark:text-rose-200/80">
                    This action is permanent (one-way). The entry will stay in history marked Voided, and day, month, and total amounts will be recalculated immediately.
                  </p>
                  <div className="flex items-center gap-2 justify-end">
                    <button
                      type="button"
                      disabled={!!isVoidingId}
                      onClick={() => {
                        setConfirmVoidItem(null);
                        onClearVoidError();
                      }}
                      className="min-h-[38px] px-3.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={!!isVoidingId}
                      onClick={handleConfirmVoid}
                      className="min-h-[38px] px-4 rounded-xl bg-rose-600 text-white text-xs font-extrabold hover:bg-rose-700 disabled:opacity-55 flex items-center gap-1.5 cursor-pointer"
                    >
                      {isVoidingId ? (
                        <>
                          <RefreshCw size={13} className="animate-spin" />
                          <span>Voiding...</span>
                        </>
                      ) : (
                        <>
                          <RotateCcw size={13} />
                          <span>Confirm Void</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {/* Deposit List */}
              <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                {filteredDeposits.length === 0 ? (
                  <div className="py-12 text-center text-sm font-semibold text-slate-500 dark:text-slate-400">
                    No matching deposit records found.
                  </div>
                ) : (
                  filteredDeposits.map((dep) => (
                    <div
                      key={dep.id}
                      className={`p-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        dep.status === "voided"
                          ? "bg-slate-50/60 dark:bg-slate-800/30 border-slate-200/70 dark:border-slate-700/60 opacity-80"
                          : "bg-white dark:bg-slate-800/70 border-slate-200 dark:border-slate-700"
                      }`}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                            Day {dep.dayNumber}
                          </span>
                          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                            {formatChallengeDate(dep.dayNumber, "long")}
                          </span>
                          {renderBadge(dep)}
                        </div>
                        <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          Logged on {dep.depositDate || "—"}
                        </div>
                        {dep.note && (
                          <p className="text-xs font-medium text-slate-700 dark:text-slate-300 pt-0.5 break-words">
                            “{dep.note}”
                          </p>
                        )}
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                        <span
                          className={`text-base font-extrabold tabular-nums ${
                            dep.status === "voided"
                              ? "line-through text-slate-400"
                              : "text-emerald-600 dark:text-emerald-400"
                          }`}
                        >
                          {formatINR(dep.depositedAmount)}
                        </span>

                        {dep.status === "confirmed" && unlocked && (
                          <button
                            type="button"
                            disabled={!!isVoidingId}
                            onClick={() => {
                              onClearVoidError();
                              setConfirmVoidItem(dep);
                            }}
                            className="min-h-[38px] px-3 rounded-xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-500/25 border border-rose-200 dark:border-rose-500/30 text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-45"
                          >
                            <RotateCcw size={13} />
                            <span>Undo</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
