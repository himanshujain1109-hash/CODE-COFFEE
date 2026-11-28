require("dotenv").config();
const path = require("path");
const express = require("express");
const cors = require("cors");
const db = require("./db");
const { createAuthService } = require("./auth");
const app = express();

const PORT = process.env.PORT || 5000;
const FRONTEND_DIR = path.join(__dirname, "../../WorkSphere-Frontend");

const authService = createAuthService({
  secret: process.env.AUTH_SESSION_SECRET || undefined
});

const configuredOrigins = String(process.env.FRONTEND_ORIGIN || "")
  .split(",")
  .map(o => o.trim().replace(/\/+$/, ""))
  .filter(Boolean);

function isAllowedOrigin(origin) {
  if (!origin) return true;
  const clean = origin.replace(/\/+$/, "");
  if (configuredOrigins.includes(clean)) return true;
  try {
    const parsed = new URL(clean);
    if (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") return true;
    if (parsed.protocol === "https:" && (parsed.hostname.endsWith(".run.app") || parsed.hostname.endsWith(".vercel.app"))) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

const corsOptions = {
  origin(origin, callback) {
    if (isAllowedOrigin(origin)) return callback(null, true);
    return callback(null, false);
  },
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"]
};
app.use(cors(corsOptions));
app.options("*", cors(corsOptions));
app.use(express.json({ limit: "2mb" }));

const authRateWindowMs = 15 * 60 * 1000;
const authRateMaxAttempts = 40;
const authRateBuckets = new Map();

function authRateLimit(req, res, next) {
  const key = req.ip || req.socket?.remoteAddress || "unknown";
  const now = Date.now();
  const timestamps = (authRateBuckets.get(key) || []).filter(ts => now - ts < authRateWindowMs);
  if (timestamps.length >= authRateMaxAttempts) {
    return res.status(429).json({ error: "Too many authentication attempts. Please try again shortly." });
  }
  timestamps.push(now);
  authRateBuckets.set(key, timestamps);
  next();
}

function extractBearerToken(req) {
  const header = req.headers.authorization || "";
  if (typeof header !== "string") return "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : "";
}

function attachAuthUser(req, _res, next) {
  const token = extractBearerToken(req);
  if (token) {
    const verified = authService.verifyToken(token);
    if (verified) {
      req.authUser = verified.user;
      req.authToken = token;
    }
  }
  next();
}

app.use(attachAuthUser);

const fallbackJobs = [
  { id: 1, title: "Data Analyst Intern", company: "Nova Analytics", source: "Adzuna", type: "Internship", location: "Remote · India", salary: "₹12k–18k / mo", match: 96, skills: ["SQL", "Excel", "Python"], logo: "N", tone: "violet", saved: true, url: "" },
  { id: 2, title: "Junior Python Developer", company: "Stackloop", source: "Jobicy", type: "Full-time", location: "Remote · Worldwide", salary: "$800–1.2k / mo", match: 92, skills: ["Python", "Django", "REST API"], logo: "S", tone: "blue", saved: true, url: "" },
  { id: 3, title: "Business Intelligence Intern", company: "FinEdge", source: "Adzuna", type: "Internship", location: "Hybrid · Bengaluru", salary: "₹15k / mo", match: 89, skills: ["Power BI", "SQL", "Excel"], logo: "F", tone: "orange", saved: false, url: "" },
  { id: 4, title: "Frontend Developer", company: "PixelCraft Studio", source: "Arbeitnow", type: "Freelance", location: "Remote · Worldwide", salary: "$18–25 / hr", match: 86, skills: ["React", "JavaScript", "CSS"], logo: "P", tone: "pink", saved: true, url: "" },
  { id: 5, title: "Data Research Assistant", company: "BrightLabs", source: "Remotive", type: "Full-time", location: "Remote · India", salary: "₹4–6 LPA", match: 83, skills: ["Research", "Python", "Excel"], logo: "B", tone: "green", saved: false, url: "" },
  { id: 6, title: "SQL Reporting Associate", company: "Orbit Systems", source: "Adzuna", type: "Internship", location: "Pune · India", salary: "₹10k–15k / mo", match: 81, skills: ["SQL", "Power BI", "Excel"], logo: "O", tone: "violet", saved: false, url: "" }
];

const TONES = ["violet", "blue", "orange", "green", "pink"];
let jobsCache = { items: null, fetchedAt: 0, liveSources: [] };
const JOBS_CACHE_TTL_MS = 5 * 60 * 1000;

function decodeHtml(str) {
  return String(str || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#8211;|&ndash;/g, "–")
    .replace(/&#8212;|&mdash;/g, "—")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeJobType(rawType) {
  const val = String(rawType || "").toLowerCase();
  if (val.includes("intern")) return "Internship";
  if (val.includes("freelance") || val.includes("contract")) return "Freelance";
  return "Full-time";
}

function pickTone(seed) {
  const str = String(seed || "W");
  let sum = 0;
  for (let i = 0; i < str.length; i++) sum += str.charCodeAt(i);
  return TONES[sum % TONES.length];
}

function computeMatchScore(job, userSkills) {
  const haystack = `${job.title} ${(job.skills || []).join(" ")} ${job.description || ""}`.toLowerCase();
  const normalizedSkills = (userSkills || []).map(s => s.toLowerCase()).filter(Boolean);
  if (!normalizedSkills.length) return 75;
  const hits = normalizedSkills.filter(skill => haystack.includes(skill)).length;
  const base = 72 + Math.min(25, Math.round((hits / Math.min(normalizedSkills.length, 4)) * 25));
  return Math.min(98, base);
}

async function fetchJsonWithTimeout(url, timeoutMs = 5000) {
  const res = await fetch(url, {
    headers: { "User-Agent": "WorkSphere-App/1.0", Accept: "application/json" },
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
  return res.json();
}

async function fetchJobicyJobs() {
  const data = await fetchJsonWithTimeout("https://jobicy.com/api/jobs?count=10");
  return (data.jobs || []).map(item => {
    const company = decodeHtml(item.companyName) || "Company";
    const title = decodeHtml(item.jobTitle);
    const hasSalary = item.salaryMin && item.salaryMax;
    const salary = hasSalary
      ? `${item.salaryCurrency || "$"}${Number(item.salaryMin).toLocaleString()}–${Number(item.salaryMax).toLocaleString()}`
      : "Competitive";
    return {
      id: `jobicy-${item.id}`,
      title,
      company,
      source: "Jobicy",
      type: normalizeJobType((item.jobType || [])[0]),
      location: decodeHtml(item.jobGeo) || "Remote",
      salary,
      skills: (item.jobIndustry || []).slice(0, 3).map(decodeHtml).filter(Boolean),
      description: decodeHtml(item.jobExcerpt),
      logo: company[0]?.toUpperCase() || "J",
      tone: pickTone(company),
      url: item.url || ""
    };
  });
}

async function fetchRemotiveJobs() {
  const data = await fetchJsonWithTimeout("https://remotive.com/api/remote-jobs?limit=10");
  return (data.jobs || []).map(item => {
    const company = decodeHtml(item.company_name) || "Company";
    const title = decodeHtml(item.title);
    return {
      id: `remotive-${item.id}`,
      title,
      company,
      source: "Remotive",
      type: normalizeJobType(item.job_type),
      location: decodeHtml(item.candidate_required_location) || "Remote · Worldwide",
      salary: decodeHtml(item.salary) || "Competitive",
      skills: (item.tags || []).slice(0, 3).map(decodeHtml).filter(Boolean),
      description: decodeHtml(item.category),
      logo: company[0]?.toUpperCase() || "R",
      tone: pickTone(company),
      url: item.url || ""
    };
  });
}

async function fetchArbeitnowJobs() {
  const data = await fetchJsonWithTimeout("https://www.arbeitnow.com/api/job-board-api");
  return (data.data || []).slice(0, 10).map(item => {
    const company = decodeHtml(item.company_name) || "Company";
    const title = decodeHtml(item.title);
    return {
      id: `arbeitnow-${item.slug}`,
      title,
      company,
      source: "Arbeitnow",
      type: normalizeJobType((item.job_types || [])[0]),
      location: item.remote ? `Remote · ${decodeHtml(item.location) || "Europe"}` : decodeHtml(item.location) || "Remote",
      salary: "Competitive",
      skills: (item.tags || []).slice(0, 3).map(decodeHtml).filter(Boolean),
      description: decodeHtml(item.description).slice(0, 220),
      logo: company[0]?.toUpperCase() || "A",
      tone: pickTone(company),
      url: item.url || ""
    };
  });
}

async function fetchAdzunaJobs(preferredRole) {
  const appId = process.env.ADZUNA_APP_ID;
  const appKey = process.env.ADZUNA_APP_KEY;
  if (!appId || !appKey) return [];
  const query = encodeURIComponent(preferredRole || "developer");
  const url = `https://api.adzuna.com/v1/api/jobs/in/search/1?app_id=${encodeURIComponent(appId)}&app_key=${encodeURIComponent(appKey)}&results_per_page=8&what=${query}`;
  const data = await fetchJsonWithTimeout(url);
  return (data.results || []).map(item => {
    const company = decodeHtml(item.company?.display_name) || "Company";
    const salary =
      item.salary_min && item.salary_max
        ? `₹${Math.round(item.salary_min / 1000)}k–${Math.round(item.salary_max / 1000)}k / yr`
        : "Competitive";
    return {
      id: `adzuna-${item.id}`,
      title: decodeHtml(item.title),
      company,
      source: "Adzuna",
      type: normalizeJobType(item.contract_time || item.contract_type),
      location: decodeHtml(item.location?.display_name) || "India",
      salary,
      skills: [decodeHtml(item.category?.label)].filter(Boolean),
      description: decodeHtml(item.description).slice(0, 220),
      logo: company[0]?.toUpperCase() || "A",
      tone: pickTone(company),
      url: item.redirect_url || ""
    };
  });
}

async function getAggregatedJobs(forceRefresh = false) {
  const [profile, savedJobIds] = await Promise.all([db.getProfile(), db.getSavedJobIds()]);
  const now = Date.now();
  if (!forceRefresh && jobsCache.items && now - jobsCache.fetchedAt < JOBS_CACHE_TTL_MS) {
    return jobsCache.items.map(j => ({
      ...j,
      match: computeMatchScore(j, profile.skills),
      saved: savedJobIds.has(String(j.id))
    }));
  }

  const results = await Promise.allSettled([
    fetchJobicyJobs(),
    fetchRemotiveJobs(),
    fetchArbeitnowJobs(),
    fetchAdzunaJobs(profile.preferredRole)
  ]);

  const liveItems = results
    .filter(r => r.status === "fulfilled" && Array.isArray(r.value))
    .flatMap(r => r.value);

  const liveSources = [...new Set(liveItems.map(j => j.source))];
  const combined = liveItems.length ? liveItems : fallbackJobs;

  jobsCache = { items: combined, fetchedAt: now, liveSources };

  return combined
    .map(j => ({
      ...j,
      match: computeMatchScore(j, profile.skills),
      saved: savedJobIds.has(String(j.id))
    }))
    .sort((a, b) => b.match - a.match);
}

const KNOWN_SKILLS = [
  "Python", "SQL", "JavaScript", "TypeScript", "React", "Node.js", "Express",
  "Excel", "Power BI", "Tableau", "Data Analysis", "Pandas", "NumPy", "Scikit-learn",
  "Machine Learning", "HTML", "CSS", "Tailwind", "Next.js", "Django", "Flask",
  "FastAPI", "PostgreSQL", "MongoDB", "Git", "Docker", "AWS", "REST API", "Java", "C++"
];

function analyzeResumeLocally(text, fileName, fallbackSkills = []) {
  const content = String(text || "");
  const lower = content.toLowerCase();
  const detectedSkills = KNOWN_SKILLS.filter(skill => {
    const escaped = skill.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, "i").test(lower);
  });

  const metricMatches = content.match(/\b\d+(\.\d+)?(%|x|\+|k|m|lpa|inr|usd)?\b/gi) || [];
  const hasProjects = /project|built|developed|implemented|github/i.test(content);
  const hasExperience = /experience|intern|worked|company|employment/i.test(content);
  const hasEducation = /b\.tech|b\.e|bachelor|master|university|college|cgpa|gpa|degree/i.test(content);

  const projectHeadingMatches = content.match(/(project|capstone|portfolio)/gi) || [];
  const projectsCount = Math.max(hasProjects ? 1 : 0, Math.min(5, projectHeadingMatches.length));

  let score = 45;
  score += Math.min(25, detectedSkills.length * 4);
  if (hasProjects) score += 10;
  if (hasExperience) score += 8;
  if (hasEducation) score += 5;
  if (metricMatches.length >= 3) score += 7;
  score = Math.min(96, score);

  let improvement = "Add measurable outcomes (e.g. %, time saved, revenue)";
  if (detectedSkills.length < 4) {
    improvement = "Highlight more role-specific technical skills (SQL, Python, React)";
  } else if (!hasProjects) {
    improvement = "Include 2–3 hands-on projects with GitHub/live links";
  } else if (metricMatches.length < 3) {
    improvement = "Quantify your impact with numbers (e.g. reduced latency by 30%)";
  }

  return {
    provider: "Built-in ATS Analyzer",
    fileName: fileName || "resume.txt",
    score,
    skillsDetected: detectedSkills.length ? detectedSkills : fallbackSkills.slice(0, 4),
    projectsCount,
    improvement,
    summary: `Detected ${detectedSkills.length} technical skills${hasEducation ? ", education details" : ""}${hasExperience ? ", and experience" : ""}.`
  };
}

async function analyzeResumeWithGemini(text, fileName) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const prompt = `Analyze this resume for tech/data/freelance roles and respond ONLY with valid JSON having keys: score (integer 0-100), skillsDetected (array of short skill strings, max 8), projectsCount (integer), improvement (one short actionable sentence), summary (one short sentence).\n\nResume (${fileName}):\n${String(text).slice(0, 6000)}`;

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: "application/json" }
      }),
      signal: AbortSignal.timeout(8000)
    }
  );
  if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
  const data = await res.json();
  const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) throw new Error("Empty Gemini response");
  const parsed = JSON.parse(rawText);
  return {
    provider: "Google Gemini API",
    fileName: fileName || "resume",
    score: Math.max(0, Math.min(100, Number(parsed.score) || 75)),
    skillsDetected: Array.isArray(parsed.skillsDetected) ? parsed.skillsDetected.slice(0, 8) : [],
    projectsCount: Number.isFinite(Number(parsed.projectsCount)) ? Number(parsed.projectsCount) : 2,
    improvement: String(parsed.improvement || "Add measurable outcomes"),
    summary: String(parsed.summary || "Resume analyzed with Gemini.")
  };
}

