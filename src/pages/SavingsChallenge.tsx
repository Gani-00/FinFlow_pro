import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { onAuthStateChanged, User } from "firebase/auth";
import {
  CalendarDays,
  Sparkles,
  CheckCircle2,
  Clock,
  AlertCircle,
  RefreshCw,
  ArrowDown,
} from "lucide-react";
import { auth } from "../lib/firebase";
import { useToast } from "../context/ToastContext";
import {
  SavingsChallengeDoc,
  SavingsDayDoc,
  SavingsDepositDoc,
} from "../types/savingsChallenge";
import {
  buildAllDays,
  calculateChallengeStats,
  calculateGentlePace,
  calculateMilestones,
  calculateMonthlyProgress,
  dateToChallengeDayNumber,
  formatINR,
  getCountdownParts,
  getInitialSelectedDay,
  getNextIncompleteDay,
  isChallengeUnlocked,
  TOTAL_CHALLENGE_TARGET,
} from "../utils/savingsChallengeMath";
import {
  recordChallengeDeposit,
  SavingsChallengeError,
  subscribeChallengeDays,
  subscribeChallengeDeposits,
  subscribeChallengeSummary,
  voidChallengeDeposit,
} from "../services/savingsChallengeService";
import { CoinJarIllustration } from "../components/savings-challenge/Illustrations";
import { FourStatCards, OverallProgressCard } from "../components/savings-challenge/ProgressOverview";
import { ChallengeCalendar } from "../components/savings-challenge/ChallengeCalendar";
import { DepositPanel } from "../components/savings-challenge/DepositPanel";
import { SmartFinder } from "../components/savings-challenge/SmartFinder";
import { DepositHistory } from "../components/savings-challenge/DepositHistory";
import { MonthlyProgress } from "../components/savings-challenge/MonthlyProgress";
import { FinalGoalCard } from "../components/savings-challenge/FinalGoalCard";

