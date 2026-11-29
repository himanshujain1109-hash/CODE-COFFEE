import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  analyzeResume,
  detectSections,
  detectSkillsByCategory,
  analyzeOutcomesAndBullets,
  matchJobDescription
} = require("./resumeAnalyzer.js");

const SAMPLE_RESUME = `
Priya Nair
priya.nair@example.com | +91 9876543210 | github.com/priyanair | linkedin.com/in/priyanair

Summary
Full-stack engineer and freelance UI/UX designer building React and Node.js products for clients.

Skills
Programming: js, ts, Python, SQL
Web: React, Node.js, REST API, CSS
Design: Figma, UI/UX

Experience
Frontend Developer | PixelCraft (2024 - 2026)
- Built React dashboard reducing page load latency by 38% across 12,000+ monthly users.
- Responsible for client onboarding screens in Figma.
- Automated invoice reminders using Node.js and PostgreSQL, recovering ₹1,50,000 in delayed payments.

Projects
- PayNudge Clone: Fullstack web app with UPI QR checkout.

Education
B.Tech Computer Science, VIT Bhopal (2021 - 2025)
`;

test("analyzeResume throws on empty input and parses real candidate name + breakdown deterministically", () => {
  assert.throws(() => analyzeResume({ text: "   " }), /empty/i);

  const res = analyzeResume({ text: SAMPLE_RESUME, fileName: "priya.pdf" });
  assert.equal(res.candidateName, "Priya Nair");
  assert.ok(res.score >= 70 && res.score <= 100);
  assert.equal(res.breakdown.sections.max, 25);
  assert.equal(res.breakdown.skills.max, 20);
  assert.equal(res.breakdown.impact.max, 25);
  assert.equal(res.breakdown.atsFormatting.max, 20);
  assert.equal(res.breakdown.lengthClarity.max, 10);
  assert.ok(res.freelanceTip && res.freelanceTip.isFreelancer);
});

test("detectSkillsByCategory resolves aliases like js -> JavaScript and ts -> TypeScript", () => {
  const { skillsDetected, skillsByCategory } = detectSkillsByCategory("Proficient in js, ts, py, figma");
  assert.ok(skillsDetected.includes("JavaScript"));
  assert.ok(skillsDetected.includes("TypeScript"));
  assert.ok(skillsDetected.includes("Python"));
  assert.ok(skillsByCategory.Design.includes("Figma"));
});

test("analyzeOutcomesAndBullets counts measurable outcomes and flags weak bullets", () => {
  const res = analyzeOutcomesAndBullets(SAMPLE_RESUME);
  assert.ok(res.measurableOutcomesCount >= 2);
  assert.ok(res.weakBullets.some(b => /Responsible for/i.test(b.original)));
});

test("detectSections and matchJobDescription detect sections and compute honest JD keyword matches", () => {
  const secs = detectSections(SAMPLE_RESUME);
  assert.equal(secs.contact, true);
  assert.equal(secs.skills, true);
  assert.equal(secs.certifications, false);

  const jd = matchJobDescription(SAMPLE_RESUME, "Looking for React, Node.js, TypeScript, Docker, and Kubernetes engineer.");
  assert.ok(jd.matchPercent > 0 && jd.matchPercent < 100);
  assert.ok(jd.matchedKeywords.includes("React"));
  assert.ok(jd.missingKeywords.includes("Docker"));
  assert.ok(jd.honestSuggestions.some(s => /never list unverified/i.test(s)));
});