app.get("/api/health", (_req, res) =>
  res.json({
    ok: true,
    service: "WorkSphere API",
    integrations: {
      database: db.isSupabaseConfigured() ? "Supabase Postgres" : "In-memory (demo)",
      liveJobs: ["Jobicy", "Remotive", "Arbeitnow", ...(process.env.ADZUNA_APP_ID ? ["Adzuna"] : [])],
      resumeAI: process.env.GEMINI_API_KEY ? "Gemini API" : "Built-in ATS Analyzer",
      emailDelivery: process.env.RESEND_API_KEY ? "Resend API" : "Draft only"
    }
  })
);

app.get("/api/jobs", async (req, res) => {
  try {
    const force = req.query.refresh === "1";
    const items = await getAggregatedJobs(force);
    res.setHeader("X-Live-Sources", jobsCache.liveSources.join(",") || "fallback");
    res.json(items);
  } catch (err) {
    console.warn("Job aggregation failed, serving fallback:", err.message);
    res.json(fallbackJobs);
  }
});

app.patch("/api/jobs/:id", async (req, res) => {
  if (typeof req.body?.saved !== "boolean") {
    return res.status(400).json({ error: "saved boolean is required" });
  }
  const idStr = String(req.params.id);
  await db.setJobSaved(idStr, req.body.saved);

  const items = await getAggregatedJobs(false);
  const job = items.find(item => String(item.id) === idStr);
  if (!job) return res.status(404).json({ error: "Job not found" });
  res.json({ ...job, saved: req.body.saved });
});

