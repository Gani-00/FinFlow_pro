import { useState, useMemo } from "react";
import {
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Clock,
  Circle,
  Calendar as CalendarIcon,
  ArrowRight,
  ListFilter,
  LayoutGrid,
} from "lucide-react";
import { DayStatus, DayView } from "../../types/savingsChallenge";
import {
  CHALLENGE_YEAR,
  formatINR,
  MONTH_NAMES,
} from "../../utils/savingsChallengeMath";

interface ChallengeCalendarProps {
  days: DayView[];
  selectedDayNumber: number;
  activeMonth: number;
  onMonthChange: (monthIndex: number) => void;
  onSelectDay: (dayNumber: number) => void;
  onJumpToday: () => void;
  onJumpNextPending: () => void;
  todayChallengeDay: number | null;
  hasNextPending: boolean;
}

type FilterValue = "all" | DayStatus;

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

export function ChallengeCalendar({
  days,
  selectedDayNumber,
  activeMonth,
  onMonthChange,
  onSelectDay,
  onJumpToday,
  onJumpNextPending,
  todayChallengeDay,
  hasNextPending,
}: ChallengeCalendarProps) {
  const [statusFilter, setStatusFilter] = useState<FilterValue>("all");
  const [viewMode, setViewMode] = useState<"calendar" | "lowest">("calendar");

  const monthDays = useMemo(
    () => days.filter((d) => d.monthIndex === activeMonth),
    [days, activeMonth]
  );

  // Leading empty cells before the 1st of the active month
  const leadingBlanks = monthDays.length > 0 ? monthDays[0].weekday : 0;

  // Compact "Lowest Remaining" list for open days across the whole year
  const lowestRemainingDays = useMemo(() => {
    return days
      .filter((d) => d.status !== "completed")
      .filter((d) => (statusFilter === "all" ? true : d.status === statusFilter))
      .sort((a, b) => a.remainingAmount - b.remainingAmount || a.dayNumber - b.dayNumber)
      .slice(0, 28);
  }, [days, statusFilter]);

  const monthSummary = useMemo(() => {
    let completed = 0;
    let partial = 0;
    let pending = 0;
    for (const d of monthDays) {
      if (d.status === "completed") completed++;
      else if (d.status === "partial") partial++;
      else pending++;
    }
    return { completed, partial, pending };
  }, [monthDays]);

  return (
    <section
      aria-label="2027 savings challenge calendar"
      className="bg-white dark:bg-[#1E293B] rounded-3xl border border-violet-100 dark:border-slate-700/80 shadow-[0_8px_30px_rgba(109,40,217,0.06)] dark:shadow-none p-4 sm:p-5 space-y-4 min-w-0"
    >
      {/* Header Row: Month Navigation */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onMonthChange(Math.max(0, activeMonth - 1))}
          disabled={activeMonth === 0}
          aria-label="Previous month"
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-2xl bg-violet-50 dark:bg-slate-800 text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-slate-700 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          <ChevronLeft size={20} />
        </button>

        <div className="text-center min-w-0">
          <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-900 dark:text-white truncate">
            {MONTH_NAMES[activeMonth]} {CHALLENGE_YEAR}
          </h2>
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            {monthSummary.completed} done · {monthSummary.partial} partial · {monthSummary.pending} pending
          </p>
        </div>

        <button
          type="button"
          onClick={() => onMonthChange(Math.min(11, activeMonth + 1))}
          disabled={activeMonth === 11}
          aria-label="Next month"
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-2xl bg-violet-50 dark:bg-slate-800 text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-slate-700 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          <ChevronRight size={20} />
        </button>
      </div>

      {/* Quick Jump & View Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onJumpToday}
            disabled={todayChallengeDay === null}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 text-xs font-bold flex items-center gap-1.5 hover:bg-violet-100 dark:hover:bg-violet-500/25 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
            title={todayChallengeDay ? `Jump to Day ${todayChallengeDay}` : "Today is outside 2027"}
          >
            <CalendarIcon size={14} />
            <span>{todayChallengeDay ? `Today (Day ${todayChallengeDay})` : "Go to Today"}</span>
          </button>

          <button
            type="button"
            onClick={onJumpNextPending}
            disabled={!hasNextPending}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 text-xs font-bold flex items-center gap-1.5 hover:bg-blue-100 dark:hover:bg-blue-500/25 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <span>Next Pending</span>
            <ArrowRight size={14} />
          </button>
        </div>

        <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 border border-slate-200/70 dark:border-slate-700">
          <button
            type="button"
            onClick={() => setViewMode("calendar")}
            aria-pressed={viewMode === "calendar"}
            className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer ${
              viewMode === "calendar"
                ? "bg-white dark:bg-slate-700 text-violet-700 dark:text-white shadow-xs"
                : "text-slate-500 dark:text-slate-400"
            }`}
          >
            <LayoutGrid size={13} />
            <span>Grid</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode("lowest")}
            aria-pressed={viewMode === "lowest"}
            className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer ${
              viewMode === "lowest"
                ? "bg-white dark:bg-slate-700 text-violet-700 dark:text-white shadow-xs"
                : "text-slate-500 dark:text-slate-400"
            }`}
          >
            <ListFilter size={13} />
            <span>Lowest Left</span>
          </button>
        </div>
      </div>

      {/* Status Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(
          [
            { key: "all", label: "All" },
            { key: "pending", label: "Pending" },
            { key: "partial", label: "Partial" },
            { key: "completed", label: "Completed" },
          ] as const
        ).map((pill) => {
          const active = statusFilter === pill.key;
          return (
            <button
              key={pill.key}
              type="button"
              onClick={() => setStatusFilter(pill.key)}
              aria-pressed={active}
              className={`min-h-[34px] px-3 rounded-full text-[11px] font-bold whitespace-nowrap transition-all cursor-pointer border ${
                active
                  ? "bg-violet-600 text-white border-violet-600 shadow-xs"
                  : "bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-violet-300 dark:hover:border-violet-500/50"
              }`}
            >
              {pill.label}
            </button>
          );
        })}
      </div>

      {viewMode === "calendar" ? (
        <>
          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1 sm:gap-1.5 text-center">
            {WEEKDAYS.map((wd, i) => (
              <div
                key={wd}
                className={`text-[11px] font-bold uppercase tracking-wider py-1 ${
                  i === 0 ? "text-rose-500 dark:text-rose-400" : "text-slate-500 dark:text-slate-400"
                }`}
              >
                {wd}
              </div>
            ))}
          </div>

          {/* Calendar Grid */}
          <div className="grid grid-cols-7 gap-1 sm:gap-1.5" role="grid" aria-label={`${MONTH_NAMES[activeMonth]} 2027 days`}>
            {Array.from({ length: leadingBlanks }).map((_, i) => (
              <div key={`blank-${i}`} aria-hidden="true" />
            ))}

            {monthDays.map((day) => {
              const isSelected = day.dayNumber === selectedDayNumber;
              const matchesFilter = statusFilter === "all" || day.status === statusFilter;

              let baseStyle =
                "bg-slate-100/90 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 border-slate-200/80 dark:border-slate-700 hover:bg-slate-200/70 dark:hover:bg-slate-700";
              if (day.status === "completed") {
                baseStyle =
                  "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-500/35 hover:bg-emerald-100/80 dark:hover:bg-emerald-500/25";
              } else if (day.status === "partial") {
                baseStyle =
                  "bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-200 border-amber-200 dark:border-amber-500/35 hover:bg-amber-100/80 dark:hover:bg-amber-500/25";
              }

              return (
                <button
                  key={day.dayNumber}
                  type="button"
                  onClick={() => onSelectDay(day.dayNumber)}
                  aria-label={`Day ${day.dayNumber}, ${day.dateLabel}, required ${formatINR(day.requiredAmount)}, saved ${formatINR(day.savedAmount)}, status ${day.status}${day.isToday ? ", today" : ""}`}
                  aria-pressed={isSelected}
                  className={`relative min-h-[48px] sm:min-h-[54px] rounded-xl sm:rounded-2xl border-2 flex flex-col items-center justify-center p-0.5 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-1 ${baseStyle} ${
                    isSelected
                      ? "!border-[#7C3AED] dark:!border-[#A78BFA] ring-2 ring-violet-500/25 shadow-sm scale-[1.03] z-10"
                      : ""
                  } ${matchesFilter ? "opacity-100" : "opacity-25"}`}
                >
                  {/* Small dot = Today */}
                  {day.isToday && (
                    <span
                      className="absolute top-1 right-1 w-2 h-2 rounded-full bg-violet-600 dark:bg-violet-400 ring-2 ring-white dark:ring-slate-900"
                      title="Today"
                      aria-hidden="true"
                    />
                  )}

                  <span className="text-xs sm:text-sm font-extrabold leading-none">
                    {day.dayOfMonth}
                  </span>

                  <span className="mt-1 flex items-center gap-0.5 leading-none">
                    {day.status === "completed" ? (
                      <CheckCircle2 size={12} className="text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                    ) : day.status === "partial" ? (
                      <Clock size={12} className="text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
                    ) : (
                      <Circle size={9} className="text-slate-400 dark:text-slate-500 shrink-0" aria-hidden="true" />
                    )}
                    <span className="hidden sm:inline text-[9px] font-bold opacity-80">
                      ₹{day.dayNumber}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </>
      ) : (
        <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
          {lowestRemainingDays.length === 0 ? (
            <div className="py-10 text-center text-sm font-semibold text-slate-500 dark:text-slate-400">
              {statusFilter === "completed"
                ? "Switch to Grid view to browse completed days."
                : "No open days match this filter — awesome job!"}
            </div>
          ) : (
            lowestRemainingDays.map((day) => {
              const isSelected = day.dayNumber === selectedDayNumber;
              return (
                <button
                  key={day.dayNumber}
                  type="button"
                  onClick={() => onSelectDay(day.dayNumber)}
                  className={`w-full min-h-[48px] flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                    isSelected
                      ? "border-[#7C3AED] dark:border-[#A78BFA] bg-violet-50/70 dark:bg-violet-500/15"
                      : "border-slate-100 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 hover:border-violet-200 dark:hover:border-violet-500/40"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {day.status === "partial" ? (
                      <Clock size={16} className="text-amber-500 shrink-0" />
                    ) : (
                      <Circle size={14} className="text-slate-400 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        Day {day.dayNumber} · {day.shortDateLabel}
                      </div>
                      <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Required {formatINR(day.requiredAmount)} · Saved {formatINR(day.savedAmount)}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-extrabold text-violet-700 dark:text-violet-300">
                      {formatINR(day.remainingAmount)}
                    </div>
                    <div className="text-[10px] font-semibold text-slate-400">left</div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      )}

      {/* Legend (Color + Icon) */}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pt-3 border-t border-slate-100 dark:border-slate-700/80 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
        <span className="inline-flex items-center gap-1.5">
          <CheckCircle2 size={14} className="text-emerald-600 dark:text-emerald-400" />
          Completed
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Clock size={14} className="text-amber-500 dark:text-amber-400" />
          Partial
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Circle size={11} className="text-slate-400 dark:text-slate-500" />
          Pending
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded border-2 border-[#7C3AED] dark:border-[#A78BFA] inline-block" />
          Selected
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-violet-600 dark:bg-violet-400 inline-block" />
          Today
        </span>
      </div>
    </section>
  );
}
