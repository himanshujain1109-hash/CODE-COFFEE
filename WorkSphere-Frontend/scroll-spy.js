(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.WorkSphereScrollSpy = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const PAGE_META = {
    overview: {
      label: "Overview",
      group: "workspace",
      groupLabel: "Workspace",
      scrollable: true
    },
    "find-jobs": {
      label: "Find opportunities",
      group: "workspace",
      groupLabel: "Workspace",
      scrollable: true
    },
    saved: {
      label: "Saved jobs",
      group: "workspace",
      groupLabel: "Workspace",
      scrollable: true
    },
    applications: {
      label: "Applications",
      group: "workspace",
      groupLabel: "Workspace",
      scrollable: true
    },
    paynudge: {
      label: "PayNudge",
      group: "freelancer",
      groupLabel: "Freelancer Tools",
      scrollable: true
    },
    resume: {
      label: "Resume analyzer",
      group: "freelancer",
      groupLabel: "Freelancer Tools",
      scrollable: true
    },
    profile: {
      label: "My profile",
      group: "preferences",
      groupLabel: "Preferences",
      scrollable: false
    },
    settings: {
      label: "Settings",
      group: "preferences",
      groupLabel: "Preferences",
      scrollable: false
    }
  };

  const SCROLL_FLOW_PAGES = Object.keys(PAGE_META).filter(
    key => PAGE_META[key].scrollable
  );

  function getPageMeta(page) {
    return PAGE_META[page] || PAGE_META.overview;
  }

  function isScrollFlowPage(page) {
    return Boolean(PAGE_META[page] && PAGE_META[page].scrollable);
  }

  function resolveActiveSection({
    scrollY = 0,
    viewportHeight = 900,
    documentHeight = 0,
    sections = [],
    headerOffset = 84,
    topThreshold = 24,
    bottomThreshold = 28
  }) {
    if (!Array.isArray(sections) || sections.length === 0) {
      return "overview";
    }

    const ordered = [...sections].sort((a, b) => a.top - b.top);
    const safeScrollY = Math.max(0, Number(scrollY) || 0);
    const safeViewport = Math.max(1, Number(viewportHeight) || 900);
    const safeDocHeight = Math.max(0, Number(documentHeight) || 0);

    if (safeScrollY <= topThreshold) {
      return ordered[0].id;
    }

    if (
      safeDocHeight > safeViewport &&
      safeScrollY + safeViewport >= safeDocHeight - bottomThreshold
    ) {
      return ordered[ordered.length - 1].id;
    }

    const anchorLine =
      safeScrollY +
      Math.max(0, Number(headerOffset) || 0) +
      Math.min(180, Math.round(safeViewport * 0.24));

    let activeId = ordered[0].id;
    for (const section of ordered) {
      if (section.top <= anchorLine) {
        activeId = section.id;
      } else {
        break;
      }
    }
    return activeId;
  }

  function computeScrollProgress({
    scrollY = 0,
    viewportHeight = 900,
    documentHeight = 0
  }) {
    const maxScroll = Math.max(0, (Number(documentHeight) || 0) - (Number(viewportHeight) || 0));
    if (maxScroll <= 0) return 0;
    const ratio = (Math.max(0, Number(scrollY) || 0) / maxScroll) * 100;
    return Math.max(0, Math.min(100, Math.round(ratio * 10) / 10));
  }

  return {
    PAGE_META,
    SCROLL_FLOW_PAGES,
    getPageMeta,
    isScrollFlowPage,
    resolveActiveSection,
    computeScrollProgress
  };
});
