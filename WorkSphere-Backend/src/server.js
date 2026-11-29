require("dotenv").config();
const path = require("path");
const crypto = require("crypto");
const express = require("express");
const cors = require("cors");
const db = require("./db");
const { computeClientReliability } = require("./lib/interest");
const { analyzeResume, enhanceBulletsWithGemini } = require("./lib/resumeAnalyzer");
const { computeInvoiceMetrics, daysBetweenDates, getDemoOffsetDays, getNow, toIsoDate } = require("./time");
const { buildWhatsAppUrl, renderNudgeMessage, rewriteNudgeWithGemini, runDueNudges } = require("./nudges");
const {
  EmailDeliveryError,
  getEmailProviderConfig,
  sendTransactionalEmail
} = require("./email");
const {
  createAuthService,
  validateSignUpInput,
  validateSignInInput,
  verifyPassword
} = require("./auth");
const app = express();

const PORT = process.env.PORT || 5000;
const FRONTEND_DIR = path.join(__dirname, "../../WorkSphere-Frontend");

const resolvedAuthSecret =
  process.env.AUTH_SESSION_SECRET ||
  crypto
    .createHash("sha256")
    .update(process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_URL || "worksphere-session-fallback")
    .digest("hex");

const authService = createAuthService({
  secret: resolvedAuthSecret,
  stateless: true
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
app.use("/api", (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

function createRateLimiter({ windowMs = 15 * 60 * 1000, maxAttempts = 40, message }) {
  const buckets = new Map();
  return function rateLimiter(req, res, next) {
    const key = req.ip || req.socket?.remoteAddress || "unknown";
    const now = Date.now();
    const timestamps = (buckets.get(key) || []).filter(ts => now - ts < windowMs);
    if (timestamps.length >= maxAttempts) {
      return res.status(429).json({ error: message, code: "RATE_LIMITED" });
    }
    timestamps.push(now);
    buckets.set(key, timestamps);
    next();
  };
}

const authRateLimit = createRateLimiter({
  maxAttempts: 40,
  message: "Too many authentication attempts. Please try again shortly."
});

const emailRateLimit = createRateLimiter({
  maxAttempts: 20,
  message: "Too many email requests. Please wait a few minutes before sending again."
});

function extractBearerToken(req) {
  const header = req.headers.authorization || "";
  if (typeof header !== "string") return "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : "";
}

async function attachAuthUser(req, _res, next) {
  const token = extractBearerToken(req);
  if (token) {
    const verified = authService.verifyToken(token);
    if (verified) {
      let user = verified.user;
      if (user && !user.isDemo && !user.profile) {
        try {
          const dbUser = await db.findUserById(user.id);
          if (dbUser) user = authService.sanitizeUser(dbUser);
        } catch (err) {
          console.warn("attachAuthUser DB lookup failed:", err.message);
        }
      }
      req.authUser = user;
      req.authToken = token;
    }
  }
  next();
}

app.use((req, res, next) => {
  attachAuthUser(req, res, next).catch(next);
});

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

function classifyRegion(location) {
  const loc = String(location || "").toLowerCase();
  if (!loc || loc.includes("worldwide") || loc.includes("anywhere") || loc === "remote") return "Worldwide";
  if (loc.includes("india") || loc.includes("bengaluru") || loc.includes("bangalore") || loc.includes("mumbai") || loc.includes("delhi") || loc.includes("pune") || loc.includes("hyderabad")) return "India";
  if (loc.includes("usa") || loc.includes("united states") || loc.includes("us ") || loc === "us" || loc.includes("new york") || loc.includes("san francisco") || loc.includes("austin") || loc.includes("americas")) return "USA";
  if (loc.includes("uk") || loc.includes("united kingdom") || loc.includes("london")) return "UK";
  if (loc.includes("canada") || loc.includes("toronto") || loc.includes("vancouver")) return "Canada";
  if (loc.includes("apac") || loc.includes("australia") || loc.includes("singapore") || loc.includes("japan") || loc.includes("asia")) return "APAC";
  if (loc.includes("latam") || loc.includes("brazil") || loc.includes("mexico") || loc.includes("latin america")) return "LATAM";
  if (loc.includes("europe") || loc.includes("emea") || loc.includes("germany") || loc.includes("berlin") || loc.includes("munich") || loc.includes("stuttgart") || loc.includes("france") || loc.includes("spain") || loc.includes("netherlands") || loc.includes("poland") || loc.includes("austria") || loc.includes("switzerland")) return "Europe";
  return "Worldwide";
}

function computeMatchScore(job, userSkills) {
  const haystack = `${job.title} ${(job.skills || []).join(" ")} ${job.description || ""}`.toLowerCase();
  const normalizedSkills = (userSkills || []).map(s => s.toLowerCase()).filter(Boolean);
  if (!normalizedSkills.length) return 75;
  const hits = normalizedSkills.filter(skill => haystack.includes(skill)).length;
  const base = 72 + Math.min(25, Math.round((hits / Math.min(normalizedSkills.length, 4)) * 25));
  return Math.min(98, base);
}

async function fetchJsonWithTimeout(url, timeoutMs = 7000) {
  const res = await fetch(url, {
    headers: { "User-Agent": "WorkSphere-App/1.0", Accept: "application/json" },
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
  return res.json();
}

async function fetchJobicyJobs() {
  const data = await fetchJsonWithTimeout("https://jobicy.com/api/jobs?count=100");
  return (data.jobs || []).map(item => {
    const company = decodeHtml(item.companyName) || "Company";
    const title = decodeHtml(item.jobTitle);
    const hasSalary = item.salaryMin && item.salaryMax;
    const salary = hasSalary
      ? `${item.salaryCurrency || "$"}${Number(item.salaryMin).toLocaleString()}–${Number(item.salaryMax).toLocaleString()}`
      : "Competitive";
    const jobTypes = Array.isArray(item.jobType) ? item.jobType : [item.jobType].filter(Boolean);
    const jobIndustries = Array.isArray(item.jobIndustry) ? item.jobIndustry : [item.jobIndustry].filter(Boolean);
    return {
      id: `jobicy-${item.id}`,
      title,
      company,
      source: "Jobicy",
      type: normalizeJobType(jobTypes[0]),
      location: decodeHtml(item.jobGeo) || "Remote",
      salary,
      skills: jobIndustries.slice(0, 3).map(decodeHtml).filter(Boolean),
      description: decodeHtml(item.jobExcerpt),
      logo: company[0]?.toUpperCase() || "J",
      tone: pickTone(company),
      url: item.url || ""
    };
  });
}

async function fetchRemotiveJobs() {
  const data = await fetchJsonWithTimeout("https://remotive.com/api/remote-jobs?limit=100");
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
  return (data.data || []).map(item => {
    const company = decodeHtml(item.company_name) || "Company";
    const title = decodeHtml(item.title);
    return {
      id: `arbeitnow-${item.slug}`,
      title,
      company,
      source: "Arbeitnow",
      type: normalizeJobType((item.job_types || [])[0]),
      location: item.remote ? `Remote · ${decodeHtml(item.location) || "Europe"}` : decodeHtml(item.location) || "Europe",
      salary: "Competitive",
      skills: (item.tags || []).slice(0, 3).map(decodeHtml).filter(Boolean),
      description: decodeHtml(item.description).slice(0, 220),
      logo: company[0]?.toUpperCase() || "A",
      tone: pickTone(company),
      url: item.url || ""
    };
  });
}

async function fetchRemoteOkJobs() {
  const data = await fetchJsonWithTimeout("https://remoteok.com/api");
  if (!Array.isArray(data)) return [];
  return data
    .slice(1)
    .filter(item => item && item.position && item.company)
    .map(item => {
      const company = decodeHtml(item.company) || "Company";
      const title = decodeHtml(item.position);
      const hasSalary = item.salary_min && item.salary_max;
      const salary = hasSalary
        ? `$${Math.round(Number(item.salary_min) / 1000)}k–$${Math.round(Number(item.salary_max) / 1000)}k / yr`
        : "Competitive";
      return {
        id: `remoteok-${item.id || item.slug}`,
        title,
        company,
        source: "Remote OK",
        type: normalizeJobType((item.tags || []).join(" ")),
        location: decodeHtml(item.location) || "Remote · Worldwide",
        salary,
        skills: (item.tags || []).slice(0, 3).map(decodeHtml).filter(Boolean),
        description: decodeHtml(item.description).slice(0, 220),
        logo: company[0]?.toUpperCase() || "R",
        tone: pickTone(company),
        url: item.apply_url || item.url || ""
      };
    });
}

async function fetchHimalayasJobs() {
  const offsets = [0, 20, 40];
  const pages = await Promise.allSettled(
    offsets.map(offset => fetchJsonWithTimeout(`https://himalayas.app/jobs/api?limit=20&offset=${offset}`))
  );
  return pages
    .filter(p => p.status === "fulfilled" && Array.isArray(p.value?.jobs))
    .flatMap(p => p.value.jobs)
    .map(item => {
      const company = decodeHtml(item.companyName) || "Company";
      const title = decodeHtml(item.title);
      const locs = Array.isArray(item.locationRestrictions) && item.locationRestrictions.length
        ? item.locationRestrictions.join(", ")
        : "Remote · Worldwide";
      const salary =
        item.minSalary && item.maxSalary
          ? `${item.currency || "$"}${Number(item.minSalary).toLocaleString()}–${Number(item.maxSalary).toLocaleString()}`
          : "Competitive";
      return {
        id: `himalayas-${item.guid || item.slug || `${company}-${title}`}`,
        title,
        company,
        source: "Himalayas",
        type: normalizeJobType(item.employmentType),
        location: locs,
        salary,
        skills: (item.categories || []).slice(0, 3).map(c => decodeHtml(c).replace(/-/g, " ")).filter(Boolean),
        description: decodeHtml(item.excerpt).slice(0, 220),
        logo: company[0]?.toUpperCase() || "H",
        tone: pickTone(company),
        url: item.applicationLink || ""
      };
    });
}

async function fetchAdzunaJobs(preferredRole) {
  const appId = process.env.ADZUNA_APP_ID;
  const appKey = process.env.ADZUNA_APP_KEY;
  if (!appId || !appKey) return [];
  const query = encodeURIComponent(preferredRole || "developer");
  const url = `https://api.adzuna.com/v1/api/jobs/in/search/1?app_id=${encodeURIComponent(appId)}&app_key=${encodeURIComponent(appKey)}&results_per_page=25&what=${query}`;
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

async function getAggregatedJobs(forceRefresh = false, userSkills = null) {
  const [profile, savedJobIds] = await Promise.all([
    userSkills ? Promise.resolve({ skills: userSkills, preferredRole: "" }) : db.getProfile(),
    db.getSavedJobIds()
  ]);
  const now = Date.now();
  if (!forceRefresh && jobsCache.items && now - jobsCache.fetchedAt < JOBS_CACHE_TTL_MS) {
    return jobsCache.items
      .map(j => ({
        ...j,
        match: computeMatchScore(j, profile.skills),
        saved: savedJobIds.has(String(j.id))
      }))
      .sort((a, b) => b.match - a.match);
  }

  const results = await Promise.allSettled([
    fetchJobicyJobs(),
    fetchRemotiveJobs(),
    fetchArbeitnowJobs(),
    fetchRemoteOkJobs(),
    fetchHimalayasJobs(),
    fetchAdzunaJobs(profile.preferredRole)
  ]);

  const rawLive = results
    .filter(r => r.status === "fulfilled" && Array.isArray(r.value))
    .flatMap(r => r.value);

  const seenKeys = new Set();
  const liveItems = [];
  for (const job of rawLive) {
    const key = `${job.title}::${job.company}`.toLowerCase();
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    liveItems.push({ ...job, region: classifyRegion(job.location) });
  }

  const liveSources = [...new Set(liveItems.map(j => j.source))];
  const combined = liveItems.length
    ? liveItems
    : fallbackJobs.map(j => ({ ...j, region: classifyRegion(j.location) }));

  // Keep a short cache on partial cold-start results (<100 jobs) so full 500+ listings recover quickly.
  const cachedAt = liveItems.length >= 100 ? now : now - (JOBS_CACHE_TTL_MS - 20000);
  jobsCache = { items: combined, fetchedAt: cachedAt, liveSources };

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

async function analyzeResumeWithGroq(text, fileName) {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) return null;

  const prompt = `Analyze this resume for tech/data/freelance roles and respond ONLY with valid JSON having keys: score (integer 0-100), skillsDetected (array of short skill strings, max 8), projectsCount (integer), improvement (one short actionable sentence), summary (one short sentence).\n\nResume (${fileName}):\n${String(text).slice(0, 6000)}`;

  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: "llama-3.1-8b-instant",
      response_format: { type: "json_object" },
      messages: [{ role: "user", content: prompt }]
    }),
    signal: AbortSignal.timeout(8000)
  });
  if (!res.ok) throw new Error(`Groq HTTP ${res.status}`);
  const data = await res.json();
  const rawText = data.choices?.[0]?.message?.content;
  if (!rawText) throw new Error("Empty Groq response");
  const parsed = JSON.parse(rawText);
  return {
    provider: "Groq Llama API",
    fileName: fileName || "resume",
    score: Math.max(0, Math.min(100, Number(parsed.score) || 75)),
    skillsDetected: Array.isArray(parsed.skillsDetected) ? parsed.skillsDetected.slice(0, 8) : [],
    projectsCount: Number.isFinite(Number(parsed.projectsCount)) ? Number(parsed.projectsCount) : 2,
    improvement: String(parsed.improvement || "Add measurable outcomes"),
    summary: String(parsed.summary || "Resume analyzed with Groq.")
  };
}

app.get("/api/health", async (_req, res) => {
  const [emailCfg, settings] = [getEmailProviderConfig(), await db.getAppSettings()];
  const now = getNow();
  res.json({
    ok: true,
    service: "WorkSphere API",
    simulatedNow: now.toISOString(),
    simulatedDate: toIsoDate(now),
    demoOffsetDays: settings.demoOffsetDays,
    geminiAvailable: Boolean(process.env.GEMINI_API_KEY),
    integrations: {
      database: db.isSupabaseConfigured() ? "Supabase Postgres" : "In-memory (demo)",
      liveJobs: ["Jobicy", "Remotive", "Arbeitnow", "Remote OK", "Himalayas", ...(process.env.ADZUNA_APP_ID ? ["Adzuna"] : [])],
      resumeAI: process.env.GEMINI_API_KEY
        ? "Gemini API + Deterministic ATS"
        : "Deterministic ATS Engine",
      emailDelivery: emailCfg.configured ? emailCfg.provider : "Not configured"
    }
  });
});

app.get("/api/app-settings", async (_req, res) => {
  const settings = await db.getAppSettings();
  const now = getNow();
  res.json({
    ...settings,
    simulatedNow: now.toISOString(),
    simulatedDate: toIsoDate(now)
  });
});

app.patch("/api/app-settings", async (req, res) => {
  try {
    const settings = await db.updateAppSettings(req.body || {});
    const now = getNow();
    res.json({
      ...settings,
      simulatedNow: now.toISOString(),
      simulatedDate: toIsoDate(now)
    });
  } catch (err) {
    if (err?.code === "DB_ERROR") {
      return res.status(err.status || 400).json({ error: err.message });
    }
    res.status(500).json({ error: "Could not save settings." });
  }
});

app.get("/api/notifications", async (_req, res) => {
  const items = await db.listNotifications({ limit: 20 });
  const unreadCount = items.filter(n => !n.read).length;
  res.json({ items, unreadCount });
});

app.patch("/api/notifications/:id/read", async (req, res) => {
  const updated = await db.markNotificationRead(req.params.id);
  if (!updated) return res.status(404).json({ error: "Notification not found" });
  res.json(updated);
});

app.post("/api/notifications/read-all", async (_req, res) => {
  await db.markAllNotificationsRead();
  res.json({ ok: true });
});

app.get("/api/jobs", async (req, res) => {
  try {
    const force = req.query.refresh === "1";
    const userSkills = req.authUser?.profile?.skills || null;
    const items = await getAggregatedJobs(force, userSkills);
    res.setHeader("X-Live-Sources", jobsCache.liveSources.join(",") || "fallback");
    res.json(items);
  } catch (err) {
    console.warn("Job aggregation failed, serving fallback:", err.message);
    res.json(fallbackJobs.map(j => ({ ...j, region: classifyRegion(j.location) })));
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
  const allowed = ["Applied", "Submitted", "In review", "Interview", "Offer", "Rejected"];
  if (!allowed.includes(req.body?.status)) return res.status(400).json({ error: "Invalid status" });

  const allApps = await db.listApplications();
  const existingApp = allApps.find(a => String(a.id) === String(req.params.id));
  const oldStatus = existingApp?.status || "Submitted";

  const updated = await db.updateApplicationStatus(req.params.id, req.body.status);
  if (!updated) return res.status(404).json({ error: "Application not found" });

  const [settings, profile] = await Promise.all([db.getAppSettings(), db.getProfile()]);
  const newStatus = updated.status;
  const title = `Application updated: ${updated.title}`;
  const summaryBody = `${updated.company} moved from ${oldStatus} to ${newStatus}.`;
  const channelsFired = ["in-app"];

  let emailMode = "skipped";
  let emailPreview = "";
  let waUrl = "";

  if (settings.notifyApplicationUpdates) {
    const targetEmail = settings.notifyEmailAddress || req.authUser?.email || profile?.email || "";
    const subject = `WorkSphere Alert: ${updated.title} at ${updated.company} (${newStatus})`;
    const msgText = `Hi ${profile?.name || "there"}, your application for ${updated.title} at ${updated.company} changed status from "${oldStatus}" to "${newStatus}".`;

    if (settings.notifyEmail && targetEmail) {
      try {
        await sendTransactionalEmail({
          toEmail: targetEmail,
          subject,
          message: msgText,
          senderName: "WorkSphere Alerts",
          senderEmail: targetEmail
        });
        emailMode = "sent";
        channelsFired.push("email");
      } catch {
        emailMode = "simulated";
        emailPreview = `[Simulated Email to ${targetEmail}] ${subject}: ${msgText}`;
        channelsFired.push("email (simulated)");
      }
    }

    if (settings.notifyWhatsapp && settings.notifyWhatsappPhone) {
      waUrl = buildWhatsAppUrl(settings.notifyWhatsappPhone, msgText);
      channelsFired.push("whatsapp");
    }
  }

  const notification = await db.createNotification(
    "application_status",
    title,
    emailPreview ? `${summaryBody} ${emailPreview}` : summaryBody,
    "applications",
    { applicationId: updated.id, oldStatus, newStatus, emailMode, emailPreview, waUrl }
  );

  res.json({ ...updated, notification, channelsFired });
});
app.delete("/api/applications/:id", async (req, res) => {
  const removed = await db.deleteApplication(req.params.id);
  if (!removed) return res.status(404).json({ error: "Application not found" });
  res.status(204).end();
});

app.get("/api/clients", async (_req, res) => {
  try {
    const [clients, invoices, promises, settings] = await Promise.all([
      db.listClients(),
      db.listInvoices(),
      db.listPaymentPromises(),
      db.getAppSettings()
    ]);
    const now = getNow();
    const enriched = clients.map(c => {
      const clientInvoices = invoices.filter(
        i => i.clientId === c.id || String(i.client || "").trim().toLowerCase() === c.name.trim().toLowerCase()
      );
      let lateCount = 0;
      let totalDaysLate = 0;
      for (const inv of clientInvoices) {
        const metrics = computeInvoiceMetrics(inv, now, settings.bankRate);
        let lateDays = metrics.daysOverdue;
        if (String(inv.status).toLowerCase() === "paid" && inv.paidAt && inv.dueDate) {
          const paidDate = String(inv.paidAt).slice(0, 10);
          lateDays = Math.max(0, daysBetweenDates(inv.dueDate, new Date(`${paidDate}T00:00:00.000Z`)));
        }
        if (lateDays > 0) {
          lateCount += 1;
          totalDaysLate += lateDays;
        }
      }
      const invIds = new Set(clientInvoices.map(i => i.id));
      const brokenPromises = promises.filter(p => invIds.has(p.invoiceId) && p.outcome === "broken").length;
      const reliability = computeClientReliability({
        totalInvoices: clientInvoices.length,
        lateInvoices: lateCount,
        avgDaysLate: lateCount > 0 ? totalDaysLate / lateCount : 0,
        brokenPromises
      });
      return {
        ...c,
        reliabilityScore: reliability.score,
        reliabilityBadge: reliability.badge,
        reliabilityColor: reliability.color,
        reliabilitySuggestion: reliability.suggestion,
        lateInvoiceRatio: reliability.lateInvoiceRatio,
        avgDaysLate: reliability.avgDaysLate,
        brokenPromises: reliability.brokenPromises
      };
    });
    res.json(enriched);
  } catch (err) {
    console.warn("Clients list failed:", err.message);
    res.status(503).json({ error: "Could not load clients from database." });
  }
});

app.post("/api/clients", async (req, res) => {
  const validation = db.validateClientInput(req.body || {});
  if (!validation.valid) {
    return res.status(400).json({ error: "Please fix client details.", fieldErrors: validation.errors });
  }
  try {
    const created = await db.createClient(validation.data);
    res.status(201).json(created);
  } catch (err) {
    console.warn("Client create failed:", err.message);
    res.status(503).json({ error: "Could not save client to database." });
  }
});

app.patch("/api/clients/:id", async (req, res) => {
  const existing = await db.getClientById(req.params.id);
  if (!existing) return res.status(404).json({ error: "Client not found" });
  const merged = {
    name: req.body?.name ?? existing.name,
    email: req.body?.email ?? existing.email,
    phone: req.body?.phone ?? existing.phone,
    optedOut: req.body?.optedOut ?? existing.optedOut
  };
  const validation = db.validateClientInput(merged);
  if (!validation.valid) {
    return res.status(400).json({ error: "Please fix client details.", fieldErrors: validation.errors });
  }
  try {
    const updated = await db.updateClient(req.params.id, validation.data);
    res.json(updated);
  } catch (err) {
    console.warn("Client update failed:", err.message);
    res.status(503).json({ error: "Could not update client." });
  }
});

const notifiedOverdueIds = new Set();

app.get("/api/invoices", async (_req, res) => {
  const settings = await db.getAppSettings();
  const now = getNow();
  const [rows, clients] = await Promise.all([db.listInvoices(), db.listClients()]);
  const clientById = new Map(clients.map(c => [c.id, c]));
  const enriched = [];
  for (const inv of rows) {
    const metrics = computeInvoiceMetrics(inv, now, settings.bankRate);
    if (metrics.status === "Overdue" && !notifiedOverdueIds.has(inv.id)) {
      notifiedOverdueIds.add(inv.id);
      await db.createNotification(
        "invoice_overdue",
        `Invoice overdue: ${inv.invoiceNumber || "WS-" + inv.id}`,
        `${inv.client} is ${metrics.daysOverdue}d overdue (₹${Number(inv.amount).toLocaleString("en-IN")}).`,
        "paynudge",
        { invoiceId: inv.id }
      );
    }
    const linkedClient = inv.clientId ? clientById.get(inv.clientId) : null;
    enriched.push({
      ...inv,
      ...metrics,
      clientEmail: linkedClient?.email || "",
      clientPhone: linkedClient?.phone || ""
    });
  }
  res.json(enriched);
});

app.get("/api/invoices/:id/nudges", async (req, res) => {
  const inv = await db.getInvoiceById(req.params.id);
  if (!inv) return res.status(404).json({ error: "Invoice not found" });
  const [nudges, settings, profile, client] = await Promise.all([
    db.listNudges(inv.id),
    db.getAppSettings(),
    db.getProfile(),
    inv.clientId ? db.getClientById(inv.clientId) : Promise.resolve(null)
  ]);
  const metrics = computeInvoiceMetrics(inv, getNow(), settings.bankRate);
  const proto = req.headers["x-forwarded-proto"] || req.protocol || "http";
  const host = req.get("host");
  const baseUrl = host ? `${proto}://${host}` : "";

  const enriched = nudges.map(n => {
    const body =
      n.messageBody ||
      renderNudgeMessage({
        tone: n.tone,
        invoice: inv,
        metrics,
        freelancerName: profile?.name || "WorkSphere Freelancer",
        baseUrl
      }).body;
    const deliveryLabel = n.status === "sent" && n.channel === "simulated" ? "sent (simulated)" : n.status;
    return {
      ...n,
      messageBody: body,
      deliveryLabel,
      clientPhone: client?.phone || "",
      waUrl: buildWhatsAppUrl(client?.phone || "", body)
    };
  });
  res.json(enriched);
});

app.post("/api/nudges/run", async (req, res) => {
  try {
    const proto = req.headers["x-forwarded-proto"] || req.protocol || "http";
    const host = req.get("host");
    const baseUrl = host ? `${proto}://${host}` : "";
    const result = await runDueNudges({ baseUrl });
    res.json(result);
  } catch (err) {
    console.warn("Nudge run failed:", err.message);
    res.status(500).json({ error: "Could not run scheduled nudges." });
  }
});

app.post("/api/demo/reset", async (_req, res) => {
  try {
    const result = await db.seedRiyaDemoData();
    res.json(result);
  } catch (err) {
    console.warn("Demo seed reset failed:", err.message);
    res.status(500).json({ error: "Could not reset demo data." });
  }
});

app.post("/api/nudges/:id/rewrite", async (req, res) => {
  const nudge = await db.getNudgeById(req.params.id);
  if (!nudge) return res.status(404).json({ error: "Nudge not found" });
  const inv = await db.getInvoiceById(nudge.invoiceId);
  if (!inv) return res.status(404).json({ error: "Invoice not found" });

  const allowedTones = ["friendly", "polite", "neutral", "firm", "formal", "promise_followup"];
  const requestedTone = String(req.body?.tone || nudge.tone || "polite").toLowerCase();
  const tone = allowedTones.includes(requestedTone) ? requestedTone : "polite";

  const [settings, profile, client] = await Promise.all([
    db.getAppSettings(),
    db.getProfile(),
    inv.clientId ? db.getClientById(inv.clientId) : Promise.resolve(null)
  ]);
  const metrics = computeInvoiceMetrics(inv, getNow(), settings.bankRate);
  const proto = req.headers["x-forwarded-proto"] || req.protocol || "http";
  const host = req.get("host");
  const baseUrl = host ? `${proto}://${host}` : "";

  const rewritten = await rewriteNudgeWithGemini({
    tone,
    invoice: inv,
    metrics,
    freelancerName: profile?.name || "WorkSphere Freelancer",
    baseUrl
  });

  res.json({
    id: nudge.id,
    tone,
    messageBody: rewritten.body,
    provider: rewritten.provider,
    waUrl: buildWhatsAppUrl(client?.phone || "", rewritten.body)
  });
});

app.patch("/api/nudges/:id", async (req, res) => {
  const nudge = await db.getNudgeById(req.params.id);
  if (!nudge) return res.status(404).json({ error: "Nudge not found" });
  const allowedTones = ["friendly", "polite", "neutral", "firm", "formal", "promise_followup"];
  const nextTone = req.body?.tone ? String(req.body.tone).toLowerCase() : nudge.tone;
  if (!allowedTones.includes(nextTone)) {
    return res.status(400).json({ error: "Invalid tone" });
  }
  const nextBody = typeof req.body?.messageBody === "string" ? req.body.messageBody.trim() : nudge.messageBody;
  if (!nextBody) {
    return res.status(400).json({ error: "Message body cannot be empty" });
  }
  const updated = await db.updateNudge(nudge.id, { tone: nextTone, messageBody: nextBody });
  const inv = await db.getInvoiceById(nudge.invoiceId);
  const client = inv?.clientId ? await db.getClientById(inv.clientId) : null;
  res.json({
    ...updated,
    waUrl: buildWhatsAppUrl(client?.phone || "", updated?.messageBody || nextBody)
  });
});

app.get("/api/invoices/:id/details", async (req, res) => {
  const inv = await db.getInvoiceById(req.params.id);
  if (!inv) return res.status(404).json({ error: "Invoice not found" });
  const [settings, profile, client, promises, events] = await Promise.all([
    db.getAppSettings(),
    db.getProfile(),
    inv.clientId ? db.getClientById(inv.clientId) : Promise.resolve(null),
    db.listPaymentPromises(inv.id),
    db.listInvoiceEvents(inv.id)
  ]);
  const now = getNow();
  const metrics = computeInvoiceMetrics(inv, now, settings.bankRate);
  res.json({
    ...inv,
    ...metrics,
    bankRate: settings.bankRate,
    hasUdyam: Boolean(settings.hasUdyam),
    freelancer: { name: profile?.name || "WorkSphere Freelancer", email: profile?.email || "", upiId: profile?.upiId || "" },
    clientDetails: client || { name: inv.client, email: "", phone: "" },
    promises,
    events
  });
});

app.get("/api/invoices/:id/legal-notice.pdf", async (req, res) => {
  const inv = await db.getInvoiceById(req.params.id);
  if (!inv) return res.status(404).json({ error: "Invoice not found" });
  const [settings, profile, client] = await Promise.all([
    db.getAppSettings(),
    db.getProfile(),
    inv.clientId ? db.getClientById(inv.clientId) : Promise.resolve(null)
  ]);
  const now = getNow();
  const metrics = computeInvoiceMetrics(inv, now, settings.bankRate);
  if (metrics.status === "Paid") {
    return res.status(400).json({ error: "Cannot generate a legal notice for a paid invoice." });
  }
  if (metrics.daysOverdue < 15) {
    return res.status(400).json({ error: "Legal notice PDF is available once an invoice is 15+ days overdue." });
  }

  try {
    const { PDFDocument, StandardFonts, rgb } = require("pdf-lib");
    const pdfDoc = await PDFDocument.create();
    const page = pdfDoc.addPage([595.28, 841.89]);
    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const fontReg = await pdfDoc.embedFont(StandardFonts.Helvetica);

    const hasUdyam = Boolean(settings.hasUdyam || profile?.hasUdyam);
    const invNo = inv.invoiceNumber || `WS-${inv.id}`;
    const freelancerName = profile?.name || "WorkSphere Freelancer";
    const freelancerEmail = profile?.email || "Not provided";
    const clientName = client?.name || inv.client;
    const clientEmail = client?.email || "Not provided";
    const clientPhone = client?.phone || "Not provided";
    const interestAmt = hasUdyam && inv.interestMode === "msmed" ? metrics.msmedInterest : metrics.contractualLateFee;
    const totalDemand = Number(inv.amount) + interestAmt;

    let y = 785;
    const draw = (text, { bold = false, size = 11, color = rgb(0.12, 0.13, 0.2), gap = 18 } = {}) => {
      page.drawText(String(text), { x: 50, y, size, font: bold ? fontBold : fontReg, color });
      y -= gap;
    };

    draw("FORMAL 15-DAY PAYMENT DEMAND NOTICE", { bold: true, size: 16, color: rgb(0.35, 0.27, 0.85), gap: 26 });
    draw(`Date: ${toIsoDate(now)}`, { size: 10, gap: 16 });
    draw(`Reference: Legal Demand for Invoice ${invNo}`, { bold: true, size: 11, gap: 24 });

    draw("FROM (FREELANCER / SUPPLIER):", { bold: true, size: 11, gap: 16 });
    draw(`${freelancerName} (${freelancerEmail})`, { gap: 22 });

    draw("TO (CLIENT / RECIPIENT):", { bold: true, size: 11, gap: 16 });
    draw(`${clientName} | Email: ${clientEmail} | Phone: ${clientPhone}`, { gap: 26 });

    draw("INVOICE & AMOUNT BREAKDOWN:", { bold: true, size: 11, gap: 16 });
    draw(`Invoice Number: ${invNo}`, { gap: 16 });
    draw(`Description: ${inv.description || "Freelance project deliverables"}`, { gap: 16 });
    draw(`Due Date: ${inv.dueDate} (${metrics.daysOverdue} days overdue)`, { gap: 16 });
    draw(`Principal Amount: INR ${Number(inv.amount).toLocaleString("en-IN")}`, { gap: 16 });
    draw(
      `Accrued Interest (${hasUdyam && inv.interestMode === "msmed" ? "MSMED 3x Bank Rate" : "Contractual"}): INR ${interestAmt.toLocaleString("en-IN")}`,
      { gap: 16 }
    );
    draw(`Total Payable Within 15 Days: INR ${totalDemand.toLocaleString("en-IN")}`, { bold: true, size: 12, gap: 26 });

    draw("DEMAND NOTICE:", { bold: true, size: 11, gap: 16 });
    draw(
      `Despite reminders, payment for invoice ${invNo} remains unpaid for ${metrics.daysOverdue} days.`,
      { gap: 16 }
    );
    draw(
      `You are requested to remit INR ${totalDemand.toLocaleString("en-IN")} within 15 days of receipt of this notice.`,
      { gap: 22 }
    );

    if (hasUdyam) {
      draw("STATUTORY MSMED ACT REFERENCE (UDYAM REGISTERED):", { bold: true, size: 10, color: rgb(0.35, 0.27, 0.85), gap: 15 });
      draw(
        "Under Sections 15 & 16 of the MSMED Act, 2006, delayed payments beyond 45 days attract",
        { size: 10, gap: 14 }
      );
      draw(
        `compound interest at 3x the RBI Bank Rate (${settings.bankRate}% p.a.) and may be referred to MSEFC.`,
        { size: 10, gap: 24 }
      );
    }

    page.drawText("Template only, consult a lawyer before sending.", {
      x: 50,
      y: 48,
      size: 10,
      font: fontBold,
      color: rgb(0.55, 0.2, 0.2)
    });

    const pdfBytes = await pdfDoc.save();
    await db.logInvoiceEvent(inv.id, "legal_notice_downloaded", {
      daysOverdue: metrics.daysOverdue,
      hasUdyam,
      totalDemand
    });
    await db.createNotification(
      "legal_notice_generated",
      `Legal notice PDF generated: ${invNo}`,
      `15-day formal demand for ${clientName} (₹${totalDemand.toLocaleString("en-IN")}).`,
      "paynudge",
      { invoiceId: inv.id }
    );

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="Legal-Notice-${invNo}.pdf"`);
    res.send(Buffer.from(pdfBytes));
  } catch (err) {
    console.warn("Legal notice PDF generation failed:", err.message);
    res.status(500).json({ error: "Could not generate Legal Notice PDF." });
  }
});

app.post("/api/invoices", async (req, res) => {
  const settings = await db.getAppSettings();
  const {
    client,
    clientId,
    newClient,
    description = "",
    amount,
    dueDate,
    lateFeePercentPerMonth = 2.0,
    interestMode = "contractual"
  } = req.body || {};

  let resolvedClientId = clientId ? Number(clientId) : null;
  let resolvedClientName = typeof client === "string" ? client.trim() : "";

  if (newClient && typeof newClient === "object" && String(newClient.name || "").trim()) {
    const clientValidation = db.validateClientInput(newClient);
    if (!clientValidation.valid) {
      return res.status(400).json({ error: "Invalid inline client details.", fieldErrors: clientValidation.errors });
    }
    const createdClient = await db.createClient(clientValidation.data);
    resolvedClientId = createdClient?.id || null;
    resolvedClientName = createdClient?.name || clientValidation.data.name;
  } else if (resolvedClientId && !resolvedClientName) {
    const foundClient = await db.getClientById(resolvedClientId);
    if (!foundClient) return res.status(404).json({ error: "Selected client not found" });
    resolvedClientName = foundClient.name;
  }

  if (!resolvedClientName || !Number.isFinite(Number(amount)) || Number(amount) <= 0 || !dueDate) {
    return res.status(400).json({ error: "client, positive amount and dueDate are required" });
  }

  const invoice = await db.createInvoice({
    client: resolvedClientName,
    clientId: resolvedClientId,
    description: String(description || "").trim().slice(0, 300),
    amount: Number(amount),
    dueDate: String(dueDate).slice(0, 10),
    lateFeePercentPerMonth: Number(lateFeePercentPerMonth),
    interestMode: interestMode === "msmed" ? "msmed" : "contractual"
  });
  if (!invoice) {
    return res.status(503).json({ error: "Could not create invoice." });
  }
  const metrics = computeInvoiceMetrics(invoice, getNow(), settings.bankRate);
  res.status(201).json({ ...invoice, ...metrics });
});
app.patch("/api/invoices/:id", async (req, res) => {
  const allowed = ["Pending", "Overdue", "Awaiting Confirmation", "Paid"];
  if (!allowed.includes(req.body?.status)) return res.status(400).json({ error: "Invalid status" });
  const updated = await db.updateInvoiceStatus(req.params.id, req.body.status);
  if (!updated) return res.status(404).json({ error: "Invoice not found" });
  if (updated.status === "Paid") {
    await db.createNotification(
      "invoice_paid",
      `Payment confirmed: ${updated.invoiceNumber || "WS-" + updated.id}`,
      `₹${Number(updated.amount).toLocaleString("en-IN")} received from ${updated.client}.`,
      "paynudge",
      { invoiceId: updated.id }
    );
  }
  res.json(updated);
});

// ---- Public PayNudge Checkout Endpoints (no login required) ----
app.get("/api/pay/:token", async (req, res) => {
  const invoice = await db.getInvoiceByPublicToken(req.params.token);
  if (!invoice) return res.status(404).json({ error: "Invoice link not found or expired." });

  const [settings, profile, client, promises] = await Promise.all([
    db.getAppSettings(),
    db.getProfile(),
    invoice.clientId ? db.getClientById(invoice.clientId) : Promise.resolve(null),
    db.listPaymentPromises(invoice.id)
  ]);

  const now = getNow();
  const metrics = computeInvoiceMetrics(invoice, now, settings.bankRate);
  const freelancerName = profile?.name || "WorkSphere Freelancer";
  const upiId = profile?.upiId || process.env.WORKSPHERE_UPI_ID || "alexkumar@upi";
  const totalPayable = metrics.totalWithLateFee;
  const note = `${invoice.invoiceNumber || `WS-${invoice.id}`} Payment`;
  const upiLink = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(freelancerName)}&am=${totalPayable}&cu=INR&tn=${encodeURIComponent(note)}`;

  let qrDataUrl = "";
  try {
    const QRCode = require("qrcode");
    qrDataUrl = await QRCode.toDataURL(upiLink, { width: 260, margin: 2 });
  } catch (err) {
    console.warn("qrcode library unavailable, falling back:", err.message);
    qrDataUrl = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(upiLink)}`;
  }

  await db.logInvoiceEvent(invoice.id, "viewed", { source: "public_pay_page" });

  res.json({
    id: invoice.id,
    invoiceNumber: invoice.invoiceNumber || `WS-${invoice.id}`,
    description: invoice.description || "Freelance project milestone",
    clientName: invoice.client,
    clientOptedOut: Boolean(client?.optedOut),
    freelancerName,
    upiId,
    amount: Number(invoice.amount),
    lateFee: metrics.lateFee,
    totalPayable,
    dueDate: invoice.dueDate,
    daysOverdue: metrics.daysOverdue,
    effectiveRatePerMonth: metrics.effectiveRatePerMonth,
    interestMode: invoice.interestMode || "contractual",
    status: metrics.status,
    promise: promises?.[0] || null,
    upiLink,
    qrDataUrl,
    simulatedDate: toIsoDate(now)
  });
});

app.post("/api/pay/:token/promise", async (req, res) => {
  const invoice = await db.getInvoiceByPublicToken(req.params.token);
  if (!invoice) return res.status(404).json({ error: "Invoice link not found." });
  if (String(invoice.status).toLowerCase() === "paid") {
    return res.status(400).json({ error: "This invoice is already paid." });
  }
  try {
    const promise = await db.createPaymentPromise(invoice.id, req.body?.promisedDate);
    await db.createNotification(
      "promise_made",
      `Payment promise made: ${invoice.invoiceNumber || "WS-" + invoice.id}`,
      `${invoice.client} promised to pay by ${promise.promisedDate}.`,
      "paynudge",
      { invoiceId: invoice.id }
    );
    res.status(201).json({ promise, message: "Payment promise recorded. Automated nudges paused." });
  } catch (err) {
    if (err?.code === "DB_ERROR") {
      return res.status(err.status || 400).json({ error: err.message });
    }
    res.status(500).json({ error: "Could not record payment promise." });
  }
});

app.post("/api/pay/:token/paid", async (req, res) => {
  const invoice = await db.getInvoiceByPublicToken(req.params.token);
  if (!invoice) return res.status(404).json({ error: "Invoice link not found." });
  if (String(invoice.status).toLowerCase() === "paid") {
    return res.json({ status: "Paid", message: "Invoice is already marked Paid." });
  }
  const updated = await db.updateInvoiceStatus(invoice.id, "Awaiting Confirmation");
  await db.logInvoiceEvent(invoice.id, "client_marked_paid", { source: "public_pay_page" });
  res.json({
    status: updated?.status || "Awaiting Confirmation",
    message: "Marked as paid — awaiting freelancer confirmation."
  });
});

app.post("/api/pay/:token/opt-out", async (req, res) => {
  const invoice = await db.getInvoiceByPublicToken(req.params.token);
  if (!invoice) return res.status(404).json({ error: "Invoice link not found." });
  await db.optOutClientByInvoice(invoice);
  res.json({ optedOut: true, message: "You have opted out. All future reminders are stopped." });
});
app.delete("/api/invoices/:id", async (req, res) => {
  const removed = await db.deleteInvoice(req.params.id);
  if (!removed) return res.status(404).json({ error: "Invoice not found" });
  res.status(204).end();
});

app.post("/api/messages/send", emailRateLimit, async (req, res) => {
  if (!req.authUser) {
    return res.status(401).json({
      error: "Please sign in to send emails.",
      code: "AUTH_REQUIRED"
    });
  }
  try {
    const result = await sendTransactionalEmail({
      toEmail: req.body?.toEmail,
      subject: req.body?.subject,
      message: req.body?.message,
      senderName: req.authUser.name || "WorkSphere Member",
      senderEmail: req.authUser.email || "",
      upiLink: req.body?.upiLink || "",
      invoiceId: req.body?.invoiceId ?? null
    });
    res.json(result);
  } catch (err) {
    if (err instanceof EmailDeliveryError) {
      return res.status(err.status).json({
        sent: false,
        error: err.message,
        code: err.code,
        fieldErrors: err.fieldErrors || {}
      });
    }
    console.warn("Unexpected email send error:", err.message);
    res.status(500).json({ sent: false, error: "Email service error. Please try again.", code: "EMAIL_SERVICE_ERROR" });
  }
});

app.post("/api/invoices/:id/reminder-draft", emailRateLimit, async (req, res) => {
  const invoice = await db.getInvoiceById(req.params.id);
  if (!invoice) return res.status(404).json({ error: "Invoice not found" });
  const profile = req.authUser?.profile || (await db.getProfile());

  const customUpi = typeof req.body?.upiId === "string" && req.body.upiId.trim() ? req.body.upiId.trim() : "";
  const upiId = customUpi || process.env.WORKSPHERE_UPI_ID || "alexkumar@upi";
  const upiLink = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(profile.name || "WorkSphere")}&am=${invoice.amount}&cu=INR&tn=${encodeURIComponent(`Invoice WS-${invoice.id}`)}`;
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(upiLink)}`;
  const defaultDraft = `Hello ${invoice.client}, this is a friendly reminder regarding invoice #WS-${invoice.id} for ₹${invoice.amount.toLocaleString("en-IN")}, due on ${invoice.dueDate}. Please let me know if you need the invoice details again. Thank you.`;

  const recipientEmail = typeof req.body?.toEmail === "string" ? req.body.toEmail.trim() : "";
  const shouldSend = Boolean(recipientEmail) || req.body?.send === true;
  if (!shouldSend) {
    return res.json({ invoiceId: invoice.id, draft: defaultDraft, upiLink, qrUrl, sent: false });
  }

  if (!req.authUser) {
    return res.status(401).json({
      sent: false,
      error: "Please sign in to send payment reminder emails.",
      code: "AUTH_REQUIRED"
    });
  }

  const subject =
    typeof req.body?.subject === "string" && req.body.subject.trim()
      ? req.body.subject.trim()
      : `Payment Reminder: Invoice #WS-${invoice.id}`;
  const message =
    typeof req.body?.message === "string" && req.body.message.trim()
      ? req.body.message
      : defaultDraft;

  if (!getEmailProviderConfig().configured) {
    await db.logInvoiceEvent(invoice.id, "nudge_sent", {
      channel: "email",
      simulated: true,
      toEmail: recipientEmail,
      subject
    });
    return res.json({
      invoiceId: invoice.id,
      draft: message,
      upiLink,
      qrUrl,
      sent: true,
      simulated: true,
      provider: "Simulated (configure SMTP or RESEND_API_KEY for live email)",
      messageId: `sim-${Date.now()}`
    });
  }

  try {
    const result = await sendTransactionalEmail({
      toEmail: recipientEmail,
      subject,
      message,
      senderName: req.authUser.name || profile.name || "WorkSphere Member",
      senderEmail: req.authUser.email || profile.email || "",
      upiLink,
      invoiceId: invoice.id
    });
    return res.json({
      invoiceId: invoice.id,
      draft: message,
      upiLink,
      qrUrl,
      sent: true,
      provider: result.provider,
      messageId: result.messageId
    });
  } catch (err) {
    if (err instanceof EmailDeliveryError && err.code === "INVALID_EMAIL_INPUT") {
      return res.status(err.status).json({
        invoiceId: invoice.id,
        draft: message,
        upiLink,
        qrUrl,
        sent: false,
        error: err.message,
        code: err.code,
        fieldErrors: err.fieldErrors || {}
      });
    }
    console.warn("Reminder email delivery failed, falling back to simulated:", err?.message || err);
    await db.logInvoiceEvent(invoice.id, "nudge_sent", {
      channel: "email",
      simulated: true,
      toEmail: recipientEmail,
      subject,
      fallbackReason: err?.message || "Email provider unavailable"
    });
    return res.json({
      invoiceId: invoice.id,
      draft: message,
      upiLink,
      qrUrl,
      sent: true,
      simulated: true,
      provider: "Simulated (SMTP credentials rejected — check Gmail App Password)",
      messageId: `sim-${Date.now()}`
    });
  }
});

app.post("/api/resume/analyze", async (req, res) => {
  const { text = "", fileName = "resume.pdf", jobDescription = "" } = req.body || {};
  if (!String(text).trim()) {
    return res.status(400).json({ error: "Couldn't read text from this resume. Please paste text or upload a readable TXT/PDF/DOCX." });
  }
  try {
    const result = analyzeResume({ text, fileName, jobDescription });
    return res.json(result);
  } catch (err) {
    return res.status(400).json({ error: err.message || "Could not analyze resume." });
  }
});

app.post("/api/resume/enhance", async (req, res) => {
  const { bullets = [] } = req.body || {};
  if (!Array.isArray(bullets) || !bullets.length) {
    return res.status(400).json({ error: "Provide at least one bullet to enhance." });
  }
  const result = await enhanceBulletsWithGemini(bullets);
  res.json(result);
});

app.post("/api/resume/save", async (req, res) => {
  const userId = req.authUser?.id || "default";
  const { candidateName = "", targetRole = "", score = 0, analysis = {} } = req.body || {};
  const saved = await db.saveResumeAnalysis({ userId, candidateName, targetRole, score, analysis });
  res.status(201).json(saved);
});

app.get("/api/resume/saved", async (req, res) => {
  const userId = req.authUser?.id || "default";
  res.json(await db.listResumeAnalyses(userId));
});

app.post("/api/auth/signup", authRateLimit, async (req, res) => {
  const validation = validateSignUpInput(req.body || {});
  if (!validation.valid) {
    return res.status(400).json({ error: "Please fix the highlighted fields.", fieldErrors: validation.errors });
  }
  const { name, email, password, preferredRole } = validation.data;
  try {
    const existing = await db.findUserByEmail(email);
    if (existing) {
      return res.status(409).json({
        error: "An account with this email already exists. Try signing in instead.",
        fieldErrors: { email: "This email is already registered." }
      });
    }

    const userRecord = authService.buildNewUserRecord({ name, email, password, preferredRole });
    const savedUser = await db.createUser(userRecord);
    const session = authService.issueToken(savedUser);
    return res.status(201).json({
      token: session.token,
      expiresAt: session.expiresAt,
      user: authService.sanitizeUser(savedUser)
    });
  } catch (err) {
    if (err?.code === "DB_ERROR") {
      return res.status(err.status || 503).json({
        error: err.status === 409 ? err.message : "Database connection error. Please try again shortly.",
        code: err.code
      });
    }
    console.warn("Signup error:", err.message);
    return res.status(500).json({ error: "Authentication service error. Please try again.", code: "AUTH_SERVICE_ERROR" });
  }
});

app.post("/api/auth/signin", authRateLimit, async (req, res) => {
  const validation = validateSignInInput(req.body || {});
  if (!validation.valid) {
    return res.status(400).json({
      error: "Please enter both your email address and password.",
      code: "MISSING_FIELDS",
      fieldErrors: validation.errors
    });
  }
  const { email, password } = validation.data;
  try {
    const user = await db.findUserByEmail(email);
    if (!user) {
      return res.status(404).json({
        error: "User account not found. Please check your email or sign up.",
        code: "ACCOUNT_NOT_FOUND",
        fieldErrors: { email: "No account found with this email." }
      });
    }
    if (!user.passwordHash || !verifyPassword(password, user.passwordHash)) {
      return res.status(401).json({
        error: "Invalid email or password. Please check your credentials and try again.",
        code: "INVALID_CREDENTIALS"
      });
    }

    const session = authService.issueToken(user);
    return res.status(200).json({
      token: session.token,
      expiresAt: session.expiresAt,
      user: authService.sanitizeUser(user)
    });
  } catch (err) {
    if (err?.code === "DB_ERROR") {
      return res.status(503).json({
        error: "Database connection error. Please try again shortly.",
        code: "DB_ERROR"
      });
    }
    console.warn("Signin error:", err.message);
    return res.status(500).json({
      error: "Authentication service error. Please try again.",
      code: "AUTH_SERVICE_ERROR"
    });
  }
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
    const dbUser = await db.findUserById(req.authUser.id);
    if (dbUser?.profile) return res.json(dbUser.profile);
  }
  res.json(await db.getProfile());
});
app.put("/api/profile", async (req, res) => {
  const body = req.body || {};
  if (req.authUser && !req.authUser.isDemo) {
    const dbUser = await db.findUserById(req.authUser.id);
    const current = dbUser?.profile || req.authUser.profile || {};
    const nextSkills = Array.isArray(body.skills)
      ? body.skills.map(s => String(s).trim()).filter(Boolean).slice(0, 20)
      : current.skills || [];
    const updatedProfile = {
      ...current,
      ...(typeof body.name === "string" && body.name.trim() ? { name: body.name.trim().slice(0, 80) } : {}),
      ...(typeof body.email === "string" && body.email.trim() ? { email: body.email.trim().slice(0, 160) } : {}),
      ...(typeof body.education === "string" ? { education: body.education.trim().slice(0, 140) } : {}),
      ...(typeof body.preferredRole === "string" ? { preferredRole: body.preferredRole.trim().slice(0, 120) } : {}),
      ...(typeof body.about === "string" ? { about: body.about.trim().slice(0, 1000) } : {}),
      ...(typeof body.upiId === "string" ? { upiId: body.upiId.trim().slice(0, 120) } : {}),
      ...(typeof body.location === "string" ? { location: body.location.trim().slice(0, 120) } : {}),
      ...(typeof body.salaryTarget === "string" ? { salaryTarget: body.salaryTarget.trim().slice(0, 80) } : {}),
      ...(body.projects !== undefined ? { projects: Math.max(0, Math.min(200, Number(body.projects) || 0)) } : {}),
      skills: nextSkills
    };
    const savedProfile = await db.updateUserProfileById(req.authUser.id, updatedProfile);
    return res.json(savedProfile);
  }
  const saved = await db.updateProfile(body);
  if (req.authUser && req.authUser.isDemo) {
    authService.updateUserProfile(req.authUser.id, saved);
  }
  res.json(saved);
});

app.use("/api", (req, res) => res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` }));

// Serve static frontend files when running locally via Node/Express (Vercel serves WorkSphere-Frontend directly)
if (!process.env.VERCEL) {
  app.use(express.static(FRONTEND_DIR));
  app.get("/pay/:token", (_req, res) => {
    res.sendFile(path.join(FRONTEND_DIR, "pay.html"));
  });
  app.get("*", (_req, res) => {
    res.sendFile(path.join(FRONTEND_DIR, "index.html"));
  });
} else {
  app.get("/", (_req, res) => {
    res.json({ ok: true, service: "WorkSphere API", health: "/api/health" });
  });
}

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`WorkSphere API running at http://localhost:${PORT}`);
    if (!process.env.VERCEL) {
      try {
        const cron = require("node-cron");
        let isRunning = false;
        cron.schedule("* * * * *", async () => {
          if (isRunning) return;
          isRunning = true;
          try {
            await runDueNudges({ baseUrl: `http://localhost:${PORT}` });
          } catch (err) {
            console.warn("Scheduled nudge tick failed:", err.message);
          } finally {
            isRunning = false;
          }
        });
      } catch (err) {
        console.warn("node-cron scheduler unavailable:", err.message);
      }
    }
  });
}

module.exports = app;
