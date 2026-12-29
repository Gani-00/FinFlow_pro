import {
  ChallengeStats,
  CountdownParts,
  DayStatus,
  DayView,
  DepositValidationResult,
  GentlePaceInfo,
  MilestoneItem,
  MonthlyProgressItem,
  SavingsDayDoc,
  SmartDaySuggestion,
} from "../types/savingsChallenge";

export const CHALLENGE_YEAR = 2027;
export const TOTAL_CHALLENGE_DAYS = 365;
export const TOTAL_CHALLENGE_TARGET = 66795; // 1 + 2 + ... + 365

/**
 * January 1, 2027 at 12:00 AM IST (2026-12-31T18:30:00.000Z).
 * Matches the Firestore security rules timestamp.value(1798741800000).
 */
export const CHALLENGE_UNLOCK_UTC_MS = Date.UTC(2026, 11, 31, 18, 30, 0, 0);

export const QUICK_DEPOSIT_AMOUNTS = [5, 10, 50, 100] as const;

export const MAX_NOTE_LENGTH = 200;

export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export const SHORT_MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const MILESTONE_DEFINITIONS = [
  { id: "first", amount: 1, label: "First Rupee", short: "₹1" },
  { id: "m5k", amount: 5000, label: "Momentum Builder", short: "₹5K" },
  { id: "m15k", amount: 15000, label: "Strong Habit", short: "₹15K" },
  { id: "half", amount: 33398, label: "Halfway Hero", short: "50%" }, // 50.00% floored
  { id: "m50k", amount: 50000, label: "Final Stretch", short: "₹50K" },
  { id: "finish", amount: TOTAL_CHALLENGE_TARGET, label: "365 Champion", short: "100%" },
] as const;

/** Fixed INR formatting for the savings challenge regardless of app currency settings. */
export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.trunc(amount) : 0;
  return `₹${safe.toLocaleString("en-IN")}`;
}

export function formatLocalDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function dayNumberToDate(dayNumber: number): Date {
  return new Date(CHALLENGE_YEAR, 0, dayNumber);
}

export function dateToChallengeDayNumber(date: Date): number | null {
  if (date.getFullYear() !== CHALLENGE_YEAR) return null;
  const startUtc = Date.UTC(CHALLENGE_YEAR, 0, 1);
  const currentUtc = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  const day = Math.floor((currentUtc - startUtc) / 86400000) + 1;
  return day >= 1 && day <= TOTAL_CHALLENGE_DAYS ? day : null;
}

export function formatChallengeDate(dayNumber: number, style: "long" | "short" = "long"): string {
  const d = dayNumberToDate(dayNumber);
  const day = d.getDate();
  const month = style === "long" ? MONTH_NAMES[d.getMonth()] : SHORT_MONTH_NAMES[d.getMonth()];
  return style === "long" ? `${day} ${month} ${CHALLENGE_YEAR}` : `${day} ${month}`;
}

export function isChallengeUnlocked(now: Date = new Date()): boolean {
  return now.getTime() >= CHALLENGE_UNLOCK_UTC_MS;
}

export function getCountdownParts(now: Date = new Date()): CountdownParts {
  const diffMs = CHALLENGE_UNLOCK_UTC_MS - now.getTime();
  if (diffMs <= 0) {
    return { unlocked: true, days: 0, hours: 0, minutes: 0, seconds: 0 };
  }
  const totalSeconds = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return { unlocked: false, days, hours, minutes, seconds };
}

/**
 * Computes progress percentage with 2 decimals, ALWAYS rounded DOWN (floored)
 * so it never displays 100.00% before full completion.
 */
export function calculateProgressPercent(saved: number, target: number = TOTAL_CHALLENGE_TARGET): number {
  if (!Number.isFinite(saved) || !Number.isFinite(target) || target <= 0 || saved <= 0) {
    return 0;
  }
  if (saved >= target) {
    return 100;
  }
  const floored = Math.floor((saved / target) * 10000) / 100;
  return Math.min(99.99, Math.max(0, floored));
}

export function formatProgressPercent(saved: number, target: number = TOTAL_CHALLENGE_TARGET): string {
  return `${calculateProgressPercent(saved, target).toFixed(2)}%`;
}

