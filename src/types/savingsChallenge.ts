export type DayStatus = "pending" | "partial" | "completed";

export type DepositStatus = "confirmed" | "voided";

export interface SavingsChallengeDoc {
  challengeYear: number;
  targetAmount: number;
  totalSaved: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SavingsDayDoc {
  dayNumber: number;
  requiredAmount: number;
  savedAmount: number;
  status: DayStatus;
  updatedAt?: unknown;
}

export interface SavingsDepositDoc {
  id: string;
  dayNumber: number;
  requiredAmount: number;
  depositedAmount: number;
  depositDate: string; // YYYY-MM-DD (user's local date when recorded)
  note?: string;
  createdAt?: unknown;
  createdAtMs: number;
  status: DepositStatus;
  voidedAt?: unknown;
}

export interface DayView {
  dayNumber: number;
  date: Date;
  dateISO: string; // YYYY-MM-DD
  dateLabel: string; // e.g., "7 September 2027"
  shortDateLabel: string; // e.g., "7 Sep"
  monthIndex: number; // 0 = Jan ... 11 = Dec
  dayOfMonth: number;
  weekday: number; // 0 = Sun ... 6 = Sat
  requiredAmount: number;
  savedAmount: number;
  remainingAmount: number;
  status: DayStatus;
  progressPercent: number;
  isToday: boolean;
}

export interface ChallengeStats {
  totalTarget: number;
  totalSaved: number;
  remainingTarget: number;
  progressPercent: number;
  progressFormatted: string;
  completedCount: number;
  partialCount: number;
  pendingCount: number;
  isAllCompleted: boolean;
}

export interface MonthlyProgressItem {
  monthIndex: number;
  monthName: string;
  shortName: string;
  startDay: number;
  endDay: number;
  totalDays: number;
  targetAmount: number;
  savedAmount: number;
  remainingAmount: number;
  progressPercent: number;
  progressFormatted: string;
  completedCount: number;
  partialCount: number;
  pendingCount: number;
}

export interface GentlePaceInfo {
  state: "upcoming" | "ahead" | "on_track" | "catch_up" | "completed" | "after_year";
  badge: string;
  message: string;
  deltaAmount: number;
  expectedSaved: number;
}

export interface MilestoneItem {
  id: string;
  amount: number;
  label: string;
  short: string;
  reached: boolean;
}

export interface CountdownParts {
  unlocked: boolean;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

export interface DepositValidationResult {
  valid: boolean;
  amount?: number;
  error?: string;
}

export interface SmartDaySuggestion {
  kind: "exact" | "single_fit" | "partial_chip" | "combo";
  title: string;
  description: string;
  days: DayView[];
  totalAmount: number;
}
