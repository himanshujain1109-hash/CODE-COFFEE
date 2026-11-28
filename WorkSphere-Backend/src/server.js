require("dotenv").config();
const path = require("path");
const crypto = require("crypto");
const express = require("express");
const cors = require("cors");
const db = require("./db");
const {
  createAuthService,
  validateSignUpInput,
  validateSignInInput,
  verifyPassword,
} = require("./auth");
const app = express();

// ---------- Resume Analyzer Route ----------
const multer = require("multer");
const pdfParse = require("pdf-parse");
const mammoth = require("mammoth");

// ---- Modern OpenAI client ----
const OpenAI = require("openai");
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

// Multer config: limit 5 MB, accept pdf/docx/txt
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = [
      "application/pdf",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "text/plain",
    ];
    if (allowed.includes(file.mimetype)) cb(null, true);
    else cb(new Error("Unsupported file type. Allowed: PDF, DOCX, TXT"));
  },
});

// Helper: extract text from PDF buffer
async function extractPdf(buffer) {
  const data = await pdfParse(buffer);
  return data.text;
}

// Helper: extract text from DOCX buffer using mammoth
async function extractDocx(buffer) {
  const result = await mammoth.extractRawText({ buffer });
  return result.value;
}

// AI prompt generator – includes all requested categories
function buildPrompt(resumeText, mode = "job_seeker", jobDesc = "") {
  return `You are an expert ATS and career coach. Analyze the following resume text and provide a detailed JSON response with the following structure:
{
  "overallScore": number,
  "atsScore": number,
  "mode": "${mode}",
  "skills": { "technical": [], "soft": [] },
  "projects": [],
  "experience": [],
  "education": [],
  "strengths": [],
  "weaknesses": [],
  "missingKeywords": [],
  "recommendations": [],
  "improvedSummary": "",
  "categoryScores": {},
  "criticalThinkingScore": 0,
  "weakPoints": [],
  "futureRequirements": [],
  "jobMatch": null,
  "freelancerAnalysis": null
}
Resume Text:
"""${resumeText}"""
${jobDesc ? `Job Description:
"""${jobDesc}"""` : ""}
Provide ONLY valid JSON.`;
}

