const jobs = [
  { id: 1, title: "Data Analyst Intern", company: "Nova Analytics", source: "Adzuna", type: "Internship", location: "Remote · India", salary: "₹12k–18k / mo", match: 96, skills: ["SQL", "Excel", "Python"], logo: "N", tone: "violet", saved: true, url: "" },
  { id: 2, title: "Junior Python Developer", company: "Stackloop", source: "Jobicy", type: "Full-time", location: "Remote · Worldwide", salary: "$800–1.2k / mo", match: 92, skills: ["Python", "Django", "REST API"], logo: "S", tone: "blue", saved: true, url: "" },
  { id: 3, title: "Business Intelligence Intern", company: "FinEdge", source: "Adzuna", type: "Internship", location: "Hybrid · Bengaluru", salary: "₹15k / mo", match: 89, skills: ["Power BI", "SQL", "Excel"], logo: "F", tone: "orange", saved: false, url: "" },
  { id: 4, title: "Frontend Developer", company: "PixelCraft Studio", source: "Arbeitnow", type: "Freelance", location: "Remote · Worldwide", salary: "$18–25 / hr", match: 86, skills: ["React", "JavaScript", "CSS"], logo: "P", tone: "pink", saved: true, url: "" },
  { id: 5, title: "Data Research Assistant", company: "BrightLabs", source: "Remotive", type: "Full-time", location: "Remote · India", salary: "₹4–6 LPA", match: 83, skills: ["Research", "Python", "Excel"], logo: "B", tone: "green", saved: false, url: "" },
  { id: 6, title: "SQL Reporting Associate", company: "Orbit Systems", source: "Adzuna", type: "Internship", location: "Pune · India", salary: "₹10k–15k / mo", match: 81, skills: ["SQL", "Power BI", "Excel"], logo: "O", tone: "violet", saved: false, url: "" }
];

const applications = [
  { id: 1, title: "Data Analyst Intern", company: "Nova Analytics", date: "24 Nov 2026", source: "Adzuna", status: "Interview", logo: "N", tone: "violet" },
  { id: 2, title: "Junior Python Developer", company: "Stackloop", date: "21 Nov 2026", source: "Jobicy", status: "In review", logo: "S", tone: "blue" },
  { id: 3, title: "Business Intelligence Intern", company: "FinEdge", date: "19 Nov 2026", source: "Adzuna", status: "Submitted", logo: "F", tone: "orange" }
];

const invoices = [];
const clients = [];
let isInvoicesLoading = false;
let bankRate = 6.5;
let hasUdyam = false;

function reliabilityBadgeHtml(client) {
  if (!client || client.reliabilityScore === undefined) return "";
  const badge = client.reliabilityBadge || "Reliable";
  const color = client.reliabilityColor || (badge === "Risky" ? "red" : badge === "Watch" ? "yellow" : "green");
  const styleMap = {
    green: "background:#e7f9ef;color:#11844c;border:1px solid #bdebd3",
    yellow: "background:#fef9c3;color:#a16207;border:1px solid #fde047",
    red: "background:#fef2f2;color:#b91c1c;border:1px solid #fecaca"
  };
  return `<span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:10px;font-weight:700;${styleMap[color] || styleMap.green}">${escapeHtml(badge)} (${client.reliabilityScore})</span>`;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;
let demoOffsetDays = 0;

function getNow() {
  return new Date(Date.now() + demoOffsetDays * MS_PER_DAY);
}

function getIsoDateFromNow(date = getNow()) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function computeClientInvoiceMetrics(inv) {
  const amount = Number(inv.amount) || 0;
  const isPaid = String(inv.status).toLowerCase() === "paid";
  let daysOverdue = 0;
  if (!isPaid && inv.dueDate) {
    const dueMs = new Date(`${String(inv.dueDate).slice(0, 10)}T00:00:00.000Z`).getTime();
    const nowMs = new Date(`${getIsoDateFromNow(getNow())}T00:00:00.000Z`).getTime();
    if (!Number.isNaN(dueMs) && nowMs > dueMs) {
      daysOverdue = Math.floor((nowMs - dueMs) / MS_PER_DAY);
    }
  }
  const status = isPaid ? "Paid" : daysOverdue > 0 ? "Overdue" : "Pending";
  const isMsmed = inv.interestMode === "msmed";
  const ratePerMonth = isMsmed
    ? (3 * (Number(bankRate) || 6.5)) / 12
    : Number.isFinite(Number(inv.lateFeePercentPerMonth))
    ? Number(inv.lateFeePercentPerMonth)
    : 2.0;
  let lateFee = 0;
  if (!isPaid && daysOverdue > 0) {
    if (isMsmed) {
      if (daysOverdue > 45) {
        const monthlyRate = (3 * (Number(bankRate) || 6.5)) / 100 / 12;
        lateFee = Math.round(amount * (Math.pow(1 + monthlyRate, daysOverdue / 30) - 1));
      }
    } else {
      lateFee = Math.round(amount * ((ratePerMonth / 100) / 30) * daysOverdue);
    }
  }
  return { status, daysOverdue, ratePerMonth, lateFee };
}

function animateRupeeCounter(el, targetValue) {
  if (!el) return;
  const target = Math.max(0, Math.round(Number(targetValue) || 0));
  const prev = Number(el.dataset.numVal);
  if (Number.isNaN(prev) || typeof requestAnimationFrame !== "function") {
    el.dataset.numVal = String(target);
    el.textContent = `₹${target.toLocaleString("en-IN")}`;
    return;
  }
  if (prev === target) {
    el.textContent = `₹${target.toLocaleString("en-IN")}`;
    return;
  }
  const getPerf = () => (typeof performance !== "undefined" && performance.now ? performance.now() : Date.now());
  const start = getPerf();
  const duration = 420;
  el.dataset.numVal = String(target);
  const step = () => {
    const elapsed = Math.min(1, (getPerf() - start) / duration);
    const eased = 1 - Math.pow(1 - elapsed, 3);
    const val = Math.round(prev + (target - prev) * eased);
    el.textContent = `₹${val.toLocaleString("en-IN")}`;
    if (elapsed < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function formatSimulatedDate(date = getNow()) {
  return date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function renderSimulatedDateBanner() {
  const dateEl = $("#simulatedDateText");
  const badgeEl = $("#demoOffsetBadge");
  const toggleEl = $("#demoModeToggle");
  if (dateEl) dateEl.textContent = formatSimulatedDate(getNow());
  if (badgeEl) {
    badgeEl.textContent = demoOffsetDays > 0 ? `(Demo +${demoOffsetDays}d active)` : "(Live clock · +0d)";
  }
  if (toggleEl) toggleEl.checked = demoOffsetDays > 0;
}

let profile = {
  name: "Riya Sharma",
  email: "riya@paynudge.in",
  education: "B.Des Communication Design",
  preferredRole: "Freelance Brand & UI/UX Designer",
  skills: ["Brand Identity", "Figma", "UI/UX", "Packaging", "Motion Graphics", "Webflow"],
  about: "Independent freelance brand & UI/UX designer in Bengaluru using PayNudge to recover overdue client invoices without awkward follow-ups.",
  upiId: "riya.designs@upi"
};

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[ch]));
}

function icon(name) {
  return `<i data-lucide="${name}"></i>`;
}

function refreshIcons() {
  if (window.lucide) lucide.createIcons();
}

function showToast(msg) {
  $("#toastText").textContent = msg;
  $("#toast").classList.add("show");
  setTimeout(() => $("#toast").classList.remove("show"), 2600);
}

function statusClass(status) {
  if (status === "Interview") return "interview";
  if (status === "In review") return "review";
  if (status === "Offer") return "paid";
  if (status === "Rejected") return "overdue";
  return "pending";
}

function formatDateDisplay(isoDate) {
  if (!isoDate) return "";
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function safeExternalUrl(url) {
  if (!url) return "";
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.href : "";
  } catch {
    return "";
  }
}

function jobCard(j) {
  const safeUrl = safeExternalUrl(j.url);
  const viewBtn = safeUrl
    ? `<a class="view-link-btn" href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" title="Open job posting">View ${icon("arrow-up-right")}</a>`
    : "";
  return `<article class="job-card"><div class="company-logo logo-${escapeHtml(j.tone)}">${escapeHtml(j.logo)}</div><div class="job-main"><div class="job-title-line"><strong>${escapeHtml(j.title)}</strong><span class="match">${Number(j.match)}% match</span></div><div class="company-line">${escapeHtml(j.company)} · ${escapeHtml(j.location)}</div><div class="job-tags"><span>${escapeHtml(j.type)}</span><span>${escapeHtml(j.source)}</span>${(j.skills || []).slice(0, 3).map(s => `<span>${escapeHtml(s)}</span>`).join("")}</div></div><div class="job-side"><span class="salary">${escapeHtml(j.salary)}</span><div class="job-actions"><button class="bookmark-btn ${j.saved ? "saved" : ""}" data-save="${escapeHtml(j.id)}" title="Save job">${icon("bookmark")}</button>${viewBtn}<button class="apply-btn" data-apply="${escapeHtml(j.id)}">Apply</button></div></div></article>`;
}

function renderRecommended() {
  $("#recommendedJobs").innerHTML = jobs.slice(0, 3).map(jobCard).join("");
  $("#matchedStat").textContent = String(jobs.length).padStart(2, "0");
  refreshIcons();
}

let visibleJobsLimit = 18;
const JOBS_PAGE_SIZE = 24;

function renderRegionChips() {
  const container = $("#regionChips");
  if (!container) return;
  const activeRegion = $("#regionFilter")?.value || "all";
  const counts = {};
  for (const j of jobs) {
    const r = j.region || "Worldwide";
    counts[r] = (counts[r] || 0) + 1;
  }
  const order = ["Worldwide", "Europe", "USA", "India", "UK", "Canada", "APAC", "LATAM"];
  const chips = [
    `<button class="region-chip ${activeRegion === "all" ? "active" : ""}" data-region-pick="all">All World (${jobs.length})</button>`,
    ...order
      .filter(r => counts[r])
      .map(
        r =>
          `<button class="region-chip ${activeRegion === r ? "active" : ""}" data-region-pick="${escapeHtml(r)}">${escapeHtml(r)} (${counts[r]})</button>`
      )
  ];
  container.innerHTML = chips.join("");
}

function renderAllJobs() {
  const q = ($("#jobSearch")?.value || "").toLowerCase();
  const type = $("#typeFilter")?.value || "all";
  const source = $("#sourceFilter")?.value || "all";
  const region = $("#regionFilter")?.value || "all";
  renderRegionChips();

  const list = jobs.filter(
    j =>
      (type === "all" || j.type === type) &&
      (source === "all" || j.source === source) &&
      (region === "all" || (j.region || "Worldwide") === region) &&
      `${j.title} ${j.company} ${j.location} ${j.region || ""} ${(j.skills || []).join(" ")}`.toLowerCase().includes(q)
  );
  $("#resultCount").textContent = `${list.length} opportunities across the world`;
  if (!list.length) {
    $("#allJobs").innerHTML = `<div class="empty-state">${icon("search")}<strong>No opportunities found</strong>Try changing your search, region, or filters.</div>`;
    refreshIcons();
    return;
  }
  const visibleList = list.slice(0, visibleJobsLimit);
  const remaining = list.length - visibleList.length;
  const toggleBtn =
    remaining > 0
      ? `<div class="jobs-toggle-wrap"><button class="secondary-btn" id="loadMoreJobsBtn" type="button">Show ${Math.min(JOBS_PAGE_SIZE, remaining)} more (${remaining} left) ${icon("chevron-down")}</button></div>`
      : list.length > JOBS_PAGE_SIZE
      ? `<div class="jobs-toggle-wrap"><button class="secondary-btn" id="collapseJobsBtn" type="button">Show fewer opportunities ${icon("chevron-up")}</button></div>`
      : "";
  $("#allJobs").innerHTML = visibleList.map(jobCard).join("") + toggleBtn;

  const moreBtn = $("#loadMoreJobsBtn");
  if (moreBtn) {
    moreBtn.addEventListener("click", () => {
      visibleJobsLimit += JOBS_PAGE_SIZE;
      renderAllJobs();
      scheduleScrollSync();
    });
  }
  const lessBtn = $("#collapseJobsBtn");
  if (lessBtn) {
    lessBtn.addEventListener("click", () => {
      visibleJobsLimit = 18;
      renderAllJobs();
      scheduleScrollSync();
    });
  }
  refreshIcons();
}

function renderSaved() {
  const list = jobs.filter(j => j.saved);
  $("#savedJobs").innerHTML = list.length
    ? list.map(jobCard).join("")
    : `<div class="empty-state">${icon("bookmark")}<strong>No saved opportunities yet</strong>Bookmark a job to keep it here.</div>`;
  $("#savedCount").textContent = list.length;
  refreshIcons();
}

function renderApplications() {
  $("#applicationRows").innerHTML = applications.length
    ? applications
        .map(
          a =>
            `<tr><td><strong>${escapeHtml(a.title)}</strong><br><span class="subtle">${escapeHtml(a.company)}</span></td><td>${escapeHtml(a.date)}</td><td>${escapeHtml(a.source)}</td><td><span class="status ${statusClass(a.status)}">${escapeHtml(a.status)}</span></td><td><div class="action-group"><button class="table-action" data-status="${a.id}">Update status</button><button class="table-action danger" data-del-app="${a.id}">Delete</button></div></td></tr>`
        )
        .join("")
    : `<tr><td colspan="5" style="text-align:center;padding:28px">No applications tracked yet. Apply to any opportunity to add it here.</td></tr>`;

  $("#recentActivity").innerHTML = applications.length
    ? applications
        .slice(0, 3)
        .map(
          a =>
            `<div class="activity-row"><div class="company-logo logo-${escapeHtml(a.tone)}">${escapeHtml(a.logo)}</div><div class="activity-detail"><strong>${escapeHtml(a.title)}</strong><span>${escapeHtml(a.company)} · ${escapeHtml(a.date)}</span></div><span class="status ${statusClass(a.status)}">${escapeHtml(a.status)}</span></div>`
        )
        .join("")
    : `<div class="activity-row"><div class="activity-detail"><strong>No applications yet</strong><span>Apply to a role to start tracking your progress.</span></div></div>`;

  $("#trackerTotal").textContent = applications.length;
  $("#trackerReview").textContent = applications.filter(a => a.status === "In review").length;
  $("#trackerInterview").textContent = applications.filter(a => a.status === "Interview").length;
  $("#trackerOffer").textContent = applications.filter(a => a.status === "Offer").length;
  $("#applicationStat").textContent = String(applications.length).padStart(2, "0");
  refreshIcons();
}

function renderClientFilterOptions() {
  const select = $("#invoiceClientFilter");
  if (!select) return;
  const currentVal = select.value || "all";
  const names = new Set();
  clients.forEach(c => {
    if (c.name) names.add(c.name);
  });
  invoices.forEach(i => {
    if (i.client) names.add(i.client);
  });
  select.innerHTML =
    `<option value="all">All clients</option>` +
    [...names]
      .sort((a, b) => a.localeCompare(b))
      .map(name => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`)
      .join("");
  if ([...names].includes(currentVal)) select.value = currentVal;
}

function renderInvoices() {
  const statusFilter = $("#invoiceStatusFilter")?.value || "all";
  const clientFilter = $("#invoiceClientFilter")?.value || "all";

  const computed = invoices.map(inv => ({
    ...inv,
    ...computeClientInvoiceMetrics(inv)
  }));

  const filtered = computed.filter(inv => {
    const okStatus = statusFilter === "all" || inv.status === statusFilter;
    const okClient = clientFilter === "all" || inv.client === clientFilter;
    return okStatus && okClient;
  });

  if (isInvoicesLoading) {
    $("#invoiceRows").innerHTML = `<tr><td colspan="7" style="text-align:center;padding:28px" class="subtle">Loading invoices…</td></tr>`;
  } else if (!filtered.length) {
    const msg = invoices.length
      ? "No invoices match the selected filters."
      : 'No invoices yet. Click "Create invoice" to create your first invoice.';
    $("#invoiceRows").innerHTML = `<tr><td colspan="7" style="text-align:center;padding:28px">${msg}</td></tr>`;
  } else {
    $("#invoiceRows").innerHTML = filtered
      .map(inv => {
        const cls =
          inv.status === "Overdue"
            ? "overdue"
            : inv.status === "Paid"
            ? "paid"
            : inv.status === "Awaiting Confirmation"
            ? "review"
            : "pending";
        const invCode = inv.invoiceNumber || `#WS-${inv.id}`;
        const lateFeeHtml =
          inv.lateFee > 0
            ? `<strong style="color:#d97706">+₹${inv.lateFee.toLocaleString("en-IN")}</strong><div class="subtle">${inv.daysOverdue}d · ${inv.ratePerMonth.toFixed(1)}%/mo</div>`
            : `<span class="subtle">₹0</span>`;
        const descHtml = inv.description ? `<div class="subtle">${escapeHtml(inv.description)}</div>` : "";
        const payLinkBtn = inv.publicToken
          ? `<a class="table-action" href="/pay/${encodeURIComponent(inv.publicToken)}" target="_blank" rel="noopener">Pay link</a>`
          : "";
        const nudgesBtn = `<button class="table-action" data-nudges="${inv.id}">Nudges</button>`;
        const detailsBtn = `<button class="table-action" data-details-inv="${inv.id}">Details</button>`;
        const actionHtml =
          inv.status === "Paid"
            ? `<div class="action-group"><span class="subtle">Completed</span>${detailsBtn}${nudgesBtn}${payLinkBtn}<button class="table-action danger" data-del-inv="${inv.id}">Delete</button></div>`
            : inv.status === "Awaiting Confirmation"
            ? `<div class="action-group">${detailsBtn}${nudgesBtn}${payLinkBtn}<button class="table-action success" data-paid-inv="${inv.id}">Confirm paid</button><button class="table-action danger" data-del-inv="${inv.id}">Delete</button></div>`
            : `<div class="action-group">${detailsBtn}${nudgesBtn}${payLinkBtn}<button class="table-action nudge-btn" data-nudge="${inv.id}">Draft nudge</button><button class="table-action success" data-paid-inv="${inv.id}">Mark paid</button><button class="table-action danger" data-del-inv="${inv.id}">Delete</button></div>`;
        return `<tr><td><strong>${escapeHtml(invCode)}</strong></td><td><strong>${escapeHtml(inv.client)}</strong>${descHtml}</td><td>₹${Number(inv.amount).toLocaleString("en-IN")}</td><td>${lateFeeHtml}</td><td>${escapeHtml(formatDateDisplay(inv.dueDate))}</td><td><span class="status ${cls}">${escapeHtml(inv.status)}</span></td><td>${actionHtml}</td></tr>`;
      })
      .join("");
  }

  const metaEl = $("#invoiceCountMeta");
  if (metaEl) {
    metaEl.textContent = `${filtered.length} of ${computed.length} invoices · computed with getNow()`;
  }

  const recoverableList = computed.filter(i => i.status !== "Paid");
  const paidList = computed.filter(i => i.status === "Paid");
  const overdueList = computed.filter(i => i.status === "Overdue");
  const pendingOnlyList = recoverableList.filter(i => i.status !== "Overdue");

  const lateFeeSum = overdueList.reduce((acc, i) => acc + Number(i.lateFee || 0), 0);
  const recoverableSum = recoverableList.reduce((acc, i) => acc + Number(i.amount), 0) + lateFeeSum;
  const paidSum = paidList.reduce((acc, i) => acc + Number(i.amount), 0);
  const overdueSum = overdueList.reduce((acc, i) => acc + Number(i.amount), 0);
  const pendingOnlySum = pendingOnlyList.reduce((acc, i) => acc + Number(i.amount), 0);

  animateRupeeCounter($("#payRecoverableAmount"), recoverableSum);
  $("#payRecoverableFoot").textContent = `Across ${recoverableList.length} unpaid ${recoverableList.length === 1 ? "invoice" : "invoices"}${lateFeeSum > 0 ? ` (incl. ₹${lateFeeSum.toLocaleString("en-IN")} late fee)` : ""}`;
  animateRupeeCounter($("#payPaidAmount"), paidSum);
  $("#payPaidFoot").textContent = `${paidList.length} ${paidList.length === 1 ? "invoice" : "invoices"} paid`;
  animateRupeeCounter($("#payOverdueAmount"), overdueSum);
  $("#payOverdueFoot").innerHTML = `<span class="warning-text">${overdueList.length} ${overdueList.length === 1 ? "invoice" : "invoices"}</span>${lateFeeSum > 0 ? ` · +₹${lateFeeSum.toLocaleString("en-IN")} late fee` : " need follow-up"}`;

  animateRupeeCounter($("#overviewPendingAmount"), recoverableSum);
  $("#overviewPendingFoot").innerHTML = `Pending: ₹${pendingOnlySum.toLocaleString("en-IN")} · Overdue: <span class="warning-text">₹${overdueSum.toLocaleString("en-IN")}</span>`;
}