app.get("/api/applications", async (_req, res) => {
  res.json(await db.listApplications());
});
app.post("/api/applications", async (req, res) => {
  const { title, company, date, source, status = "Submitted", logo = "W", tone = "violet" } = req.body || {};
  if (!title || !company) return res.status(400).json({ error: "title and company are required" });
  const payload = {
    id: Date.now(),
    title,
    company,
    date: date || new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }),
    source: source || "Manual",
    status,
    logo,
    tone
  };
  const result = await db.createApplication(payload);
  res.status(result.created ? 201 : 200).json(result.item);
});
app.patch("/api/applications/:id", async (req, res) => {
  const allowed = ["Submitted", "In review", "Interview", "Offer", "Rejected"];
  if (!allowed.includes(req.body?.status)) return res.status(400).json({ error: "Invalid status" });
  const updated = await db.updateApplicationStatus(req.params.id, req.body.status);
  if (!updated) return res.status(404).json({ error: "Application not found" });
  res.json(updated);
});

app.get("/api/invoices", async (_req, res) => {
  res.json(await db.listInvoices());
});
app.post("/api/invoices", async (req, res) => {
  const { client, amount, dueDate } = req.body || {};
  if (!client || !Number.isFinite(Number(amount)) || Number(amount) <= 0 || !dueDate) {
    return res.status(400).json({ error: "client, positive amount and dueDate are required" });
  }
  const invoice = await db.createInvoice({
    client: String(client).trim(),
    amount: Number(amount),
    dueDate
  });
  res.status(201).json(invoice);
});

