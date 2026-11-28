const DEFAULT_APPLICATIONS = [
  { id: 1, title: "Data Analyst Intern", company: "Nova Analytics", date: "24 Nov 2026", source: "Adzuna", status: "Interview", logo: "N", tone: "violet" },
  { id: 2, title: "Junior Python Developer", company: "Stackloop", date: "21 Nov 2026", source: "Jobicy", status: "In review", logo: "S", tone: "blue" },
  { id: 3, title: "Business Intelligence Intern", company: "FinEdge", date: "19 Nov 2026", source: "Adzuna", status: "Submitted", logo: "F", tone: "orange" }
];

const DEFAULT_INVOICES = [
  { id: 104, client: "Bright Studio", amount: 8500, dueDate: "2026-11-12", status: "Overdue" },
  { id: 103, client: "Pixel Works", amount: 10000, dueDate: "2026-11-30", status: "Pending" },
  { id: 102, client: "Northstar Co.", amount: 12000, dueDate: "2026-11-05", status: "Paid" }
];

const DEFAULT_PROFILE = {
  name: "Alex Kumar",
  email: "alex@example.com",
  education: "B.Tech Computer Science",
  preferredRole: "Data Analyst / Python Developer",
  skills: ["Python", "SQL", "Data Analysis", "Excel", "React", "Power BI"],
  about: "Curious B.Tech student interested in building useful products and solving problems with data and technology."
};

const memSavedJobIds = new Set(["1", "2", "4"]);
const memApplications = [...DEFAULT_APPLICATIONS];
const memInvoices = [...DEFAULT_INVOICES];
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
  return {
    id: Number(row.id),
    client: row.client,
    amount: Number(row.amount),
    dueDate: row.due_date ?? row.dueDate,
    status: row.status
  };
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

async function createInvoice({ client, amount, dueDate }) {
  if (!isSupabaseConfigured()) {
    const invoice = {
      id: Math.max(100, ...memInvoices.map(i => i.id)) + 1,
      client,
      amount: Number(amount),
      dueDate,
      status: "Pending"
    };
    memInvoices.unshift(invoice);
    return invoice;
  }

  try {
    const inserted = await supabaseFetch("invoices", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({
        client,
        amount: Number(amount),
        due_date: dueDate,
        status: "Pending"
      })
    });
    return inserted?.[0] ? mapInvoiceRow(inserted[0]) : null;
  } catch (err) {
    console.warn("Supabase invoice insert failed, using memory:", err.message);
    const invoice = {
      id: Math.max(100, ...memInvoices.map(i => i.id)) + 1,
      client,
      amount: Number(amount),
      dueDate,
      status: "Pending"
    };
    memInvoices.unshift(invoice);
    return invoice;
  }
}

async function updateInvoiceStatus(id, status) {
  const numId = Number(id);
  if (!isSupabaseConfigured()) {
    const inv = memInvoices.find(item => item.id === numId);
    if (!inv) return null;
    inv.status = status;
    return inv;
  }
  try {
    const updated = await supabaseFetch(`invoices?id=eq.${numId}`, {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({ status })
    });
    return updated?.[0] ? mapInvoiceRow(updated[0]) : null;
  } catch (err) {
    console.warn("Supabase invoice update failed:", err.message);
    const inv = memInvoices.find(item => item.id === numId);
    if (!inv) return null;
    inv.status = status;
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
  createInvoice,
  updateInvoiceStatus,
  deleteInvoice,
  getProfile,
  updateProfile,
  findUserByEmail,
  findUserById,
  createUser,
  updateUserProfileById
};