function renderProfile() {
  const fullName = profile.name || "Alex Kumar";
  const firstName = fullName.split(/\s+/)[0] || fullName;
  const initials =
    fullName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map(p => p[0].toUpperCase())
      .join("") || "WS";

  $("#welcomeName").textContent = firstName;
  $("#sidebarUserName").textContent = fullName;
  $("#sidebarAvatar").textContent = initials;
  $("#topAvatar").textContent = initials;
  const popoverAvatar = $("#popoverAvatar");
  const popoverUserName = $("#popoverUserName");
  const popoverUserEmail = $("#popoverUserEmail");
  if (popoverAvatar) popoverAvatar.textContent = initials;
  if (popoverUserName) popoverUserName.textContent = fullName;
  if (popoverUserEmail) popoverUserEmail.textContent = profile.email || "alex@example.com";
  $("#profileAvatar").textContent = initials;
  $("#profileHeadingName").textContent = fullName;
  $("#profileHeadingMeta").textContent = `${profile.education || ""} · ${profile.preferredRole || ""}`;

  $("#profileName").value = fullName;
  $("#profileEmail").value = profile.email || "";
  $("#profileEducation").value = profile.education || "";
  $("#profileRole").value = profile.preferredRole || "";
  $("#profileSkills").value = (profile.skills || []).join(", ");
  $("#profileAbout").value = profile.about || "";

  $("#overviewSkillTags").innerHTML = (profile.skills || [])
    .map(s => `<span>${escapeHtml(s)}</span>`)
    .join("");

  const checks = [
    Boolean(profile.name && profile.name.trim()),
    Boolean(profile.email && profile.email.includes("@")),
    Boolean(profile.education && profile.education.trim()),
    Boolean(profile.preferredRole && profile.preferredRole.trim()),
    Array.isArray(profile.skills) && profile.skills.length >= 3,
    Boolean(profile.about && profile.about.trim().length >= 20)
  ];
  const strength = Math.round((checks.filter(Boolean).length / checks.length) * 100);
  if ($("#profileStrengthNum")) $("#profileStrengthNum").textContent = strength;
  if ($("#profileStrengthBar")) $("#profileStrengthBar").style.width = `${strength}%`;
  if ($("#profileStrengthFoot")) {
    $("#profileStrengthFoot").textContent = strength === 100 ? "Profile complete!" : "Update My profile to boost matches";
  }
  if ($("#profileScoreRingText")) $("#profileScoreRingText").textContent = `${strength}%`;
  if ($("#profileScoreRing")) {
    $("#profileScoreRing").style.background = `conic-gradient(#7668e9 0 ${strength}%, #eeedf7 ${strength}%)`;
  }
}

let lastResumeAnalysis = null;
let geminiAvailable = false;

