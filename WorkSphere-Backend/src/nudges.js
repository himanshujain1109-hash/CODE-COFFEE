const db = require("./db");
const { sendTransactionalEmail } = require("./email");
const { computeInvoiceMetrics, getNow, toIsoDate } = require("./time");

const TONE_LABELS = {
  friendly: "Friendly Reminder (Due -3d)",
  polite: "Polite Reminder (Due Day)",
  neutral: "Neutral Status Check",
  firm: "Firm Follow-Up (Due +7d)",
  formal: "Formal Notice (Due +15d)",
  promise_followup: "Promise Follow-Up"
};

function buildPaymentUrls(invoice, baseUrl = "") {
  const cleanBase = String(baseUrl || "").replace(/\/+$/, "");
  const token = invoice.publicToken || "";
  const payUrl = token ? `${cleanBase}/pay/${encodeURIComponent(token)}` : `${cleanBase}/pay`;
  const optOutUrl = `${payUrl}?optout=1`;
  return { payUrl, optOutUrl };
}

function renderNudgeMessage({
  tone = "polite",
  invoice,
  metrics,
  freelancerName = "WorkSphere Freelancer",
  baseUrl = ""
}) {
  const invNo = invoice.invoiceNumber || `WS-${invoice.id}`;
  const clientName = invoice.client || "there";
  const principalStr = `₹${Number(invoice.amount || 0).toLocaleString("en-IN")}`;
  const lateFee = Number(metrics?.lateFee || 0);
  const totalPayable = Number(metrics?.totalWithLateFee || invoice.amount || 0);
  const totalStr = `₹${totalPayable.toLocaleString("en-IN")}`;
  const lateFeeLine =
    lateFee > 0
      ? ` (includes ₹${lateFee.toLocaleString("en-IN")} late fee at ${metrics.effectiveRatePerMonth}%/mo)`
      : "";
  const { payUrl, optOutUrl } = buildPaymentUrls(invoice, baseUrl);

  let intro = "";
  let subject = "";

  switch (tone) {
    case "friendly":
      subject = `Friendly reminder: Invoice ${invNo} due on ${invoice.dueDate}`;
      intro = `Hi ${clientName}, hope you're doing well! Just a gentle heads-up that invoice ${invNo} for ${principalStr} is due on ${invoice.dueDate}.`;
      break;
    case "polite":
      subject = `Payment due today: Invoice ${invNo} (${totalStr})`;
      intro = `Hi ${clientName}, hope your week is going well! This is a polite reminder that invoice ${invNo} for ${totalStr}${lateFeeLine} is due today (${invoice.dueDate}).`;
      break;
    case "neutral":
      subject = `Invoice status update: ${invNo} (${totalStr})`;
      intro = `Hello ${clientName}, following up on invoice ${invNo} dated due ${invoice.dueDate} for ${totalStr}${lateFeeLine}. Please review the invoice details and payment options below.`;
      break;
    case "firm":
      subject = `Overdue follow-up: Invoice ${invNo} (${totalStr})`;
      intro = `Hello ${clientName}, invoice ${invNo} for ${principalStr} is now ${metrics?.daysOverdue || 7} days past due. Total payable is ${totalStr}${lateFeeLine}. Please clear it at your earliest convenience or share a payment date.`;
      break;
    case "formal":
      subject = `Formal payment notice: Invoice ${invNo} (${totalStr})`;
      intro = `Dear ${clientName}, this is a formal follow-up regarding overdue invoice ${invNo} (${metrics?.daysOverdue || 15} days overdue). The total payable balance is ${totalStr}${lateFeeLine}. Kindly settle or update your payment date using the link below.`;
      break;
    case "promise_followup":
      subject = `Follow-up on promised payment: Invoice ${invNo}`;
      intro = `Hi ${clientName}, we noticed the promised payment date for invoice ${invNo} (${totalStr}${lateFeeLine}) has passed. Could you please complete the payment or let us know if you need any assistance?`;
      break;
    default:
      subject = `Payment reminder: Invoice ${invNo}`;
      intro = `Hi ${clientName}, here is your payment reminder for invoice ${invNo} totaling ${totalStr}${lateFeeLine}.`;
  }

  const body = [
    intro,
    "",
    `Invoice: ${invNo}`,
    `Amount: ${principalStr}${lateFee > 0 ? ` | Late Fee: ₹${lateFee.toLocaleString("en-IN")}` : ""} | Total Payable: ${totalStr}`,
    `Pay via UPI / Card or request a new date: ${payUrl}`,
    `Stop automated reminders: ${optOutUrl}`,
    "",
    `Warm regards,`,
    freelancerName
  ].join("\n");

  return { subject, body, payUrl, optOutUrl };
}

