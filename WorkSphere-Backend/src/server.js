require("dotenv").config();
const path = require("path");
const express = require("express");
const cors = require("cors");
const app = express();

const PORT = process.env.PORT || 5000;
const FRONTEND_DIR = path.join(__dirname, "../../WorkSphere-Frontend");

app.use(cors({ origin: true }));
app.use(express.json());

const jobs = [
  { id: 1, title: "Data Analyst Intern", company: "Nova Analytics", source: "Adzuna", type: "Internship", location: "Remote · India", salary: "₹12k–18k / mo", match: 96, skills: ["SQL", "Excel", "Python"], logo: "N", tone: "violet", saved: true },
  { id: 2, title: "Junior Python Developer", company: "Stackloop", source: "Jobicy", type: "Full-time", location: "Remote · Worldwide", salary: "$800–1.2k / mo", match: 92, skills: ["Python", "Django", "REST API"], logo: "S", tone: "blue", saved: true },
  { id: 3, title: "Business Intelligence Intern", company: "FinEdge", source: "Adzuna", type: "Internship", location: "Hybrid · Bengaluru", salary: "₹15k / mo", match: 89, skills: ["Power BI", "SQL", "Excel"], logo: "F", tone: "orange", saved: false },
  { id: 4, title: "Frontend Developer", company: "PixelCraft Studio", source: "Remote OK", type: "Freelance", location: "Remote · Worldwide", salary: "$18–25 / hr", match: 86, skills: ["React", "JavaScript", "CSS"], logo: "P", tone: "pink", saved: true },
  { id: 5, title: "Data Research Assistant", company: "BrightLabs", source: "Jobicy", type: "Full-time", location: "Remote · India", salary: "₹4–6 LPA", match: 83, skills: ["Research", "Python", "Excel"], logo: "B", tone: "green", saved: false },
  { id: 6, title: "SQL Reporting Associate", company: "Orbit Systems", source: "Adzuna", type: "Internship", location: "Pune · India", salary: "₹10k–15k / mo", match: 81, skills: ["SQL", "Power BI", "Excel"], logo: "O", tone: "violet", saved: false }
];

let applications = [
  { id: 1, title: "Data Analyst Intern", company: "Nova Analytics", date: "24 Nov 2026", source: "Adzuna", status: "Interview", logo: "N", tone: "violet" },
  { id: 2, title: "Junior Python Developer", company: "Stackloop", date: "21 Nov 2026", source: "Jobicy", status: "In review", logo: "S", tone: "blue" },
  { id: 3, title: "Business Intelligence Intern", company: "FinEdge", date: "19 Nov 2026", source: "Adzuna", status: "Submitted", logo: "F", tone: "orange" }
];

let invoices = [
  { id: 104, client: "Bright Studio", amount: 8500, dueDate: "2026-11-12", status: "Overdue" },
  { id: 103, client: "Pixel Works", amount: 10000, dueDate: "2026-11-30", status: "Pending" },
  { id: 102, client: "Northstar Co.", amount: 12000, dueDate: "2026-11-05", status: "Paid" }
];

let profile = {
  name: "Alex Kumar",
  email: "alex@example.com",
  education: "B.Tech Computer Science",
  preferredRole: "Data Analyst / Python Developer",
  skills: ["Python", "SQL", "Data Analysis", "Excel", "React", "Power BI"],
  about: "Curious B.Tech student interested in building useful products and solving problems with data and technology."
};

app.get("/api/health", (_req, res) => res.json({ ok: true, service: "WorkSphere API" }));

app.get("/api/jobs", (_req, res) => res.json(jobs));
app.patch("/api/jobs/:id", (req, res) => {
  const job = jobs.find(item => item.id === Number(req.params.id));
  if (!job) return res.status(404).json({ error: "Job not found" });
  if (typeof req.body?.saved !== "boolean") {
    return res.status(400).json({ error: "saved boolean is required" });
  }
  job.saved = req.body.saved;
  res.json(job);
});

app.get("/api/applications", (_req, res) => res.json(applications));
app.post("/api/applications", (req, res) => {
  const { title, company, date, source, status = "Submitted", logo = "W", tone = "violet" } = req.body || {};
  if (!title || !company) return res.status(400).json({ error: "title and company are required" });
  const existing = applications.find(item => item.title === title && item.company === company);
  if (existing) return res.status(200).json(existing);
  const application = {
    id: Date.now(),
    title,
    company,
    date: date || new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }),
    source: source || "Manual",
    status,
    logo,
    tone
  };
  applications.unshift(application);
  res.status(201).json(application);
});
app.patch("/api/applications/:id", (req, res) => {
  const application = applications.find(item => item.id === Number(req.params.id));
  if (!application) return res.status(404).json({ error: "Application not found" });
  const allowed = ["Submitted", "In review", "Interview", "Offer", "Rejected"];
  if (!allowed.includes(req.body?.status)) return res.status(400).json({ error: "Invalid status" });
  application.status = req.body.status;
  res.json(application);
});

app.get("/api/invoices", (_req, res) => res.json(invoices));
app.post("/api/invoices", (req, res) => {
  const { client, amount, dueDate } = req.body || {};
  if (!client || !Number.isFinite(Number(amount)) || Number(amount) <= 0 || !dueDate) {
    return res.status(400).json({ error: "client, positive amount and dueDate are required" });
  }
  const invoice = {
    id: Math.max(100, ...invoices.map(i => i.id)) + 1,
    client: String(client).trim(),
    amount: Number(amount),
    dueDate,
    status: "Pending"
  };
  invoices.unshift(invoice);
  res.status(201).json(invoice);
});
app.post("/api/invoices/:id/reminder-draft", (req, res) => {
  const invoice = invoices.find(item => item.id === Number(req.params.id));
  if (!invoice) return res.status(404).json({ error: "Invoice not found" });
  res.json({
    invoiceId: invoice.id,
    draft: `Hello ${invoice.client}, this is a friendly reminder regarding invoice #WS-${invoice.id} for ₹${invoice.amount.toLocaleString("en-IN")}, due on ${invoice.dueDate}. Please let me know if you need the invoice details again. Thank you.`,
    sent: false
  });
});

app.get("/api/profile", (_req, res) => res.json(profile));
app.put("/api/profile", (req, res) => {
  const body = req.body || {};
  const nextSkills = Array.isArray(body.skills)
    ? body.skills.map(s => String(s).trim()).filter(Boolean)
    : profile.skills;
  profile = {
    ...profile,
    ...(typeof body.name === "string" && body.name.trim() ? { name: body.name.trim() } : {}),
    ...(typeof body.email === "string" ? { email: body.email.trim() } : {}),
    ...(typeof body.education === "string" ? { education: body.education.trim() } : {}),
    ...(typeof body.preferredRole === "string" ? { preferredRole: body.preferredRole.trim() } : {}),
    ...(typeof body.about === "string" ? { about: body.about.trim() } : {}),
    skills: nextSkills
  };
  res.json(profile);
});

app.use("/api", (req, res) => res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` }));

// Serve static frontend files when running locally via Node/Express (Vercel serves WorkSphere-Frontend directly)
if (!process.env.VERCEL) {
  app.use(express.static(FRONTEND_DIR));
  app.get("*", (_req, res) => {
    res.sendFile(path.join(FRONTEND_DIR, "index.html"));
  });
}

if (require.main === module) {
  app.listen(PORT, () => console.log(`WorkSphere API running at http://localhost:${PORT}`));
}

module.exports = app;