function renderResumeAnalysis(result) {
  lastResumeAnalysis = result;
  if ($("#analysisEmptyState")) $("#analysisEmptyState").hidden = true;
  if ($("#analysisResultsBody")) $("#analysisResultsBody").hidden = false;
  if ($("#reanalyzeResumeBtn")) $("#reanalyzeResumeBtn").hidden = false;
  if ($("#enhanceResumeBtn")) $("#enhanceResumeBtn").hidden = !geminiAvailable || !(result.weakBullets && result.weakBullets.length);

  $("#analysisName").textContent = `${result.candidateName || "Candidate"} · ${result.fileName || "Resume"}`;
  $("#analysisProvider").innerHTML = `${icon("sparkles")} ${escapeHtml(result.provider || "Deterministic ATS Engine")}`;
  $("#analysisScore").textContent = result.score;
  $("#analysisLabel").textContent = result.label || (result.score >= 80 ? "Strong" : result.score >= 55 ? "Good" : "Needs work");
  const skills = result.skillsDetected || [];
  $("#analysisSkillsCount").textContent = `${skills.length} skills`;
  $("#analysisProjectsCount").textContent = `${result.projectsCount ?? 0} projects`;
  $("#analysisSummary").textContent = result.summary || "";

  if ($("#analysisScoreRing")) {
    const pct = Math.max(0, Math.min(100, Number(result.score) || 0));
    $("#analysisScoreRing").style.background = `conic-gradient(#6c5ce7 0 ${pct}%, #eeedf7 ${pct}%)`;
  }

  if ($("#analysisBreakdown") && result.breakdown) {
    const rows = [
      ["Sections", result.breakdown.sections],
      ["Skills", result.breakdown.skills],
      ["Impact", result.breakdown.impact],
      ["ATS Format", result.breakdown.atsFormatting],
      ["Length/Clarity", result.breakdown.lengthClarity]
    ];
    $("#analysisBreakdown").innerHTML = rows
      .map(([lbl, item]) => {
        const s = item?.score ?? 0;
        const m = item?.max ?? 20;
        const w = Math.round((s / m) * 100);
        return `<div class="breakdown-row"><span>${lbl}</span><div class="breakdown-track"><div class="breakdown-fill" style="width:${w}%"></div></div><strong>${s}/${m}</strong></div>`;
      })
      .join("");
  }

  if ($("#analysisSkillChips")) {
    const cats = result.skillsByCategory || {};
    const catKeys = Object.keys(cats);
    $("#analysisSkillChips").innerHTML = catKeys.length
      ? catKeys
          .map(
            cat => `<div style="margin-bottom:6px"><strong style="font-size:10px;text-transform:uppercase;color:var(--muted)">${escapeHtml(cat)}:</strong> <div class="skill-tags" style="display:inline-flex;flex-wrap:wrap;gap:4px">${cats[cat].map(s => `<span>${escapeHtml(s)}</span>`).join("")}</div></div>`
          )
          .join("")
      : `<div class="subtle">No cataloged skills matched yet.</div>`;
  }

  if ($("#analysisImprovements")) {
    const imps = Array.isArray(result.improvements) ? result.improvements : [];
    $("#analysisImprovements").innerHTML = imps.length
      ? imps
          .map(
            (imp, idx) => `<div style="border:1px solid var(--line);border-radius:8px;padding:8px;background:#fff;margin-bottom:6px">
              <strong>${idx + 1}. ${escapeHtml(imp.title || imp)}</strong>
              ${imp.example ? `<div class="subtle" style="margin-top:4px">${escapeHtml(imp.example)}</div><button type="button" class="table-action" data-copy-text="${escapeHtml(imp.example)}" style="margin-top:4px">Copy rewrite</button>` : ""}
            </div>`
          )
          .join("")
      : `<div class="subtle">Great job — no major structural issues found.</div>`;
  }

  if ($("#analysisWeakBullets")) {
    const weak = Array.isArray(result.weakBullets) ? result.weakBullets : [];
    $("#analysisWeakBullets").innerHTML = weak.length
      ? `<strong style="font-size:11px">Bullets to strengthen (${weak.length}):</strong>` +
        weak
          .slice(0, 4)
          .map(
            b => `<div style="padding:6px 8px;border-left:3px solid #f59e0b;background:#fffbeb;border-radius:6px;margin-top:5px">
              <div class="subtle">Original: "${escapeHtml(b.original)}"</div>
              <div style="margin-top:2px">Suggested: <strong>${escapeHtml(b.suggestion)}</strong></div>
              <button type="button" class="table-action" data-copy-text="${escapeHtml(b.suggestion)}" style="margin-top:4px">Copy bullet</button>
            </div>`
          )
          .join("")
      : "";
  }

  if ($("#analysisStrengths")) {
    const str = Array.isArray(result.strengths) ? result.strengths : [];
    const miss = Array.isArray(result.missingSections) ? result.missingSections : [];
    $("#analysisStrengths").innerHTML =
      `<strong style="font-size:11px">Strengths:</strong><ul style="margin:4px 0 8px 16px;padding:0">${str.map(s => `<li>${escapeHtml(s)}</li>`).join("")}</ul>` +
      (miss.length ? `<div class="subtle">Missing sections: <strong>${escapeHtml(miss.join(", "))}</strong></div>` : "");
  }

  if ($("#analysisAtsChecks") && result.atsChecks) {
    const c = result.atsChecks;
    const tag = (ok, label) => `<span style="display:inline-block;margin:2px 4px 2px 0;padding:2px 7px;border-radius:999px;font-size:10px;background:${ok ? "#e7f9ef;color:#11844c" : "#fef2f2;color:#b91c1c"}">${ok ? "✓" : "✕"} ${label}</span>`;
    $("#analysisAtsChecks").innerHTML =
      tag(c.emailPresent, "Email") +
      tag(c.phonePresent, "Phone") +
      tag(c.linksPresent, "Links") +
      tag(c.datesConsistent, "Dates") +
      tag(c.bulletUsageOk, "Bullets") +
      tag(c.cleanFormatting, "Clean format") +
      `<span class="subtle" style="margin-left:4px">(${c.wordCount} words)</span>`;
  }

  if ($("#analysisJdMatch")) {
    const jd = result.jdMatch;
    $("#analysisJdMatch").innerHTML = jd
      ? `<div style="border:1px solid #d7d2ff;border-radius:10px;padding:10px;background:#f7f5ff">
          <strong>Job Description Match: ${jd.matchPercent}%</strong>
          <div class="subtle" style="margin-top:4px"><strong>Matched:</strong> ${escapeHtml(jd.matchedKeywords.join(", ") || "None")}</div>
          <div class="subtle" style="margin-top:3px"><strong>Missing:</strong> ${escapeHtml(jd.missingKeywords.join(", ") || "None")}</div>
          ${jd.honestSuggestions?.length ? `<div class="subtle" style="margin-top:4px">${escapeHtml(jd.honestSuggestions[0])}</div>` : ""}
        </div>`
      : "";
  }

  if ($("#analysisFreelanceTip")) {
    const tip = result.freelanceTip;
    $("#analysisFreelanceTip").innerHTML = tip?.isFreelancer
      ? `<div class="notice" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
          <span><strong>Freelancer tip:</strong> ${escapeHtml(tip.tip)}</span>
          <button type="button" class="table-action nudge-btn" data-page-link="paynudge">${escapeHtml(tip.ctaLabel)}</button>
        </div>`
      : "";
  }

  refreshIcons();
}

async function runResumeAnalysis(text, fileName) {
  if (!text || !text.trim()) {
    showToast("Couldn't read text — paste your resume or upload a readable TXT/PDF/DOCX");
    return;
  }
  const jobDescription = ($("#resumeJobDesc")?.value || "").trim();
  const btn = $("#analyzeResumeBtn");
  const prevText = btn ? btn.innerHTML : "";
  if (btn) {
    btn.disabled = true;
    btn.textContent = "Analyzing…";
  }
  try {
    if (document.documentElement.dataset.backend === "connected") {
      const result = await apiRequest("/api/resume/analyze", {
        method: "POST",
        body: JSON.stringify({ text, fileName, jobDescription })
      });
      renderResumeAnalysis(result);
      showToast(`Resume analyzed (${result.score}/100 · ${result.label})`);
      return;
    }
    showToast("Backend offline — start server to run full ATS analyzer");
  } catch (err) {
    showToast(err?.message || "Could not analyze resume");
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = prevText;
    }
    refreshIcons();
  }
}

const scrollSpy = window.WorkSphereScrollSpy;
let viewMode = "scroll-flow";
let activePage = "overview";
let scrollLockUntil = 0;
let scrollRafPending = false;
let lastScrollY = window.scrollY || 0;
let staggerRunCounter = 0;
const staggerCleanupTimers = new WeakMap();

function prepareStaggerHeadings() {
  $$(".page h1").forEach(heading => {
    if (heading.dataset.staggerPrepared === "true") return;
    heading.dataset.staggerPrepared = "true";
    const childNodes = [...heading.childNodes];
    childNodes.forEach(node => {
      if (node.nodeType === Node.TEXT_NODE) {
        const text = node.textContent || "";
        if (!text.trim()) return;
        const fragment = document.createDocumentFragment();
        const parts = text.split(/(\s+)/);
        parts.forEach(part => {
          if (!part) return;
          if (/^\s+$/.test(part)) {
            fragment.appendChild(document.createTextNode(part));
          } else {
            const span = document.createElement("span");
            span.className = "stagger-token";
            span.textContent = part;
            fragment.appendChild(span);
          }
        });
        heading.replaceChild(fragment, node);
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        node.classList.add("stagger-token");
      }
    });
  });
}

function getSectionRevealItems(sectionEl) {
  if (!sectionEl) return [];
  const items = [];
  const seen = new Set();
  const push = (el, kind) => {
    if (!el || seen.has(el)) return;
    seen.add(el);
    items.push({ el, kind });
  };

  // Page header text & actions
  push(sectionEl.querySelector(".group-transition-divider span"), "text");
  push(sectionEl.querySelector(".eyebrow"), "text");
  sectionEl.querySelectorAll("h1 .stagger-token").forEach(tok => push(tok, "text"));
  push(sectionEl.querySelector(".welcome-row .muted, .page-title-row .muted"), "text");
  push(sectionEl.querySelector(".welcome-row .primary-btn, .page-title-row .primary-btn, .result-label"), "content");

  // Stat cards — all inner text lines
  sectionEl.querySelectorAll(".stats-grid .stat-card").forEach(card => {
    push(card.querySelector(".stat-top"), "text");
    push(card.querySelector(".stat-number"), "text");
    push(card.querySelector(".progress"), "content");
    push(card.querySelector(".stat-foot"), "text");
  });

  // Tracker summary cards — all inner labels & numbers
  sectionEl.querySelectorAll(".tracker-summary > div").forEach(card => {
    push(card.querySelector("span"), "text");
    push(card.querySelector("strong"), "text");
  });

  // Search/filter controls & metadata
  push(sectionEl.querySelector(".filter-bar"), "content");
  push(sectionEl.querySelector(".results-meta"), "text");

  // Overview main column: headings, job card text, activity rows
  const mainCol = sectionEl.querySelector(".main-column");
  if (mainCol) {
    const headings = mainCol.querySelectorAll(".section-heading");
    if (headings[0]) {
      push(headings[0].querySelector("h2"), "text");
      push(headings[0].querySelector("p"), "text");
      push(headings[0].querySelector(".text-btn"), "text");
    }
    mainCol.querySelectorAll("#recommendedJobs .job-card").forEach(card => {
      push(card.querySelector(".job-title-line"), "text");
      push(card.querySelector(".company-line"), "text");
      push(card.querySelector(".job-tags"), "text");
      push(card.querySelector(".salary"), "text");
    });
    if (headings[1]) {
      push(headings[1].querySelector("h2"), "text");
      push(headings[1].querySelector("p"), "text");
      push(headings[1].querySelector(".text-btn"), "text");
    }
    mainCol.querySelectorAll("#recentActivity .activity-row").forEach(row => {
      push(row.querySelector(".activity-detail strong"), "text");
      push(row.querySelector(".activity-detail span"), "text");
      push(row.querySelector(".status"), "text");
    });
  }

  // Overview right column: profile, skills, career tip text
  const rightCol = sectionEl.querySelector(".right-column");
  if (rightCol) {
    rightCol.querySelectorAll(".section-heading h2, .section-heading p").forEach(el => push(el, "text"));
    push(rightCol.querySelector(".score-ring"), "content");
    push(rightCol.querySelector(".score-copy strong"), "text");
    push(rightCol.querySelector(".score-copy p"), "text");
    rightCol.querySelectorAll(".profile-check").forEach(el => push(el, "text"));
    rightCol.querySelectorAll(".skill-tags span").forEach(el => push(el, "text"));
    push(rightCol.querySelector(".skill-note"), "text");
    push(rightCol.querySelector(".tip-card strong"), "text");
    push(rightCol.querySelector(".tip-card p"), "text");
  }

  // Job grids (Find opportunities & Saved)
  const gridJobs = sectionEl.querySelectorAll(".jobs-grid .job-card");
  [...gridJobs].slice(0, 12).forEach(card => {
    push(card.querySelector(".job-title-line"), "text");
    push(card.querySelector(".company-line"), "text");
    push(card.querySelector(".job-tags"), "text");
    push(card.querySelector(".salary"), "text");
  });
  push(sectionEl.querySelector(".jobs-grid .jobs-toggle-wrap"), "content");
  const emptyState = sectionEl.querySelector(".jobs-grid .empty-state");
  if (emptyState) {
    push(emptyState, "text");
  }

  // Tables (Applications & PayNudge)
  const tableCard = sectionEl.querySelector(".table-card");
  if (tableCard) {
    push(tableCard.querySelector(".table-title h2"), "text");
    push(tableCard.querySelector(".table-title .subtle"), "text");
    tableCard.querySelectorAll("thead th").forEach(th => {
      if (th.textContent.trim()) push(th, "text");
    });
    [...tableCard.querySelectorAll("tbody tr")].slice(0, 12).forEach(tr => push(tr, "text"));
  }

  // PayNudge note
  const payNote = sectionEl.querySelector(".pay-note");
  if (payNote) {
    push(payNote.querySelector("strong"), "text");
    push(payNote.querySelector("p"), "text");
  }

  // Resume analyzer cards — all text
  const uploadCard = sectionEl.querySelector(".upload-card");
  if (uploadCard) {
    push(uploadCard.querySelector("h2"), "text");
    push(uploadCard.querySelector("p"), "text");
    push(uploadCard.querySelector(".upload-button"), "content");
    push(uploadCard.querySelector(".file-name"), "text");
    push(uploadCard.querySelector(".resume-textarea"), "content");
    push(uploadCard.querySelector(".analyze-text-btn"), "content");
  }
  const analysisCard = sectionEl.querySelector(".analysis-card");
  if (analysisCard) {
    push(analysisCard.querySelector(".section-heading h2"), "text");
    push(analysisCard.querySelector(".section-heading p"), "text");
    push(analysisCard.querySelector(".ai-tag"), "text");
    push(analysisCard.querySelector(".analysis-score"), "text");
    analysisCard.querySelectorAll(".analysis-item").forEach(item => push(item, "text"));
    push(analysisCard.querySelector(".notice"), "text");
  }

  // Standalone Profile & Settings form/setting cards — all text
  const formCard = sectionEl.querySelector(".form-card");
  if (formCard) {
    push(formCard.querySelector(".form-heading h2"), "text");
    push(formCard.querySelector(".form-heading p"), "text");
    formCard.querySelectorAll(".form-grid label").forEach(lbl => push(lbl, "text"));
    push(formCard.querySelector(":scope > h2"), "text");
    formCard.querySelectorAll(".setting-row").forEach(row => {
      push(row.querySelector("strong"), "text");
      push(row.querySelector("p"), "text");
      push(row.querySelector(".switch"), "content");
    });
    push(formCard.querySelector(".notice"), "text");
  }

  return items;
}

function clearElementStaggerClasses(el) {
  const existingTimer = staggerCleanupTimers.get(el);
  if (existingTimer) {
    clearTimeout(existingTimer);
    staggerCleanupTimers.delete(el);
  }
  el.classList.remove(
    "stagger-anim-down",
    "stagger-anim-up",
    "content-anim-down",
    "content-anim-up",
    "breadcrumb-anim-down",
    "breadcrumb-anim-up"
  );
}

function applyRevealItems(items, direction, options = {}) {
  if (!items.length || !direction) return;
  const {
    stepMs = 38,
    maxTotalMs = 560,
    cleanupMs = 1280
  } = options;

  const delays = scrollSpy.computeStaggerDelays({
    count: items.length,
    direction,
    stepMs,
    maxTotalMs
  });

  items.forEach(({ el }) => {
    clearElementStaggerClasses(el);
  });

  // Force a single reflow so CSS keyframe animation restarts cleanly in either direction
  void items[0].el.offsetWidth;

  items.forEach(({ el, kind }, index) => {
    const delay = delays[index] ?? 0;
    const prefix =
      kind === "breadcrumb"
        ? "breadcrumb-anim"
        : kind === "content"
          ? "content-anim"
          : "stagger-anim";
    const animClass = direction === "down" ? `${prefix}-down` : `${prefix}-up`;

    el.style.setProperty("--stagger-delay", `${delay}ms`);
    el.classList.add(animClass);
    const timer = setTimeout(() => {
      el.classList.remove(animClass);
      el.style.removeProperty("--stagger-delay");
      staggerCleanupTimers.delete(el);
    }, delay + cleanupMs);
    staggerCleanupTimers.set(el, timer);
  });
}

