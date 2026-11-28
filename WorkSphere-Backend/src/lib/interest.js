// Default RBI Bank Rate (% p.a.) — verify against the current published RBI bank rate before relying on statutory interest.
const DEFAULT_BANK_RATE = 6.5;

/**
 * Computes simple daily-prorated contractual late fee:
 * amount * ((ratePerMonth / 100) / 30) * daysOverdue
 */
function contractualLateFee(amount, ratePerMonth, daysOverdue) {
  const principal = Number(amount);
  const rate = Number(ratePerMonth);
  const days = Math.floor(Number(daysOverdue));
  if (!Number.isFinite(principal) || principal <= 0) return 0;
  if (!Number.isFinite(rate) || rate <= 0) return 0;
  if (!Number.isFinite(days) || days <= 0) return 0;
  return Math.round(principal * ((rate / 100) / 30) * days);
}

/**
 * Computes MSMED Act statutory compound interest:
 * 3x bankRate (% p.a.) with monthly compounding, applied ONLY after 45 days past due.
 */
function msmedInterest(amount, daysPastDue, bankRate = DEFAULT_BANK_RATE) {
  const principal = Number(amount);
  const days = Math.floor(Number(daysPastDue));
  const rate = Number(bankRate);
  if (!Number.isFinite(principal) || principal <= 0) return 0;
  if (!Number.isFinite(rate) || rate <= 0) return 0;
  if (!Number.isFinite(days) || days <= 45) return 0;

  const annualRatePct = 3 * rate;
  const monthlyRate = annualRatePct / 100 / 12;
  const months = days / 30;
  const compoundFactor = Math.pow(1 + monthlyRate, months) - 1;
  return Math.round(principal * compoundFactor);
}

/**
 * Client Reliability Score (0-100):
 * 100 - (late_invoice_ratio * 50) - min(avg_days_late, 30) - (broken_promises * 10), floor 0.
 * Badges: Reliable (80+, green), Watch (50-79, yellow), Risky (<50, red).
 */
function computeClientReliability({ totalInvoices = 0, lateInvoices = 0, avgDaysLate = 0, brokenPromises = 0 } = {}) {
  const total = Math.max(0, Number(totalInvoices) || 0);
  const late = Math.max(0, Number(lateInvoices) || 0);
  const lateRatio = total > 0 ? Math.min(1, late / total) : 0;
  const cappedAvgDays = Math.min(Math.max(0, Number(avgDaysLate) || 0), 30);
  const broken = Math.max(0, Number(brokenPromises) || 0);

  const rawScore = 100 - lateRatio * 50 - cappedAvgDays - broken * 10;
  const score = Math.max(0, Math.min(100, Math.round(rawScore)));

  let badge = "Reliable";
  let color = "green";
  let suggestion = "";
  if (score < 50) {
    badge = "Risky";
    color = "red";
    suggestion = "High delay risk: request 50% advance and net-7 payment terms.";
  } else if (score < 80) {
    badge = "Watch";
    color = "yellow";
    suggestion = "Moderate delay history: enable due-3 reminders and milestone billing.";
  }

  return {
    score,
    badge,
    color,
    suggestion,
    lateInvoiceRatio: Math.round(lateRatio * 100) / 100,
    avgDaysLate: Math.round(cappedAvgDays * 10) / 10,
    brokenPromises: broken
  };
}

module.exports = {
  DEFAULT_BANK_RATE,
  contractualLateFee,
  msmedInterest,
  computeClientReliability
};