app.post("/api/invoices/:id/reminder-draft", async (req, res) => {
  const invoice = await db.getInvoiceById(req.params.id);
  if (!invoice) return res.status(404).json({ error: "Invoice not found" });
  const profile = await db.getProfile();

  const upiId = process.env.WORKSPHERE_UPI_ID || "alexkumar@upi";
  const upiLink = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(profile.name || "WorkSphere")}&am=${invoice.amount}&cu=INR&tn=${encodeURIComponent(`Invoice WS-${invoice.id}`)}`;
  const draft = `Hello ${invoice.client}, this is a friendly reminder regarding invoice #WS-${invoice.id} for ₹${invoice.amount.toLocaleString("en-IN")}, due on ${invoice.dueDate}. Please let me know if you need the invoice details again. Thank you.`;

  const recipientEmail = typeof req.body?.toEmail === "string" ? req.body.toEmail.trim() : "";
  if (recipientEmail && process.env.RESEND_API_KEY) {
    try {
      const emailRes = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          from: process.env.RESEND_FROM_EMAIL || "WorkSphere <onboarding@resend.dev>",
          to: [recipientEmail],
          subject: `Payment Reminder: Invoice #WS-${invoice.id}`,
          text: `${draft}\n\nUPI Payment Link: ${upiLink}`
        }),
        signal: AbortSignal.timeout(5000)
      });
      if (emailRes.ok) {
        return res.json({ invoiceId: invoice.id, draft, upiLink, sent: true });
      }
    } catch (err) {
      console.warn("Resend email failed:", err.message);
    }
  }

  res.json({ invoiceId: invoice.id, draft, upiLink, sent: false });
});

