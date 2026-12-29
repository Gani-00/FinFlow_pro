import assert from "node:assert/strict";
import {
  buildAllDays,
  calculateChallengeStats,
  calculateGentlePace,
  calculateMonthlyProgress,
  calculateProgressPercent,
  findSmartDaySuggestions,
  formatChallengeDate,
  formatProgressPercent,
  getCountdownParts,
  getNextIncompleteDay,
  isChallengeUnlocked,
  TOTAL_CHALLENGE_TARGET,
  validateDepositAmount,
} from "./savingsChallengeMath";
import { SavingsDayDoc } from "../types/savingsChallenge";

function runTests() {
  // 1. Challenge total & dates
  assert.equal(TOTAL_CHALLENGE_TARGET, 66795);
  assert.equal(formatChallengeDate(1), "1 January 2027");
  assert.equal(formatChallengeDate(250), "7 September 2027");
  assert.equal(formatChallengeDate(350), "16 December 2027");
  assert.equal(formatChallengeDate(365), "31 December 2027");

  // 2. IST Midnight Unlock
  const beforeUnlock = new Date("2026-12-31T18:29:59.000Z"); // 23:59:59 IST
  const atUnlock = new Date("2026-12-31T18:30:00.000Z"); // 00:00:00 IST Jan 1, 2027
  assert.equal(isChallengeUnlocked(beforeUnlock), false);
  assert.equal(isChallengeUnlocked(atUnlock), true);
  assert.equal(getCountdownParts(beforeUnlock).unlocked, false);
  assert.equal(getCountdownParts(atUnlock).unlocked, true);

  // 3. Progress rounding DOWN so it never shows 100% early
  assert.equal(calculateProgressPercent(0), 0);
  assert.equal(calculateProgressPercent(12540), 18.77);
  assert.equal(formatProgressPercent(12540), "18.77%");
  assert.equal(calculateProgressPercent(66794), 99.99);
  assert.equal(formatProgressPercent(66794), "99.99%");
  assert.equal(calculateProgressPercent(66795), 100);
  assert.equal(formatProgressPercent(66795), "100.00%");
  assert.equal(calculateProgressPercent(33397), 49.99);
  assert.equal(calculateProgressPercent(33398), 50);

  // 4. Deposit validation rules
  assert.equal(validateDepositAmount("350", 350).valid, true);
  assert.equal(validateDepositAmount("1", 10).valid, true);
  assert.equal(validateDepositAmount("351", 350).valid, false); // over-deposit
  assert.equal(validateDepositAmount("10.5", 350).valid, false); // decimal
  assert.equal(validateDepositAmount("10.0", 350).valid, false); // decimal format
  assert.equal(validateDepositAmount("0", 350).valid, false); // zero
  assert.equal(validateDepositAmount("-5", 350).valid, false); // negative
  assert.equal(validateDepositAmount("", 350).valid, false); // empty
  assert.equal(validateDepositAmount("5", 0).valid, false); // completed day

  // 5. Partial & multi-deposit scenario (Day 350 -> 350 completed, Day 250 -> 5 + 50 = 55, remaining 195, then 195 completed)
  const records: Record<number, SavingsDayDoc> = {
    350: { dayNumber: 350, requiredAmount: 350, savedAmount: 350, status: "completed" },
    250: { dayNumber: 250, requiredAmount: 250, savedAmount: 55, status: "partial" },
  };
  let days = buildAllDays(records, new Date(2027, 0, 10));
  assert.equal(days[349].status, "completed");
  assert.equal(days[349].remainingAmount, 0);
  assert.equal(days[249].status, "partial");
  assert.equal(days[249].remainingAmount, 195);

  let stats = calculateChallengeStats(days);
  assert.equal(stats.totalSaved, 405);
  assert.equal(stats.remainingTarget, 66795 - 405);
  assert.equal(stats.completedCount, 1);
  assert.equal(stats.partialCount, 1);
  assert.equal(stats.pendingCount, 363);

  // Complete Day 250
  records[250] = { dayNumber: 250, requiredAmount: 250, savedAmount: 250, status: "completed" };
  days = buildAllDays(records, new Date(2027, 0, 10));
  stats = calculateChallengeStats(days);
  assert.equal(days[249].status, "completed");
  assert.equal(stats.totalSaved, 600);
  assert.equal(stats.completedCount, 2);
  assert.equal(stats.partialCount, 0);

  // 6. Monthly grouping by challenge day's month
  const monthly = calculateMonthlyProgress(days);
  assert.equal(monthly.length, 12);
  assert.equal(monthly.reduce((s, m) => s + m.targetAmount, 0), 66795);
  assert.equal(monthly[0].targetAmount, 496); // Jan: 1..31
  assert.equal(monthly[8].savedAmount, 250); // Sep: Day 250
  assert.equal(monthly[11].savedAmount, 350); // Dec: Day 350
  assert.equal(monthly[8].completedCount, 1);
  assert.equal(monthly[11].completedCount, 1);

  // 7. Gentle pace indicator
  const paceAhead = calculateGentlePace(stats, new Date(2027, 0, 10)); // expected 55
  assert.equal(paceAhead.state, "ahead");
  assert.equal(paceAhead.deltaAmount, 545);

  // 8. Undo simulation (removing Day 350 amount)
  delete records[350];
  const afterUndoDays = buildAllDays(records, new Date(2027, 0, 10));
  const afterUndoStats = calculateChallengeStats(afterUndoDays);
  const afterUndoMonthly = calculateMonthlyProgress(afterUndoDays);
  assert.equal(afterUndoStats.totalSaved, 250);
  assert.equal(afterUndoMonthly[11].savedAmount, 0);
  assert.equal(afterUndoMonthly[11].completedCount, 0);

  // 9. Smart finder & next incomplete
  const suggestions = findSmartDaySuggestions(afterUndoDays, 100);
  assert.ok(suggestions.length > 0);
  assert.equal(suggestions[0].kind, "exact");
  assert.equal(suggestions[0].days[0].dayNumber, 100);

  assert.equal(getNextIncompleteDay(afterUndoDays, 250), 251);

  console.log("All savings challenge calculation tests passed!");
}

runTests();