export function getDayStatus(requiredAmount: number, savedAmount: number): DayStatus {
  if (savedAmount <= 0) return "pending";
  if (savedAmount >= requiredAmount) return "completed";
  return "partial";
}

export function validateDepositAmount(rawInput: string, remainingAmount: number): DepositValidationResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { valid: false, error: "Please enter a deposit amount." };
  }
  if (remainingAmount <= 0) {
    return { valid: false, error: "This day is already completed." };
  }
  if (!/^\d+$/.test(trimmed)) {
    if (trimmed.startsWith("-")) {
      return { valid: false, error: "Deposit amount cannot be negative." };
    }
    if (trimmed.includes(".")) {
      return { valid: false, error: "Please enter whole rupees only (no decimals)." };
    }
    return { valid: false, error: "Please enter a valid whole rupee amount." };
  }
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    return { valid: false, error: "Minimum deposit is ₹1." };
  }
  if (parsed > remainingAmount) {
    return {
      valid: false,
      error: `Amount cannot exceed remaining ${formatINR(remainingAmount)}.`,
    };
  }
  return { valid: true, amount: parsed };
}

export function buildAllDays(
  dayRecords: Record<number, SavingsDayDoc>,
  now: Date = new Date()
): DayView[] {
  const todayDayNumber = dateToChallengeDayNumber(now);
  const days: DayView[] = [];

  for (let dayNumber = 1; dayNumber <= TOTAL_CHALLENGE_DAYS; dayNumber++) {
    const date = dayNumberToDate(dayNumber);
    const rec = dayRecords[dayNumber];
    const savedRaw = rec ? Math.trunc(rec.savedAmount) : 0;
    const savedAmount = Math.max(0, Math.min(dayNumber, savedRaw));
    const remainingAmount = dayNumber - savedAmount;
    const status = getDayStatus(dayNumber, savedAmount);

    days.push({
      dayNumber,
      date,
      dateISO: formatLocalDateISO(date),
      dateLabel: formatChallengeDate(dayNumber, "long"),
      shortDateLabel: formatChallengeDate(dayNumber, "short"),
      monthIndex: date.getMonth(),
      dayOfMonth: date.getDate(),
      weekday: date.getDay(),
      requiredAmount: dayNumber,
      savedAmount,
      remainingAmount,
      status,
      progressPercent: calculateProgressPercent(savedAmount, dayNumber),
      isToday: todayDayNumber === dayNumber,
    });
  }

  return days;
}

export function calculateChallengeStats(days: DayView[]): ChallengeStats {
  let totalSaved = 0;
  let completedCount = 0;
  let partialCount = 0;
  let pendingCount = 0;

  for (const day of days) {
    totalSaved += day.savedAmount;
    if (day.status === "completed") completedCount++;
    else if (day.status === "partial") partialCount++;
    else pendingCount++;
  }

  const remainingTarget = Math.max(0, TOTAL_CHALLENGE_TARGET - totalSaved);
  const progressPercent = calculateProgressPercent(totalSaved, TOTAL_CHALLENGE_TARGET);

  return {
    totalTarget: TOTAL_CHALLENGE_TARGET,
    totalSaved,
    remainingTarget,
    progressPercent,
    progressFormatted: `${progressPercent.toFixed(2)}%`,
    completedCount,
    partialCount,
    pendingCount,
    isAllCompleted: completedCount === TOTAL_CHALLENGE_DAYS && totalSaved === TOTAL_CHALLENGE_TARGET,
  };
}

/**
 * Monthly progress grouped strictly by the challenge day's month (Jan-Dec 2027),
 * NOT by the date money was logged.
 */
