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

const invoices = [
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

function renderInvoices() {
  $("#invoiceRows").innerHTML = invoices.length
    ? invoices
        .map(inv => {
          const cls = inv.status === "Overdue" ? "overdue" : inv.status === "Paid" ? "paid" : "pending";
          const actionHtml =
            inv.status === "Paid"
              ? `<div class="action-group"><span class="subtle">Completed</span><button class="table-action danger" data-del-inv="${inv.id}">Delete</button></div>`
              : `<div class="action-group"><button class="table-action nudge-btn" data-nudge="${inv.id}">Draft nudge</button><button class="table-action success" data-paid-inv="${inv.id}">Mark paid</button><button class="table-action danger" data-del-inv="${inv.id}">Delete</button></div>`;
          return `<tr><td><strong>#WS-${inv.id}</strong></td><td>${escapeHtml(inv.client)}</td><td>₹${Number(inv.amount).toLocaleString("en-IN")}</td><td>${escapeHtml(formatDateDisplay(inv.dueDate))}</td><td><span class="status ${cls}">${escapeHtml(inv.status)}</span></td><td>${actionHtml}</td></tr>`;
        })
        .join("")
    : `<tr><td colspan="6" style="text-align:center;padding:28px">No invoices yet. Click "Create invoice" to add one.</td></tr>`;

  const recoverableList = invoices.filter(i => i.status !== "Paid");
  const paidList = invoices.filter(i => i.status === "Paid");
  const overdueList = invoices.filter(i => i.status === "Overdue");

  const recoverableSum = recoverableList.reduce((acc, i) => acc + Number(i.amount), 0);
  const paidSum = paidList.reduce((acc, i) => acc + Number(i.amount), 0);
  const overdueSum = overdueList.reduce((acc, i) => acc + Number(i.amount), 0);

  $("#payRecoverableAmount").textContent = `₹${recoverableSum.toLocaleString("en-IN")}`;
  $("#payRecoverableFoot").textContent = `Across ${recoverableList.length} pending ${recoverableList.length === 1 ? "invoice" : "invoices"}`;
  $("#payPaidAmount").textContent = `₹${paidSum.toLocaleString("en-IN")}`;
  $("#payPaidFoot").textContent = `${paidList.length} ${paidList.length === 1 ? "invoice" : "invoices"} paid`;
  $("#payOverdueAmount").textContent = `₹${overdueSum.toLocaleString("en-IN")}`;
  $("#payOverdueFoot").innerHTML = `<span class="warning-text">${overdueList.length} ${overdueList.length === 1 ? "invoice" : "invoices"}</span> needs follow-up`;

  $("#overviewPendingAmount").textContent = `₹${recoverableSum.toLocaleString("en-IN")}`;
  $("#overviewPendingFoot").innerHTML = `<span class="warning-text">${recoverableList.length} ${recoverableList.length === 1 ? "invoice" : "invoices"}</span> awaiting payment`;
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
  $("#profileAvatar").textContent = initials;
  $("#profileHeadingName").textContent = fullName;
  $("#profileHeadingMeta").textContent = `${profile.education || ""} · ${profile.preferredRole || ""}`;
  $("#analysisName").textContent = `Analysis for ${fullName}`;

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

function renderResumeAnalysis(result) {
  $("#analysisScore").textContent = result.score;
  $("#analysisProvider").innerHTML = `${icon("sparkles")} ${escapeHtml(result.provider || "ATS ready")}`;
  const skills = result.skillsDetected || [];
  $("#analysisSkillsCount").textContent = `${skills.length} detected${skills.length ? ` (${skills.slice(0, 4).join(", ")})` : ""}`;
  $("#analysisProjectsCount").textContent = `${result.projectsCount ?? 0} detected`;
  $("#analysisImprovement").textContent = result.improvement || "Add measurable outcomes";
  $("#analysisSummary").textContent = result.summary || "Resume analyzed.";
  refreshIcons();
}

async function runResumeAnalysis(text, fileName) {
  if (!text || !text.trim()) {
    showToast("Paste resume text or choose a readable TXT/MD file");
    return;
  }
  if (document.documentElement.dataset.backend === "connected") {
    try {
      const result = await apiRequest("/api/resume/analyze", {
        method: "POST",
        body: JSON.stringify({ text, fileName })
      });
      renderResumeAnalysis(result);
      showToast(`Resume analyzed via ${result.provider}`);
      return;
    } catch (err) {
      console.warn("Backend resume analysis failed, using local fallback", err);
    }
  }
  const tokens = ["Python", "SQL", "JavaScript", "React", "Excel", "Power BI", "Node.js", "HTML", "CSS"];
  const found = tokens.filter(t => text.toLowerCase().includes(t.toLowerCase()));
  renderResumeAnalysis({
    provider: "Offline Preview",
    score: Math.min(92, 55 + found.length * 6),
    skillsDetected: found,
    projectsCount: /project/i.test(text) ? 2 : 1,
    improvement: "Add measurable outcomes to bullet points",
    summary: `Offline scan found ${found.length} matching skills.`
  });
  showToast("Resume analyzed locally");
}

const scrollSpy = window.WorkSphereScrollSpy;
let viewMode = "scroll-flow";
let activePage = "overview";
let scrollLockUntil = 0;
let scrollRafPending = false;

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
  updateScrollProgress();
  if (Date.now() < scrollLockUntil) return;

  const sections = $$(".scroll-section").map(el => ({
    id: el.dataset.scrollPage,
    top: el.getBoundingClientRect().top + window.scrollY
  }));

  const resolved = scrollSpy.resolveActiveSection({
    scrollY: window.scrollY,
    viewportHeight: window.innerHeight,
    documentHeight: document.documentElement.scrollHeight,
    sections,
    headerOffset: getHeaderOffset()
  });

  if (resolved && resolved !== activePage) {
    setActiveNavState(resolved);
  }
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
    window.scrollTo({ top: 0, behavior: options.instant ? "auto" : "smooth" });
  }

  $("#sidebar").classList.remove("open");
}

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
    const states = ["Submitted", "In review", "Interview", "Offer", "Rejected"];
    a.status = states[(states.indexOf(a.status) + 1) % states.length];
    renderApplications();
    if (document.documentElement.dataset.backend === "connected") {
      apiRequest(`/api/applications/${a.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: a.status })
      }).catch(err => console.warn("Backend status update failed", err));
    }
    showToast("Application status updated");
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
    openModal(
      "Payment reminder & UPI QR",
      `Review reminder for #WS-${inv.id} (${inv.client}).`,
      `<div class="notice">${escapeHtml(draftText)}</div>
      <div style="text-align:center;margin:12px 0"><img src="${escapeHtml(qrUrl)}" alt="UPI QR" style="width:130px;height:130px;border-radius:8px;border:1px solid var(--line);background:#fff;padding:6px"></div>
      <p class="subtle" style="word-break:break-all"><strong>UPI Link:</strong> ${escapeHtml(upiLink)}</p>
      <label class="modal-field">Send via Resend Email (optional)<input id="nudgeEmail" type="email" placeholder="client@example.com"></label>`,
      async () => {
        const toEmail = $("#nudgeEmail")?.value?.trim();
        if (toEmail && document.documentElement.dataset.backend === "connected") {
          try {
            const sendRes = await apiRequest(`/api/invoices/${inv.id}/reminder-draft`, {
              method: "POST",
              body: JSON.stringify({ toEmail, upiId: savedUpi })
            });
            if (sendRes?.sent) {
              showToast(`Reminder email sent to ${toEmail}`);
              return true;
            }
          } catch (err) {
            console.warn("Email send failed", err);
          }
        }
        try {
          await navigator.clipboard?.writeText(`${draftText}\n\nPay via UPI: ${upiLink}`);
        } catch {
          // clipboard may be blocked in non-HTTPS contexts
        }
        showToast(toEmail ? "Copied draft (add RESEND_API_KEY to send emails)" : "Reminder draft & UPI link copied");
        return true;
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

$("#globalSearch").addEventListener("keydown", e => {
  if (e.key === "Enter") {
    navigate("find-jobs");
    $("#jobSearch").value = e.target.value;
    renderAllJobs();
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
      $("#resumeText").value = readable.slice(0, 6000);
      await runResumeAnalysis(readable, f.name);
    } else {
      showToast("Could not extract enough text — paste resume text below");
    }
  } catch {
    showToast("File selected — paste resume text below to analyze");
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

$("#notifyBtn").addEventListener("click", () => showToast("You are all caught up!"));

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

$("#newInvoice").addEventListener("click", () =>
  openModal(
    "Create a new invoice",
    "Add invoice details to your PayNudge workspace.",
    `<label class="modal-field">Client name<input id="invClient" placeholder="e.g. Bright Studio"></label><label class="modal-field">Invoice amount (₹)<input id="invAmount" type="number" min="1" placeholder="e.g. 12000"></label><label class="modal-field">Due date<input id="invDue" type="date"></label>`,
    async () => {
      const c = $("#invClient").value.trim();
      const a = Number($("#invAmount").value);
      const d = $("#invDue").value;
      if (!c || !Number.isFinite(a) || a <= 0 || !d) {
        showToast("Please fill all invoice details");
        return false;
      }
      const nextId = Math.max(100, ...invoices.map(i => i.id)) + 1;
      const newInv = { id: nextId, client: c, amount: a, dueDate: d, status: "Pending" };
      invoices.unshift(newInv);
      renderInvoices();

      if (document.documentElement.dataset.backend === "connected") {
        try {
          const savedInv = await apiRequest("/api/invoices", {
            method: "POST",
            body: JSON.stringify({ client: c, amount: a, dueDate: d })
          });
          if (savedInv && savedInv.id) {
            newInv.id = savedInv.id;
            renderInvoices();
          }
        } catch (err) {
          console.warn("Backend invoice save failed", err);
        }
      }
      showToast("Invoice added");
      return true;
    }
  )
);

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
scheduleScrollSync();

// ---- Backend connection layer ----
// The UI keeps demo data available if the API server is offline.
(async function connectWorkSphereBackend() {
  const badge = document.getElementById("backendStatus");
  const online = await checkBackend();
  if (badge) {
    badge.textContent = online ? "API connected" : "Demo mode";
    badge.classList.toggle("connected", online);
  }
  if (!online) return;
  try {
    const [health, serverJobs, serverApps, serverInvoices, serverProfile] = await Promise.all([
      apiRequest("/api/health"),
      apiRequest("/api/jobs"),
      apiRequest("/api/applications"),
      apiRequest("/api/invoices"),
      apiRequest("/api/profile")
    ]);
    if (Array.isArray(serverJobs) && serverJobs.length) {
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
    if (Array.isArray(serverApps)) {
      applications.splice(0, applications.length, ...serverApps);
      renderApplications();
    }
    if (Array.isArray(serverInvoices)) {
      invoices.splice(0, invoices.length, ...serverInvoices);
      renderInvoices();
    }
    if (serverProfile && serverProfile.name) {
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
