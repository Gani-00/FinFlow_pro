import {
  CheckCircle2,
  Circle,
  Clock,
  Award,
  Target,
  Coins,
  PieChart,
  TrendingUp,
} from "lucide-react";
import {
  ChallengeStats,
  GentlePaceInfo,
  MilestoneItem,
} from "../../types/savingsChallenge";
import { formatINR } from "../../utils/savingsChallengeMath";

interface FourStatCardsProps {
  stats: ChallengeStats;
}

export function FourStatCards({ stats }: FourStatCardsProps) {
  const miniRingRadius = 15;
  const miniCircumference = 2 * Math.PI * miniRingRadius;
  const miniOffset = miniCircumference - (stats.progressPercent / 100) * miniCircumference;

  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      {/* Total Target */}
      <div className="bg-white dark:bg-[#1E293B] rounded-2xl border border-violet-100 dark:border-slate-700/80 p-3.5 shadow-[0_4px_20px_rgba(109,40,217,0.05)] dark:shadow-none flex items-center gap-3 min-w-0">
        <div className="w-10 h-10 rounded-xl bg-violet-100 dark:bg-violet-500/20 text-violet-700 dark:text-violet-300 flex items-center justify-center shrink-0">
          <Target size={20} />
        </div>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">Total Target</p>
          <p className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight truncate">
            {formatINR(stats.totalTarget)}
          </p>
        </div>
      </div>

      {/* Total Saved */}
      <div className="bg-white dark:bg-[#1E293B] rounded-2xl border border-violet-100 dark:border-slate-700/80 p-3.5 shadow-[0_4px_20px_rgba(109,40,217,0.05)] dark:shadow-none flex items-center gap-3 min-w-0">
        <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-500/20 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
          <Coins size={20} />
        </div>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">Total Saved</p>
          <p className="text-base sm:text-lg font-extrabold text-emerald-600 dark:text-emerald-400 tracking-tight truncate">
            {formatINR(stats.totalSaved)}
          </p>
        </div>
      </div>

      {/* Remaining */}
      <div className="bg-white dark:bg-[#1E293B] rounded-2xl border border-violet-100 dark:border-slate-700/80 p-3.5 shadow-[0_4px_20px_rgba(109,40,217,0.05)] dark:shadow-none flex items-center gap-3 min-w-0">
        <div className="w-10 h-10 rounded-xl bg-blue-100 dark:bg-blue-500/20 text-blue-600 dark:text-blue-300 flex items-center justify-center shrink-0">
          <PieChart size={20} />
        </div>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">Remaining</p>
          <p className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight truncate">
            {formatINR(stats.remainingTarget)}
          </p>
        </div>
      </div>

      {/* Progress — matches Overall Progress Ring EXACTLY */}
      <div className="bg-white dark:bg-[#1E293B] rounded-2xl border border-violet-100 dark:border-slate-700/80 p-3.5 shadow-[0_4px_20px_rgba(109,40,217,0.05)] dark:shadow-none flex items-center gap-3 min-w-0">
        <div className="relative w-10 h-10 shrink-0 flex items-center justify-center">
          <svg viewBox="0 0 38 38" className="w-10 h-10 -rotate-90" aria-hidden="true">
            <circle
              cx="19"
              cy="19"
              r={miniRingRadius}
              strokeWidth="4"
              fill="none"
              className="stroke-indigo-100 dark:stroke-slate-700"
            />
            <circle
              cx="19"
              cy="19"
              r={miniRingRadius}
              strokeWidth="4"
              fill="none"
              strokeLinecap="round"
              strokeDasharray={miniCircumference}
              strokeDashoffset={miniOffset}
              className="stroke-emerald-500 transition-all duration-500"
            />
          </svg>
        </div>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">Progress</p>
          <p className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight tabular-nums truncate">
            {stats.progressFormatted}
          </p>
        </div>
      </div>
    </div>
  );
}

interface OverallProgressCardProps {
  stats: ChallengeStats;
  pace: GentlePaceInfo;
  milestones: MilestoneItem[];
  todayChallengeDay: number | null;
}

