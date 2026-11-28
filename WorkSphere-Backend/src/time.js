const { contractualLateFee, DEFAULT_BANK_RATE, msmedInterest } = require("./lib/interest");

// Central simulated clock helper used everywhere time matters in business logic
// (overdue detection, late fees, nudge scheduling, payment promises, and timestamps).
const MS_PER_DAY = 24 * 60 * 60 * 1000;

let currentDemoOffsetDays = 0;

function getDemoOffsetDays() {
  return currentDemoOffsetDays;
}

function setDemoOffsetDays(days) {
  const numeric = Number(days);
  currentDemoOffsetDays = Number.isFinite(numeric) ? Math.trunc(numeric) : 0;
  return currentDemoOffsetDays;
}

function getNow() {
  return new Date(Date.now() + currentDemoOffsetDays * MS_PER_DAY);
}

function toIsoDate(date = getNow()) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function daysBetweenDates(fromDateStr, toDate = getNow()) {
  if (!fromDateStr) return 0;
  const parsed = new Date(`${String(fromDateStr).slice(0, 10)}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) return 0;
  const currentDay = new Date(`${toIsoDate(toDate)}T00:00:00.000Z`);
  return Math.floor((currentDay.getTime() - parsed.getTime()) / MS_PER_DAY);
}

function addDaysToIsoDate(dateStr, offsetDays) {
  const parsed = new Date(`${String(dateStr).slice(0, 10)}T09:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) {
    return new Date(getNow().getTime() + offsetDays * MS_PER_DAY).toISOString();
  }
  return new Date(parsed.getTime() + offsetDays * MS_PER_DAY).toISOString();
}

function computeInvoiceMetrics(inv, now = getNow(), bankRate = DEFAULT_BANK_RATE) {
  const amount = Number(inv.amount) || 0;
  const rawStatus = String(inv.status || "Pending");
  const lowerStatus = rawStatus.toLowerCase();
  const isPaid = lowerStatus === "paid";
  const isAwaiting = lowerStatus === "awaiting confirmation";
  const daysOverdue = isPaid ? 0 : Math.max(0, daysBetweenDates(inv.dueDate, now));
  const effectiveStatus = isPaid
    ? "Paid"
    : isAwaiting
    ? "Awaiting Confirmation"
    : daysOverdue > 0
    ? "Overdue"
    : "Pending";
  const ratePerMonth = Number.isFinite(Number(inv.lateFeePercentPerMonth))
    ? Number(inv.lateFeePercentPerMonth)
    : 2.0;
  const contractualFee = isPaid ? 0 : contractualLateFee(amount, ratePerMonth, daysOverdue);
  const msmedFee = isPaid ? 0 : msmedInterest(amount, daysOverdue, bankRate);
  const lateFee = inv.interestMode === "msmed" ? msmedFee : contractualFee;
  return {
    status: effectiveStatus,
    daysOverdue,
    effectiveRatePerMonth:
      inv.interestMode === "msmed"
        ? Math.round(((3 * (Number(bankRate) || DEFAULT_BANK_RATE)) / 12) * 100) / 100
        : Math.round(ratePerMonth * 100) / 100,
    contractualLateFee: contractualFee,
    msmedInterest: msmedFee,
    lateFee,
    totalWithLateFee: amount + lateFee
  };
}

module.exports = {
  MS_PER_DAY,
  getNow,
  getDemoOffsetDays,
  setDemoOffsetDays,
  toIsoDate,
  daysBetweenDates,
  addDaysToIsoDate,
  computeInvoiceMetrics
};