function triggerTabSwitchTextAnimation(page, direction) {
  if (!direction) return;
  staggerRunCounter += 1;
  document.body.dataset.scrollDirection = direction;
  document.body.dataset.staggerRun = String(staggerRunCounter);

  const crumbItems = [$("#crumbGroup"), $("#crumb")]
    .filter(Boolean)
    .map(el => ({ el, kind: "breadcrumb" }));
  applyRevealItems(crumbItems, direction, {
    stepMs: 85,
    maxTotalMs: 170,
    cleanupMs: 920
  });

  const activeNavLabel = $(`.nav-item[data-page="${page}"] > span:first-of-type`);
  if (activeNavLabel) {
    applyRevealItems([{ el: activeNavLabel, kind: "breadcrumb" }], direction, {
      stepMs: 0,
      maxTotalMs: 0,
      cleanupMs: 920
    });
  }

  const sectionEl = $(`#page-${page}`);
  if (!sectionEl) return;
  sectionEl.dataset.staggerDir = direction;
  sectionEl.dataset.staggerRun = String(staggerRunCounter);

  const items = getSectionRevealItems(sectionEl);
  if (page === "resume") {
    $$(".footer span").forEach(el => items.push({ el, kind: "text" }));
  }
  if (items.length) {
    applyRevealItems(items, direction, {
      stepMs: 38,
      maxTotalMs: 560,
      cleanupMs: 1280
    });
  }
}

function setActiveNavState(page) {
  const meta = scrollSpy.getPageMeta(page);
  activePage = page;

  $$(".nav-item").forEach(btn => {
    const isActive = btn.dataset.page === page;
    btn.classList.toggle("active", isActive);
    if (isActive) btn.setAttribute("aria-current", "page");
    else btn.removeAttribute("aria-current");
  });

  $$(".workspace-label[data-group]").forEach(label => {
    label.classList.toggle("active-group", label.dataset.group === meta.group);
  });

  $$(".mobile-tab-btn").forEach(btn => {
    const isActive = btn.dataset.page === page;
    btn.classList.toggle("active", isActive);
    if (isActive) {
      btn.setAttribute("aria-current", "page");
      const tabsWrap = $("#mobileScrollTabs");
      if (tabsWrap && tabsWrap.offsetParent !== null) {
        btn.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
      }
    } else {
      btn.removeAttribute("aria-current");
    }
  });

  $$(".scroll-section").forEach(sec => {
    sec.classList.toggle("is-in-view", sec.dataset.scrollPage === page);
  });

  const crumbGroup = $("#crumbGroup");
  if (crumbGroup) crumbGroup.textContent = meta.groupLabel;
  $("#crumb").textContent = meta.label;

  document.body.dataset.activePage = page;
  document.body.dataset.activeGroup = meta.group;
}

function getHeaderOffset() {
  const topbar = $(".topbar");
  const mobileTabs = $("#mobileScrollTabs");
  let offset = topbar ? topbar.getBoundingClientRect().height : 76;
  if (mobileTabs && mobileTabs.offsetParent !== null) {
    offset += mobileTabs.getBoundingClientRect().height;
  }
  return Math.round(offset + 14);
}

function updateScrollProgress() {
  const fill = $("#scrollProgressFill");
  if (!fill) return;
  if (viewMode !== "scroll-flow") {
    fill.style.width = "0%";
    return;
  }
  const progress = scrollSpy.computeScrollProgress({
    scrollY: window.scrollY,
    viewportHeight: window.innerHeight,
    documentHeight: document.documentElement.scrollHeight
  });
  fill.style.width = `${progress}%`;
}

function syncActiveSectionFromScroll() {
  if (viewMode !== "scroll-flow") return;
  const currentScrollY = window.scrollY;
  updateScrollProgress();
  if (Date.now() < scrollLockUntil) {
    lastScrollY = currentScrollY;
    return;
  }

  const sections = $$(".scroll-section").map(el => ({
    id: el.dataset.scrollPage,
    top: el.getBoundingClientRect().top + currentScrollY
  }));

  const resolved = scrollSpy.resolveActiveSection({
    scrollY: currentScrollY,
    viewportHeight: window.innerHeight,
    documentHeight: document.documentElement.scrollHeight,
    sections,
    headerOffset: getHeaderOffset()
  });

  if (resolved && resolved !== activePage) {
    const direction = scrollSpy.detectScrollDirection({
      prevPage: activePage,
      nextPage: resolved,
      prevScrollY: lastScrollY,
      nextScrollY: currentScrollY
    });
    setActiveNavState(resolved);
    triggerTabSwitchTextAnimation(resolved, direction);
  }
  lastScrollY = currentScrollY;
}

function scheduleScrollSync() {
  if (scrollRafPending) return;
  scrollRafPending = true;
  requestAnimationFrame(() => {
    scrollRafPending = false;
    syncActiveSectionFromScroll();
  });
}

function setViewMode(nextMode) {
  viewMode = nextMode;
  const main = $("#mainContainer");
  if (!main) return;
  main.classList.toggle("scroll-flow-mode", nextMode === "scroll-flow");
  main.classList.toggle("single-page-mode", nextMode === "single-page");
}

function navigate(page, options = {}) {
  const targetPage = scrollSpy.PAGE_META[page] ? page : "overview";
  const prevPage = activePage;
  const wasSinglePage = viewMode === "single-page";

  if (targetPage === "find-jobs") renderAllJobs();
  if (targetPage === "saved") renderSaved();
  if (targetPage === "applications") renderApplications();
  if (targetPage === "paynudge") renderInvoices();

  if (scrollSpy.isScrollFlowPage(targetPage)) {
    setViewMode("scroll-flow");
    $$(".standalone-page").forEach(p => p.classList.remove("active-page"));
    setActiveNavState(targetPage);

    const targetEl = $(`#page-${targetPage}`);
    if (targetEl) {
      const behavior = options.instant || wasSinglePage ? "auto" : "smooth";
      scrollLockUntil = behavior === "smooth" ? Date.now() + 750 : 0;
      const top =
        targetPage === "overview"
          ? 0
          : Math.max(0, targetEl.getBoundingClientRect().top + window.scrollY - getHeaderOffset());
      const direction = scrollSpy.detectScrollDirection({
        prevPage,
        nextPage: targetPage,
        prevScrollY: window.scrollY,
        nextScrollY: top
      });
      if (direction) {
        triggerTabSwitchTextAnimation(targetPage, direction);
      }
      lastScrollY = top;
      window.scrollTo({ top, behavior });
    }
    requestAnimationFrame(updateScrollProgress);
  } else {
    setViewMode("single-page");
    scrollLockUntil = 0;
    $$(".standalone-page").forEach(p => p.classList.remove("active-page"));
    $(`#page-${targetPage}`)?.classList.add("active-page");
    setActiveNavState(targetPage);
    updateScrollProgress();
    const direction =
      scrollSpy.detectScrollDirection({
        prevPage,
        nextPage: targetPage,
        prevScrollY: window.scrollY,
        nextScrollY: 0
      }) || "down";
    triggerTabSwitchTextAnimation(targetPage, direction);
    window.scrollTo({ top: 0, behavior: options.instant ? "auto" : "smooth" });
  }

  $("#sidebar").classList.remove("open");
}

prepareStaggerHeadings();
$$(".nav-item").forEach(b => b.addEventListener("click", () => navigate(b.dataset.page)));
$$(".mobile-tab-btn").forEach(b => b.addEventListener("click", () => navigate(b.dataset.page)));
$$("[data-page-link]").forEach(b => b.addEventListener("click", () => navigate(b.dataset.pageLink)));
$("#mobileMenu").addEventListener("click", () => $("#sidebar").classList.toggle("open"));

window.addEventListener("scroll", scheduleScrollSync, { passive: true });
window.addEventListener("resize", scheduleScrollSync, { passive: true });
window.addEventListener(
  "wheel",
  () => {
    scrollLockUntil = 0;
  },
  { passive: true }
);
window.addEventListener(
  "touchstart",
  () => {
    scrollLockUntil = 0;
  },
  { passive: true }
);

setActiveNavState("overview");
updateScrollProgress();

