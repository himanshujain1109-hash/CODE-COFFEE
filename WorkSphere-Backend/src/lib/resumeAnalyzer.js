const SKILL_CATALOG = {
  Programming: [
    ["Python", ["python", "py"]],
    ["JavaScript", ["javascript", "js", "ecmascript"]],
    ["TypeScript", ["typescript", "ts"]],
    ["Java", ["java"]],
    ["C++", ["c++", "cpp"]],
    ["SQL", ["sql", "mysql", "tsql", "pl/sql"]],
    ["Go", ["golang"]]
  ],
  Web: [
    ["React", ["react", "react.js", "reactjs"]],
    ["Next.js", ["next.js", "nextjs"]],
    ["Node.js", ["node.js", "nodejs", "node"]],
    ["Express", ["express", "express.js"]],
    ["HTML", ["html", "html5"]],
    ["CSS", ["css", "css3", "tailwind", "tailwindcss"]],
    ["REST API", ["rest api", "restful", "apis"]]
  ],
  Data: [
    ["PostgreSQL", ["postgresql", "postgres"]],
    ["Power BI", ["power bi", "powerbi"]],
    ["Tableau", ["tableau"]],
    ["Excel", ["excel", "ms excel", "spreadsheets"]],
    ["Pandas", ["pandas"]],
    ["NumPy", ["numpy"]],
    ["Data Analysis", ["data analysis", "data analytics"]]
  ],
  Design: [
    ["Figma", ["figma"]],
    ["UI/UX", ["ui/ux", "ui ux", "ux design", "ui design"]],
    ["Brand Identity", ["brand identity", "branding", "logo design"]],
    ["Adobe Photoshop", ["photoshop", "adobe photoshop"]],
    ["Adobe Illustrator", ["illustrator", "adobe illustrator"]],
    ["Packaging", ["packaging", "packaging design"]]
  ],
  Cloud: [
    ["AWS", ["aws", "amazon web services"]],
    ["Docker", ["docker"]],
    ["Kubernetes", ["kubernetes", "k8s"]],
    ["Vercel", ["vercel"]],
    ["Supabase", ["supabase"]],
    ["Firebase", ["firebase"]]
  ],
  Tools: [
    ["Git", ["git", "github", "gitlab"]],
    ["Jira", ["jira"]],
    ["Notion", ["notion"]],
    ["Postman", ["postman"]],
    ["VS Code", ["vs code", "vscode"]]
  ],
  "Soft Skills": [
    ["Communication", ["communication", "client communication", "presentation"]],
    ["Leadership", ["leadership", "led a team", "mentored"]],
    ["Problem Solving", ["problem solving", "analytical"]],
    ["Project Management", ["project management", "agile", "scrum"]]
  ]
};

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "your", "will", "have", "are", "you", "our",
  "work", "working", "experience", "years", "year", "role", "team", "using", "skills", "ability",
  "strong", "good", "must", "plus", "preferred", "required", "responsibilities", "requirements",
  "build", "building", "into", "across", "about", "their", "they", "who", "what", "when", "where"
]);

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function hasAlias(lowerText, alias) {
  const escaped = escapeRegExp(alias.toLowerCase());
  const prefix = /^[a-z0-9]/.test(alias) ? "\\b" : "(?:^|[\\s,/(\\[])";
  const suffix = /[a-z0-9]$/.test(alias) ? "\\b" : "(?=$|[\\s,.)\\]])";
  return new RegExp(`${prefix}${escaped}${suffix}`, "i").test(lowerText);
}

function extractCandidateName(text) {
  const lines = String(text || "")
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean)
    .slice(0, 6);

  for (const line of lines) {
    if (line.length < 2 || line.length > 50) continue;
    if (/^(resume|curriculum vitae|cv|bio|profile)$/i.test(line)) continue;
    if (/@|http|www\.|\d{5,}|linkedin|github/i.test(line)) continue;
    const words = line.split(/\s+/).filter(Boolean);
    if (words.length >= 1 && words.length <= 4 && /^[A-Za-z.\s'-]+$/.test(line)) {
      return line;
    }
  }
  return "Candidate";
}

function detectSections(text) {
  const source = String(text || "");
  const hasEmail = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(source);
  const hasPhone = /(?:\+?\d[\d\s\-()]{8,}\d)/.test(source);
  return {
    contact: hasEmail || hasPhone,
    summary: /\b(summary|objective|about me|profile)\b/i.test(source),
    skills: /\b(skills|technical skills|core competencies|tech stack|tools)\b/i.test(source),
    experience: /\b(experience|work history|employment|internship|internships)\b/i.test(source),
    projects: /\b(projects|portfolio|case studies|key projects)\b/i.test(source),
    education: /\b(education|b\.tech|b\.des|b\.sc|m\.tech|university|college|degree|bachelor|master)\b/i.test(source),
    certifications: /\b(certifications|certificates|licenses|courses)\b/i.test(source)
  };
}

