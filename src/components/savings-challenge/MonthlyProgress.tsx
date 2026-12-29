import { CheckCircle2, Clock, Circle, CalendarRange } from "lucide-react";
import { MonthlyProgressItem } from "../../types/savingsChallenge";
import { CHALLENGE_YEAR, formatINR } from "../../utils/savingsChallengeMath";

interface MonthlyProgressProps {
  months: MonthlyProgressItem[];
  activeMonth: number;
  onSelectMonth: (monthIndex: number) => void;
}

export function MonthlyProgress({
  months,
  activeMonth,
  onSelectMonth,
}: MonthlyProgressProps) {
  return (
    <section
      aria-label="Monthly progress across all 12 months of 2027"
      className="bg-white dark:bg-[#1E293B] rounded-3xl border border-violet-100 dark:border-slate-700/80 shadow-[0_8px_30px_rgba(109,40,217,0.06)] dark:shadow-none p-5 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-violet-100 dark:bg-violet-500/20 text-violet-700 dark:text-violet-300 flex items-center justify-center shrink-0">
            <CalendarRange size={18} />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
              Monthly Progress ({CHALLENGE_YEAR})
            </h2>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Grouped by challenge day&apos;s month · Tap any month to jump to its calendar
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
        {months.map((m) => {
          const isCurrent = m.monthIndex === activeMonth;
          const isDone = m.completedCount === m.totalDays;
          return (
            <button
              key={m.monthIndex}
              type="button"
              onClick={() => onSelectMonth(m.monthIndex)}
              className={`text-left p-4 rounded-2xl border-2 transition-all cursor-pointer space-y-2.5 ${
                isCurrent
                  ? "border-[#7C3AED] dark:border-[#A78BFA] bg-violet-50/70 dark:bg-violet-500/15 shadow-sm"
                  : isDone
                  ? "border-emerald-200 dark:border-emerald-500/35 bg-emerald-50/50 dark:bg-emerald-500/10 hover:border-emerald-400"
                  : "border-slate-100 dark:border-slate-700/80 bg-slate-50/60 dark:bg-slate-800/50 hover:border-violet-200 dark:hover:border-violet-500/40"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    {m.monthName}
                  </h3>
                  <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                    Days {m.startDay}–{m.endDay}
                  </p>
                </div>
                <span className="text-xs font-extrabold text-violet-700 dark:text-violet-300 tabular-nums">
                  {m.progressFormatted}
                </span>
              </div>

              <div className="flex items-baseline justify-between text-xs">
                <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                  {formatINR(m.savedAmount)}
                </span>
                <span className="font-semibold text-slate-500 dark:text-slate-400">
                  / {formatINR(m.targetAmount)}
                </span>
              </div>

              <div className="h-2 w-full rounded-full bg-slate-200/80 dark:bg-slate-700 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    isDone ? "bg-emerald-500" : "bg-gradient-to-r from-[#7c3aed] to-[#3b82f6]"
                  }`}
                  style={{ width: `${Math.min(100, m.progressPercent)}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-[11px] font-bold pt-0.5 text-slate-600 dark:text-slate-300">
                <span className="inline-flex items-center gap-1" title="Completed days">
                  <CheckCircle2 size={12} className="text-emerald-500" />
                  {m.completedCount}
                </span>
                <span className="inline-flex items-center gap-1" title="Partial days">
                  <Clock size={12} className="text-amber-500" />
                  {m.partialCount}
                </span>
                <span className="inline-flex items-center gap-1" title="Pending days">
                  <Circle size={10} className="text-slate-400" />
                  {m.pendingCount}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