document.addEventListener("click", async e => {
  const save = e.target.closest("[data-save]");
  if (save) {
    const idVal = save.dataset.save;
    const j = jobs.find(x => String(x.id) === String(idVal));
    if (!j) return;
    j.saved = !j.saved;
    renderRecommended();
    renderAllJobs();
    renderSaved();
    if (document.documentElement.dataset.backend === "connected") {
      apiRequest(`/api/jobs/${encodeURIComponent(j.id)}`, {
        method: "PATCH",
        body: JSON.stringify({ saved: j.saved })
      }).catch(err => console.warn("Backend job save failed", err));
    }
    showToast(j.saved ? "Job added to saved list" : "Job removed from saved list");
  }

  const apply = e.target.closest("[data-apply]");
  if (apply) {
    const idVal = apply.dataset.apply;
    const j = jobs.find(x => String(x.id) === String(idVal));
    if (!j) return;
    if (applications.some(a => a.title === j.title && a.company === j.company)) {
      showToast("You have already added this application");
      return;
    }
    const newApp = {
      id: Date.now(),
      title: j.title,
      company: j.company,
      date: new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }),
      source: j.source,
      status: "Submitted",
      logo: j.logo,
      tone: j.tone
    };
    applications.unshift(newApp);
    renderApplications();
    if (document.documentElement.dataset.backend === "connected") {
      try {
        const savedApp = await apiRequest("/api/applications", {
          method: "POST",
          body: JSON.stringify(newApp)
        });
        if (savedApp && savedApp.id) {
          newApp.id = savedApp.id;
          renderApplications();
        }
      } catch (err) {
        console.warn("Backend save failed", err);
      }
    }
    showToast("Application added to your tracker");
  }

  const status = e.target.closest("[data-status]");
  if (status) {
    const a = applications.find(x => x.id === +status.dataset.status);
    if (!a) return;
    const states = ["Applied", "In review", "Interview", "Offer", "Rejected"];
    const nextStatus = states[(states.indexOf(a.status) + 1) % states.length];
    a.status = nextStatus;
    renderApplications();
    if (document.documentElement.dataset.backend === "connected") {
      try {
        const res = await apiRequest(`/api/applications/${a.id}`, {
          method: "PATCH",
          body: JSON.stringify({ status: nextStatus })
        });
        await fetchNotifications();
        const ch = Array.isArray(res?.channelsFired) && res.channelsFired.length ? ` (${res.channelsFired.join(", ")})` : "";
        showToast(`Status updated to ${nextStatus}${ch}`);
        return;
      } catch (err) {
        console.warn("Backend status update failed", err);
      }
    }
    showToast(`Application status updated to ${nextStatus}`);
  }

  const delApp = e.target.closest("[data-del-app]");
  if (delApp) {
    const idVal = +delApp.dataset.delApp;
    const idx = applications.findIndex(x => x.id === idVal);
    if (idx === -1) return;
    applications.splice(idx, 1);
    renderApplications();
    if (document.documentElement.dataset.backend === "connected") {
      apiRequest(`/api/applications/${idVal}`, { method: "DELETE" }).catch(err =>
        console.warn("Backend application delete failed", err)
      );
    }
    showToast("Application removed");
  }

  const paidInv = e.target.closest("[data-paid-inv]");
  if (paidInv) {
    const idVal = +paidInv.dataset.paidInv;
    const inv = invoices.find(x => x.id === idVal);
    if (!inv) return;
    inv.status = "Paid";
    renderInvoices();
    if (document.documentElement.dataset.backend === "connected") {
      apiRequest(`/api/invoices/${idVal}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "Paid" })
      }).catch(err => console.warn("Backend invoice update failed", err));
    }
    showToast("Invoice marked as Paid");
  }

  const delInv = e.target.closest("[data-del-inv]");
  if (delInv) {
    const idVal = +delInv.dataset.delInv;
    const idx = invoices.findIndex(x => x.id === idVal);
    if (idx === -1) return;
    invoices.splice(idx, 1);
    renderInvoices();
    if (document.documentElement.dataset.backend === "connected") {
      apiRequest(`/api/invoices/${idVal}`, { method: "DELETE" }).catch(err =>
        console.warn("Backend invoice delete failed", err)
      );
    }
    showToast("Invoice deleted");
  }

  const detailsBtn = e.target.closest("[data-details-inv]");
  if (detailsBtn) {
    const inv = invoices.find(x => x.id === +detailsBtn.dataset.detailsInv);
    if (!inv) return;
    let detail = inv;
    if (document.documentElement.dataset.backend === "connected") {
      try {
        detail = await apiRequest(`/api/invoices/${inv.id}/details`);
      } catch (err) {
        console.warn("Failed to load invoice details", err);
      }
    }
    const contractual = detail.contractualLateFee ?? computeClientInvoiceMetrics(inv).lateFee;
    const msmed = detail.msmedInterest ?? 0;
    const daysOv = detail.daysOverdue ?? 0;
    const eventMetaMap = {
      created: { icon: "file-plus", label: "Invoice created" },
      nudge_sent: { icon: "bell", label: "Nudge sent" },
      nudge_failed: { icon: "alert-circle", label: "Nudge delivery failed" },
      viewed: { icon: "eye", label: "Payment page viewed" },
      promise_made: { icon: "calendar-check", label: "Payment promise recorded" },
      promise_broken: { icon: "calendar-x", label: "Promised date missed" },
      client_marked_paid: { icon: "clock", label: "Client reported payment" },
      marked_paid: { icon: "check-circle-2", label: "Payment confirmed" },
      legal_notice_downloaded: { icon: "file-text", label: "Legal notice PDF generated" },
      client_opted_out: { icon: "ban", label: "Client opted out of reminders" }
    };
    const eventsHtml = Array.isArray(detail.events) && detail.events.length
      ? `<div style="margin-top:12px"><strong style="font-size:11px">Activity Timeline</strong><div class="vertical-timeline">
          ${detail.events
            .slice(0, 12)
            .map(ev => {
              const info = eventMetaMap[ev.type] || { icon: "activity", label: ev.type.replace(/_/g, " ") };
              const ts = ev.createdAt ? String(ev.createdAt).slice(0, 16).replace("T", " ") : "";
              return `<div class="timeline-step">
                <span class="timeline-dot">${icon(info.icon)}</span>
                <div class="timeline-content">
                  <strong>${escapeHtml(info.label)}</strong>
                  <div class="subtle">${escapeHtml(ts)}</div>
                </div>
              </div>`;
            })
            .join("")}
        </div></div>`
      : "";
    const legalNoticeBtn =
      daysOv >= 15 && detail.status !== "Paid"
        ? `<div style="margin-top:12px"><a class="primary-btn" style="text-decoration:none;display:inline-flex;align-items:center;gap:6px" href="/api/invoices/${inv.id}/legal-notice.pdf" target="_blank" rel="noopener">${icon("file-down")} Download 15-Day Legal Notice PDF</a></div>`
        : `<p class="subtle" style="margin-top:10px">Legal notice PDF unlocks at 15+ days overdue (currently ${daysOv}d).</p>`;

    openModal(
      `Invoice ${detail.invoiceNumber || "#WS-" + inv.id}`,
      `${detail.client} · Due ${detail.dueDate} (${daysOv} days overdue)`,
      `<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:10px">
        <div style="border:1px solid var(--line);border-radius:10px;padding:10px;background:#fafafe">
          <div class="subtle">Contractual (${detail.effectiveRatePerMonth || detail.lateFeePercentPerMonth || 2}%/mo)</div>
          <strong style="font-size:16px">₹${Number(contractual).toLocaleString("en-IN")}</strong>
          <div class="subtle">Total: ₹${(Number(detail.amount) + Number(contractual)).toLocaleString("en-IN")}</div>
        </div>
        <div style="border:1px solid var(--line);border-radius:10px;padding:10px;background:#fafafe">
          <div class="subtle">MSMED Act (3× ${detail.bankRate || bankRate}% RBI)</div>
          <strong style="font-size:16px">₹${Number(msmed).toLocaleString("en-IN")}</strong>
          <div class="subtle">${daysOv > 45 ? `Total: ₹${(Number(detail.amount) + Number(msmed)).toLocaleString("en-IN")}` : "Applies after 45 days"}</div>
        </div>
      </div>
      <div class="subtle">Udyam Registration: <strong>${detail.hasUdyam || hasUdyam ? "Enabled (MSMED active)" : "Not enabled"}</strong></div>
      ${legalNoticeBtn}
      ${eventsHtml}`,
      async () => true
    );
    refreshIcons();
    return;
  }

  const viewNudges = e.target.closest("[data-nudges]");
  if (viewNudges) {
    const inv = invoices.find(x => x.id === +viewNudges.dataset.nudges);
    if (!inv) return;
    let nudgesList = [];
    if (document.documentElement.dataset.backend === "connected") {
      try {
        nudgesList = await apiRequest(`/api/invoices/${inv.id}/nudges`);
      } catch (err) {
        console.warn("Failed to load nudges", err);
      }
    }
    const itemsHtml = nudgesList.length
      ? `<div style="max-height:360px;overflow:auto;display:flex;flex-direction:column;gap:10px">
          ${nudgesList
            .map(n => {
              const label = n.deliveryLabel || n.status;
              const pillCls =
                n.status === "sent"
                  ? "paid"
                  : n.status === "failed"
                  ? "overdue"
                  : n.status === "skipped"
                  ? "review"
                  : "pending";
              const schedDate = n.scheduledAt ? formatDateDisplay(String(n.scheduledAt).slice(0, 10)) : "—";
              const toneVal = ["polite", "neutral", "firm"].includes(n.tone) ? n.tone : "polite";
              return `<div style="border:1px solid var(--line);border-radius:10px;padding:10px;background:#fff">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px">
                  <strong style="text-transform:capitalize">${escapeHtml(String(n.tone).replace("_", " "))}</strong>
                  <div style="display:flex;align-items:center;gap:6px">
                    <select data-nudge-tone="${n.id}" aria-label="Tone selector" style="border:1px solid var(--line);border-radius:6px;padding:3px 7px;font-size:10px">
                      <option value="polite" ${toneVal === "polite" ? "selected" : ""}>Polite</option>
                      <option value="neutral" ${toneVal === "neutral" ? "selected" : ""}>Neutral</option>
                      <option value="firm" ${toneVal === "firm" ? "selected" : ""}>Firm</option>
                    </select>
                    <span class="status ${pillCls}">${escapeHtml(label)}</span>
                  </div>
                </div>
                <div class="subtle" style="margin-bottom:6px">Scheduled: ${escapeHtml(schedDate)}${n.sentAt ? ` · Sent: ${escapeHtml(String(n.sentAt).slice(0, 10))}` : ""}</div>
                <textarea data-nudge-body="${n.id}" class="resume-textarea" rows="4" style="margin-top:0;background:#f4fbf4;border-color:#bdebc1">${escapeHtml(n.messageBody || "")}</textarea>
                <div class="action-group" style="margin-top:8px">
                  <button type="button" class="table-action success" data-save-nudge="${n.id}">Save</button>
                  <a class="view-link-btn" data-nudge-wa="${n.id}" href="${escapeHtml(n.waUrl || "#")}" target="_blank" rel="noopener">Open in WhatsApp ${icon("external-link")}</a>
                </div>
              </div>`;
            })
            .join("")}
        </div>`
      : `<p class="subtle">No nudges found for this invoice yet.</p>`;

    openModal(
      `Nudges · ${inv.invoiceNumber || "#WS-" + inv.id}`,
      `Rewrite tone (Polite / Neutral / Firm), edit message, save, or open in WhatsApp.`,
      itemsHtml,
      async () => true
    );
    const modalBodyEl = $("#modalBody");
    modalBodyEl?.addEventListener("change", async ev => {
      const sel = ev.target.closest("[data-nudge-tone]");
      if (!sel) return;
      const nId = sel.dataset.nudgeTone;
      const bodyEl = modalBodyEl.querySelector(`[data-nudge-body="${nId}"]`);
      const waEl = modalBodyEl.querySelector(`[data-nudge-wa="${nId}"]`);
      try {
        const res = await apiRequest(`/api/nudges/${nId}/rewrite`, {
          method: "POST",
          body: JSON.stringify({ tone: sel.value })
        });
        if (bodyEl && res?.messageBody) bodyEl.value = res.messageBody;
        if (waEl && res?.waUrl) waEl.href = res.waUrl;
        showToast(`Preview rewritten (${sel.value}) via ${res?.provider || "Template"}`);
      } catch (err) {
        showToast(err?.message || "Could not rewrite nudge");
      }
    });
    modalBodyEl?.addEventListener("click", async ev => {
      const saveBtn = ev.target.closest("[data-save-nudge]");
      if (!saveBtn) return;
      const nId = saveBtn.dataset.saveNudge;
      const sel = modalBodyEl.querySelector(`[data-nudge-tone="${nId}"]`);
      const bodyEl = modalBodyEl.querySelector(`[data-nudge-body="${nId}"]`);
      const waEl = modalBodyEl.querySelector(`[data-nudge-wa="${nId}"]`);
      saveBtn.disabled = true;
      try {
        const res = await apiRequest(`/api/nudges/${nId}`, {
          method: "PATCH",
          body: JSON.stringify({ tone: sel?.value || "polite", messageBody: bodyEl?.value || "" })
        });
        if (waEl && res?.waUrl) waEl.href = res.waUrl;
        showToast("Nudge message saved");
      } catch (err) {
        showToast(err?.message || "Could not save nudge");
      } finally {
        saveBtn.disabled = false;
      }
    });
    refreshIcons();
    return;
  }

  const nudge = e.target.closest("[data-nudge]");
  if (nudge) {
    const inv = invoices.find(x => x.id === +nudge.dataset.nudge);
    if (!inv) return;
    const savedUpi = ($("#upiIdInput")?.value || localStorage.getItem("worksphere_upi_id") || "alexkumar@upi").trim();
    let draftText = `Hello ${inv.client}, this is a friendly reminder regarding invoice #WS-${inv.id} for ₹${Number(inv.amount).toLocaleString("en-IN")}, due on ${inv.dueDate}. Please let me know if you need the invoice details again. Thank you.`;
    let upiLink = `upi://pay?pa=${encodeURIComponent(savedUpi)}&pn=${encodeURIComponent(profile.name || "WorkSphere")}&am=${inv.amount}&cu=INR&tn=${encodeURIComponent(`Invoice WS-${inv.id}`)}`;
    let qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(upiLink)}`;
    if (document.documentElement.dataset.backend === "connected") {
      try {
        const res = await apiRequest(`/api/invoices/${inv.id}/reminder-draft`, {
          method: "POST",
          body: JSON.stringify({ upiId: savedUpi })
        });
        if (res && res.draft) draftText = res.draft;
        if (res && res.upiLink) upiLink = res.upiLink;
        if (res && res.qrUrl) qrUrl = res.qrUrl;
      } catch (err) {
        console.warn("Backend reminder draft failed", err);
      }
    }
    const defaultSubject = `Payment Reminder: Invoice #WS-${inv.id}`;
    let isSendingReminder = false;
    openModal(
      "Payment reminder & UPI QR",
      `Review reminder for #WS-${inv.id} (${inv.client}).`,
      `<div style="text-align:center;margin:8px 0 12px"><img src="${escapeHtml(qrUrl)}" alt="UPI QR" style="width:120px;height:120px;border-radius:8px;border:1px solid var(--line);background:#fff;padding:6px"></div>
      <p class="subtle" style="word-break:break-all;margin-bottom:10px"><strong>UPI Link:</strong> ${escapeHtml(upiLink)}</p>
      <label class="modal-field">Recipient email<input id="nudgeEmail" type="email" placeholder="client@example.com"></label>
      <label class="modal-field">Subject<input id="nudgeSubject" type="text" value="${escapeHtml(defaultSubject)}"></label>
      <label class="modal-field">Draft message<textarea id="nudgeMessage" class="resume-textarea" rows="4">${escapeHtml(draftText)}</textarea></label>
      <div class="auth-alert" id="nudgeStatus" role="alert" hidden></div>`,
      async () => {
        if (isSendingReminder) return false;
        const toEmail = ($("#nudgeEmail")?.value || "").trim();
        const subject = ($("#nudgeSubject")?.value || "").trim();
        const message = $("#nudgeMessage")?.value || "";
        const statusEl = $("#nudgeStatus");
        const setNudgeError = msg => {
          if (!statusEl) return;
          statusEl.textContent = msg;
          statusEl.hidden = false;
        };
        if (statusEl) statusEl.hidden = true;

        if (!toEmail) {
          try {
            await navigator.clipboard?.writeText(`${message}\n\nPay via UPI: ${upiLink}`);
          } catch {
            // clipboard may be blocked in non-HTTPS contexts
          }
          showToast("Reminder draft & UPI link copied");
          return true;
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(toEmail)) {
          setNudgeError("Please enter a valid recipient email address.");
          return false;
        }
        if (!subject) {
          setNudgeError("Please enter an email subject.");
          return false;
        }
        if (!message.trim()) {
          setNudgeError("Please enter a message before sending.");
          return false;
        }
        if (document.documentElement.dataset.backend !== "connected") {
          setNudgeError("Server unavailable. Connect to the backend to send emails.");
          return false;
        }

        const confirmBtn = $("#confirmModal");
        const prevLabel = confirmBtn ? confirmBtn.textContent : "Continue";
        isSendingReminder = true;
        if (confirmBtn) {
          confirmBtn.disabled = true;
          confirmBtn.textContent = "Sending…";
        }
        try {
          const sendRes = await apiRequest(`/api/invoices/${inv.id}/reminder-draft`, {
            method: "POST",
            body: JSON.stringify({ toEmail, subject, message, upiId: savedUpi, send: true })
          });
          if (sendRes?.sent) {
            showToast(`Email sent to ${toEmail} via ${sendRes.provider || "email provider"}`);
            return true;
          }
          setNudgeError("Email provider did not confirm delivery. Your draft has been kept.");
          return false;
        } catch (err) {
          setNudgeError(err?.message || "Could not send email. Please check configuration and try again.");
          return false;
        } finally {
          isSendingReminder = false;
          if (confirmBtn) {
            confirmBtn.disabled = false;
            confirmBtn.textContent = prevLabel;
          }
        }
      }
    );
  }
});