app.post("/api/resume/analyze", async (req, res) => {
  const { text = "", fileName = "resume.pdf" } = req.body || {};
  if (!String(text).trim()) {
    return res.status(400).json({ error: "Resume text is required for analysis" });
  }
  try {
    const geminiResult = await analyzeResumeWithGemini(text, fileName);
    if (geminiResult) return res.json(geminiResult);
  } catch (err) {
    console.warn("Gemini analysis failed, falling back to local analyzer:", err.message);
  }
  const profile = await db.getProfile();
  res.json(analyzeResumeLocally(text, fileName, profile.skills));
});

app.post("/api/auth/signup", authRateLimit, (req, res) => {
  const result = authService.signUp(req.body || {});
  if (!result.ok) {
    return res.status(result.status).json({ error: result.error, fieldErrors: result.fieldErrors || {} });
  }
  res.status(result.status).json({
    token: result.token,
    expiresAt: result.expiresAt,
    user: result.user
  });
});

app.post("/api/auth/signin", authRateLimit, (req, res) => {
  const result = authService.signIn(req.body || {});
  if (!result.ok) {
    return res.status(result.status).json({ error: result.error, fieldErrors: result.fieldErrors || {} });
  }
  res.status(result.status).json({
    token: result.token,
    expiresAt: result.expiresAt,
    user: result.user
  });
});

