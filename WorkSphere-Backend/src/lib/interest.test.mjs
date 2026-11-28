import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  DEFAULT_BANK_RATE,
  contractualLateFee,
  msmedInterest,
  computeClientReliability
} = require("./interest.js");

test("contractualLateFee returns 0 for non-overdue or zero inputs and prorates daily for overdue days", () => {
  assert.equal(contractualLateFee(30000, 3, 0), 0);
  assert.equal(contractualLateFee(30000, 3, -5), 0);
  assert.equal(contractualLateFee(30000, 3, 10), 300);
  assert.equal(contractualLateFee(50000, 2, 15), 500);
});

test("msmedInterest returns 0 for <= 45 days and compounds monthly at 3x bankRate after 45 days", () => {
  assert.equal(DEFAULT_BANK_RATE, 6.5);
  assert.equal(msmedInterest(100000, 30, 6.5), 0);
  assert.equal(msmedInterest(100000, 45, 6.5), 0);

  const interest60 = msmedInterest(100000, 60, 6.5);
  // 3 * 6.5% = 19.5% p.a. => 1.625%/mo, 2 months compounded: 100000 * ((1.01625^2) - 1) = 3276
  assert.equal(interest60, 3276);
  assert.ok(msmedInterest(100000, 90, 6.5) > interest60);
});

test("computeClientReliability computes score, caps avg_days_late at 30, floors at 0, and assigns badges", () => {
  const reliable = computeClientReliability({ totalInvoices: 4, lateInvoices: 0, avgDaysLate: 0, brokenPromises: 0 });
  assert.equal(reliable.score, 100);
  assert.equal(reliable.badge, "Reliable");
  assert.equal(reliable.color, "green");

  const watch = computeClientReliability({ totalInvoices: 4, lateInvoices: 1, avgDaysLate: 10, brokenPromises: 1 });
  // 100 - 12.5 - 10 - 10 = 67.5 -> 68
  assert.equal(watch.score, 68);
  assert.equal(watch.badge, "Watch");
  assert.equal(watch.color, "yellow");

  const risky = computeClientReliability({ totalInvoices: 2, lateInvoices: 2, avgDaysLate: 60, brokenPromises: 3 });
  // 100 - 50 - 30 - 30 = -10 -> floor 0
  assert.equal(risky.score, 0);
  assert.equal(risky.badge, "Risky");
  assert.equal(risky.color, "red");
  assert.ok(risky.suggestion.length > 0);
});