$("#jobSearch").addEventListener("input", () => {
  visibleJobsLimit = 18;
  renderAllJobs();
});
$("#regionFilter")?.addEventListener("change", () => {
  visibleJobsLimit = 18;
  renderAllJobs();
});
$("#typeFilter").addEventListener("change", () => {
  visibleJobsLimit = 18;
  renderAllJobs();
});
$("#sourceFilter").addEventListener("change", () => {
  visibleJobsLimit = 18;
  renderAllJobs();
});
$("#regionChips")?.addEventListener("click", e => {
  const chip = e.target.closest("[data-region-pick]");
  if (!chip || !$("#regionFilter")) return;
  $("#regionFilter").value = chip.dataset.regionPick;
  visibleJobsLimit = 18;
  renderAllJobs();
});
$("#resetFilters").addEventListener("click", () => {
  $("#jobSearch").value = "";
  if ($("#regionFilter")) $("#regionFilter").value = "all";
  $("#typeFilter").value = "all";
  $("#sourceFilter").value = "all";
  visibleJobsLimit = 18;
  renderAllJobs();
});

const renderGlobalSearchResults = query => {
  const box = $("#globalSearchResults");
  if (!box) return;
  const q = String(query || "").trim().toLowerCase();
  if (!q) {
    box.hidden = true;
    box.innerHTML = "";
    return;
  }
  const hits = [];
  invoices.filter(i => `${i.invoiceNumber} ${i.client} ${i.description}`.toLowerCase().includes(q)).slice(0, 3).forEach(i => {
    hits.push({ label: `${i.invoiceNumber || "WS-" + i.id} · ${i.client}`, tag: `₹${Number(i.amount).toLocaleString("en-IN")}`, page: "paynudge" });
  });
  clients.filter(c => `${c.name} ${c.email} ${c.phone}`.toLowerCase().includes(q)).slice(0, 3).forEach(c => {
    hits.push({ label: c.name, tag: c.reliabilityBadge || "Client", page: "paynudge" });
  });
  applications.filter(a => `${a.title} ${a.company} ${a.status}`.toLowerCase().includes(q)).slice(0, 3).forEach(a => {
    hits.push({ label: `${a.title} · ${a.company}`, tag: a.status, page: "applications" });
  });
  jobs.filter(j => `${j.title} ${j.company} ${(j.skills || []).join(" ")}`.toLowerCase().includes(q)).slice(0, 3).forEach(j => {
    hits.push({ label: `${j.title} · ${j.company}`, tag: j.source, page: "find-jobs" });
  });

  if (!hits.length) {
    box.innerHTML = `<div style="padding:10px 12px" class="subtle">No matches found</div>`;
  } else {
    box.innerHTML = hits
      .map(h => `<button type="button" class="search-hit" data-search-page="${h.page}"><span>${escapeHtml(h.label)}</span><span class="subtle">${escapeHtml(h.tag)}</span></button>`)
      .join("");
  }
  box.hidden = false;
};

$("#globalSearch").addEventListener("input", e => renderGlobalSearchResults(e.target.value));
$("#globalSearchResults")?.addEventListener("click", e => {
  const btn = e.target.closest("[data-search-page]");
  if (!btn) return;
  $("#globalSearchResults").hidden = true;
  navigate(btn.dataset.searchPage);
});
$("#globalSearch").addEventListener("keydown", e => {
  if (e.key === "Enter") {
    $("#globalSearchResults").hidden = true;
    navigate("find-jobs");
    $("#jobSearch").value = e.target.value;
    visibleJobsLimit = 18;
    renderAllJobs();
  }
  if (e.key === "Escape") {
    $("#globalSearchResults").hidden = true;
  }
});

async function extractResumeFileText(file) {
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".pdf") && window.pdfjsLib) {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc =
      "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js";
    const buf = await file.arrayBuffer();
    const pdf = await window.pdfjsLib.getDocument({ data: buf }).promise;
    let out = "";
    for (let i = 1; i <= Math.min(pdf.numPages, 6); i++) {
      const page = await pdf.getPage(i);
      const tc = await page.getTextContent();
      out += tc.items.map(it => it.str).join(" ") + "\n";
    }
    return out.trim();
  }
  if (lower.endsWith(".docx") && window.mammoth) {
    const buf = await file.arrayBuffer();
    const res = await window.mammoth.extractRawText({ arrayBuffer: buf });
    return (res.value || "").trim();
  }
  const raw = await file.text();
  return raw.replace(/[^\x20-\x7E\r\n]/g, " ").replace(/\s+/g, " ").trim();
}

$("#resumeFile").addEventListener("change", async e => {
  const f = e.target.files[0];
  if (!f) return;
  if (f.size > 5 * 1024 * 1024) {
    showToast("File is larger than 5 MB");
    e.target.value = "";
    return;
  }
  $("#fileName").textContent = f.name;
  try {
    const readable = await extractResumeFileText(f);
    if (readable.length >= 25) {
      $("#resumeText").value = readable.slice(0, 8000);
      await runResumeAnalysis(readable, f.name);
    } else {
      showToast("Couldn't read text from this PDF/file — it may be scanned. Paste text below.");
    }
  } catch {
    showToast("Couldn't read text from this PDF/file — paste resume text below to analyze");
  }
});

if ($("#upiIdInput")) {
  $("#upiIdInput").value = localStorage.getItem("worksphere_upi_id") || "";
  $("#upiIdInput").addEventListener("input", e => {
    localStorage.setItem("worksphere_upi_id", e.target.value.trim());
  });
}

$("#analyzeResumeBtn").addEventListener("click", () => {
  runResumeAnalysis($("#resumeText").value, $("#fileName").textContent);
});
$("#reanalyzeResumeBtn")?.addEventListener("click", () => {
  runResumeAnalysis($("#resumeText").value, $("#fileName").textContent);
});

$("#page-resume")?.addEventListener("click", async e => {
  const copyBtn = e.target.closest("[data-copy-text]");
  if (copyBtn) {
    try {
      await navigator.clipboard?.writeText(copyBtn.dataset.copyText || "");
      showToast("Copied to clipboard");
    } catch {
      showToast("Copy failed");
    }
  }
});

$("#enhanceResumeBtn")?.addEventListener("click", async () => {
  if (!lastResumeAnalysis?.weakBullets?.length) return;
  const btn = $("#enhanceResumeBtn");
  btn.disabled = true;
  try {
    const res = await apiRequest("/api/resume/enhance", {
      method: "POST",
      body: JSON.stringify({ bullets: lastResumeAnalysis.weakBullets })
    });
    if ($("#analysisAiOutput")) {
      $("#analysisAiOutput").innerHTML = `<div style="border:1px solid #d7d2ff;border-radius:10px;padding:10px;background:#f7f5ff">
        <strong>AI Bullet Rewrites (${escapeHtml(res.provider)})</strong>
        ${(res.enhancedBullets || [])
          .map(
            b => `<div style="margin-top:6px"><div class="subtle">${escapeHtml(b.original)}</div><div><strong>${escapeHtml(b.rewritten)}</strong></div><button type="button" class="table-action" data-copy-text="${escapeHtml(b.rewritten)}" style="margin-top:3px">Copy</button></div>`
          )
          .join("")}
      </div>`;
    }
    showToast(`Bullets enhanced via ${res.provider}`);
  } catch (err) {
    showToast(err?.message || "Could not enhance bullets");
  } finally {
    btn.disabled = false;
  }
});

$("#saveResumeAnalysisBtn")?.addEventListener("click", async () => {
  if (!lastResumeAnalysis) return;
  if (document.documentElement.dataset.backend !== "connected") {
    showToast("Connect backend to save analysis");
    return;
  }
  try {
    await apiRequest("/api/resume/save", {
      method: "POST",
      body: JSON.stringify({
        candidateName: lastResumeAnalysis.candidateName,
        targetRole: ($("#resumeJobDesc")?.value || "").slice(0, 80),
        score: lastResumeAnalysis.score,
        analysis: lastResumeAnalysis
      })
    });
    showToast("Resume analysis saved to your account");
  } catch (err) {
    showToast(err?.message || "Could not save analysis");
  }
});

$("#saveProfile").addEventListener("click", async () => {
  const updated = {
    name: $("#profileName").value.trim() || "Alex Kumar",
    email: $("#profileEmail").value.trim(),
    education: $("#profileEducation").value.trim(),
    preferredRole: $("#profileRole").value.trim(),
    skills: $("#profileSkills")
      .value.split(",")
      .map(s => s.trim())
      .filter(Boolean),
    about: $("#profileAbout").value.trim()
  };
  profile = updated;
  renderProfile();

  if (document.documentElement.dataset.backend === "connected") {
    try {
      const savedProfile = await apiRequest("/api/profile", {
        method: "PUT",
        body: JSON.stringify(updated)
      });
      profile = savedProfile;
      renderProfile();
      const refreshedJobs = await apiRequest("/api/jobs");
      if (Array.isArray(refreshedJobs) && refreshedJobs.length) {
        jobs.splice(0, jobs.length, ...refreshedJobs);
        renderRecommended();
        renderAllJobs();
        renderSaved();
      }
      showToast("Profile saved & job matches refreshed");
      return;
    } catch (err) {
      console.warn("Backend profile save failed", err);
    }
  }
  showToast("Profile changes saved in this browser");
});

const notificationsList = [];
let isNotifOpen = false;

function renderNotifications() {
  const badge = $("#notifBadge");
  const listEl = $("#notifList");
  const unread = notificationsList.filter(n => !n.read).length;
  if (badge) {
    badge.textContent = unread > 99 ? "99+" : String(unread);
    badge.hidden = unread === 0;
  }
  if (!listEl) return;
  if (!notificationsList.length) {
    listEl.innerHTML = `<div style="padding:20px;text-align:center" class="subtle">You're all caught up</div>`;
    return;
  }
  listEl.innerHTML = notificationsList
    .map(
      n => `<div class="notif-item ${n.read ? "" : "unread"}" data-notif-id="${n.id}" data-notif-link="${escapeHtml(n.link || "paynudge")}" tabindex="0" role="button">
        <div style="display:flex;justify-content:space-between;gap:6px;align-items:center">
          <strong style="font-size:11px">${escapeHtml(n.title)}</strong>
          <span class="subtle" style="font-size:9px">${escapeHtml(String(n.createdAt || "").slice(11, 16))}</span>
        </div>
        <div class="subtle" style="margin-top:3px">${escapeHtml(n.body)}</div>
        ${n.meta?.waUrl ? `<a class="view-link-btn" href="${escapeHtml(n.meta.waUrl)}" target="_blank" rel="noopener" style="margin-top:6px" data-notif-wa="1">Open in WhatsApp ${icon("external-link")}</a>` : ""}
      </div>`
    )
    .join("");
  refreshIcons();
}

async function fetchNotifications() {
  if (document.documentElement.dataset.backend !== "connected") {
    renderNotifications();
    return;
  }
  try {
    const res = await apiRequest("/api/notifications");
    if (res && Array.isArray(res.items)) {
      notificationsList.splice(0, notificationsList.length, ...res.items);
      renderNotifications();
    }
  } catch {
    // ignore transient poll errors
  }
}

function setNotifDropdownOpen(open) {
  const dd = $("#notifDropdown");
  const btn = $("#notifyBtn");
  isNotifOpen = Boolean(open);
  if (dd) dd.hidden = !isNotifOpen;
  if (btn) btn.setAttribute("aria-expanded", String(isNotifOpen));
}

$("#notifyBtn")?.addEventListener("click", e => {
  e.stopPropagation();
  setNotifDropdownOpen(!isNotifOpen);
  if (isNotifOpen) fetchNotifications();
});

$("#notifMarkAllBtn")?.addEventListener("click", async e => {
  e.stopPropagation();
  notificationsList.forEach(n => { n.read = true; });
  renderNotifications();
  if (document.documentElement.dataset.backend === "connected") {
    await apiRequest("/api/notifications/read-all", { method: "POST" }).catch(() => {});
  }
});

$("#notifList")?.addEventListener("click", async e => {
  if (e.target.closest("[data-notif-wa]")) return;
  const item = e.target.closest("[data-notif-id]");
  if (!item) return;
  const id = +item.dataset.notifId;
  const targetPage = item.dataset.notifLink || "paynudge";
  const found = notificationsList.find(n => n.id === id);
  if (found && !found.read) {
    found.read = true;
    renderNotifications();
    if (document.documentElement.dataset.backend === "connected") {
      apiRequest(`/api/notifications/${id}/read`, { method: "PATCH" }).catch(() => {});
    }
  }
  setNotifDropdownOpen(false);
  navigate(targetPage);
});

document.addEventListener("click", e => {
  if (isNotifOpen && $("#notifWrap") && !$("#notifWrap").contains(e.target)) {
    setNotifDropdownOpen(false);
  }
  const searchWrap = $(".search-global");
  if ($("#globalSearchResults") && searchWrap && !searchWrap.contains(e.target)) {
    $("#globalSearchResults").hidden = true;
  }
});

document.addEventListener("keydown", e => {
  if (e.key === "Escape" && isNotifOpen) {
    setNotifDropdownOpen(false);
    $("#notifyBtn")?.focus();
  }
});

setInterval(fetchNotifications, 15000);

// ---- Top Avatar Account Popover & Auth Lifecycle ----
const topAvatarBtn = $("#topAvatar");
const accountPopover = $("#accountPopover");
const avatarMenuWrap = $("#avatarMenuWrap");
const logoutBtn = $("#logoutBtn");
let isAccountPopoverOpen = false;
let currentAuthUser = null;
let authController = null;

function setAccountPopoverOpen(nextOpen) {
  if (!topAvatarBtn || !accountPopover) return;
  isAccountPopoverOpen = Boolean(nextOpen);
  topAvatarBtn.setAttribute("aria-expanded", String(isAccountPopoverOpen));
  topAvatarBtn.classList.toggle("is-open", isAccountPopoverOpen);
  if (isAccountPopoverOpen) {
    accountPopover.hidden = false;
    void accountPopover.offsetWidth;
    accountPopover.classList.add("open");
  } else {
    accountPopover.classList.remove("open");
    accountPopover.hidden = true;
  }
}

