const crypto = require("crypto");
const { addDaysToIsoDate, daysBetweenDates, getNow, setDemoOffsetDays, toIsoDate } = require("./time");

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const INDIAN_PHONE_RE = /^(?:\+91[\-\s]?|91[\-\s]?|0)?([6-9]\d{9})$/;

function validateClientInput({ name, email = "", phone = "", optedOut = false } = {}) {
  const errors = {};
  const cleanName = String(name || "").trim();
  const cleanEmail = String(email || "").trim().toLowerCase();
  const rawPhone = String(phone || "").trim();
  const strippedPhone = rawPhone.replace(/[\s()-]/g, "");
  let cleanPhone = "";

  if (cleanName.length < 2) {
    errors.name = "Client name must be at least 2 characters.";
  } else if (cleanName.length > 100) {
    errors.name = "Client name must be 100 characters or fewer.";
  }

  if (cleanEmail && (!EMAIL_RE.test(cleanEmail) || cleanEmail.length > 160)) {
    errors.email = "Please enter a valid email address.";
  }

  if (rawPhone) {
    const match = strippedPhone.match(INDIAN_PHONE_RE);
    if (!match) {
      errors.phone = "Enter a valid 10-digit Indian mobile number (e.g. +91 9876543210).";
    } else {
      cleanPhone = `+91${match[1]}`;
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    data: {
      name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      optedOut: Boolean(optedOut)
    }
  };
}

const DEFAULT_APPLICATIONS = [
  { id: 1, title: "Data Analyst Intern", company: "Nova Analytics", date: "24 Nov 2026", source: "Adzuna", status: "Interview", logo: "N", tone: "violet" },
  { id: 2, title: "Junior Python Developer", company: "Stackloop", date: "21 Nov 2026", source: "Jobicy", status: "In review", logo: "S", tone: "blue" },
  { id: 3, title: "Business Intelligence Intern", company: "FinEdge", date: "19 Nov 2026", source: "Adzuna", status: "Submitted", logo: "F", tone: "orange" }
];

const DEFAULT_PROFILE = {
  name: "Riya Sharma",
  email: "riya@paynudge.in",
  education: "B.Des Communication Design",
  preferredRole: "Freelance Brand & UI/UX Designer",
  skills: ["Brand Identity", "Figma", "UI/UX", "Packaging", "Motion Graphics", "Webflow"],
  about: "Independent freelance brand & UI/UX designer in Bengaluru using PayNudge to recover overdue client invoices without awkward follow-ups.",
  upiId: "riya.designs@upi",
  hasUdyam: true
};

const memSavedJobIds = new Set(["1", "2", "4"]);
const memApplications = [...DEFAULT_APPLICATIONS];
const memInvoices = [];
const memClients = [];
const memNudges = [];
const memPaymentPromises = [];
const memInvoiceEvents = [];
const memNotifications = [];
const memResumeAnalyses = [];
let memAppSettings = {
  demoOffsetDays: 0,
  bankRate: 6.5,
  hasUdyam: false,
  notifyApplicationUpdates: true,
  notifyInApp: true,
  notifyEmail: true,
  notifyWhatsapp: true,
  notifyEmailAddress: "",
  notifyWhatsappPhone: ""
};
let memProfile = { ...DEFAULT_PROFILE };
const memUsers = new Map();

function getSupabaseConfig() {
  const url = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || "";
  return { url, key };
}

class DatabaseError extends Error {
  constructor(message, status = 503) {
    super(message);
    this.name = "DatabaseError";
    this.code = "DB_ERROR";
    this.status = status;
  }
}

function isSupabaseConfigured() {
  const { url, key } = getSupabaseConfig();
  return Boolean(url && key);
}

async function supabaseFetch(tablePath, options = {}) {
  const { url, key } = getSupabaseConfig();
  const headers = {
    apikey: key,
    "Content-Type": "application/json",
    ...(options.headers || {})
  };
  if (!key.startsWith("sb_")) {
    headers.Authorization = `Bearer ${key}`;
  }
  const res = await fetch(`${url}/rest/v1/${tablePath}`, {
    ...options,
    headers,
    signal: AbortSignal.timeout(5000)
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Supabase ${res.status}: ${errText}`);
  }
  return res.status === 204 ? null : res.json();
}

async function getSavedJobIds() {
  if (!isSupabaseConfigured()) return new Set(memSavedJobIds);
  try {
    const rows = await supabaseFetch("saved_jobs?select=job_id");
    return new Set((rows || []).map(r => String(r.job_id)));
  } catch (err) {
    console.warn("Supabase saved_jobs read failed, using memory:", err.message);
    return new Set(memSavedJobIds);
  }
}

async function setJobSaved(jobId, saved) {
  const idStr = String(jobId);
  if (saved) memSavedJobIds.add(idStr);
  else memSavedJobIds.delete(idStr);

  if (!isSupabaseConfigured()) return;
  try {
    if (saved) {
      await supabaseFetch("saved_jobs?on_conflict=job_id", {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates" },
        body: JSON.stringify({ job_id: idStr })
      });
    } else {
      await supabaseFetch(`saved_jobs?job_id=eq.${encodeURIComponent(idStr)}`, {
        method: "DELETE"
      });
    }
  } catch (err) {
    console.warn("Supabase saved_jobs write failed:", err.message);
  }
}

async function listApplications() {
  if (!isSupabaseConfigured()) return memApplications;
  try {
    const rows = await supabaseFetch("applications?select=*&order=created_at.desc");
    return rows || [];
  } catch (err) {
    console.warn("Supabase applications read failed, using memory:", err.message);
    return memApplications;
  }
}

async function createApplication(payload) {
  const existingMem = memApplications.find(item => item.title === payload.title && item.company === payload.company);
  if (!isSupabaseConfigured()) {
    if (existingMem) return { created: false, item: existingMem };
    memApplications.unshift(payload);
    return { created: true, item: payload };
  }

  try {
    const matches = await supabaseFetch(
      `applications?title=eq.${encodeURIComponent(payload.title)}&company=eq.${encodeURIComponent(payload.company)}&limit=1`
    );
    if (matches && matches.length) {
      return { created: false, item: matches[0] };
    }
    const inserted = await supabaseFetch("applications", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify(payload)
    });
    return { created: true, item: inserted?.[0] || payload };
  } catch (err) {
    console.warn("Supabase application insert failed, using memory:", err.message);
    if (existingMem) return { created: false, item: existingMem };
    memApplications.unshift(payload);
    return { created: true, item: payload };
  }
}

async function updateApplicationStatus(id, status) {
  const numId = Number(id);
  if (!isSupabaseConfigured()) {
    const app = memApplications.find(item => item.id === numId);
    if (!app) return null;
    app.status = status;
    return app;
  }

  try {
    const updated = await supabaseFetch(`applications?id=eq.${numId}`, {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({ status })
    });
    return updated?.[0] || null;
  } catch (err) {
    console.warn("Supabase application update failed:", err.message);
    const app = memApplications.find(item => item.id === numId);
    if (!app) return null;
    app.status = status;
    return app;
  }
}

async function deleteApplication(id) {
  const numId = Number(id);
  const idx = memApplications.findIndex(item => item.id === numId);
  if (idx !== -1) memApplications.splice(idx, 1);

  if (!isSupabaseConfigured()) return idx !== -1;
  try {
    const deleted = await supabaseFetch(`applications?id=eq.${numId}`, {
      method: "DELETE",
      headers: { Prefer: "return=representation" }
    });
    return Array.isArray(deleted) ? deleted.length > 0 : true;
  } catch (err) {
    console.warn("Supabase application delete failed:", err.message);
    return false;
  }
}

function mapInvoiceRow(row) {
  const numId = Number(row.id);
  return {
    id: numId,
    invoiceNumber: row.invoice_number || row.invoiceNumber || `WS-${numId}`,
    client: row.client,
    clientId: row.client_id ?? row.clientId ?? null,
    description: row.description || "",
    amount: Number(row.amount),
    dueDate: row.due_date ?? row.dueDate,
    lateFeePercentPerMonth: Number(row.late_fee_percent_per_month ?? row.lateFeePercentPerMonth ?? 2.0),
    interestMode: row.interest_mode ?? row.interestMode ?? "contractual",
    status: row.status,
    paidAt: row.paid_at ?? row.paidAt ?? null,
    publicToken: row.public_token ?? row.publicToken ?? null
  };
}

function mapClientRow(row) {
  return {
    id: Number(row.id),
    name: row.name,
    email: row.email || "",
    phone: row.phone || "",
    optedOut: Boolean(row.opted_out ?? row.optedOut),
    createdAt: row.created_at ?? row.createdAt ?? null
  };
}

async function listClients() {
  if (!isSupabaseConfigured()) return memClients;
  try {
    const rows = await supabaseFetch("clients?select=*&order=id.desc");
    return (rows || []).map(mapClientRow);
  } catch (err) {
    console.warn("Supabase clients read failed:", err.message);
    return memClients;
  }
}

async function createClient({ name, email = "", phone = "", optedOut = false }) {
  if (!isSupabaseConfigured()) {
    const item = {
      id: Math.max(0, ...memClients.map(c => c.id)) + 1,
      name,
      email,
      phone,
      optedOut: Boolean(optedOut),
      createdAt: getNow().toISOString()
    };
    memClients.unshift(item);
    return item;
  }
  const inserted = await supabaseFetch("clients", {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({ name, email, phone, opted_out: Boolean(optedOut) })
  });
  return inserted?.[0] ? mapClientRow(inserted[0]) : null;
}

async function getClientById(id) {
  const numId = Number(id);
  if (!numId) return null;
  if (!isSupabaseConfigured()) {
    return memClients.find(c => c.id === numId) || null;
  }
  const rows = await supabaseFetch(`clients?id=eq.${numId}&limit=1`);
  return rows?.[0] ? mapClientRow(rows[0]) : null;
}

async function updateClient(id, { name, email, phone, optedOut } = {}) {
  const numId = Number(id);
  const patch = {};
  if (typeof name === "string") patch.name = name.trim();
  if (typeof email === "string") patch.email = email.trim().toLowerCase();
  if (typeof phone === "string") patch.phone = phone.trim();
  if (typeof optedOut === "boolean") patch.opted_out = optedOut;

  if (!isSupabaseConfigured()) {
    const existing = memClients.find(c => c.id === numId);
    if (!existing) return null;
    if (patch.name !== undefined) existing.name = patch.name;
    if (patch.email !== undefined) existing.email = patch.email;
    if (patch.phone !== undefined) existing.phone = patch.phone;
    if (patch.opted_out !== undefined) existing.optedOut = patch.opted_out;
    return existing;
  }
  const updated = await supabaseFetch(`clients?id=eq.${numId}`, {
    method: "PATCH",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify(patch)
  });
  return updated?.[0] ? mapClientRow(updated[0]) : null;
}

async function createScheduledNudgesForInvoice(invoice) {
  const schedule = [
    { offsetDays: -3, tone: "friendly" },
    { offsetDays: 0, tone: "polite" },
    { offsetDays: 7, tone: "firm" },
    { offsetDays: 15, tone: "formal" }
  ];
  const rowsToCreate = schedule.map(step => ({
    invoice_id: Number(invoice.id),
    scheduled_at: addDaysToIsoDate(invoice.dueDate, step.offsetDays),
    tone: step.tone,
    channel: "email",
    status: "pending",
    message_body: ""
  }));

  if (!isSupabaseConfigured()) {
    const created = rowsToCreate.map((r, idx) => ({
      id: memNudges.length + idx + 1,
      invoiceId: r.invoice_id,
      scheduledAt: r.scheduled_at,
      tone: r.tone,
      channel: r.channel,
      status: r.status,
      messageBody: r.message_body,
      sentAt: null
    }));
    memNudges.push(...created);
    return created;
  }

  try {
    const inserted = await supabaseFetch("nudges", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify(rowsToCreate)
    });
    return (inserted || []).map(r => ({
      id: Number(r.id),
      invoiceId: Number(r.invoice_id),
      scheduledAt: r.scheduled_at,
      tone: r.tone,
      channel: r.channel,
      status: r.status,
      messageBody: r.message_body,
      sentAt: r.sent_at
    }));
  } catch (err) {
    console.warn("Supabase nudges batch insert failed:", err.message);
    return [];
  }
}

async function logInvoiceEvent(invoiceId, type, meta = {}) {
  const numId = Number(invoiceId);
  const createdAt = getNow().toISOString();
  if (!isSupabaseConfigured()) {
    memInvoiceEvents.unshift({
      id: memInvoiceEvents.length + 1,
      invoiceId: numId,
      type,
      meta,
      createdAt
    });
    return;
  }
  try {
    await supabaseFetch("invoice_events", {
      method: "POST",
      body: JSON.stringify({ invoice_id: numId, type, meta, created_at: createdAt })
    });
  } catch (err) {
    console.warn("Supabase invoice_events insert failed:", err.message);
  }
}

async function createNudge({ invoiceId, scheduledAt, tone = "polite", channel = "email", status = "pending", messageBody = "" }) {
  const numId = Number(invoiceId);
  if (!isSupabaseConfigured()) {
    const item = {
      id: memNudges.length + 1,
      invoiceId: numId,
      scheduledAt,
      tone,
      channel,
      status,
      messageBody,
      sentAt: null
    };
    memNudges.push(item);
    return item;
  }
  const inserted = await supabaseFetch("nudges", {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({
      invoice_id: numId,
      scheduled_at: scheduledAt,
      tone,
      channel,
      status,
      message_body: messageBody
    })
  });
  const r = inserted?.[0];
  return r
    ? {
        id: Number(r.id),
        invoiceId: Number(r.invoice_id),
        scheduledAt: r.scheduled_at,
        tone: r.tone,
        channel: r.channel,
        status: r.status,
        messageBody: r.message_body,
        sentAt: r.sent_at
      }
    : null;
}

async function getNudgeById(id) {
  const numId = Number(id);
  if (!numId) return null;
  if (!isSupabaseConfigured()) {
    return memNudges.find(n => n.id === numId) || null;
  }
  const rows = await supabaseFetch(`nudges?id=eq.${numId}&limit=1`);
  const r = rows?.[0];
  return r
    ? {
        id: Number(r.id),
        invoiceId: Number(r.invoice_id),
        scheduledAt: r.scheduled_at,
        tone: r.tone,
        channel: r.channel,
        status: r.status,
        messageBody: r.message_body,
        sentAt: r.sent_at
      }
    : null;
}

async function updateNudge(id, patch = {}) {
  const numId = Number(id);
  if (!isSupabaseConfigured()) {
    const nudge = memNudges.find(n => n.id === numId);
    if (!nudge) return null;
    if (patch.tone !== undefined) nudge.tone = patch.tone;
    if (patch.status !== undefined) nudge.status = patch.status;
    if (patch.channel !== undefined) nudge.channel = patch.channel;
    if (patch.messageBody !== undefined) nudge.messageBody = patch.messageBody;
    if (patch.sentAt !== undefined) nudge.sentAt = patch.sentAt;
    return nudge;
  }
  const dbPatch = {};
  if (patch.tone !== undefined) dbPatch.tone = patch.tone;
  if (patch.status !== undefined) dbPatch.status = patch.status;
  if (patch.channel !== undefined) dbPatch.channel = patch.channel;
  if (patch.messageBody !== undefined) dbPatch.message_body = patch.messageBody;
  if (patch.sentAt !== undefined) dbPatch.sent_at = patch.sentAt;

  const updated = await supabaseFetch(`nudges?id=eq.${numId}`, {
    method: "PATCH",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify(dbPatch)
  });
  const r = updated?.[0];
  return r
    ? {
        id: Number(r.id),
        invoiceId: Number(r.invoice_id),
        scheduledAt: r.scheduled_at,
        tone: r.tone,
        channel: r.channel,
        status: r.status,
        messageBody: r.message_body,
        sentAt: r.sent_at
      }
    : null;
}

async function updatePaymentPromiseOutcome(id, outcome) {
  const numId = Number(id);
  if (!isSupabaseConfigured()) {
    const p = memPaymentPromises.find(item => item.id === numId);
    if (!p) return null;
    p.outcome = outcome;
    return p;
  }
  const updated = await supabaseFetch(`payment_promises?id=eq.${numId}`, {
    method: "PATCH",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({ outcome })
  });
  return updated?.[0] || null;
}

async function listNudges(invoiceId = null) {
  if (!isSupabaseConfigured()) {
    return invoiceId ? memNudges.filter(n => n.invoiceId === Number(invoiceId)) : memNudges;
  }
  const query = invoiceId
    ? `nudges?invoice_id=eq.${Number(invoiceId)}&order=scheduled_at.asc`
    : "nudges?select=*&order=scheduled_at.asc";
  const rows = await supabaseFetch(query);
  return (rows || []).map(r => ({
    id: Number(r.id),
    invoiceId: Number(r.invoice_id),
    scheduledAt: r.scheduled_at,
    tone: r.tone,
    channel: r.channel,
    status: r.status,
    messageBody: r.message_body,
    sentAt: r.sent_at
  }));
}

async function listPaymentPromises(invoiceId = null) {
  if (!isSupabaseConfigured()) {
    return invoiceId ? memPaymentPromises.filter(p => p.invoiceId === Number(invoiceId)) : memPaymentPromises;
  }
  const query = invoiceId
    ? `payment_promises?invoice_id=eq.${Number(invoiceId)}&order=id.desc`
    : "payment_promises?select=*&order=id.desc";
  const rows = await supabaseFetch(query);
  return (rows || []).map(r => ({
    id: Number(r.id),
    invoiceId: Number(r.invoice_id),
    promisedDate: r.promised_date,
    outcome: r.outcome,
    createdAt: r.created_at
  }));
}

async function listInvoiceEvents(invoiceId = null) {
  if (!isSupabaseConfigured()) {
    return invoiceId ? memInvoiceEvents.filter(e => e.invoiceId === Number(invoiceId)) : memInvoiceEvents;
  }
  const query = invoiceId
    ? `invoice_events?invoice_id=eq.${Number(invoiceId)}&order=created_at.desc`
    : "invoice_events?select=*&order=created_at.desc";
  const rows = await supabaseFetch(query);
  return (rows || []).map(r => ({
    id: Number(r.id),
    invoiceId: Number(r.invoice_id),
    type: r.type,
    meta: r.meta || {},
    createdAt: r.created_at
  }));
}

function mapAppSettingsRow(row) {
  return {
    demoOffsetDays: Number(row.demo_offset_days || 0),
    bankRate: Number(row.bank_rate ?? 6.5),
    hasUdyam: Boolean(row.has_udyam),
    notifyApplicationUpdates: row.notify_application_updates ?? true,
    notifyInApp: row.notify_in_app ?? true,
    notifyEmail: row.notify_email ?? true,
    notifyWhatsapp: row.notify_whatsapp ?? true,
    notifyEmailAddress: row.notify_email_address || "",
    notifyWhatsappPhone: row.notify_whatsapp_phone || ""
  };
}

async function getAppSettings() {
  if (!isSupabaseConfigured()) {
    setDemoOffsetDays(memAppSettings.demoOffsetDays);
    return { ...memAppSettings };
  }
  try {
    const rows = await supabaseFetch("app_settings?id=eq.1&limit=1");
    if (rows && rows[0]) {
      memAppSettings = mapAppSettingsRow(rows[0]);
      setDemoOffsetDays(memAppSettings.demoOffsetDays);
    }
    return { ...memAppSettings };
  } catch (err) {
    console.warn("Supabase app_settings read failed:", err.message);
    setDemoOffsetDays(memAppSettings.demoOffsetDays);
    return { ...memAppSettings };
  }
}

async function updateAppSettings(patch = {}) {
  const current = await getAppSettings();
  const nextOffset =
    patch.demoOffsetDays !== undefined && Number.isFinite(Number(patch.demoOffsetDays))
      ? Math.trunc(Number(patch.demoOffsetDays))
      : current.demoOffsetDays;
  const nextBankRate =
    patch.bankRate !== undefined && Number.isFinite(Number(patch.bankRate)) && Number(patch.bankRate) >= 0
      ? Number(patch.bankRate)
      : current.bankRate;
  const nextHasUdyam = typeof patch.hasUdyam === "boolean" ? patch.hasUdyam : Boolean(current.hasUdyam);
  const nextNotifyAppUpdates =
    typeof patch.notifyApplicationUpdates === "boolean" ? patch.notifyApplicationUpdates : Boolean(current.notifyApplicationUpdates);
  const nextNotifyInApp = typeof patch.notifyInApp === "boolean" ? patch.notifyInApp : Boolean(current.notifyInApp);
  const nextNotifyEmail = typeof patch.notifyEmail === "boolean" ? patch.notifyEmail : Boolean(current.notifyEmail);
  const nextNotifyWhatsapp =
    typeof patch.notifyWhatsapp === "boolean" ? patch.notifyWhatsapp : Boolean(current.notifyWhatsapp);

  let nextEmailAddr = current.notifyEmailAddress || "";
  if (typeof patch.notifyEmailAddress === "string") {
    const trimmed = patch.notifyEmailAddress.trim().toLowerCase();
    if (trimmed && (!EMAIL_RE.test(trimmed) || trimmed.length > 160)) {
      throw new DatabaseError("Please enter a valid notification email address.", 400);
    }
    nextEmailAddr = trimmed;
  }

  let nextWhatsappPhone = current.notifyWhatsappPhone || "";
  if (typeof patch.notifyWhatsappPhone === "string") {
    const rawPh = patch.notifyWhatsappPhone.trim();
    if (rawPh) {
      const match = rawPh.replace(/[\s()-]/g, "").match(INDIAN_PHONE_RE);
      if (!match) {
        throw new DatabaseError("Enter a valid 10-digit Indian WhatsApp number (e.g. +91 9876543210).", 400);
      }
      nextWhatsappPhone = `+91${match[1]}`;
    } else {
      nextWhatsappPhone = "";
    }
  }

  memAppSettings = {
    demoOffsetDays: nextOffset,
    bankRate: nextBankRate,
    hasUdyam: nextHasUdyam,
    notifyApplicationUpdates: nextNotifyAppUpdates,
    notifyInApp: nextNotifyInApp,
    notifyEmail: nextNotifyEmail,
    notifyWhatsapp: nextNotifyWhatsapp,
    notifyEmailAddress: nextEmailAddr,
    notifyWhatsappPhone: nextWhatsappPhone
  };
  setDemoOffsetDays(nextOffset);

  if (!isSupabaseConfigured()) return { ...memAppSettings };
  try {
    const rows = await supabaseFetch("app_settings?on_conflict=id", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=representation" },
      body: JSON.stringify({
        id: 1,
        demo_offset_days: nextOffset,
        bank_rate: nextBankRate,
        has_udyam: nextHasUdyam,
        notify_application_updates: nextNotifyAppUpdates,
        notify_in_app: nextNotifyInApp,
        notify_email: nextNotifyEmail,
        notify_whatsapp: nextNotifyWhatsapp,
        notify_email_address: nextEmailAddr,
        notify_whatsapp_phone: nextWhatsappPhone,
        updated_at: new Date().toISOString()
      })
    });
    if (rows && rows[0]) {
      memAppSettings = mapAppSettingsRow(rows[0]);
      setDemoOffsetDays(memAppSettings.demoOffsetDays);
    }
  } catch (err) {
    console.warn("Supabase app_settings save failed:", err.message);
  }
  return { ...memAppSettings };
}

async function createNotification(type, title, body = "", link = "paynudge", meta = {}, userId = "default") {
  const createdAt = getNow().toISOString();
  if (!isSupabaseConfigured()) {
    const item = {
      id: memNotifications.length ? Math.max(...memNotifications.map(n => n.id)) + 1 : 1,
      userId,
      type,
      title,
      body,
      link,
      meta,
      read: false,
      createdAt
    };
    memNotifications.unshift(item);
    return item;
  }
  try {
    const inserted = await supabaseFetch("notifications", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({
        user_id: userId,
        type,
        title,
        body,
        link,
        meta,
        read: false,
        created_at: createdAt
      })
    });
    const r = inserted?.[0];
    return r
      ? {
          id: Number(r.id),
          userId: r.user_id,
          type: r.type,
          title: r.title,
          body: r.body,
          link: r.link,
          meta: r.meta || {},
          read: Boolean(r.read),
          createdAt: r.created_at
        }
      : null;
  } catch (err) {
    console.warn("Supabase notification insert failed:", err.message);
    return null;
  }
}

async function listNotifications({ limit = 20 } = {}) {
  if (!isSupabaseConfigured()) {
    return memNotifications.slice(0, limit);
  }
  try {
    const rows = await supabaseFetch(`notifications?select=*&order=created_at.desc,id.desc&limit=${Number(limit)}`);
    return (rows || []).map(r => ({
      id: Number(r.id),
      userId: r.user_id,
      type: r.type,
      title: r.title,
      body: r.body,
      link: r.link,
      meta: r.meta || {},
      read: Boolean(r.read),
      createdAt: r.created_at
    }));
  } catch (err) {
    console.warn("Supabase notifications read failed:", err.message);
    return memNotifications.slice(0, limit);
  }
}

async function markNotificationRead(id) {
  const numId = Number(id);
  if (!isSupabaseConfigured()) {
    const item = memNotifications.find(n => n.id === numId);
    if (!item) return null;
    item.read = true;
    return item;
  }
  const updated = await supabaseFetch(`notifications?id=eq.${numId}`, {
    method: "PATCH",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({ read: true })
  });
  return updated?.[0] ? { ...updated[0], id: Number(updated[0].id), read: Boolean(updated[0].read) } : null;
}

async function markAllNotificationsRead() {
  if (!isSupabaseConfigured()) {
    memNotifications.forEach(n => { n.read = true; });
    return true;
  }
  await supabaseFetch("notifications?read=eq.false", {
    method: "PATCH",
    body: JSON.stringify({ read: true })
  });
  return true;
}

async function saveResumeAnalysis({ userId = "default", candidateName = "", targetRole = "", score = 0, analysis = {} }) {
  const createdAt = getNow().toISOString();
  if (!isSupabaseConfigured()) {
    const item = {
      id: memResumeAnalyses.length + 1,
      userId,
      candidateName,
      targetRole,
      score: Number(score) || 0,
      analysis,
      createdAt
    };
    memResumeAnalyses.unshift(item);
    return item;
  }
  const inserted = await supabaseFetch("resume_analyses", {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({
      user_id: userId,
      candidate_name: candidateName,
      target_role: targetRole,
      score: Number(score) || 0,
      analysis,
      created_at: createdAt
    })
  });
  const r = inserted?.[0];
  return r
    ? {
        id: Number(r.id),
        userId: r.user_id,
        candidateName: r.candidate_name,
        targetRole: r.target_role,
        score: Number(r.score),
        analysis: r.analysis || {},
        createdAt: r.created_at
      }
    : null;
}

async function listResumeAnalyses(userId = "default") {
  if (!isSupabaseConfigured()) {
    return memResumeAnalyses.filter(r => r.userId === userId);
  }
  try {
    const rows = await supabaseFetch(
      `resume_analyses?user_id=eq.${encodeURIComponent(userId)}&order=created_at.desc&limit=10`
    );
    return (rows || []).map(r => ({
      id: Number(r.id),
      userId: r.user_id,
      candidateName: r.candidate_name,
      targetRole: r.target_role,
      score: Number(r.score),
      analysis: r.analysis || {},
      createdAt: r.created_at
    }));
  } catch (err) {
    console.warn("Supabase resume_analyses read failed:", err.message);
    return memResumeAnalyses.filter(r => r.userId === userId);
  }
}

async function listInvoices() {
  if (!isSupabaseConfigured()) return memInvoices;
  try {
    const rows = await supabaseFetch("invoices?select=*&order=id.desc");
    return (rows || []).map(mapInvoiceRow);
  } catch (err) {
    console.warn("Supabase invoices read failed, using memory:", err.message);
    return memInvoices;
  }
}

async function getInvoiceByPublicToken(token) {
  const clean = String(token || "").trim();
  if (!clean) return null;
  if (!isSupabaseConfigured()) {
    return memInvoices.find(item => item.publicToken === clean) || null;
  }
  try {
    const rows = await supabaseFetch(`invoices?public_token=eq.${encodeURIComponent(clean)}&limit=1`);
    return rows?.[0] ? mapInvoiceRow(rows[0]) : null;
  } catch (err) {
    console.warn("Supabase public token lookup failed:", err.message);
    return memInvoices.find(item => item.publicToken === clean) || null;
  }
}

async function skipPendingNudgesForInvoice(invoiceId) {
  const numId = Number(invoiceId);
  if (!isSupabaseConfigured()) {
    let count = 0;
    for (const nudge of memNudges) {
      if (nudge.invoiceId === numId && nudge.status === "pending") {
        nudge.status = "skipped";
        count += 1;
      }
    }
    return count;
  }
  try {
    const updated = await supabaseFetch(`nudges?invoice_id=eq.${numId}&status=eq.pending`, {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({ status: "skipped" })
    });
    return Array.isArray(updated) ? updated.length : 0;
  } catch (err) {
    console.warn("Supabase skip pending nudges failed:", err.message);
    return 0;
  }
}

async function createPaymentPromise(invoiceId, promisedDate) {
  const numId = Number(invoiceId);
  const todayIso = toIsoDate(getNow());
  const cleanDate = String(promisedDate || "").slice(0, 10);
  const diffDays = daysBetweenDates(todayIso, new Date(`${cleanDate}T00:00:00.000Z`));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate) || Number.isNaN(diffDays) || diffDays < 0 || diffDays > 14) {
    throw new DatabaseError("Promise date must be between today and 14 days ahead.", 400);
  }

  const existing = await listPaymentPromises(numId);
  if (existing && existing.length > 0) {
    throw new DatabaseError("A payment promise has already been recorded for this invoice.", 409);
  }

  let created = null;
  if (!isSupabaseConfigured()) {
    created = {
      id: memPaymentPromises.length + 1,
      invoiceId: numId,
      promisedDate: cleanDate,
      outcome: "pending",
      createdAt: getNow().toISOString()
    };
    memPaymentPromises.unshift(created);
  } else {
    const inserted = await supabaseFetch("payment_promises", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({
        invoice_id: numId,
        promised_date: cleanDate,
        outcome: "pending"
      })
    });
    const row = inserted?.[0];
    created = row
      ? {
          id: Number(row.id),
          invoiceId: Number(row.invoice_id),
          promisedDate: row.promised_date,
          outcome: row.outcome,
          createdAt: row.created_at
        }
      : { id: Date.now(), invoiceId: numId, promisedDate: cleanDate, outcome: "pending" };
  }

  await skipPendingNudgesForInvoice(numId);
  await logInvoiceEvent(numId, "promise_made", { promisedDate: cleanDate });
  return created;
}

async function optOutClientByInvoice(invoice) {
  if (!invoice) return null;
  if (invoice.clientId) {
    await updateClient(invoice.clientId, { optedOut: true });
    // Also skip pending nudges across all invoices for this client
    const allInvoices = await listInvoices();
    const clientInvoices = allInvoices.filter(i => i.clientId === invoice.clientId);
    for (const inv of clientInvoices) {
      await skipPendingNudgesForInvoice(inv.id);
    }
  } else {
    await skipPendingNudgesForInvoice(invoice.id);
  }
  await logInvoiceEvent(invoice.id, "client_opted_out", { clientId: invoice.clientId || null });
  return true;
}

async function getInvoiceById(id) {
  const numId = Number(id);
  if (!isSupabaseConfigured()) {
    return memInvoices.find(item => item.id === numId) || null;
  }
  try {
    const rows = await supabaseFetch(`invoices?id=eq.${numId}&limit=1`);
    return rows?.[0] ? mapInvoiceRow(rows[0]) : null;
  } catch (err) {
    console.warn("Supabase invoice lookup failed:", err.message);
    return memInvoices.find(item => item.id === numId) || null;
  }
}

async function createInvoice({
  client,
  clientId = null,
  invoiceNumber = "",
  description = "",
  amount,
  dueDate,
  lateFeePercentPerMonth = 2.0,
  interestMode = "contractual"
}) {
  const token = crypto.randomBytes(12).toString("hex");
  const year = getNow().getUTCFullYear();
  const mode = interestMode === "msmed" ? "msmed" : "contractual";
  const feeRate = Number.isFinite(Number(lateFeePercentPerMonth)) ? Number(lateFeePercentPerMonth) : 2.0;

  if (!isSupabaseConfigured()) {
    const nextId = Math.max(100, ...memInvoices.map(i => i.id)) + 1;
    const invoice = {
      id: nextId,
      invoiceNumber: invoiceNumber || `PN-${year}-${String(nextId).padStart(3, "0")}`,
      client,
      clientId,
      description,
      amount: Number(amount),
      dueDate,
      lateFeePercentPerMonth: feeRate,
      interestMode: mode,
      status: "Pending",
      paidAt: null,
      publicToken: token
    };
    memInvoices.unshift(invoice);
    const nudges = await createScheduledNudgesForInvoice(invoice);
    await logInvoiceEvent(invoice.id, "created", {
      invoiceNumber: invoice.invoiceNumber,
      amount: invoice.amount,
      dueDate,
      nudgesScheduled: nudges.length
    });
    return { ...invoice, nudges };
  }

  try {
    const inserted = await supabaseFetch("invoices", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({
        client,
        client_id: clientId,
        invoice_number: invoiceNumber || `PN-${year}-${String(getNow().getTime()).slice(-4)}`,
        description,
        amount: Number(amount),
        due_date: dueDate,
        late_fee_percent_per_month: feeRate,
        interest_mode: mode,
        status: "Pending",
        public_token: token
      })
    });
    const mapped = inserted?.[0] ? mapInvoiceRow(inserted[0]) : null;
    if (mapped) {
      const nudges = await createScheduledNudgesForInvoice(mapped);
      await logInvoiceEvent(mapped.id, "created", {
        invoiceNumber: mapped.invoiceNumber,
        amount: mapped.amount,
        dueDate: mapped.dueDate,
        nudgesScheduled: nudges.length
      });
      return { ...mapped, nudges };
    }
    return mapped;
  } catch (err) {
    console.warn("Supabase invoice insert failed, using memory:", err.message);
    const nextId = Math.max(100, ...memInvoices.map(i => i.id)) + 1;
    const invoice = {
      id: nextId,
      invoiceNumber: invoiceNumber || `PN-${year}-${String(nextId).padStart(3, "0")}`,
      client,
      clientId,
      description,
      amount: Number(amount),
      dueDate,
      lateFeePercentPerMonth: feeRate,
      interestMode: mode,
      status: "Pending",
      paidAt: null,
      publicToken: token
    };
    memInvoices.unshift(invoice);
    const nudges = await createScheduledNudgesForInvoice(invoice);
    return { ...invoice, nudges };
  }
}

async function updateInvoiceStatus(id, status) {
  const numId = Number(id);
  const paidAt = status === "Paid" ? getNow().toISOString() : null;
  if (!isSupabaseConfigured()) {
    const inv = memInvoices.find(item => item.id === numId);
    if (!inv) return null;
    inv.status = status;
    inv.paidAt = paidAt;
    await logInvoiceEvent(numId, status === "Paid" ? "marked_paid" : "status_changed", { status });
    return inv;
  }
  try {
    const updated = await supabaseFetch(`invoices?id=eq.${numId}`, {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({ status, paid_at: paidAt })
    });
    const mapped = updated?.[0] ? mapInvoiceRow(updated[0]) : null;
    if (mapped) {
      await logInvoiceEvent(numId, status === "Paid" ? "marked_paid" : "status_changed", { status });
    }
    return mapped;
  } catch (err) {
    console.warn("Supabase invoice update failed:", err.message);
    const inv = memInvoices.find(item => item.id === numId);
    if (!inv) return null;
    inv.status = status;
    inv.paidAt = paidAt;
    return inv;
  }
}

async function deleteInvoice(id) {
  const numId = Number(id);
  const idx = memInvoices.findIndex(item => item.id === numId);
  if (idx !== -1) memInvoices.splice(idx, 1);

  if (!isSupabaseConfigured()) return idx !== -1;
  try {
    const deleted = await supabaseFetch(`invoices?id=eq.${numId}`, {
      method: "DELETE",
      headers: { Prefer: "return=representation" }
    });
    return Array.isArray(deleted) ? deleted.length > 0 : true;
  } catch (err) {
    console.warn("Supabase invoice delete failed:", err.message);
    return false;
  }
}

function mapProfileRow(row) {
  return {
    name: row.name,
    email: row.email || "",
    education: row.education || "",
    preferredRole: row.preferred_role ?? row.preferredRole ?? "",
    skills: Array.isArray(row.skills) ? row.skills : DEFAULT_PROFILE.skills,
    about: row.about || ""
  };
}

async function getProfile() {
  if (!isSupabaseConfigured()) return memProfile;
  try {
    const rows = await supabaseFetch("profiles?id=eq.1&limit=1");
    if (rows && rows.length) {
      memProfile = mapProfileRow(rows[0]);
      return memProfile;
    }
    return memProfile;
  } catch (err) {
    console.warn("Supabase profile read failed, using memory:", err.message);
    return memProfile;
  }
}

async function updateProfile(body) {
  const current = await getProfile();
  const nextSkills = Array.isArray(body.skills)
    ? body.skills.map(s => String(s).trim()).filter(Boolean)
    : current.skills;

  const updated = {
    ...current,
    ...(typeof body.name === "string" && body.name.trim() ? { name: body.name.trim() } : {}),
    ...(typeof body.email === "string" ? { email: body.email.trim() } : {}),
    ...(typeof body.education === "string" ? { education: body.education.trim() } : {}),
    ...(typeof body.preferredRole === "string" ? { preferredRole: body.preferredRole.trim() } : {}),
    ...(typeof body.about === "string" ? { about: body.about.trim() } : {}),
    ...(typeof body.upiId === "string" ? { upiId: body.upiId.trim() } : {}),
    ...(typeof body.location === "string" ? { location: body.location.trim() } : {}),
    ...(typeof body.salaryTarget === "string" ? { salaryTarget: body.salaryTarget.trim() } : {}),
    ...(body.projects !== undefined ? { projects: Number(body.projects) || 0 } : {}),
    skills: nextSkills
  };
  memProfile = updated;

  if (!isSupabaseConfigured()) return updated;
  try {
    const rows = await supabaseFetch("profiles?on_conflict=id", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=representation" },
      body: JSON.stringify({
        id: 1,
        name: updated.name,
        email: updated.email,
        education: updated.education,
        preferred_role: updated.preferredRole,
        skills: updated.skills,
        about: updated.about,
        updated_at: new Date().toISOString()
      })
    });
    return rows?.[0] ? mapProfileRow(rows[0]) : updated;
  } catch (err) {
    console.warn("Supabase profile save failed, kept in memory:", err.message);
    return updated;
  }
}

function mapUserRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    passwordHash: row.password_hash ?? row.passwordHash,
    isDemo: false,
    createdAt: row.created_at ?? row.createdAt,
    profile: row.profile || {}
  };
}

async function findUserByEmail(email) {
  const clean = String(email || "").trim().toLowerCase();
  if (!clean) return null;
  if (!isSupabaseConfigured()) return memUsers.get(clean) || null;
  try {
    const rows = await supabaseFetch(`users?email=eq.${encodeURIComponent(clean)}&limit=1`);
    return rows?.[0] ? mapUserRow(rows[0]) : null;
  } catch (err) {
    console.warn("Supabase users email lookup failed:", err.message);
    throw new DatabaseError("Database connection error while looking up account.");
  }
}

async function findUserById(id) {
  if (!id) return null;
  if (!isSupabaseConfigured()) {
    for (const u of memUsers.values()) {
      if (u.id === id) return u;
    }
    return null;
  }
  try {
    const rows = await supabaseFetch(`users?id=eq.${encodeURIComponent(id)}&limit=1`);
    return rows?.[0] ? mapUserRow(rows[0]) : null;
  } catch (err) {
    console.warn("Supabase users id lookup failed:", err.message);
    throw new DatabaseError("Database connection error while loading user profile.");
  }
}

async function createUser(user) {
  if (!isSupabaseConfigured()) {
    memUsers.set(user.email, user);
    return user;
  }
  try {
    const inserted = await supabaseFetch("users", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({
        id: user.id,
        name: user.name,
        email: user.email,
        password_hash: user.passwordHash,
        profile: user.profile,
        created_at: user.createdAt,
        updated_at: user.createdAt
      })
    });
    const saved = inserted?.[0] ? mapUserRow(inserted[0]) : user;
    memUsers.set(saved.email, saved);
    return saved;
  } catch (err) {
    console.warn("Supabase user insert failed:", err.message);
    if (String(err.message).includes("23505") || String(err.message).includes("409")) {
      throw new DatabaseError("An account with this email already exists.", 409);
    }
    throw new DatabaseError("Database connection error while creating account.");
  }
}

async function updateUserProfileById(id, nextProfile) {
  for (const u of memUsers.values()) {
    if (u.id === id) {
      u.profile = nextProfile;
      u.name = nextProfile.name;
    }
  }
  if (!isSupabaseConfigured()) return nextProfile;
  try {
    const updated = await supabaseFetch(`users?id=eq.${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({
        name: nextProfile.name,
        profile: nextProfile,
        updated_at: new Date().toISOString()
      })
    });
    return updated?.[0]?.profile || nextProfile;
  } catch (err) {
    console.warn("Supabase user profile update failed:", err.message);
    return nextProfile;
  }
}

async function seedRiyaDemoData() {
  // Reset simulated clock to +0 days, enable Udyam registration, and set Riya's designer profile
  await updateAppSettings({ demoOffsetDays: 0, bankRate: 6.5, hasUdyam: true });
  await updateProfile({
    name: DEFAULT_PROFILE.name,
    email: DEFAULT_PROFILE.email,
    education: DEFAULT_PROFILE.education,
    preferredRole: DEFAULT_PROFILE.preferredRole,
    skills: DEFAULT_PROFILE.skills,
    about: DEFAULT_PROFILE.about,
    upiId: DEFAULT_PROFILE.upiId
  });

  const now = getNow();
  const isoOffset = days => toIsoDate(new Date(now.getTime() + days * 24 * 60 * 60 * 1000));

  if (isSupabaseConfigured()) {
    // Clear PayNudge tables cleanly (invoices cascade to nudges, payment_promises, invoice_events)
    await supabaseFetch("nudges?id=gt.0", { method: "DELETE" });
    await supabaseFetch("payment_promises?id=gt.0", { method: "DELETE" });
    await supabaseFetch("invoice_events?id=gt.0", { method: "DELETE" });
    await supabaseFetch("invoices?id=gt.0", { method: "DELETE" });
    await supabaseFetch("clients?id=gt.0", { method: "DELETE" });
  } else {
    memNudges.length = 0;
    memPaymentPromises.length = 0;
    memInvoiceEvents.length = 0;
    memInvoices.length = 0;
    memClients.length = 0;
  }

  const clientSpecs = [
    { name: "Karan & Meera Weddings", email: "karan.meera@weddings.in", phone: "+919820112233" },
    { name: "Aarav Tech Studio", email: "accounts@aaravtech.in", phone: "+919845001122" },
    { name: "Verma Couture", email: "finance@vermacouture.in", phone: "+919811223344" },
    { name: "Neha Bridal Studio", email: "neha@bridalstudio.in", phone: "+919876543210" },
    { name: "PixelCraft Agency", email: "billing@pixelcraft.in", phone: "+919900112244" },
    { name: "Zest Cafe Co.", email: "hello@zestcafe.in", phone: "+919731004455" }
  ];

  const createdClients = [];
  for (const spec of clientSpecs) {
    createdClients.push(await createClient(spec));
  }
  const byName = name => createdClients.find(c => c.name === name);

  // 8 invoices: 5 unpaid totaling exactly ₹85,000 stuck + 3 paid
  const invoiceSpecs = [
    {
      invoiceNumber: "PN-2026-101",
      client: byName("PixelCraft Agency"),
      description: "SaaS Rebrand & Design System (Final Milestone)",
      amount: 25000,
      dueDate: isoOffset(-55),
      lateFeePercentPerMonth: 2.5,
      interestMode: "msmed",
      status: "Overdue"
    },
    {
      invoiceNumber: "PN-2026-102",
      client: byName("Neha Bridal Studio"),
      description: "Bridal Campaign Visuals & Print Kit",
      amount: 22000,
      dueDate: isoOffset(-22),
      lateFeePercentPerMonth: 2.0,
      interestMode: "contractual",
      status: "Overdue",
      brokenPromiseDate: isoOffset(-4)
    },
    {
      invoiceNumber: "PN-2026-103",
      client: byName("Verma Couture"),
      description: "Autumn Lookbook Editorial Layout",
      amount: 18000,
      dueDate: isoOffset(0),
      lateFeePercentPerMonth: 2.0,
      interestMode: "contractual",
      status: "Pending"
    },
    {
      invoiceNumber: "PN-2026-104",
      client: byName("PixelCraft Agency"),
      description: "Landing Page Motion Graphics Pack",
      amount: 8000,
      dueDate: isoOffset(-8),
      lateFeePercentPerMonth: 2.5,
      interestMode: "contractual",
      status: "Overdue"
    },
    {
      invoiceNumber: "PN-2026-105",
      client: byName("Karan & Meera Weddings"),
      description: "Monogram & Digital Invite Suite",
      amount: 12000,
      dueDate: isoOffset(2),
      lateFeePercentPerMonth: 2.0,
      interestMode: "contractual",
      status: "Pending"
    },
    {
      invoiceNumber: "PN-2026-098",
      client: byName("Aarav Tech Studio"),
      description: "Dashboard UI Kit & Iconography",
      amount: 14000,
      dueDate: isoOffset(5),
      lateFeePercentPerMonth: 2.0,
      interestMode: "contractual",
      status: "Paid"
    },
    {
      invoiceNumber: "PN-2026-099",
      client: byName("Zest Cafe Co."),
      description: "Packaging & Seasonal Menu Cards",
      amount: 9500,
      dueDate: isoOffset(7),
      lateFeePercentPerMonth: 2.0,
      interestMode: "contractual",
      status: "Paid"
    },
    {
      invoiceNumber: "PN-2026-100",
      client: byName("Neha Bridal Studio"),
      description: "Instagram Reels Templates & Brand Guide",
      amount: 11500,
      dueDate: isoOffset(-35),
      lateFeePercentPerMonth: 2.0,
      interestMode: "contractual",
      status: "Paid",
      paidLateDays: 12
    }
  ];

  const createdInvoices = [];
  for (const spec of invoiceSpecs) {
    const inv = await createInvoice({
      client: spec.client.name,
      clientId: spec.client.id,
      invoiceNumber: spec.invoiceNumber,
      description: spec.description,
      amount: spec.amount,
      dueDate: spec.dueDate,
      lateFeePercentPerMonth: spec.lateFeePercentPerMonth,
      interestMode: spec.interestMode
    });
    if (spec.status === "Paid") {
      await updateInvoiceStatus(inv.id, "Paid");
      inv.status = "Paid";
    }
    if (spec.brokenPromiseDate) {
      if (!isSupabaseConfigured()) {
        memPaymentPromises.unshift({
          id: memPaymentPromises.length + 1,
          invoiceId: inv.id,
          promisedDate: spec.brokenPromiseDate,
          outcome: "broken",
          createdAt: now.toISOString()
        });
      } else {
        await supabaseFetch("payment_promises", {
          method: "POST",
          body: JSON.stringify({
            invoice_id: inv.id,
            promised_date: spec.brokenPromiseDate,
            outcome: "broken"
          })
        });
      }
      await logInvoiceEvent(inv.id, "promise_broken", { promisedDate: spec.brokenPromiseDate });
    }
    createdInvoices.push(inv);
  }

  return {
    persona: DEFAULT_PROFILE.name,
    clientsCount: createdClients.length,
    invoicesCount: createdInvoices.length,
    totalStuckPrincipal: 85000,
    hasUdyam: true
  };
}

module.exports = {
  DatabaseError,
  isSupabaseConfigured,
  getSavedJobIds,
  setJobSaved,
  listApplications,
  createApplication,
  updateApplicationStatus,
  deleteApplication,
  listInvoices,
  getInvoiceById,
  getInvoiceByPublicToken,
  createInvoice,
  updateInvoiceStatus,
  deleteInvoice,
  createPaymentPromise,
  skipPendingNudgesForInvoice,
  optOutClientByInvoice,
  listClients,
  getClientById,
  createClient,
  updateClient,
  validateClientInput,
  listNudges,
  getNudgeById,
  createNudge,
  updateNudge,
  listPaymentPromises,
  updatePaymentPromiseOutcome,
  listInvoiceEvents,
  logInvoiceEvent,
  getAppSettings,
  updateAppSettings,
  createNotification,
  listNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  saveResumeAnalysis,
  listResumeAnalyses,
  seedRiyaDemoData,
  getProfile,
  updateProfile,
  findUserByEmail,
  findUserById,
  createUser,
  updateUserProfileById
};