function detectSkillsByCategory(text) {
  const lower = String(text || "").toLowerCase();
  const skillsByCategory = {};
  const skillsDetected = [];

  for (const [category, entries] of Object.entries(SKILL_CATALOG)) {
    const found = [];
    for (const [canonical, aliases] of entries) {
      if (aliases.some(alias => hasAlias(lower, alias))) {
        found.push(canonical);
        skillsDetected.push(canonical);
      }
    }
    if (found.length) skillsByCategory[category] = found;
  }

  return { skillsByCategory, skillsDetected };
}

function extractBullets(text) {
  return String(text || "")
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(l => /^[-*•‣▪]|\d+\.\s/.test(l) || (l.length > 24 && /^(built|designed|developed|created|led|managed|improved|reduced|increased|responsible|worked|helped|assisted|implemented|launched)/i.test(l)))
    .map(l => l.replace(/^[-*•‣▪]\s*|\d+\.\s*/, "").trim())
    .filter(Boolean);
}

function analyzeOutcomesAndBullets(text) {
  const bullets = extractBullets(text);
  const metricRe = /(?:\d+%|\d+x\b|[₹$]\s?\d+|\b\d+[kKmMbB]?\+?\s*(?:users|clients|customers|projects|orders|invoices|ms|sec|hours|days|lakhs?|crores?|leads|visits|downloads)\b|\b\d{2,}\b)/i;
  const weakPrefixRe = /^(responsible for|worked on|helped with|assisted in|tasked with|handled)\b/i;

  const strongBullets = [];
  const weakBullets = [];

  for (const b of bullets) {
    const hasMetric = metricRe.test(b);
    if (hasMetric) strongBullets.push(b);
    if (weakPrefixRe.test(b) || (!hasMetric && b.length > 15)) {
      weakBullets.push({
        original: b,
        reason: weakPrefixRe.test(b)
          ? 'Starts with passive phrasing ("responsible for" / "worked on")'
          : "Missing measurable outcome or number",
        suggestion: weakPrefixRe.test(b)
          ? b.replace(weakPrefixRe, "Delivered").replace(/\.$/, "") + ", achieving [add metric, e.g. 25% faster turnaround]."
          : b.replace(/\.$/, "") + ", resulting in [add metric, e.g. 30% improvement / ₹X impact]."
      });
    }
  }

  return {
    totalBullets: bullets.length,
    measurableOutcomesCount: strongBullets.length,
    weakBullets: weakBullets.slice(0, 6),
    strongBullets: strongBullets.slice(0, 6)
  };
}

function runAtsChecks(text) {
  const source = String(text || "");
  const words = source.trim() ? source.trim().split(/\s+/).length : 0;
  const emailPresent = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(source);
  const phonePresent = /(?:\+?\d[\d\s\-()]{8,}\d)/.test(source);
  const linksPresent = /(?:linkedin\.com|github\.com|behance\.net|dribbble\.com|portfolio|https?:\/\/)/i.test(source);
  const bulletLines = extractBullets(source).length;
  const dateMatches = source.match(/\b(?:19|20)\d{2}\b|\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{4}\b/gi) || [];
  const oddChars = /[\uFFFD\u25A1□◆❖]|(?:\|[^|\n]+\|[^|\n]+\|)/.test(source);

  return {
    emailPresent,
    phonePresent,
    linksPresent,
    wordCount: words,
    lengthOk: words >= 180 && words <= 1000,
    datesConsistent: dateMatches.length >= 2 || !/\bexperience\b/i.test(source),
    bulletUsageOk: bulletLines >= 3,
    cleanFormatting: !oddChars
  };
}