app.post("/api/auth/demo", authRateLimit, async (_req, res) => {
  const dbProfile = await db.getProfile();
  const result = authService.signInDemo();
  if (dbProfile && dbProfile.name) {
    result.user.profile = dbProfile;
    result.user.name = dbProfile.name;
    result.user.email = dbProfile.email || result.user.email;
  }
  res.json({
    token: result.token,
    expiresAt: result.expiresAt,
    user: result.user
  });
});

app.post("/api/auth/signout", (req, res) => {
  const token = extractBearerToken(req);
  authService.signOut(token);
  res.json({ ok: true });
});

app.get("/api/auth/me", (req, res) => {
  if (!req.authUser) {
    return res.status(401).json({ error: "Authentication required" });
  }
  res.json({ user: req.authUser });
});

app.get("/api/profile", async (req, res) => {
  if (req.authUser && !req.authUser.isDemo) {
    const userProfile = authService.getUserProfile(req.authUser.id);
    if (userProfile) return res.json(userProfile);
  }
  res.json(await db.getProfile());
});
app.put("/api/profile", async (req, res) => {
  if (req.authUser && !req.authUser.isDemo) {
    const updated = authService.updateUserProfile(req.authUser.id, req.body || {});
    if (!updated) return res.status(404).json({ error: "User profile not found" });
    return res.json(updated);
  }
  const saved = await db.updateProfile(req.body || {});
  if (req.authUser && req.authUser.isDemo) {
    authService.updateUserProfile(req.authUser.id, saved);
  }
  res.json(saved);
});

app.use("/api", (req, res) => res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` }));

// Serve static frontend files when running locally via Node/Express (Vercel serves WorkSphere-Frontend directly)
if (!process.env.VERCEL) {
  app.use(express.static(FRONTEND_DIR));
  app.get("*", (_req, res) => {
    res.sendFile(path.join(FRONTEND_DIR, "index.html"));
  });
} else {
  app.get("/", (_req, res) => {
    res.json({ ok: true, service: "WorkSphere API", health: "/api/health" });
  });
}

if (require.main === module) {
  app.listen(PORT, () => console.log(`WorkSphere API running at http://localhost:${PORT}`));
}

module.exports = app;