export function calculateMonthlyProgress(days: DayView[]): MonthlyProgressItem[] {
  const buckets: MonthlyProgressItem[] = MONTH_NAMES.map((name, idx) => ({
    monthIndex: idx,
    monthName: name,
    shortName: SHORT_MONTH_NAMES[idx],
    startDay: 365,
    endDay: 1,
    totalDays: 0,
    targetAmount: 0,
    savedAmount: 0,
    remainingAmount: 0,
    progressPercent: 0,
    progressFormatted: "0.00%",
    completedCount: 0,
    partialCount: 0,
    pendingCount: 0,
  }));

  for (const day of days) {
    const b = buckets[day.monthIndex];
    b.totalDays += 1;
    b.startDay = Math.min(b.startDay, day.dayNumber);
    b.endDay = Math.max(b.endDay, day.dayNumber);
    b.targetAmount += day.requiredAmount;
    b.savedAmount += day.savedAmount;
    if (day.status === "completed") b.completedCount += 1;
    else if (day.status === "partial") b.partialCount += 1;
    else b.pendingCount += 1;
  }

  for (const b of buckets) {
    b.remainingAmount = Math.max(0, b.targetAmount - b.savedAmount);
    b.progressPercent = calculateProgressPercent(b.savedAmount, b.targetAmount);
    b.progressFormatted = `${b.progressPercent.toFixed(2)}%`;
  }

  return buckets;
}

export function calculateMilestones(totalSaved: number): MilestoneItem[] {
  return MILESTONE_DEFINITIONS.map((m) => ({
    ...m,
    reached: totalSaved >= m.amount,
  }));
}

export function calculateGentlePace(
  stats: ChallengeStats,
  now: Date = new Date()
): GentlePaceInfo {
  if (stats.isAllCompleted) {
    return {
      state: "completed",
      badge: "Challenge Complete",
      message: "You completed all 365 days and saved ₹66,795!",
      deltaAmount: 0,
      expectedSaved: TOTAL_CHALLENGE_TARGET,
    };
  }

  if (!isChallengeUnlocked(now)) {
    return {
      state: "upcoming",
      badge: "Opens 1 Jan 2027",
      message: "Take a peek at the calendar. Deposits unlock at midnight IST.",
      deltaAmount: 0,
      expectedSaved: 0,
    };
  }

  const todayDay = dateToChallengeDayNumber(now);
  if (todayDay === null) {
    if (now.getFullYear() > CHALLENGE_YEAR) {
      return {
        state: "after_year",
        badge: "Finish at Your Pace",
        message: `${formatINR(stats.remainingTarget)} left across ${stats.pendingCount + stats.partialCount} open days. Keep going anytime!`,
        deltaAmount: -stats.remainingTarget,
        expectedSaved: TOTAL_CHALLENGE_TARGET,
      };
    }
    // Unlocked by IST right before local clock ticks into Jan 1
    return {
      state: "on_track",
      badge: "Day 1 Ready",
      message: "Your 2027 savings journey is open. Start with any day you like.",
      deltaAmount: stats.totalSaved,
      expectedSaved: 0,
    };
  }

  const expectedSaved = (todayDay * (todayDay + 1)) / 2;
  const delta = stats.totalSaved - expectedSaved;

  if (delta > 0) {
    return {
      state: "ahead",
      badge: `${formatINR(delta)} Ahead`,
      message: "Nice momentum! You are comfortably ahead of the daily pace.",
      deltaAmount: delta,
      expectedSaved,
    };
  }

  if (delta === 0) {
    return {
      state: "on_track",
      badge: "Right on Pace",
      message: `Steady progress through Day ${todayDay}. Keep up the rhythm!`,
      deltaAmount: 0,
      expectedSaved,
    };
  }

  return {
    state: "catch_up",
    badge: `${formatINR(Math.abs(delta))} to Catch Up`,
    message: "No pressure — any partial or pending day moves you forward.",
    deltaAmount: delta,
    expectedSaved,
  };
}

export function getNextIncompleteDay(days: DayView[], startFromDay: number = 1): number | null {
  const clamped = Math.max(1, Math.min(TOTAL_CHALLENGE_DAYS, startFromDay));
  for (let i = clamped; i <= TOTAL_CHALLENGE_DAYS; i++) {
    if (days[i - 1]?.status !== "completed") return i;
  }
  for (let i = 1; i < clamped; i++) {
    if (days[i - 1]?.status !== "completed") return i;
  }
  return null;
}