export default function SavingsChallenge() {
  const { success: toastSuccess, error: toastError } = useToast();
  const calendarSectionRef = useRef<HTMLDivElement>(null);

  const [currentUser, setCurrentUser] = useState<User | null>(auth.currentUser);
  const [authReady, setAuthReady] = useState(false);

  // Real-time Firestore state
  const [, setSummaryDoc] = useState<SavingsChallengeDoc | null>(null);
  const [dayRecords, setDayRecords] = useState<Record<number, SavingsDayDoc>>({});
  const [deposits, setDeposits] = useState<SavingsDepositDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryCounter, setRetryCounter] = useState(0);

  // Clock for IST unlock & countdown (updates every second before unlock, every minute after)
  const [now, setNow] = useState<Date>(() => new Date());
  const unlocked = isChallengeUnlocked(now);
  const countdown = useMemo(() => getCountdownParts(now), [now]);

  useEffect(() => {
    const intervalMs = unlocked ? 60000 : 1000;
    const id = window.setInterval(() => setNow(new Date()), intervalMs);
    return () => window.clearInterval(id);
  }, [unlocked]);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setAuthReady(true);
      if (!user) {
        setSummaryDoc(null);
        setDayRecords({});
        setDeposits([]);
        setLoading(false);
      }
    });
    return () => unsub();
  }, []);

  // Real-time Firestore listeners (strictly gated on authReady + uid)
  useEffect(() => {
    if (!authReady || !currentUser?.uid) return;
    const uid = currentUser.uid;
    let summaryReady = false;
    let daysReady = false;
    let depositsReady = false;

    const markLoaded = () => {
      if (summaryReady && daysReady && depositsReady) {
        setLoading(false);
      }
    };

    const handleSubError = (err: SavingsChallengeError) => {
      setLoadError(err.friendlyMessage);
      setLoading(false);
    };

    setLoading(true);
    setLoadError(null);

    const unsubSummary = subscribeChallengeSummary(
      uid,
      (doc) => {
        setSummaryDoc(doc);
        setLoadError(null);
        summaryReady = true;
        markLoaded();
      },
      handleSubError
    );

    const unsubDays = subscribeChallengeDays(
      uid,
      (map) => {
        setDayRecords(map);
        setLoadError(null);
        daysReady = true;
        markLoaded();
      },
      handleSubError
    );

    const unsubDeposits = subscribeChallengeDeposits(
      uid,
      (list) => {
        setDeposits(list);
        setLoadError(null);
        depositsReady = true;
        markLoaded();
      },
      handleSubError
    );

    return () => {
      unsubSummary();
      unsubDays();
      unsubDeposits();
    };
  }, [authReady, currentUser?.uid, retryCounter]);

  // Derived challenge views
  const days = useMemo(() => buildAllDays(dayRecords, now), [dayRecords, now]);
  const stats = useMemo(() => calculateChallengeStats(days), [days]);
  const monthlyProgress = useMemo(() => calculateMonthlyProgress(days), [days]);
  const pace = useMemo(() => calculateGentlePace(stats, now), [stats, now]);
  const milestones = useMemo(() => calculateMilestones(stats.totalSaved), [stats.totalSaved]);
  const todayChallengeDay = useMemo(() => dateToChallengeDayNumber(now), [now]);

  // Selected day & synchronized calendar month
  const [selectedDayNumber, setSelectedDayNumber] = useState<number>(() =>
    getInitialSelectedDay(buildAllDays({}), new Date())
  );
  const [activeMonth, setActiveMonth] = useState<number>(() => {
    const initial = getInitialSelectedDay(buildAllDays({}), new Date());
    return new Date(2027, 0, initial).getMonth();
  });
  const [isMobileSheetOpen, setIsMobileSheetOpen] = useState(false);
  const [prefillAmount, setPrefillAmount] = useState<number | null>(null);

  // Submission states
  const [isSubmittingDeposit, setIsSubmittingDeposit] = useState(false);
  const [depositError, setDepositError] = useState<string | null>(null);
  const [isVoidingId, setIsVoidingId] = useState<string | null>(null);
  const [voidError, setVoidError] = useState<string | null>(null);

  const selectedDay = days[selectedDayNumber - 1] || days[0];
  const nextPendingDay = useMemo(
    () => getNextIncompleteDay(days, selectedDayNumber === 365 ? 1 : selectedDayNumber),
    [days, selectedDayNumber]
  );

  // Keep calendar month in sync whenever a day is selected
  const handleSelectDay = useCallback(
    (dayNumber: number, openSheetOnMobile = true, suggestedAmt?: number) => {
      const clamped = Math.max(1, Math.min(365, dayNumber));
      const targetDay = days[clamped - 1];
      setSelectedDayNumber(clamped);
      if (targetDay) {
        setActiveMonth(targetDay.monthIndex);
      }
      if (suggestedAmt && suggestedAmt > 0) {
        setPrefillAmount(suggestedAmt);
      }
      if (openSheetOnMobile && typeof window !== "undefined" && window.innerWidth < 1024) {
        setIsMobileSheetOpen(true);
      }
    },
    [days]
  );

  const handleJumpToday = useCallback(() => {
    if (todayChallengeDay) {
      handleSelectDay(todayChallengeDay, false);
    }
  }, [todayChallengeDay, handleSelectDay]);

  const handleJumpNextPending = useCallback(() => {
    const next = getNextIncompleteDay(days, selectedDayNumber === 365 ? 1 : selectedDayNumber + 1);
    if (next) {
      handleSelectDay(next, false);
    }
  }, [days, selectedDayNumber, handleSelectDay]);

  const handleHeroCTA = () => {
    const target = nextPendingDay ?? selectedDayNumber;
    handleSelectDay(target, true);
    calendarSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleConfirmDeposit = useCallback(
    async ({
      requestId,
      dayNumber,
      amount,
      note,
    }: {
      requestId: string;
      dayNumber: number;
      amount: number;
      note?: string;
    }): Promise<boolean> => {
      if (!currentUser?.uid) return false;
      setIsSubmittingDeposit(true);
      setDepositError(null);
      try {
        const res = await recordChallengeDeposit({
          userId: currentUser.uid,
          requestId,
          dayNumber,
          amount,
          note,
        });
        if (res.duplicate) {
          toastSuccess(`Deposit already recorded for Day ${dayNumber}.`);
        } else if (res.newStatus === "completed") {
          toastSuccess(`Day ${dayNumber} completed with ${formatINR(amount)}!`);
        } else {
          toastSuccess(`Added ${formatINR(amount)} to Day ${dayNumber}.`);
        }
        return true;
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : "Could not save deposit. Please try again.";
        setDepositError(msg);
        toastError(msg);
        return false;
      } finally {
        setIsSubmittingDeposit(false);
      }
    },
    [currentUser?.uid, toastSuccess, toastError]
  );

  const handleVoidDeposit = useCallback(
    async (requestId: string): Promise<boolean> => {
      if (!currentUser?.uid) return false;
      setIsVoidingId(requestId);
      setVoidError(null);
      try {
        const res = await voidChallengeDeposit({
          userId: currentUser.uid,
          requestId,
        });
        if (res.alreadyVoided) {
          toastSuccess("Deposit was already marked voided.");
        } else {
          toastSuccess("Deposit marked voided and totals updated.");
        }
        return true;
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : "Could not void deposit. Please try again.";
        setVoidError(msg);
        toastError(msg);
        return false;
      } finally {
        setIsVoidingId(null);
      }
    },
    [currentUser?.uid, toastSuccess, toastError]
  );

  const clearDepositError = useCallback(() => setDepositError(null), []);
  const clearVoidError = useCallback(() => setVoidError(null), []);
  const consumePrefill = useCallback(() => setPrefillAmount(null), []);

  // Loading Skeleton
  if (loading && authReady && currentUser) {
    return (
      <div className="space-y-5 animate-pulse">
        <div className="h-14 rounded-2xl bg-violet-100/70 dark:bg-slate-800/80 w-2/3" />
        <div className="h-48 rounded-3xl bg-violet-200/60 dark:bg-slate-800" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-20 rounded-2xl bg-white dark:bg-slate-800 border border-violet-100 dark:border-slate-700" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 h-96 rounded-3xl bg-white dark:bg-slate-800" />
          <div className="lg:col-span-4 h-96 rounded-3xl bg-white dark:bg-slate-800" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 sm:space-y-6 min-w-0">
      {/* Page Title Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-violet-100 dark:bg-violet-500/20 text-violet-700 dark:text-violet-300 flex items-center justify-center shrink-0">
            <CalendarDays size={22} />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white truncate">
              365 Days ₹1 Savings Challenge
            </h1>
            <p className="text-xs sm:text-sm font-medium text-slate-500 dark:text-slate-400">
              Save ₹1 on Day 1, ₹2 on Day 2 … ₹365 on Day 365 (2027)
            </p>
          </div>
        </div>

        <span className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-gradient-to-r from-violet-600 to-indigo-600 text-white text-xs font-bold shadow-sm shadow-violet-500/20 shrink-0">
          <Sparkles size={13} />
          <span>Flexible Savings · INR (₹)</span>
        </span>
      </div>

      {/* Load Error Banner */}
      {loadError && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 text-rose-800 dark:text-rose-200">
            <AlertCircle size={18} className="shrink-0 mt-0.5" />
            <div className="text-xs sm:text-sm font-semibold">{loadError}</div>
          </div>
          <button
            type="button"
            onClick={() => setRetryCounter((c) => c + 1)}
            className="min-h-[40px] px-4 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
          >
            <RefreshCw size={14} />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Main Responsive 2-Column Dashboard Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left Main Area (Hero, 4 Cards, Calendar + Deposit Panel) */}
        <div className="xl:col-span-8 space-y-5 min-w-0">
          {/* Hero Banner */}
          <section
            aria-label="Your 365 Days Savings Journey"
            className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#6d28d9] via-[#5b46e8] to-[#3b82f6] text-white p-5 sm:p-7 shadow-[0_14px_40px_rgba(91,70,232,0.28)]"
          >
            {/* Subtle decorative circles */}
            <div className="pointer-events-none absolute -top-12 -right-12 w-48 h-48 rounded-full bg-white/10" aria-hidden="true" />
            <div className="pointer-events-none absolute -bottom-16 left-1/3 w-56 h-56 rounded-full bg-indigo-300/15" aria-hidden="true" />

            <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="space-y-3 max-w-md min-w-0">
                <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight">
                  Your 365 Days
                  <br />
                  Savings Journey
                </h2>
                <p className="text-xs sm:text-sm text-indigo-100 leading-relaxed">
                  Save at your own pace — full amount, partial amount, or any day in any order. Target:{" "}
                  <strong className="text-white">{formatINR(TOTAL_CHALLENGE_TARGET)}</strong>.
                </p>

                {/* Countdown before 1 Jan 2027 12:00 AM IST */}
                {!unlocked ? (
                  <div className="space-y-2.5 pt-1">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/18 backdrop-blur-xs text-[11px] font-bold">
                      <Clock size={13} />
                      <span>Opens 1 January 2027 at 12:00 AM IST</span>
                    </div>
                    <div className="flex items-center gap-2 text-center" aria-label="Countdown to January 1, 2027 IST">
                      {[
                        { label: "Days", val: countdown.days },
                        { label: "Hrs", val: countdown.hours },
                        { label: "Min", val: countdown.minutes },
                        { label: "Sec", val: countdown.seconds },
                      ].map((unit) => (
                        <div
                          key={unit.label}
                          className="min-w-[52px] px-2 py-1.5 rounded-xl bg-white/18 border border-white/25 backdrop-blur-xs"
                        >
                          <div className="text-base sm:text-lg font-extrabold tabular-nums leading-tight">
                            {String(unit.val).padStart(2, "0")}
                          </div>
                          <div className="text-[9px] font-bold uppercase tracking-wider text-indigo-100">
                            {unit.label}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/18 border border-white/25 text-xs font-bold">
                      <CheckCircle2 size={14} className="text-emerald-300" />
                      <span>{stats.isAllCompleted ? "Challenge Completed" : "Challenge Active"}</span>
                    </span>

                    <button
                      type="button"
                      onClick={handleHeroCTA}
                      className="min-h-[42px] px-5 rounded-2xl bg-white text-violet-700 text-xs sm:text-sm font-extrabold shadow-md hover:bg-violet-50 active:scale-[0.98] transition-all flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>{stats.totalSaved > 0 ? "Continue Saving" : "Start Saving"}</span>
                      <ArrowDown size={15} />
                    </button>
                  </div>
                )}
              </div>

              {/* Right Side Illustrations: Dynamic Jar + Example Schedule Card */}
              <div className="flex items-center justify-center md:justify-end gap-3 shrink-0">
                <CoinJarIllustration progressPercent={stats.progressPercent} className="w-28 h-28 sm:w-36 sm:h-36 shrink-0" />

                <div className="hidden sm:block bg-white/95 text-slate-900 rounded-2xl p-3 shadow-lg border border-white/60 text-xs space-y-1.5 min-w-[138px]">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-violet-600">
                    Rule Example
                  </div>
                  <div className="flex justify-between gap-2 font-bold">
                    <span className="text-slate-600">Day 1</span>
                    <span className="text-violet-700">₹1</span>
                  </div>
                  <div className="flex justify-between gap-2 font-bold">
                    <span className="text-slate-600">Day 100</span>
                    <span className="text-violet-700">₹100</span>
                  </div>
                  <div className="flex justify-between gap-2 font-bold">
                    <span className="text-slate-600">Day 250</span>
                    <span className="text-violet-700">₹250</span>
                  </div>
                  <div className="flex justify-between gap-2 font-bold">
                    <span className="text-slate-600">Day 365</span>
                    <span className="text-violet-700">₹365</span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 4 KPI Stat Cards */}
          <FourStatCards stats={stats} />

          {/* Calendar + Inline Deposit Panel */}
          <div
            ref={calendarSectionRef}
            className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start scroll-mt-20"
          >
            <div className="lg:col-span-7 min-w-0">
              <ChallengeCalendar
                days={days}
                selectedDayNumber={selectedDayNumber}
                activeMonth={activeMonth}
                onMonthChange={setActiveMonth}
                onSelectDay={(dayNum) => handleSelectDay(dayNum, true)}
                onJumpToday={handleJumpToday}
                onJumpNextPending={handleJumpNextPending}
                todayChallengeDay={todayChallengeDay}
                hasNextPending={nextPendingDay !== null}
              />
            </div>

            <div className="lg:col-span-5 min-w-0">
              <DepositPanel
                day={selectedDay}
                unlocked={unlocked}
                isSubmitting={isSubmittingDeposit}
                submitError={depositError}
                onClearError={clearDepositError}
                onConfirmDeposit={handleConfirmDeposit}
                prefillAmount={prefillAmount}
                onPrefillConsumed={consumePrefill}
                isMobileOpen={isMobileSheetOpen}
                onMobileClose={() => setIsMobileSheetOpen(false)}
                onSaveLaterNotice={() => toastSuccess("Saved for later — nothing was recorded.")}
              />
            </div>
          </div>

          {/* Mobile Quick Bar to open Add Savings Bottom Sheet */}
          <div className="lg:hidden">
            <button
              type="button"
              onClick={() => setIsMobileSheetOpen(true)}
              className="w-full min-h-[54px] px-5 py-3 rounded-2xl bg-gradient-to-r from-[#7c3aed] to-[#4f46e5] text-white text-sm font-extrabold shadow-lg shadow-violet-500/25 flex items-center justify-between gap-2 cursor-pointer"
            >
              <span className="truncate">
                Add Savings · Day {selectedDay.dayNumber} ({selectedDay.shortDateLabel})
              </span>
              <span className="text-xs font-bold bg-white/20 px-2.5 py-1 rounded-full shrink-0">
                {!unlocked
                  ? "Preview"
                  : selectedDay.status === "completed"
                  ? "Done"
                  : `${formatINR(selectedDay.remainingAmount)} left`}
              </span>
            </button>
          </div>
        </div>

        {/* Right Side Column (Overall Progress, Smart Finder, Recent Deposits, Final Goal) */}
        <div className="xl:col-span-4 space-y-5 min-w-0">
          <OverallProgressCard
            stats={stats}
            pace={pace}
            milestones={milestones}
            todayChallengeDay={todayChallengeDay}
          />

          <SmartFinder
            days={days}
            onPickDay={(dayNum, suggestedAmt) => handleSelectDay(dayNum, true, suggestedAmt)}
          />

          <DepositHistory
            deposits={deposits}
            days={days}
            unlocked={unlocked}
            isVoidingId={isVoidingId}
            voidError={voidError}
            onClearVoidError={clearVoidError}
            onVoidDeposit={handleVoidDeposit}
            onSelectDay={(dayNum) => handleSelectDay(dayNum, true)}
          />

          <FinalGoalCard stats={stats} />
        </div>
      </div>

      {/* All 12 Months Progress Grid */}
      <MonthlyProgress
        months={monthlyProgress}
        activeMonth={activeMonth}
        onSelectMonth={(monthIdx) => {
          setActiveMonth(monthIdx);
          const firstDayOfMonth = days.find((d) => d.monthIndex === monthIdx);
          if (firstDayOfMonth) {
            setSelectedDayNumber(firstDayOfMonth.dayNumber);
          }
          calendarSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        }}
      />
    </div>
  );
}
