import { motion } from "motion/react";
import { PartyPopper } from "lucide-react";
import { TrophyIllustration } from "./Illustrations";
import { ChallengeStats } from "../../types/savingsChallenge";
import { formatINR } from "../../utils/savingsChallengeMath";

interface FinalGoalCardProps {
  stats: ChallengeStats;
}

const CONFETTI_DOTS = [
  { x: -110, y: -60, color: "#7C3AED", delay: 0 },
  { x: -70, y: -85, color: "#F59E0B", delay: 0.08 },
  { x: -30, y: -95, color: "#10B981", delay: 0.14 },
  { x: 20, y: -90, color: "#3B82F6", delay: 0.05 },
  { x: 75, y: -78, color: "#EC4899", delay: 0.11 },
  { x: 112, y: -55, color: "#FBBF24", delay: 0.18 },
  { x: -95, y: -15, color: "#60A5FA", delay: 0.2 },
  { x: 95, y: -12, color: "#34D399", delay: 0.16 },
];

export function FinalGoalCard({ stats }: FinalGoalCardProps) {
  const achieved = stats.isAllCompleted;

  return (
    <section
      aria-label="Final 365 days savings goal"
      className={`relative overflow-hidden rounded-3xl border p-5 transition-all ${
        achieved
          ? "bg-gradient-to-br from-violet-600 via-indigo-600 to-blue-600 text-white border-violet-500 shadow-xl shadow-violet-500/25"
          : "bg-gradient-to-br from-violet-50 via-white to-blue-50 dark:from-[#1E293B] dark:via-[#1E293B] dark:to-indigo-950/60 border-violet-100 dark:border-slate-700/80 shadow-[0_8px_30px_rgba(109,40,217,0.06)] dark:shadow-none"
      }`}
    >
      {/* Congratulations confetti ONLY when ALL 365 days are completed */}
      {achieved && (
        <div
          className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
          aria-hidden="true"
        >
          {CONFETTI_DOTS.map((dot, idx) => (
            <motion.span
              key={idx}
              initial={{ opacity: 0, x: 0, y: 0, scale: 0.4 }}
              animate={{
                opacity: [0, 1, 1, 0],
                x: dot.x,
                y: dot.y,
                scale: [0.4, 1.2, 0.9],
              }}
              transition={{
                duration: 2.2,
                repeat: Infinity,
                repeatDelay: 1.5,
                delay: dot.delay,
              }}
              style={{ backgroundColor: dot.color }}
              className="absolute w-3 h-3 rounded-full"
            />
          ))}
        </div>
      )}

      <div className="relative flex items-center gap-4">
        <TrophyIllustration achieved={achieved} className="w-20 h-20 shrink-0" />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-1.5">
            {achieved && <PartyPopper size={15} className="text-amber-300 shrink-0" />}
            <p
              className={`text-[11px] font-bold uppercase tracking-wider ${
                achieved ? "text-amber-200" : "text-violet-600 dark:text-violet-400"
              }`}
            >
              {achieved ? "Congratulations!" : "Final Goal"}
            </p>
          </div>
          <p
            className={`text-2xl font-extrabold tracking-tight ${
              achieved ? "text-white" : "text-indigo-950 dark:text-white"
            }`}
          >
            {formatINR(stats.totalTarget)}
          </p>
          <p
            className={`text-xs font-medium ${
              achieved ? "text-violet-100" : "text-slate-600 dark:text-slate-300"
            }`}
          >
            {achieved
              ? "All 365 days completed — you nailed your 2027 savings goal!"
              : `${formatINR(stats.remainingTarget)} left across ${stats.pendingCount + stats.partialCount} days`}
          </p>
        </div>
      </div>
    </section>
  );
}