/** Returns the default day to highlight when opening the Savings Challenge page. */
export function getInitialSelectedDay(days: DayView[], now: Date = new Date()): number {
  const todayDay = dateToChallengeDayNumber(now);
  if (todayDay !== null) return todayDay;
  if (now.getFullYear() > CHALLENGE_YEAR) {
    return getNextIncompleteDay(days, 1) ?? TOTAL_CHALLENGE_DAYS;
  }
  return 1;
}

/**
 * Smart Day Finder: suggests the best pending/partial day(s) for spare cash.
 */
export function findSmartDaySuggestions(
  days: DayView[],
  spareAmount: number
): SmartDaySuggestion[] {
  if (!Number.isInteger(spareAmount) || spareAmount < 1) return [];

  const openDays = days.filter((d) => d.status !== "completed" && d.remainingAmount > 0);
  if (openDays.length === 0) return [];

  const suggestions: SmartDaySuggestion[] = [];

  // 1. Exact single day match (prefer partial first, then smallest day number)
  const exactMatches = openDays
    .filter((d) => d.remainingAmount === spareAmount)
    .sort((a, b) => {
      if (a.status !== b.status) return a.status === "partial" ? -1 : 1;
      return a.dayNumber - b.dayNumber;
    });

  if (exactMatches.length > 0) {
    const match = exactMatches[0];
    suggestions.push({
      kind: "exact",
      title: `Exact Match: Day ${match.dayNumber}`,
      description: `${match.shortDateLabel} needs exactly ${formatINR(match.remainingAmount)} to complete.`,
      days: [match],
      totalAmount: match.remainingAmount,
    });
  }

  // 2. Finish biggest single open day that fits within spareAmount (not already listed as exact)
  const fits = openDays
    .filter((d) => d.remainingAmount < spareAmount)
    .sort((a, b) => b.remainingAmount - a.remainingAmount || a.dayNumber - b.dayNumber);

  if (fits.length > 0) {
    const bestFit = fits[0];
    suggestions.push({
      kind: "single_fit",
      title: `Complete Day ${bestFit.dayNumber}`,
      description: `Uses ${formatINR(bestFit.remainingAmount)} with ${formatINR(spareAmount - bestFit.remainingAmount)} left to spare.`,
      days: [bestFit],
      totalAmount: bestFit.remainingAmount,
    });
  }

  // 3. Greedy combo of up to 3 small open days that fit within spareAmount
  if (fits.length >= 2) {
    const ascending = [...fits].sort((a, b) => a.remainingAmount - b.remainingAmount);
    const chosen: DayView[] = [];
    let running = 0;

    // Pick largest fit first, then fill with smallest ones
    for (const candidate of fits) {
      if (chosen.length >= 3) break;
      if (running + candidate.remainingAmount <= spareAmount) {
        chosen.push(candidate);
        running += candidate.remainingAmount;
      }
    }

    if (chosen.length < 2) {
      chosen.length = 0;
      running = 0;
      for (const candidate of ascending) {
        if (chosen.length >= 3) break;
        if (running + candidate.remainingAmount <= spareAmount) {
          chosen.push(candidate);
          running += candidate.remainingAmount;
        }
      }
    }

    if (chosen.length >= 2) {
      suggestions.push({
        kind: "combo",
        title: `Clear ${chosen.length} Days Together`,
        description: `Days ${chosen.map((d) => d.dayNumber).join(", ")} total ${formatINR(running)}.`,
        days: chosen,
        totalAmount: running,
      });
    }
  }

  // 4. If no day can be fully finished, suggest putting a partial deposit on the smallest remaining or today's/next open day
  const largerDays = openDays
    .filter((d) => d.remainingAmount > spareAmount)
    .sort((a, b) => {
      if (a.status !== b.status) return a.status === "partial" ? -1 : 1;
      return a.remainingAmount - b.remainingAmount;
    });

  if (largerDays.length > 0 && suggestions.length < 3) {
    const target = largerDays[0];
    suggestions.push({
      kind: "partial_chip",
      title: `Partial Boost: Day ${target.dayNumber}`,
      description: `Drops remaining from ${formatINR(target.remainingAmount)} to ${formatINR(target.remainingAmount - spareAmount)}.`,
      days: [target],
      totalAmount: spareAmount,
    });
  }

  return suggestions.slice(0, 3);
}