export function OverallProgressCard({
  stats,
  pace,
  milestones,
  todayChallengeDay,
}: OverallProgressCardProps) {
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (stats.progressPercent / 100) * circumference;

  let paceStyle =
    "bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-200 border-indigo-100 dark:border-indigo-500/30";
  if (pace.state === "ahead" || pace.state === "completed") {
    paceStyle =
      "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-200 border-emerald-200 dark:border-emerald-500/30";
  } else if (pace.state === "catch_up") {
    paceStyle =
      "bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-200 border-amber-200 dark:border-amber-500/30";
  }

  return (
    <section
      aria-label="Overall progress summary"
      className="bg-white dark:bg-[#1E293B] rounded-3xl border border-violet-100 dark:border-slate-700/80 shadow-[0_8px_30px_rgba(109,40,217,0.06)] dark:shadow-none p-5 space-y-4"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-extrabold text-slate-900 dark:text-white">Overall Progress</h2>
        <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
          {todayChallengeDay ? `Day ${todayChallengeDay} of 365` : "365 Days"}
        </span>
      </div>

      {/* Ring + Day Breakdown */}
      <div className="flex items-center gap-4">
        <div className="relative w-28 h-28 shrink-0 flex items-center justify-center">
          <svg viewBox="0 0 110 110" className="w-28 h-28 -rotate-90" role="img" aria-label={`Overall progress ${stats.progressFormatted}`}>
            <circle
              cx="55"
              cy="55"
              r={radius}
              strokeWidth="11"
              fill="none"
              className="stroke-violet-100 dark:stroke-slate-700"
            />
            <circle
              cx="55"
              cy="55"
              r={radius}
              strokeWidth="11"
              fill="none"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={offset}
              className="stroke-emerald-500 transition-all duration-500"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-base font-extrabold text-slate-900 dark:text-white tabular-nums leading-tight">
              {stats.progressFormatted}
            </span>
            <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
              Completed
            </span>
          </div>
        </div>

        <div className="flex-1 space-y-2.5 min-w-0">
          <div className="flex items-center justify-between text-xs sm:text-sm">
            <span className="flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300">
              <CheckCircle2 size={15} className="text-emerald-500 shrink-0" />
              <span className="truncate">Completed Days</span>
            </span>
            <span className="font-extrabold text-slate-900 dark:text-white tabular-nums">
              {stats.completedCount}
            </span>
          </div>
          <div className="flex items-center justify-between text-xs sm:text-sm">
            <span className="flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300">
              <Clock size={15} className="text-amber-500 shrink-0" />
              <span className="truncate">Partially Saved</span>
            </span>
            <span className="font-extrabold text-slate-900 dark:text-white tabular-nums">
              {stats.partialCount}
            </span>
          </div>
          <div className="flex items-center justify-between text-xs sm:text-sm">
            <span className="flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300">
              <Circle size={13} className="text-slate-400 shrink-0" />
              <span className="truncate">Pending Days</span>
            </span>
            <span className="font-extrabold text-slate-900 dark:text-white tabular-nums">
              {stats.pendingCount}
            </span>
          </div>
        </div>
      </div>

      {/* Gentle Pace Indicator */}
      <div className={`p-3 rounded-2xl border space-y-1 ${paceStyle}`}>
        <div className="flex items-center gap-1.5 text-xs font-extrabold">
          <TrendingUp size={14} />
          <span>{pace.badge}</span>
        </div>
        <p className="text-[11px] font-medium opacity-90 leading-relaxed">{pace.message}</p>
      </div>

      {/* Milestone Badges */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          <Award size={13} className="text-violet-600 dark:text-violet-400" />
          <span>Milestones</span>
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-3 gap-2">
          {milestones.map((m) => (
            <div
              key={m.id}
              title={`${m.label} (${formatINR(m.amount)})`}
              className={`rounded-xl px-2 py-2 text-center border transition-all ${
                m.reached
                  ? "bg-gradient-to-br from-violet-600 to-indigo-600 text-white border-violet-600 shadow-sm"
                  : "bg-slate-50 dark:bg-slate-800/70 text-slate-400 dark:text-slate-500 border-slate-200 dark:border-slate-700"
              }`}
            >
              <div className="text-xs font-extrabold leading-none">{m.short}</div>
              <div className={`text-[9px] font-semibold mt-1 truncate ${m.reached ? "text-violet-100" : ""}`}>
                {m.reached ? "Reached" : "Locked"}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
