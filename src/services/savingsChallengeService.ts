import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  Unsubscribe,
} from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../lib/firebase";
import {
  DayStatus,
  SavingsChallengeDoc,
  SavingsDayDoc,
  SavingsDepositDoc,
} from "../types/savingsChallenge";
import {
  CHALLENGE_YEAR,
  formatLocalDateISO,
  getDayStatus,
  isChallengeUnlocked,
  MAX_NOTE_LENGTH,
  TOTAL_CHALLENGE_DAYS,
  TOTAL_CHALLENGE_TARGET,
} from "../utils/savingsChallengeMath";

const CHALLENGE_DOC_ID = String(CHALLENGE_YEAR);

export function getChallengeRef(userId: string) {
  return doc(db, "users", userId, "savingsChallenges", CHALLENGE_DOC_ID);
}

export function getDaysCollectionRef(userId: string) {
  return collection(db, "users", userId, "savingsChallenges", CHALLENGE_DOC_ID, "days");
}

export function getDayRef(userId: string, dayNumber: number) {
  return doc(db, "users", userId, "savingsChallenges", CHALLENGE_DOC_ID, "days", String(dayNumber));
}

export function getDepositsCollectionRef(userId: string) {
  return collection(db, "users", userId, "savingsChallenges", CHALLENGE_DOC_ID, "deposits");
}

export function getDepositRef(userId: string, requestId: string) {
  return doc(db, "users", userId, "savingsChallenges", CHALLENGE_DOC_ID, "deposits", requestId);
}

