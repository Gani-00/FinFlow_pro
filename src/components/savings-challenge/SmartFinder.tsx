import { useState, useMemo } from "react";
import { Sparkles, ArrowRight } from "lucide-react";
import { DayView } from "../../types/savingsChallenge";
import { findSmartDaySuggestions, formatINR } from "../../utils/savingsChallengeMath";

interface SmartFinderProps {
  days: DayView[];
  onPickDay: (dayNumber: number, suggestedAmount: number) => void;
}

export function SmartFinder({ days, onPickDay }: SmartFinderProps) {
  const [rawAmount, setRawAmount] = useState("");

  const parsed = useMemo(() => {
    const trimmed = rawAmount.trim();
    if (!/^\d+$/.test(trimmed)) return 0;
    const n = Number(trimmed);
    return Number.isSafeInteger(n) && n >= 1 ? Math.min(n, 66795) : 0;
  }, [rawAmount]);

  const suggestions = useMemo(
    () => (parsed > 0 ? findSmartDaySuggestions(days, parsed) : []),
    [days, parsed]
  );

  return (
    <section
      aria-label="Smart day finder"
      className="bg-white dark:bg-[#1E293B] rounded-3xl border border-violet-100 dark:border-slate-700/80 shadow-[0_8px_30px_rgba(109,40,217,0.06)] dark:shadow-none p-5 space-y-3.5"
    >
      <div className="flex items-center gap-2">
        <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-violet-500 to-blue-500 text-white flex items-center justify-center shrink-0">
          <Sparkles size={16} />
        </div>
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-violet-600 dark:text-violet-400">
            Optional Helper
          </p>
          <h2 className="text-sm font-extrabold text-slate-900 dark:text-white leading-tight">
            Smart Day Finder
          </h2>
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Pick spare cash to jump to a matching day in Add Savings
          </p>
        </div>
      </div>

      <div className="relative">
        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm">
          ₹
        </span>
        <input
          type="text"
          inputMode="numeric"
          aria-label="Spare rupee amount to match"
          placeholder="e.g. 50, 100, 250"
          value={rawAmount}
          onChange={(e) => setRawAmount(e.target.value)}
          className="w-full min-h-[44px] pl-8 pr-3.5 rounded-xl bg-violet-50/60 dark:bg-slate-800 border border-violet-100 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-white placeholder-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 outline-none transition-all"
        />
      </div>

      {/* Quick preset chips */}
      <div className="flex flex-wrap gap-1.5">
        {[20, 50, 100, 200, 500].map((amt) => (
          <button
            key={amt}
            type="button"
            onClick={() => setRawAmount(String(amt))}
            className="min-h-[30px] px-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-violet-100 dark:hover:bg-violet-500/20 text-slate-600 dark:text-slate-300 hover:text-violet-700 dark:hover:text-violet-300 text-[11px] font-bold transition-colors cursor-pointer"
          >
            ₹{amt}
          </button>
        ))}
      </div>

      {parsed > 0 && (
        <div className="space-y-2 pt-1">
          {suggestions.length === 0 ? (
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              All 365 days are completed!
            </p>
          ) : (
            suggestions.map((s, idx) => {
              const firstDay = s.days[0];
              const suggestedAmt =
                s.kind === "partial_chip"
                  ? Math.min(parsed, firstDay.remainingAmount)
                  : firstDay.remainingAmount;

              return (
                <button
                  key={`${s.kind}-${firstDay.dayNumber}-${idx}`}
                  type="button"
                  onClick={() => onPickDay(firstDay.dayNumber, suggestedAmt)}
                  className="w-full min-h-[48px] text-left p-3 rounded-2xl bg-violet-50/70 dark:bg-slate-800/80 hover:bg-violet-100/80 dark:hover:bg-slate-700/80 border border-violet-100 dark:border-slate-700 transition-all flex items-center justify-between gap-2.5 cursor-pointer group"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-violet-800 dark:text-violet-200 truncate">
                      {s.title}
                    </div>
                    <div className="text-[11px] font-medium text-slate-600 dark:text-slate-300 mt-0.5">
                      {s.description}
                    </div>
                    {s.kind === "combo" && s.days.length > 1 && (
                      <div className="text-[10px] font-bold text-blue-600 dark:text-blue-400 mt-1">
                        Starts with Day {firstDay.dayNumber} ({formatINR(firstDay.remainingAmount)})
                      </div>
                    )}
                  </div>
                  <ArrowRight
                    size={16}
                    className="text-violet-600 dark:text-violet-400 shrink-0 group-hover:translate-x-0.5 transition-transform"
                  />
                </button>
              );
            })
          )}
        </div>
      )}
    </section>
  );
}