function buildWhatsAppUrl(phone, message) {
  const digits = String(phone || "").replace(/\D/g, "");
  const normalized = digits.length === 10 ? `91${digits}` : digits;
  const encoded = encodeURIComponent(String(message || ""));
  return normalized ? `https://wa.me/${normalized}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

async function processBrokenPromises({ settings, invoiceMap, clientMap }) {
  const now = getNow();
  const todayIso = toIsoDate(now);
  const allPromises = await db.listPaymentPromises();
  let brokenCount = 0;

  for (const promise of allPromises) {
    if (promise.outcome !== "pending") continue;
    if (!promise.promisedDate || String(promise.promisedDate).slice(0, 10) >= todayIso) continue;

    const inv = invoiceMap.get(promise.invoiceId);
    if (!inv) continue;
    if (String(inv.status).toLowerCase() === "paid") {
      await db.updatePaymentPromiseOutcome(promise.id, "kept");
      continue;
    }

    await db.updatePaymentPromiseOutcome(promise.id, "broken");
    await db.logInvoiceEvent(inv.id, "promise_broken", { promisedDate: promise.promisedDate });
    await db.createNotification(
      "promise_broken",
      `Promised payment missed: ${inv.invoiceNumber || "WS-" + inv.id}`,
      `${inv.client} missed the promised date (${promise.promisedDate}).`,
      "paynudge",
      { invoiceId: inv.id }
    );
    brokenCount += 1;

    const client = inv.clientId ? clientMap.get(inv.clientId) : null;
    if (client?.optedOut) continue;

    const existingNudges = await db.listNudges(inv.id);
    const hasFollowup = existingNudges.some(n => n.tone === "promise_followup");
    if (!hasFollowup) {
      await db.createNudge({
        invoiceId: inv.id,
        scheduledAt: now.toISOString(),
        tone: "promise_followup",
        channel: "email",
        status: "pending",
        messageBody: ""
      });
    }
  }

  return brokenCount;
}

async function runDueNudges({ baseUrl = "" } = {}) {
  const [settings, profile, invoices, clients, promises] = await Promise.all([
    db.getAppSettings(),
    db.getProfile(),
    db.listInvoices(),
    db.listClients(),
    db.listPaymentPromises()
  ]);

  const invoiceMap = new Map(invoices.map(i => [i.id, i]));
  const clientMap = new Map(clients.map(c => [c.id, c]));

  const brokenPromises = await processBrokenPromises({ settings, invoiceMap, clientMap });

  const now = getNow();
  const nowMs = now.getTime();
  const todayIso = toIsoDate(now);
  const allNudges = await db.listNudges();

  const summary = {
    processed: 0,
    sent: 0,
    simulated: 0,
    skipped: 0,
    failed: 0,
    brokenPromises,
    simulatedDate: todayIso,
    items: []
  };

  for (const nudge of allNudges) {
    if (nudge.status !== "pending") continue;
    const schedMs = new Date(nudge.scheduledAt).getTime();
    if (Number.isNaN(schedMs) || schedMs > nowMs) continue;

    const inv = invoiceMap.get(nudge.invoiceId);
    if (!inv) continue;

    summary.processed += 1;
    const client = inv.clientId ? clientMap.get(inv.clientId) : null;
    const activePromise = promises.find(
      p => p.invoiceId === inv.id && p.outcome === "pending" && String(p.promisedDate).slice(0, 10) >= todayIso
    );

    const isPaid = String(inv.status).toLowerCase() === "paid";
    const isOptedOut = Boolean(client?.optedOut);

    if (isPaid || isOptedOut || (activePromise && nudge.tone !== "promise_followup")) {
      await db.updateNudge(nudge.id, { status: "skipped" });
      summary.skipped += 1;
      summary.items.push({ id: nudge.id, invoiceId: inv.id, tone: nudge.tone, status: "skipped" });
      continue;
    }

    const metrics = computeInvoiceMetrics(inv, now, settings.bankRate);
    const { subject, body } = renderNudgeMessage({
      tone: nudge.tone,
      invoice: inv,
      metrics,
      freelancerName: profile?.name || "WorkSphere Freelancer",
      baseUrl
    });

    const recipientEmail = client?.email || "";
    let finalStatus = "sent";
    let finalChannel = "simulated";

    if (recipientEmail) {
      try {
        await sendTransactionalEmail({
          toEmail: recipientEmail,
          subject,
          message: body,
          senderName: profile?.name || "WorkSphere Freelancer",
          senderEmail: profile?.email || "",
          invoiceId: inv.id
        });
        finalStatus = "sent";
        finalChannel = "email";
        summary.sent += 1;
      } catch (err) {
        if (err?.code === "EMAIL_NOT_CONFIGURED") {
          finalStatus = "sent";
          finalChannel = "simulated";
          summary.simulated += 1;
        } else {
          finalStatus = "failed";
          finalChannel = "email";
          summary.failed += 1;
        }
      }
    } else {
      finalStatus = "sent";
      finalChannel = "simulated";
      summary.simulated += 1;
    }

    const sentAt = finalStatus === "sent" ? now.toISOString() : null;
    await db.updateNudge(nudge.id, {
      status: finalStatus,
      channel: finalChannel,
      messageBody: body,
      sentAt
    });
    await db.logInvoiceEvent(inv.id, finalStatus === "failed" ? "nudge_failed" : "nudge_sent", {
      tone: nudge.tone,
      channel: finalChannel
    });

    const waUrl = buildWhatsAppUrl(client?.phone || "", body);
    if (finalStatus !== "failed") {
      await db.createNotification(
        "nudge_sent",
        `Nudge ${finalChannel === "simulated" ? "sent (simulated)" : "sent"} · ${inv.invoiceNumber || "WS-" + inv.id}`,
        `${nudge.tone} reminder to ${inv.client}`,
        "paynudge",
        { invoiceId: inv.id, waUrl }
      );
    }

    summary.items.push({
      id: nudge.id,
      invoiceId: inv.id,
      tone: nudge.tone,
      status: finalChannel === "simulated" ? "sent (simulated)" : finalStatus,
      waUrl
    });
  }

  return summary;
}

async function rewriteNudgeWithGemini({
  tone = "polite",
  invoice,
  metrics,
  freelancerName = "WorkSphere Freelancer",
  baseUrl = ""
}) {
  const fallback = renderNudgeMessage({ tone, invoice, metrics, freelancerName, baseUrl });
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return { ...fallback, provider: "Built-in Template" };
  }

  const invNo = invoice.invoiceNumber || `WS-${invoice.id}`;
  const prompt = [
    `Rewrite this freelance payment reminder in a ${tone} tone.`,
    `Strict rules:`,
    `1. Keep the exact invoice number (${invNo}) unchanged.`,
    `2. Keep the exact total payable amount (₹${Number(metrics?.totalWithLateFee || invoice.amount).toLocaleString("en-IN")}) unchanged.`,
    `3. Keep the exact payment link (${fallback.payUrl}) and opt-out link (${fallback.optOutUrl}) unchanged.`,
    `4. Stay professional and respectful. Never threaten or use hostile language.`,
    `5. Return plain message text only (no markdown code fences).`,
    ``,
    `Base draft:\n${fallback.body}`
  ].join("\n");

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
        signal: AbortSignal.timeout(7000)
      }
    );
    if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
    const data = await res.json();
    const text = String(data.candidates?.[0]?.content?.parts?.[0]?.text || "").trim();
    if (!text || !text.includes(invNo) || !text.includes(fallback.payUrl)) {
      return { ...fallback, provider: "Built-in Template" };
    }
    return { ...fallback, body: text, provider: "Gemini API" };
  } catch {
    return { ...fallback, provider: "Built-in Template" };
  }
}

module.exports = {
  TONE_LABELS,
  buildWhatsAppUrl,
  renderNudgeMessage,
  rewriteNudgeWithGemini,
  runDueNudges
};