export function createDepositRequestId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `dep-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof val === "object" && "toMillis" in val && typeof (val as { toMillis: unknown }).toMillis === "function") {
    return (val as { toMillis: () => number }).toMillis();
  }
  if (val instanceof Date) return val.getTime();
  return 0;
}

export interface SavingsChallengeError extends Error {
  code?: string;
  isOffline?: boolean;
  friendlyMessage: string;
}

export function classifySavingsError(error: unknown, action: "deposit" | "void" | "load"): SavingsChallengeError {
  const raw = error instanceof Error ? error.message : String(error);
  const code =
    error && typeof error === "object" && "code" in error
      ? String((error as { code?: unknown }).code || "")
      : "";
  const lower = `${code} ${raw}`.toLowerCase();

  const isOffline =
    (typeof navigator !== "undefined" && navigator.onLine === false) ||
    lower.includes("unavailable") ||
    lower.includes("client is offline") ||
    lower.includes("network") ||
    lower.includes("deadline-exceeded");

  let friendlyMessage: string;
  if (isOffline) {
    friendlyMessage =
      action === "deposit"
        ? "You appear to be offline. Your deposit was not saved. Check your connection and tap Retry."
        : action === "void"
        ? "You appear to be offline. The deposit was not voided. Check your connection and tap Retry."
        : "Unable to load live savings data while offline. Please check your connection.";
  } else if (lower.includes("permission-denied") || lower.includes("insufficient permissions")) {
    if (action === "load") {
      friendlyMessage =
        "Unable to read your Savings Challenge data (permission denied). Please sign in again or confirm the latest Firestore rules are deployed.";
    } else {
      friendlyMessage = !isChallengeUnlocked()
        ? "Deposits unlock on 1 January 2027 at 12:00 AM IST."
        : "Permission denied. Please sign in again or confirm the latest Firestore rules are deployed.";
    }
  } else if (lower.includes("quota exceeded") || lower.includes("resource-exhausted")) {
    friendlyMessage = "Database daily quota reached. Please try again later.";
  } else if (raw.startsWith("CUSTOM:")) {
    friendlyMessage = raw.slice("CUSTOM:".length);
  } else {
    friendlyMessage =
      action === "deposit"
        ? "Could not save deposit. Please try again."
        : action === "void"
        ? "Could not void deposit. Please try again."
        : "Could not load your Savings Challenge data.";
  }

  const err = new Error(friendlyMessage) as SavingsChallengeError;
  err.code = code;
  err.isOffline = isOffline;
  err.friendlyMessage = friendlyMessage;
  return err;
}

export function subscribeChallengeSummary(
  userId: string,
  onData: (summary: SavingsChallengeDoc | null) => void,
  onError: (err: SavingsChallengeError) => void
): Unsubscribe {
  const path = `users/${userId}/savingsChallenges/${CHALLENGE_DOC_ID}`;
  return onSnapshot(
    getChallengeRef(userId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const data = snap.data();
      onData({
        challengeYear: Number(data.challengeYear) || CHALLENGE_YEAR,
        targetAmount: Number(data.targetAmount) || TOTAL_CHALLENGE_TARGET,
        totalSaved: Math.max(0, Math.trunc(Number(data.totalSaved) || 0)),
        createdAt: data.createdAt,
        updatedAt: data.updatedAt,
      });
    },
    (error) => {
      const classified = classifySavingsError(error, "load");
      onError(classified);
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch {
        // Error already logged by handleFirestoreError and surfaced via onError
      }
    }
  );
}

export function subscribeChallengeDays(
  userId: string,
  onData: (days: Record<number, SavingsDayDoc>) => void,
  onError: (err: SavingsChallengeError) => void
): Unsubscribe {
  const path = `users/${userId}/savingsChallenges/${CHALLENGE_DOC_ID}/days`;
  const q = query(getDaysCollectionRef(userId), limit(TOTAL_CHALLENGE_DAYS));
  return onSnapshot(
    q,
    (snapshot) => {
      const map: Record<number, SavingsDayDoc> = {};
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        const dayNumber = Math.trunc(Number(d.dayNumber || docSnap.id));
        if (dayNumber >= 1 && dayNumber <= TOTAL_CHALLENGE_DAYS) {
          const savedAmount = Math.max(0, Math.min(dayNumber, Math.trunc(Number(d.savedAmount) || 0)));
          map[dayNumber] = {
            dayNumber,
            requiredAmount: dayNumber,
            savedAmount,
            status: (d.status as DayStatus) || getDayStatus(dayNumber, savedAmount),
            updatedAt: d.updatedAt,
          };
        }
      });
      onData(map);
    },
    (error) => {
      const classified = classifySavingsError(error, "load");
      onError(classified);
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        // Surfaced via onError
      }
    }
  );
}

export function subscribeChallengeDeposits(
  userId: string,
  onData: (deposits: SavingsDepositDoc[]) => void,
  onError: (err: SavingsChallengeError) => void
): Unsubscribe {
  const path = `users/${userId}/savingsChallenges/${CHALLENGE_DOC_ID}/deposits`;
  const q = query(getDepositsCollectionRef(userId), orderBy("createdAt", "desc"), limit(1000));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: SavingsDepositDoc[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        const dayNumber = Math.trunc(Number(d.dayNumber) || 0);
        items.push({
          id: docSnap.id,
          dayNumber,
          requiredAmount: Math.trunc(Number(d.requiredAmount) || dayNumber),
          depositedAmount: Math.trunc(Number(d.depositedAmount) || 0),
          depositDate: String(d.depositDate || ""),
          note: typeof d.note === "string" && d.note.length > 0 ? d.note : undefined,
          createdAt: d.createdAt,
          createdAtMs: toMillis(d.createdAt),
          status: d.status === "voided" ? "voided" : "confirmed",
          voidedAt: d.voidedAt,
        });
      });
      onData(items);
    },
    (error) => {
      const classified = classifySavingsError(error, "load");
      onError(classified);
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        // Surfaced via onError
      }
    }
  );
}

export interface RecordDepositParams {
  userId: string;
  requestId: string;
  dayNumber: number;
  amount: number;
  note?: string;
}

export interface RecordDepositResult {
  duplicate: boolean;
  newSavedAmount: number;
  newStatus: DayStatus;
  newTotalSaved: number;
}

/**
 * Records a deposit atomically across deposit, day, and challenge summary docs.
 * Uses `requestId` as the deposit document ID so retries/double-clicks are idempotent.
 */
export async function recordChallengeDeposit({
  userId,
  requestId,
  dayNumber,
  amount,
  note,
}: RecordDepositParams): Promise<RecordDepositResult> {
  if (!isChallengeUnlocked()) {
    throw classifySavingsError(new Error("CUSTOM:Deposits open on 1 January 2027 at 12:00 AM IST."), "deposit");
  }
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    throw classifySavingsError(new Error("unavailable: client is offline"), "deposit");
  }
  if (!Number.isInteger(dayNumber) || dayNumber < 1 || dayNumber > TOTAL_CHALLENGE_DAYS) {
    throw classifySavingsError(new Error("CUSTOM:Invalid challenge day."), "deposit");
  }
  if (!Number.isInteger(amount) || amount < 1) {
    throw classifySavingsError(new Error("CUSTOM:Deposit must be a whole rupee amount of at least ₹1."), "deposit");
  }

  const trimmedNote = note?.trim().slice(0, MAX_NOTE_LENGTH) || "";
  const depositDate = formatLocalDateISO(new Date());

  const challengeRef = getChallengeRef(userId);
  const dayRef = getDayRef(userId, dayNumber);
  const depositRef = getDepositRef(userId, requestId);

  try {
    return await runTransaction(db, async (tx) => {
      // Check idempotency FIRST — if this requestId already exists, do not write again
      const existingDeposit = await tx.get(depositRef);
      if (existingDeposit.exists()) {
        const currentDay = await tx.get(dayRef);
        const currentChallenge = await tx.get(challengeRef);
        const saved = currentDay.exists() ? Math.trunc(Number(currentDay.data().savedAmount) || 0) : 0;
        const total = currentChallenge.exists() ? Math.trunc(Number(currentChallenge.data().totalSaved) || 0) : 0;
        return {
          duplicate: true,
          newSavedAmount: saved,
          newStatus: getDayStatus(dayNumber, saved),
          newTotalSaved: total,
        };
      }

      const [challengeSnap, daySnap] = await Promise.all([
        tx.get(challengeRef),
        tx.get(dayRef),
      ]);

      const currentSaved = daySnap.exists() ? Math.trunc(Number(daySnap.data().savedAmount) || 0) : 0;
      const currentTotal = challengeSnap.exists() ? Math.trunc(Number(challengeSnap.data().totalSaved) || 0) : 0;
      const remaining = dayNumber - currentSaved;

      if (remaining <= 0) {
        throw new Error(`CUSTOM:Day ${dayNumber} is already completed.`);
      }
      if (amount > remaining) {
        throw new Error(`CUSTOM:Amount exceeds remaining ₹${remaining.toLocaleString("en-IN")} for Day ${dayNumber}.`);
      }

      const newSaved = currentSaved + amount;
      const newStatus = getDayStatus(dayNumber, newSaved);
      const newTotal = currentTotal + amount;

      if (newTotal > TOTAL_CHALLENGE_TARGET) {
        throw new Error("CUSTOM:Deposit exceeds the ₹66,795 challenge target.");
      }

      if (!challengeSnap.exists()) {
        tx.set(challengeRef, {
          challengeYear: CHALLENGE_YEAR,
          targetAmount: TOTAL_CHALLENGE_TARGET,
          totalSaved: newTotal,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(challengeRef, {
          totalSaved: newTotal,
          updatedAt: serverTimestamp(),
        });
      }

      if (!daySnap.exists()) {
        tx.set(dayRef, {
          dayNumber,
          requiredAmount: dayNumber,
          savedAmount: newSaved,
          status: newStatus,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(dayRef, {
          savedAmount: newSaved,
          status: newStatus,
          updatedAt: serverTimestamp(),
        });
      }

      const depositPayload: Record<string, unknown> = {
        dayNumber,
        requiredAmount: dayNumber,
        depositedAmount: amount,
        depositDate,
        createdAt: serverTimestamp(),
        status: "confirmed",
      };
      if (trimmedNote.length > 0) {
        depositPayload.note = trimmedNote;
      }

      tx.set(depositRef, depositPayload);

      return {
        duplicate: false,
        newSavedAmount: newSaved,
        newStatus,
        newTotalSaved: newTotal,
      };
    });
  } catch (error) {
    throw classifySavingsError(error, "deposit");
  }
}

export interface VoidDepositParams {
  userId: string;
  requestId: string;
}

/**
 * One-way voiding of a confirmed deposit (never deletes).
 * Atomically marks the deposit as "voided" and recalculates the day and challenge totals.
 */
export async function voidChallengeDeposit({
  userId,
  requestId,
}: VoidDepositParams): Promise<{ alreadyVoided: boolean; newTotalSaved: number }> {
  if (!isChallengeUnlocked()) {
    throw classifySavingsError(new Error("CUSTOM:Challenge is not unlocked yet."), "void");
  }
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    throw classifySavingsError(new Error("unavailable: client is offline"), "void");
  }

  const challengeRef = getChallengeRef(userId);
  const depositRef = getDepositRef(userId, requestId);

  try {
    return await runTransaction(db, async (tx) => {
      const depositSnap = await tx.get(depositRef);
      if (!depositSnap.exists()) {
        throw new Error("CUSTOM:Deposit record was not found.");
      }

      const depData = depositSnap.data();
      if (depData.status === "voided") {
        const challengeSnap = await tx.get(challengeRef);
        const total = challengeSnap.exists() ? Math.trunc(Number(challengeSnap.data().totalSaved) || 0) : 0;
        return { alreadyVoided: true, newTotalSaved: total };
      }

      const dayNumber = Math.trunc(Number(depData.dayNumber));
      const depositedAmount = Math.trunc(Number(depData.depositedAmount));
      const dayRef = getDayRef(userId, dayNumber);

      const [challengeSnap, daySnap] = await Promise.all([
        tx.get(challengeRef),
        tx.get(dayRef),
      ]);

      const currentDaySaved = daySnap.exists() ? Math.trunc(Number(daySnap.data().savedAmount) || 0) : 0;
      const currentTotal = challengeSnap.exists() ? Math.trunc(Number(challengeSnap.data().totalSaved) || 0) : 0;

      const newDaySaved = Math.max(0, currentDaySaved - depositedAmount);
      const newDayStatus = getDayStatus(dayNumber, newDaySaved);
      const newTotal = Math.max(0, currentTotal - depositedAmount);

      tx.update(depositRef, {
        status: "voided",
        voidedAt: serverTimestamp(),
      });

      tx.update(dayRef, {
        savedAmount: newDaySaved,
        status: newDayStatus,
        updatedAt: serverTimestamp(),
      });

      tx.update(challengeRef, {
        totalSaved: newTotal,
        updatedAt: serverTimestamp(),
      });

      return { alreadyVoided: false, newTotalSaved: newTotal };
    });
  } catch (error) {
    throw classifySavingsError(error, "void");
  }
}