if (topAvatarBtn) {
  topAvatarBtn.addEventListener("click", e => {
    e.stopPropagation();
    setAccountPopoverOpen(!isAccountPopoverOpen);
  });
}

document.addEventListener("click", e => {
  if (!isAccountPopoverOpen) return;
  if (avatarMenuWrap && !avatarMenuWrap.contains(e.target)) {
    setAccountPopoverOpen(false);
  }
});

document.addEventListener("keydown", e => {
  if (e.key === "Escape" && isAccountPopoverOpen) {
    setAccountPopoverOpen(false);
    topAvatarBtn?.focus();
  }
});

if (logoutBtn) {
  logoutBtn.addEventListener("click", () => {
    setAccountPopoverOpen(false);
    const email = currentAuthUser?.email || profile.email || "";
    authController?.signOut(email);
  });
}

let modalAction = null;
function openModal(title, desc, body, action) {
  $("#modalTitle").textContent = title;
  $("#modalDesc").textContent = desc;
  $("#modalBody").innerHTML = body;
  modalAction = action;
  $("#modalBackdrop").classList.add("open");
}

function closeModal() {
  $("#modalBackdrop").classList.remove("open");
}

$("#closeModal").addEventListener("click", closeModal);
$("#cancelModal").addEventListener("click", closeModal);
$("#modalBackdrop").addEventListener("click", e => {
  if (e.target.id === "modalBackdrop") closeModal();
});

$("#invoiceStatusFilter")?.addEventListener("change", renderInvoices);
$("#invoiceClientFilter")?.addEventListener("change", renderInvoices);

$("#runNudgesBtn")?.addEventListener("click", async () => {
  const btn = $("#runNudgesBtn");
  if (document.documentElement.dataset.backend !== "connected") {
    showToast("Server unavailable — connect backend to run nudges");
    return;
  }
  if (btn) btn.disabled = true;
  try {
    const res = await apiRequest("/api/nudges/run", { method: "POST" });
    const refreshed = await apiRequest("/api/invoices");
    if (Array.isArray(refreshed)) {
      invoices.splice(0, invoices.length, ...refreshed);
      renderInvoices();
    }
    showToast(
      `Nudges run: ${res.sent || 0} email, ${res.simulated || 0} sent (simulated), ${res.skipped || 0} skipped`
    );
  } catch (err) {
    showToast(err?.message || "Failed to run nudges");
  } finally {
    if (btn) btn.disabled = false;
  }
});

$("#manageClientsBtn")?.addEventListener("click", () => {
  const renderClientsListHtml = () => {
    if (!clients.length) return `<p class="subtle" style="margin:6px 0 12px">No clients saved yet. Add your first client below.</p>`;
    return `<div style="max-height:170px;overflow:auto;border:1px solid var(--line);border-radius:8px;margin-bottom:12px">
      ${clients
        .map(
          c => `<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 10px;border-bottom:1px solid var(--line);gap:8px">
            <div><div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap"><strong>${escapeHtml(c.name)}</strong>${reliabilityBadgeHtml(c)}</div><div class="subtle">${escapeHtml(c.email || "No email")} · ${escapeHtml(c.phone || "No phone")}</div></div>
            <button type="button" class="table-action" data-edit-client="${c.id}">Edit</button>
          </div>`
        )
        .join("")}
    </div>`;
  };

  let editingClientId = null;
  const openClientsModalBody = () => {
    const html = `
      <div id="clientsListBox">${renderClientsListHtml()}</div>
      <div style="font-size:11px;font-weight:700;margin-bottom:6px" id="clientFormHeading">Add new client</div>
      <label class="modal-field">Client name<input id="cliName" placeholder="e.g. Studio Aarav"></label>
      <label class="modal-field">Email address<input id="cliEmail" type="email" placeholder="accounts@studioaarav.in"></label>
      <label class="modal-field">Indian mobile (+91)<input id="cliPhone" placeholder="+91 9876543210"></label>
      <div class="auth-alert" id="cliError" role="alert" hidden></div>`;
    openModal("PayNudge Clients", "Add, view, or edit freelance client contacts.", html, async () => {
      const name = ($("#cliName")?.value || "").trim();
      const email = ($("#cliEmail")?.value || "").trim();
      const phone = ($("#cliPhone")?.value || "").trim();
      const errEl = $("#cliError");
      if (errEl) errEl.hidden = true;
      const showCliErr = msg => {
        if (errEl) {
          errEl.textContent = msg;
          errEl.hidden = false;
        }
      };
      if (name.length < 2) {
        showCliErr("Client name must be at least 2 characters.");
        return false;
      }
      if (document.documentElement.dataset.backend === "connected") {
        try {
          if (editingClientId) {
            const updated = await apiRequest(`/api/clients/${editingClientId}`, {
              method: "PATCH",
              body: JSON.stringify({ name, email, phone })
            });
            const idx = clients.findIndex(c => c.id === editingClientId);
            if (idx !== -1 && updated) clients[idx] = updated;
            showToast("Client updated");
          } else {
            const created = await apiRequest("/api/clients", {
              method: "POST",
              body: JSON.stringify({ name, email, phone })
            });
            if (created) clients.unshift(created);
            showToast("Client added");
          }
          renderClientFilterOptions();
          return true;
        } catch (err) {
          const firstFieldErr = Object.values(err.fieldErrors || {})[0];
          showCliErr(firstFieldErr || err.message || "Could not save client.");
          return false;
        }
      }
      clients.unshift({ id: Date.now(), name, email, phone });
      renderClientFilterOptions();
      showToast("Client saved locally");
      return true;
    });

    $("#clientsListBox")?.addEventListener("click", e => {
      const btn = e.target.closest("[data-edit-client]");
      if (!btn) return;
      const cli = clients.find(c => c.id === +btn.dataset.editClient);
      if (!cli) return;
      editingClientId = cli.id;
      if ($("#clientFormHeading")) $("#clientFormHeading").textContent = `Editing: ${cli.name}`;
      if ($("#cliName")) $("#cliName").value = cli.name || "";
      if ($("#cliEmail")) $("#cliEmail").value = cli.email || "";
      if ($("#cliPhone")) $("#cliPhone").value = cli.phone || "";
    });
  };
  openClientsModalBody();
});

$("#newInvoice").addEventListener("click", () => {
  const defaultDue = getIsoDateFromNow(new Date(getNow().getTime() + 7 * MS_PER_DAY));
  const clientOptions =
    clients
      .map(c => `<option value="${c.id}">${escapeHtml(c.name)}${c.phone ? ` (${escapeHtml(c.phone)})` : ""}</option>`)
      .join("") + `<option value="__new__">+ Create new client inline</option>`;
  const showInlineByDefault = clients.length === 0;

  openModal(
    "Create invoice",
    "Auto-schedules 4 smart follow-up nudges (due-3, due day, +7d, +15d).",
    `<label class="modal-field">Client<select id="invClientSelect">${clientOptions}</select></label>
     <div id="invClientReliabilityBox" class="subtle" style="margin:-4px 0 8px"></div>
     <div id="invInlineClientBox" ${showInlineByDefault ? "" : "hidden"}>
       <label class="modal-field">New client name<input id="invNewClientName" placeholder="e.g. Kapoor Wedding Films"></label>
       <label class="modal-field">Client email<input id="invNewClientEmail" type="email" placeholder="client@example.com"></label>
       <label class="modal-field">Indian mobile (+91)<input id="invNewClientPhone" placeholder="+91 9876543210"></label>
     </div>
     <label class="modal-field">Project description<input id="invDesc" placeholder="e.g. Wedding Photography Package · Final 50%"></label>
     <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
       <label class="modal-field">Amount (₹ INR)<input id="invAmount" type="number" min="1" placeholder="e.g. 25000"></label>
       <label class="modal-field">Due date<input id="invDue" type="date" value="${defaultDue}"></label>
     </div>
     <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
       <label class="modal-field">Late fee % / month<input id="invRate" type="number" min="0" step="0.5" value="2.0"></label>
       <label class="modal-field">Interest mode<select id="invMode"><option value="contractual">Contractual (%/mo)</option><option value="msmed">MSMED Act (3× Bank Rate)</option></select></label>
     </div>
     <div class="auth-alert" id="invFormError" role="alert" hidden></div>`,
    async () => {
      const selVal = $("#invClientSelect")?.value;
      const isInline = selVal === "__new__" || clients.length === 0;
      const amount = Number($("#invAmount")?.value);
      const dueDate = $("#invDue")?.value;
      const description = ($("#invDesc")?.value || "").trim();
      const lateFeePercentPerMonth = Number($("#invRate")?.value ?? 2);
      const interestMode = $("#invMode")?.value || "contractual";
      const errEl = $("#invFormError");
      if (errEl) errEl.hidden = true;
      const showInvErr = msg => {
        if (errEl) {
          errEl.textContent = msg;
          errEl.hidden = false;
        }
      };

      const payload = {
        amount,
        dueDate,
        description,
        lateFeePercentPerMonth,
        interestMode
      };
      if (isInline) {
        const name = ($("#invNewClientName")?.value || "").trim();
        const email = ($("#invNewClientEmail")?.value || "").trim();
        const phone = ($("#invNewClientPhone")?.value || "").trim();
        if (name.length < 2) {
          showInvErr("Please enter a valid client name (min 2 characters).");
          return false;
        }
        payload.newClient = { name, email, phone };
      } else {
        payload.clientId = Number(selVal);
      }

      if (!Number.isFinite(amount) || amount <= 0 || !dueDate) {
        showInvErr("Please enter a valid positive INR amount and due date.");
        return false;
      }

      if (document.documentElement.dataset.backend === "connected") {
        try {
          const savedInv = await apiRequest("/api/invoices", {
            method: "POST",
            body: JSON.stringify(payload)
          });
          if (savedInv) {
            invoices.unshift(savedInv);
            if (isInline && savedInv.clientId) {
              clients.unshift({
                id: savedInv.clientId,
                name: savedInv.client,
                email: payload.newClient?.email || "",
                phone: payload.newClient?.phone || ""
              });
            }
            renderClientFilterOptions();
            renderInvoices();
            showToast(`Invoice ${savedInv.invoiceNumber || "#WS-" + savedInv.id} created (4 nudges scheduled)`);
            return true;
          }
        } catch (err) {
          const firstFieldErr = Object.values(err.fieldErrors || {})[0];
          showInvErr(firstFieldErr || err.message || "Could not create invoice.");
          return false;
        }
      }

      const nextId = Math.max(100, ...invoices.map(i => i.id)) + 1;
      const clientName = isInline
        ? payload.newClient.name
        : clients.find(c => c.id === payload.clientId)?.name || "Client";
      invoices.unshift({
        id: nextId,
        invoiceNumber: `PN-${getNow().getUTCFullYear()}-${nextId}`,
        client: clientName,
        description,
        amount,
        dueDate,
        lateFeePercentPerMonth,
        interestMode,
        status: "Pending"
      });
      renderClientFilterOptions();
      renderInvoices();
      showToast("Invoice created locally");
      return true;
    }
  );

  const updateSelectedClientReliability = val => {
    const inlineBox = $("#invInlineClientBox");
    if (inlineBox) inlineBox.hidden = val !== "__new__";
    const relBox = $("#invClientReliabilityBox");
    if (!relBox) return;
    const cli = clients.find(c => String(c.id) === String(val));
    if (!cli || cli.reliabilityScore === undefined) {
      relBox.innerHTML = "";
      return;
    }
    const hint = cli.reliabilitySuggestion
      ? `<span style="display:block;margin-top:3px;color:${cli.reliabilityBadge === "Risky" ? "#b91c1c" : "#a16207"}">${escapeHtml(cli.reliabilitySuggestion)}</span>`
      : "";
    relBox.innerHTML = `${reliabilityBadgeHtml(cli)}${hint}`;
  };
  updateSelectedClientReliability($("#invClientSelect")?.value);
  $("#invClientSelect")?.addEventListener("change", e => updateSelectedClientReliability(e.target.value));
});

$("#confirmModal").addEventListener("click", async () => {
  if (modalAction) {
    const ok = await modalAction();
    if (ok) closeModal();
  }
});

renderRecommended();
renderAllJobs();
renderSaved();
renderApplications();
renderInvoices();
renderProfile();
refreshIcons();

function playOverviewEntrance() {
  const initialSection = $("#page-paynudge") || $("#page-overview");
  const initialOverviewItems = getSectionRevealItems(initialSection);
  if (initialOverviewItems.length) {
    applyRevealItems(initialOverviewItems, "down", {
      stepMs: 36,
      maxTotalMs: 560,
      cleanupMs: 1280
    });
  }
}

async function refreshPayNudgeWorkspace() {
  if (document.documentElement.dataset.backend !== "connected") return;
  const [srvSettings, srvClients, srvInvoices, srvProfile] = await Promise.all([
    apiRequest("/api/app-settings"),
    apiRequest("/api/clients"),
    apiRequest("/api/invoices"),
    apiRequest("/api/profile")
  ]);
  if (srvSettings && typeof srvSettings.demoOffsetDays === "number") {
    demoOffsetDays = srvSettings.demoOffsetDays;
    if (typeof srvSettings.bankRate === "number") {
      bankRate = srvSettings.bankRate;
      if ($("#bankRateInput")) $("#bankRateInput").value = String(bankRate);
    }
    if (typeof srvSettings.hasUdyam === "boolean") {
      hasUdyam = srvSettings.hasUdyam;
      if ($("#udyamToggle")) $("#udyamToggle").checked = hasUdyam;
    }
    renderSimulatedDateBanner();
  }
  if (Array.isArray(srvClients)) {
    clients.splice(0, clients.length, ...srvClients);
    renderClientFilterOptions();
  }
  if (Array.isArray(srvInvoices)) {
    invoices.splice(0, invoices.length, ...srvInvoices);
    renderClientFilterOptions();
    renderInvoices();
  }
  if (srvProfile && srvProfile.name) {
    profile = { ...profile, ...srvProfile };
    renderProfile();
  }
}