function matchJobDescription(resumeText, jobDescription = "") {
  const cleanJd = String(jobDescription || "").trim();
  if (!cleanJd) return null;

  const jdSkills = detectSkillsByCategory(cleanJd).skillsDetected;
  const resumeSkillsSet = new Set(detectSkillsByCategory(resumeText).skillsDetected.map(s => s.toLowerCase()));
  const resumeLower = String(resumeText || "").toLowerCase();

  const jdWords = cleanJd
    .toLowerCase()
    .replace(/[^a-z0-9+#.\s-]/g, " ")
    .split(/\s+/)
    .filter(w => w.length >= 4 && !STOP_WORDS.has(w));
  const topTerms = [...new Set([...jdSkills, ...jdWords])].slice(0, 20);

  const matchedKeywords = [];
  const missingKeywords = [];
  for (const term of topTerms) {
    const keyLower = term.toLowerCase();
    if (resumeSkillsSet.has(keyLower) || hasAlias(resumeLower, keyLower)) {
      matchedKeywords.push(term);
    } else {
      missingKeywords.push(term);
    }
  }

  const total = matchedKeywords.length + missingKeywords.length;
  const matchPercent = total > 0 ? Math.round((matchedKeywords.length / total) * 100) : 0;
  const honestSuggestions = missingKeywords.slice(0, 5).map(kw =>
    `If you have real hands-on experience with ${kw}, include it in your Skills list or describe a project where you used it (never list unverified skills).`
  );

  return {
    matchPercent,
    matchedKeywords: matchedKeywords.slice(0, 12),
    missingKeywords: missingKeywords.slice(0, 10),
    honestSuggestions
  };
}

function suggestFreelanceTip(text) {
  const lower = String(text || "").toLowerCase();
  const isFreelancer = /\b(freelance|freelancer|client|clients|branding|logo|wedding|photography|design studio|upwork|fiverr|contract|retainer|ui\/ux|figma)\b/i.test(lower);
  if (!isFreelancer) return null;
  return {
    isFreelancer: true,
    tip: "Your resume highlights freelance/client work. Use PayNudge to track milestone invoices, UPI QR links, and automatic overdue follow-ups.",
    ctaLabel: "Create a PayNudge invoice"
  };
}

function analyzeResume({ text = "", fileName = "resume.txt", jobDescription = "" } = {}) {
  const rawText = String(text || "").trim();
  if (!rawText) {
    throw new Error("Resume text is empty.");
  }

  const candidateName = extractCandidateName(rawText);
  const sections = detectSections(rawText);
  const { skillsByCategory, skillsDetected } = detectSkillsByCategory(rawText);
  const outcomes = analyzeOutcomesAndBullets(rawText);
  const ats = runAtsChecks(rawText);

  const coreSections = ["contact", "summary", "skills", "experience", "projects", "education"];
  const presentCoreCount = coreSections.filter(k => sections[k]).length + (sections.certifications ? 0.5 : 0);
  const sectionsScore = Math.min(25, Math.round((presentCoreCount / 6) * 25));
  const skillsScore = Math.min(20, Math.round((Math.min(skillsDetected.length, 10) / 10) * 20));
  const impactScore = Math.min(
    25,
    Math.round((Math.min(outcomes.measurableOutcomesCount, 5) / 5) * 20 + (outcomes.totalBullets >= 3 ? 5 : 0))
  );
  const atsChecksPassed = [ats.emailPresent, ats.phonePresent, ats.linksPresent, ats.datesConsistent, ats.bulletUsageOk, ats.cleanFormatting].filter(Boolean).length;
  const atsScore = Math.min(20, Math.round((atsChecksPassed / 6) * 20));
  const lengthScore = ats.lengthOk ? 10 : ats.wordCount >= 100 ? 6 : 3;

  const score = Math.max(0, Math.min(100, sectionsScore + skillsScore + impactScore + atsScore + lengthScore));
  const label = score >= 80 ? "Strong" : score >= 55 ? "Good" : "Needs work";

  const missingSections = Object.entries(sections)
    .filter(([, present]) => !present)
    .map(([name]) => name.charAt(0).toUpperCase() + name.slice(1));

  const strengths = [];
  if (ats.emailPresent && ats.phonePresent) strengths.push("Contact details (email & phone) are clearly present for ATS parsing.");
  if (skillsDetected.length >= 5) strengths.push(`Strong skill breadth: ${skillsDetected.length} verified skills across ${Object.keys(skillsByCategory).length} categories.`);
  if (outcomes.measurableOutcomesCount >= 2) strengths.push(`${outcomes.measurableOutcomesCount} achievement bullets include quantifiable metrics.`);
  if (ats.linksPresent) strengths.push("Includes portfolio/GitHub/LinkedIn proof links.");
  if (sections.projects) strengths.push("Dedicated Projects section highlights hands-on execution.");
  if (!strengths.length) strengths.push("Readable text structure extracted cleanly for ATS evaluation.");

  const improvements = [];
  if (!sections.summary) {
    improvements.push({
      title: "Add a crisp 2-line Professional Summary",
      example: `Example: "${skillsDetected.slice(0, 3).join(", ") || "Full-stack"} specialist with hands-on experience delivering production projects and measurable client outcomes."`
    });
  }
  if (outcomes.measurableOutcomesCount < 3) {
    improvements.push({
      title: "Quantify impact in experience/project bullets",
      example: 'Rewrite "Worked on checkout flow" -> "Redesigned checkout flow, reducing drop-off by 18% across 4,000+ monthly orders."'
    });
  }
  if (outcomes.weakBullets.length) {
    improvements.push({
      title: 'Replace passive "Responsible for / Worked on" bullets',
      example: outcomes.weakBullets[0].suggestion
    });
  }
  if (!ats.linksPresent) {
    improvements.push({
      title: "Add clickable GitHub, LinkedIn, or Portfolio links",
      example: "Header: github.com/username | linkedin.com/in/username | portfolio.site"
    });
  }
  if (!ats.lengthOk) {
    improvements.push({
      title: ats.wordCount < 180 ? "Expand project and experience details (aim for 250–650 words)" : "Trim verbose paragraphs into 1–2 line bullet points",
      example: "Keep each role to 3–4 action-led bullets starting with Built, Designed, Reduced, or Launched."
    });
  }
  if (!ats.cleanFormatting) {
    improvements.push({
      title: "Remove table pipes or special symbols for ATS compatibility",
      example: "Use single-column sections and standard hyphen (-) bullets instead of multi-column tables."
    });
  }

  const jdMatch = matchJobDescription(rawText, jobDescription);
  const freelanceTip = suggestFreelanceTip(rawText);
  const projectMatches = rawText.match(/\b(project|built|developed|designed|created)\b/gi) || [];
  const projectsCount = sections.projects ? Math.max(1, Math.min(8, Math.ceil(projectMatches.length / 2))) : Math.min(3, Math.floor(projectMatches.length / 2));

  return {
    provider: "Deterministic ATS Engine",
    fileName,
    candidateName,
    score,
    label,
    breakdown: {
      sections: { score: sectionsScore, max: 25 },
      skills: { score: skillsScore, max: 20 },
      impact: { score: impactScore, max: 25 },
      atsFormatting: { score: atsScore, max: 20 },
      lengthClarity: { score: lengthScore, max: 10 }
    },
    sections,
    missingSections,
    skillsByCategory,
    skillsDetected,
    projectsCount,
    metricsCount: outcomes.measurableOutcomesCount,
    weakBullets: outcomes.weakBullets,
    atsChecks: ats,
    strengths: strengths.slice(0, 5),
    improvements: improvements.slice(0, 5),
    improvement: improvements[0]?.title || "Keep quantifying measurable project outcomes",
    summary: `${candidateName} scored ${score}/100 (${label}). Detected ${skillsDetected.length} skills and ${outcomes.measurableOutcomesCount} quantified bullets.`,
    jdMatch,
    freelanceTip
  };
}

async function enhanceBulletsWithGemini(bullets = []) {
  const cleanBullets = (Array.isArray(bullets) ? bullets : [])
    .map(b => (typeof b === "string" ? b : b?.original || ""))
    .map(s => s.trim())
    .filter(Boolean)
    .slice(0, 5);

  if (!cleanBullets.length) {
    return { provider: "Built-in Suggestions", enhancedBullets: [] };
  }

  const fallback = cleanBullets.map(orig => ({
    original: orig,
    rewritten: orig.replace(/^(responsible for|worked on|helped with|assisted in)\s+/i, "Delivered ") + " ([add metric] if applicable)"
  }));

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return { provider: "Built-in Suggestions", enhancedBullets: fallback };
  }

  const prompt = [
    "Rewrite these resume bullets to be strong, action-oriented, and concise.",
    "STRICT RULES:",
    "1. Do NOT invent facts, tools, companies, or fake numbers.",
    "2. Keep any existing numbers unchanged.",
    "3. Where a metric is missing, insert the exact placeholder [add metric].",
    'Return ONLY valid JSON: { "bullets": [{ "original": "...", "rewritten": "..." }] }',
    "",
    JSON.stringify(cleanBullets)
  ].join("\n");

  try {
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
    const raw = data.candidates?.[0]?.content?.parts?.[0]?.text;
    const parsed = raw ? JSON.parse(raw) : null;
    if (Array.isArray(parsed?.bullets) && parsed.bullets.length) {
      return { provider: "Gemini API", enhancedBullets: parsed.bullets };
    }
  } catch {
    // Graceful fallback
  }
  return { provider: "Built-in Suggestions", enhancedBullets: fallback };
}

module.exports = {
  analyzeResume,
  detectSections,
  detectSkillsByCategory,
  analyzeOutcomesAndBullets,
  runAtsChecks,
  matchJobDescription,
  enhanceBulletsWithGemini
};