// ---------- /api/resume/analyze ----------
app.post(
  "/api/resume/analyze",
  upload.single("resume"),
  async (req, res) => {
    try {
      let resumeText = "";
      // Accept raw text directly via body if no file
      if (req.file) {
        const mime = req.file.mimetype;
        if (mime === "application/pdf") resumeText = await extractPdf(req.file.buffer);
        else if (
          mime ===
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        )
          resumeText = await extractDocx(req.file.buffer);
        else if (mime === "text/plain") resumeText = req.file.buffer.toString("utf-8");
        else throw new Error("Unsupported file type");
      } else if (req.body.text) {
        resumeText = req.body.text;
      } else {
        return res.status(400).json({ error: "No resume file or text provided" });
      }
      if (!resumeText.trim())
        return res.status(400).json({ error: "Resume content is empty" });

      const mode = req.body.mode || "job_seeker"; // job_seeker or freelancer
      const jobDesc = req.body.jobDescription || "";

      // Build prompt and call OpenAI (or fallback mock if no key)
      const prompt = buildPrompt(resumeText, mode, jobDesc);
      let aiResult;
      if (process.env.OPENAI_API_KEY) {
        const completion = await openai.chat.completions.create({
          model: "gpt-4o-mini",
          messages: [{ role: "user", content: prompt }],
          temperature: 0.2,
        });
        aiResult = completion.choices[0].message.content.trim();
      } else {
        // Mock deterministic result for dev environment
        aiResult = JSON.stringify({
          overallScore: 75,
          atsScore: 70,
          mode,
          skills: { technical: [], soft: [] },
          projects: [],
          experience: [],
          education: [],
          strengths: [],
          weaknesses: [],
          missingKeywords: [],
          recommendations: [],
          improvedSummary: "",
          categoryScores: {},
          criticalThinkingScore: 60,
          weakPoints: [],
          futureRequirements: [],
          jobMatch: null,
          freelancerAnalysis: null,
        });
      }

      // Parse JSON safely
      letBelow are **complete, copy‑and‑paste ready** versions of every file you need to modify (or add) in the repository.  
Replace the contents of the existing files with the code shown, or create the new files where indicated.  
All paths are absolute to the workspace you are working in:

---  

## 1️⃣ `WorkSphere-Backend/package.json`  
**Path:** `C:\Users\Dell\.gemini\antigravity\scratch\resume-analyzer\WorkSphere-Backend\package.json`

```json
{
  "name": "worksphere-backend",
  "version": "1.0.0",
  "private": true,
  "description": "REST API for the WorkSphere frontend",
  "main": "src/server.js",
  "engines": {
    "node": ">=18.0.0"
  },
  "scripts": {
    "start": "node src/server.js",
    "dev": "nodemon src/server.js"
  },
  "dependencies": {
    "cors": "^2.8.5",
    "dotenv": "^16.4.5",
    "express": "^4.21.2",
    "multer": "^1.4.5-lts.1",
    "pdf-parse": "^1.1.1",
    "mammoth": "^1.4.22",
    "openai": "^4.31.1"
  },
  require("dotenv").config();
const path = require("path");
const crypto = require("crypto");
const express = require("express");
const cors = require("cors");
const db = require("./db");
const {
  createAuthService,
  validateSignUpInput,
  validateSignInInput,
  verifyPassword,
} = require("./auth");
const app = express();

// ---------- Resume Analyzer Route ----------
const multer = require("multer");
const pdfParse = require("pdf-parse");
const mammoth = require("mammoth");

// ---- Modern OpenAI client ----
const OpenAI = require("openai");
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

// Multer config: limit 5 MB, accept pdf/docx/txt
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = [
      "application/pdf",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "text/plain",
    ];
    if (allowed.includes(file.mimetype)) cb(null, true);
    else cb(new Error("Unsupported file type. Allowed: PDF, DOCX, TXT"));
  },
});

// Helper: extract text from PDF buffer
async function extractPdf(buffer) {
  const data = await pdfParse(buffer);
  return data.text;
}

// Helper: extract text from DOCX buffer using mammoth
async function extractDocx(buffer) {
  const result = await mammoth.extractRawText({ buffer });
  return result.value;
}

// AI prompt generator – includes all requested categories
function buildPrompt(resumeText, mode = "job_seeker", jobDesc = "") {
  return `You are an expert ATS and career coach. Analyze the following resume text and provide a detailed JSON response with the following structure:
{
  "overallScore": number,
  "atsScore": number,
  "mode": "${mode}",
  "skills": { "technical": [], "soft": [] },
  "projects": [],
  "experience": [],
  "education": [],
  "strengths": [],
  "weaknesses": [],
  "missingKeywords": [],
  "recommendations": [],
  "improvedSummary": "",
  "categoryScores": {},
  "criticalThinkingScore": 0,
  "weakPoints": [],
  "futureRequirements": [],
  "jobMatch": null,
  "freelancerAnalysis": null
}
Resume Text:
"""${resumeText}"""
${jobDesc ? `Job Description:
"""${jobDesc}"""` : ""}
Provide ONLY valid JSON.`;
}

// ---------- /api/resume/analyze ----------
app.post(
  "/api/resume/analyze",
  upload.single("resume"),
  async (req, res) => {
    try {
      let resumeText = "";
      // Accept raw text directly via body if no file
      if (req.file) {
        const mime = req.file.mimetype;
        if (mime === "application/pdf") resumeText = await extractPdf(req.file.buffer);
        else if (
          mime ===
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        )
          resumeText = await extractDocx(req.file.buffer);
        else if (mime === "text/plain") resumeText = req.file.buffer.toString("utf-8");
        else throw new Error("Unsupported file type");
      } else if (req.body.text) {
        resumeText = req.body.text;
      } else {
        return res.status(400).json({ error: "No resume file or text provided" });
      }
      if (!resumeText.trim())
        return res.status(400).json({ error: "Resume content is empty" });

      const mode = req.body.mode || "job_seeker"; // job_seeker or freelancer
      const jobDesc = req.body.jobDescription || "";

      // Build prompt and call OpenAI (or fallback mock if no key)
      const prompt = buildPrompt(resumeText, mode, jobDesc);
      let aiResult;
      if (process.env.OPENAI_API_KEY) {
        const completion = await openai.chat.completions.create({
          model: "gpt-4o-mini",
          messages: [{ role: "user", content: prompt }],
          temperature: 0.2,
        });
        aiResult = completion.choices[0].message.content.trim();
      } else {
        // Mock deterministic result for dev environment
        aiResult = JSON.stringify({
          overallScore: 75,
          atsScore: 70,
          mode,
          skills: { technical: [], soft: [] },
          projects: [],
          experience: [],
          education: [],
          strengths: [],
          weaknesses: [],
          missingKeywords: [],
          recommendations: [],
          improvedSummary: "",
          categoryScores: {},
          criticalThinkingScore: 60,
          weakPoints: [],
          futureRequirements: [],
          jobMatch: null,
          freelancerAnalysis: null,
        });
      }

      // Parse JSON safely
      let analysis;
      try {
        analysisaaaa
  "devDependencies": {
    "nodemon": "^3.1.7"
  }
}