async function applyDemoOffsetDays(nextOffset) {
  demoOffsetDays = nextOffset;
  renderSimulatedDateBanner();
  if (document.documentElement.dataset.backend === "connected") {
    try {
      await apiRequest("/api/app-settings", {
        method: "PATCH",
        body: JSON.stringify({ demoOffsetDays: nextOffset })
      });
      await refreshPayNudgeWorkspace();
    } catch (err) {
      console.warn("Demo Mode update failed:", err);
    }
  } else {
    renderInvoices();
  }
  showToast(demoOffsetDays > 0 ? `Simulated clock: ${formatSimulatedDate(getNow())} (+${demoOffsetDays}d)` : "Demo clock reset to live date");
}

$("#demoModeToggle")?.addEventListener("change", e => {
  applyDemoOffsetDays(e.target.checked ? 7 : 0);
});

$("#demoModeBanner")?.addEventListener("click", e => {
  const ffBtn = e.target.closest("[data-ff-days]");
  if (!ffBtn) return;
  const val = ffBtn.dataset.ffDays;
  const nextOffset = val === "reset" ? 0 : demoOffsetDays + Number(val || 0);
  applyDemoOffsetDays(nextOffset);
});

async function resetDemoWorkspaceData() {
  const btn = $("#resetDemoBtn");
  if (document.documentElement.dataset.backend !== "connected") {
    showToast("Server unavailable — start backend to seed Riya's data");
    return;
  }
  if (btn) btn.disabled = true;
  try {
    const res = await apiRequest("/api/demo/reset", { method: "POST" });
    await refreshPayNudgeWorkspace();
    showToast(`Reset complete: ${res.persona} (${res.clientsCount} clients, ₹${Number(res.totalStuckPrincipal).toLocaleString("en-IN")} stuck)`);
  } catch (err) {
    showToast(err?.message || "Could not reset demo data");
  } finally {
    if (btn) btn.disabled = false;
  }
}

$("#resetDemoBtn")?.addEventListener("click", resetDemoWorkspaceData);

$("#demoScriptPanel")?.addEventListener("click", async e => {
  const stepBtn = e.target.closest("[data-demo-step]");
  if (!stepBtn) return;
  const step = Number(stepBtn.dataset.demoStep);
  if (step === 1) {
    await resetDemoWorkspaceData();
  } else if (step === 2) {
    const targetInv = invoices.find(i => i.interestMode === "msmed") || invoices.find(i => i.status === "Overdue") || invoices[0];
    if (targetInv) $(`[data-details-inv="${targetInv.id}"]`)?.click();
    else showToast("Run Step 1 first to seed Riya's invoices");
  } else if (step === 3) {
    await applyDemoOffsetDays(demoOffsetDays + 7);
  } else if (step === 4) {
    $("#runNudgesBtn")?.click();
    const targetInv = invoices.find(i => i.status === "Overdue") || invoices[0];
    if (targetInv) setTimeout(() => $(`[data-nudges="${targetInv.id}"]`)?.click(), 450);
  } else if (step === 5) {
    const targetInv = invoices.find(i => i.status !== "Paid" && i.publicToken) || invoices[0];
    if (targetInv?.publicToken) {
      window.open(`/pay/${encodeURIComponent(targetInv.publicToken)}`, "_blank", "noopener");
      showToast("Opened public /pay/[token] mobile checkout");
    } else {
      showToast("Create or seed an invoice first");
    }
  } else if (step === 6) {
    await refreshPayNudgeWorkspace();
    const awaiting = invoices.find(i => i.status === "Awaiting Confirmation") || invoices.find(i => i.status !== "Paid");
    if (awaiting) {
      $(`[data-paid-inv="${awaiting.id}"]`)?.click();
    } else {
      showToast("All invoices are already paid!");
    }
  }
});

function applyServerJobs(serverJobs) {
  if (!Array.isArray(serverJobs) || !serverJobs.length) return;
  jobs.splice(0, jobs.length, ...serverJobs);
  const sources = [...new Set(serverJobs.map(j => j.source))];
  const label = document.getElementById("jobsSourceLabel");
  if (label) {
    label.innerHTML = `<span class="live-dot"></span> Live: ${escapeHtml(sources.join(", "))}`;
  }
  renderRecommended();
  renderAllJobs();
  renderSaved();
}

async function refreshJobsForCurrentUser() {
  try {
    const serverJobs = await apiRequest("/api/jobs");
    applyServerJobs(serverJobs);
    refreshIcons();
  } catch (error) {
    console.warn("Could not refresh jobs for signed-in user:", error);
  }
}

$("#udyamToggle")?.addEventListener("change", async e => {
  hasUdyam = Boolean(e.target.checked);
  if (document.documentElement.dataset.backend === "connected") {
    try {
      await apiRequest("/api/app-settings", {
        method: "PATCH",
        body: JSON.stringify({ hasUdyam })
      });
    } catch (err) {
      console.warn("Udyam setting update failed:", err);
    }
  }
  showToast(hasUdyam ? "Udyam registration enabled (MSMED mode active)" : "Udyam registration disabled");
});

$("#bankRateInput")?.addEventListener("change", async e => {
  const nextRate = Number(e.target.value);
  if (!Number.isFinite(nextRate) || nextRate < 0) return;
  bankRate = nextRate;
  if (document.documentElement.dataset.backend === "connected") {
    try {
      await apiRequest("/api/app-settings", {
        method: "PATCH",
        body: JSON.stringify({ bankRate })
      });
      const refreshed = await apiRequest("/api/invoices");
      if (Array.isArray(refreshed)) {
        invoices.splice(0, invoices.length, ...refreshed);
      }
    } catch (err) {
      console.warn("Bank rate update failed:", err);
    }
  }
  renderInvoices();
  showToast(`RBI bank rate updated to ${bankRate}% p.a.`);
});

if (typeof window.initWorkSphereAuthUI === "function") {
  authController = window.initWorkSphereAuthUI({
    onAuthenticated(user) {
      currentAuthUser = user || null;
      if (user?.profile) {
        profile = { ...profile, ...user.profile };
      } else if (user) {
        profile = { ...profile, name: user.name || profile.name, email: user.email || profile.email };
      }
      renderProfile();
      renderRecommended();
      renderAllJobs();
      renderSaved();
      renderApplications();
      renderInvoices();
      renderSimulatedDateBanner();
      refreshIcons();
      setViewMode("scroll-flow");
      $$(".standalone-page").forEach(p => p.classList.remove("active-page"));
      setActiveNavState("paynudge");
      window.scrollTo({ top: 0, behavior: "auto" });
      playOverviewEntrance();
      scheduleScrollSync();
      if (user && !user.isDemo && typeof getAuthToken === "function" && getAuthToken()) {
        refreshJobsForCurrentUser();
      }
    },
    onSignedOut() {
      currentAuthUser = null;
      setAccountPopoverOpen(false);
    },
    showToast,
    refreshIcons
  });
} else {
  document.body.dataset.authState = "signed-in";
  const shell = $("#appShell");
  if (shell) shell.hidden = false;
  setActiveNavState("paynudge");
  renderSimulatedDateBanner();
  playOverviewEntrance();
  scheduleScrollSync();
}

function hydrateAppSettingsUI(srvSettings) {
  if (!srvSettings) return;
  if (typeof srvSettings.demoOffsetDays === "number") demoOffsetDays = srvSettings.demoOffsetDays;
  if (typeof srvSettings.bankRate === "number") {
    bankRate = srvSettings.bankRate;
    if ($("#bankRateInput")) $("#bankRateInput").value = String(bankRate);
  }
  if (typeof srvSettings.hasUdyam === "boolean") {
    hasUdyam = srvSettings.hasUdyam;
    if ($("#udyamToggle")) $("#udyamToggle").checked = hasUdyam;
  }
  if ($("#notifyAppUpdatesToggle") && typeof srvSettings.notifyApplicationUpdates === "boolean") {
    $("#notifyAppUpdatesToggle").checked = srvSettings.notifyApplicationUpdates;
  }
  if ($("#notifyInAppToggle") && typeof srvSettings.notifyInApp === "boolean") {
    $("#notifyInAppToggle").checked = srvSettings.notifyInApp;
  }
  if ($("#notifyEmailToggle") && typeof srvSettings.notifyEmail === "boolean") {
    $("#notifyEmailToggle").checked = srvSettings.notifyEmail;
  }
  if ($("#notifyWhatsappToggle") && typeof srvSettings.notifyWhatsapp === "boolean") {
    $("#notifyWhatsappToggle").checked = srvSettings.notifyWhatsapp;
  }
  if ($("#notifyEmailInput") && typeof srvSettings.notifyEmailAddress === "string") {
    $("#notifyEmailInput").value = srvSettings.notifyEmailAddress;
  }
  if ($("#notifyWhatsappInput") && typeof srvSettings.notifyWhatsappPhone === "string") {
    $("#notifyWhatsappInput").value = srvSettings.notifyWhatsappPhone;
  }
  renderSimulatedDateBanner();
}

async function saveNotificationSettings(patch, okMsg) {
  if (document.documentElement.dataset.backend !== "connected") {
    showToast("Settings saved locally");
    return;
  }
  try {
    const updated = await apiRequest("/api/app-settings", {
      method: "PATCH",
      body: JSON.stringify(patch)
    });
    hydrateAppSettingsUI(updated);
    if (okMsg) showToast(okMsg);
  } catch (err) {
    showToast(err?.message || "Invalid notification setting");
  }
}

$("#notifyAppUpdatesToggle")?.addEventListener("change", e =>
  saveNotificationSettings({ notifyApplicationUpdates: e.target.checked }, "Application alert preference saved")
);
$("#notifyInAppToggle")?.addEventListener("change", e =>
  saveNotificationSettings({ notifyInApp: e.target.checked }, "In-app notification preference saved")
);
$("#notifyEmailToggle")?.addEventListener("change", e =>
  saveNotificationSettings({ notifyEmail: e.target.checked }, "Email alert preference saved")
);
$("#notifyWhatsappToggle")?.addEventListener("change", e =>
  saveNotificationSettings({ notifyWhatsapp: e.target.checked }, "WhatsApp alert preference saved")
);
$("#notifyEmailInput")?.addEventListener("change", e =>
  saveNotificationSettings({ notifyEmailAddress: e.target.value }, "Notification email saved")
);
$("#notifyWhatsappInput")?.addEventListener("change", e =>
  saveNotificationSettings({ notifyWhatsappPhone: e.target.value }, "WhatsApp number saved")
);

// ---- Backend connection layer ----
// The UI keeps demo data available if the API server is offline.
(async function connectWorkSphereBackend() {
  const badge = document.getElementById("backendStatus");
  const online = await checkBackend();
  if (badge) {
    badge.textContent = online ? "API connected" : "Offline · Local preview";
    badge.classList.toggle("connected", online);
    badge.classList.toggle("offline", !online);
  }
  renderSimulatedDateBanner();
  if (!online) return;
  isInvoicesLoading = true;
  renderInvoices();
  try {
    const settled = await Promise.allSettled([
      apiRequest("/api/health"),
      apiRequest("/api/jobs"),
      apiRequest("/api/applications"),
      apiRequest("/api/invoices"),
      apiRequest("/api/profile"),
      apiRequest("/api/app-settings"),
      apiRequest("/api/clients")
    ]);
    const health = settled[0].status === "fulfilled" ? settled[0].value : null;
    const serverJobs = settled[1].status === "fulfilled" ? settled[1].value : null;
    const serverApps = settled[2].status === "fulfilled" ? settled[2].value : null;
    const serverInvoices = settled[3].status === "fulfilled" ? settled[3].value : null;
    const serverProfile = settled[4].status === "fulfilled" ? settled[4].value : null;
    const serverSettings = settled[5].status === "fulfilled" ? settled[5].value : null;
    const serverClients = settled[6].status === "fulfilled" ? settled[6].value : null;
    geminiAvailable = Boolean(health?.geminiAvailable);
    hydrateAppSettingsUI(serverSettings);
    if (Array.isArray(serverClients)) {
      clients.splice(0, clients.length, ...serverClients);
      renderClientFilterOptions();
    }
    isInvoicesLoading = false;
    applyServerJobs(serverJobs);
    if (Array.isArray(serverApps)) {
      applications.splice(0, applications.length, ...serverApps);
      renderApplications();
    }
    if (Array.isArray(serverInvoices)) {
      invoices.splice(0, invoices.length, ...serverInvoices);
      renderClientFilterOptions();
      renderInvoices();
    } else {
      renderInvoices();
    }
    await fetchNotifications();
    const hasAuthToken = typeof getAuthToken === "function" && Boolean(getAuthToken());
    if (serverProfile && serverProfile.name && !hasAuthToken && (!currentAuthUser || currentAuthUser.isDemo)) {
      profile = serverProfile;
      renderProfile();
    }
    if (health?.integrations?.resumeAI) {
      const providerBadge = document.getElementById("analysisProvider");
      if (providerBadge) {
        providerBadge.innerHTML = `${icon("sparkles")} ${escapeHtml(health.integrations.resumeAI)}`;
        refreshIcons();
      }
    }
  } catch (error) {
    console.warn("Could not load backend data; using demo data.", error);
  } finally {
    scheduleScrollSync();
  }
})();
