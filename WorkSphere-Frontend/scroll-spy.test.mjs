import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  SCROLL_FLOW_PAGES,
  getPageMeta,
  isScrollFlowPage,
  resolveActiveSection,
  computeScrollProgress,
  detectScrollDirection,
  computeStaggerDelays
} = require("./scroll-spy.js");

const mockSections = [
  { id: "paynudge", top: 80 },
  { id: "overview", top: 820 },
  { id: "find-jobs", top: 1620 },
  { id: "saved", top: 2380 },
  { id: "applications", top: 2920 },
  { id: "resume", top: 3480 }
];

test("scroll flow includes workspace and freelancer tools tabs in order, excluding preferences", () => {
  assert.deepEqual(SCROLL_FLOW_PAGES, [
    "paynudge",
    "overview",
    "find-jobs",
    "saved",
    "applications",
    "resume"
  ]);
  assert.equal(isScrollFlowPage("overview"), true);
  assert.equal(isScrollFlowPage("paynudge"), true);
  assert.equal(isScrollFlowPage("resume"), true);
  assert.equal(isScrollFlowPage("profile"), false);
  assert.equal(isScrollFlowPage("settings"), false);
});

test("page metadata reports correct group labels for workspace, freelancer tools, and preferences", () => {
  assert.equal(getPageMeta("overview").groupLabel, "Workspace");
  assert.equal(getPageMeta("applications").group, "workspace");
  assert.equal(getPageMeta("paynudge").label, "Paycheck");
  assert.equal(getPageMeta("paynudge").groupLabel, "Paycheck Hero");
  assert.equal(getPageMeta("resume").group, "freelancer");
  assert.equal(getPageMeta("profile").groupLabel, "Preferences");
  assert.equal(getPageMeta("settings").group, "preferences");
});

test("resolveActiveSection transitions sequentially from paynudge through workspace and freelancer tools", () => {
  const viewportHeight = 900;
  const documentHeight = 4100;

  assert.equal(
    resolveActiveSection({ scrollY: 0, viewportHeight, documentHeight, sections: mockSections }),
    "paynudge"
  );
  assert.equal(
    resolveActiveSection({ scrollY: 620, viewportHeight, documentHeight, sections: mockSections }),
    "overview"
  );
  assert.equal(
    resolveActiveSection({ scrollY: 1420, viewportHeight, documentHeight, sections: mockSections }),
    "find-jobs"
  );
  assert.equal(
    resolveActiveSection({ scrollY: 2180, viewportHeight, documentHeight, sections: mockSections }),
    "saved"
  );
  assert.equal(
    resolveActiveSection({ scrollY: 2720, viewportHeight, documentHeight, sections: mockSections }),
    "applications"
  );
  assert.equal(
    resolveActiveSection({ scrollY: 3180, viewportHeight, documentHeight, sections: mockSections }),
    "resume"
  );
});

test("resolveActiveSection activates the final section when scrolled to bottom even if short", () => {
  const shortLastSections = [
    { id: "overview", top: 80 },
    { id: "paynudge", top: 1200 },
    { id: "resume", top: 1950 }
  ];
  assert.equal(
    resolveActiveSection({
      scrollY: 1480,
      viewportHeight: 900,
      documentHeight: 2400,
      sections: shortLastSections
    }),
    "resume"
  );
});

test("computeScrollProgress clamps smoothly between 0 and 100", () => {
  assert.equal(computeScrollProgress({ scrollY: 0, viewportHeight: 900, documentHeight: 3900 }), 0);
  assert.equal(computeScrollProgress({ scrollY: 1500, viewportHeight: 900, documentHeight: 3900 }), 50);
  assert.equal(computeScrollProgress({ scrollY: 3200, viewportHeight: 900, documentHeight: 3900 }), 100);
  assert.equal(computeScrollProgress({ scrollY: 0, viewportHeight: 900, documentHeight: 700 }), 0);
});

test("detectScrollDirection identifies downward and upward tab transitions", () => {
  assert.equal(
    detectScrollDirection({ prevPage: "overview", nextPage: "find-jobs", prevScrollY: 0, nextScrollY: 700 }),
    "down"
  );
  assert.equal(
    detectScrollDirection({ prevPage: "applications", nextPage: "saved", prevScrollY: 2000, nextScrollY: 1400 }),
    "up"
  );
  assert.equal(
    detectScrollDirection({ prevPage: "saved", nextPage: "saved", prevScrollY: 1400, nextScrollY: 1450 }),
    null
  );
  assert.equal(
    detectScrollDirection({ prevPage: "profile", nextPage: "overview", prevScrollY: 100, nextScrollY: 0 }),
    "up"
  );
  assert.equal(
    detectScrollDirection({ prevPage: "resume", nextPage: "profile", prevScrollY: 3000, nextScrollY: 0 }),
    "down"
  );
  assert.equal(
    detectScrollDirection({ prevPage: "profile", nextPage: "settings", prevScrollY: 0, nextScrollY: 0 }),
    "down"
  );
  assert.equal(
    detectScrollDirection({ prevPage: "settings", nextPage: "profile", prevScrollY: 0, nextScrollY: 0 }),
    "up"
  );
});

test("computeStaggerDelays cascades top-to-bottom on scroll down and reverses on scroll up", () => {
  assert.deepEqual(
    computeStaggerDelays({ count: 4, direction: "down", stepMs: 50, maxTotalMs: 300 }),
    [0, 50, 100, 150]
  );
  assert.deepEqual(
    computeStaggerDelays({ count: 4, direction: "up", stepMs: 50, maxTotalMs: 300 }),
    [150, 100, 50, 0]
  );
  assert.deepEqual(
    computeStaggerDelays({ count: 1, direction: "up", stepMs: 50, maxTotalMs: 300 }),
    [0]
  );
  assert.deepEqual(
    computeStaggerDelays({ count: 0, direction: "down", stepMs: 50, maxTotalMs: 300 }),
    []
  );
  const capped = computeStaggerDelays({ count: 11, direction: "down", stepMs: 60, maxTotalMs: 300 });
  assert.equal(capped[0], 0);
  assert.ok(capped[capped.length - 1] <= 300);

  const largeList = computeStaggerDelays({ count: 40, direction: "down", stepMs: 45, maxTotalMs: 680 });
  assert.equal(largeList[0], 0);
  assert.equal(largeList[largeList.length - 1], 680);
  assert.ok(largeList[20] > largeList[10]);

  assert.deepEqual(
    computeStaggerDelays({ count: 3, direction: "down", stepMs: 75, maxTotalMs: 720, baseDelayMs: 80 }),
    [80, 155, 230]
  );
  assert.deepEqual(
    computeStaggerDelays({ count: 3, direction: "up", stepMs: 75, maxTotalMs: 720, baseDelayMs: 80 }),
    [230, 155, 80]
  );
});
