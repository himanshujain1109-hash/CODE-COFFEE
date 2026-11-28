import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  SCROLL_FLOW_PAGES,
  getPageMeta,
  isScrollFlowPage,
  resolveActiveSection,
  computeScrollProgress
} = require("./scroll-spy.js");

const mockSections = [
  { id: "overview", top: 80 },
  { id: "find-jobs", top: 920 },
  { id: "saved", top: 1680 },
  { id: "applications", top: 2220 },
  { id: "paynudge", top: 2820 },
  { id: "resume", top: 3480 }
];

test("scroll flow includes workspace and freelancer tools tabs in order, excluding preferences", () => {
  assert.deepEqual(SCROLL_FLOW_PAGES, [
    "overview",
    "find-jobs",
    "saved",
    "applications",
    "paynudge",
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
  assert.equal(getPageMeta("paynudge").groupLabel, "Freelancer Tools");
  assert.equal(getPageMeta("resume").group, "freelancer");
  assert.equal(getPageMeta("profile").groupLabel, "Preferences");
  assert.equal(getPageMeta("settings").group, "preferences");
});

test("resolveActiveSection transitions sequentially from overview through workspace and freelancer tools", () => {
  const viewportHeight = 900;
  const documentHeight = 4100;

  assert.equal(
    resolveActiveSection({ scrollY: 0, viewportHeight, documentHeight, sections: mockSections }),
    "overview"
  );
  assert.equal(
    resolveActiveSection({ scrollY: 700, viewportHeight, documentHeight, sections: mockSections }),
    "find-jobs"
  );
  assert.equal(
    resolveActiveSection({ scrollY: 1460, viewportHeight, documentHeight, sections: mockSections }),
    "saved"
  );
  assert.equal(
    resolveActiveSection({ scrollY: 2020, viewportHeight, documentHeight, sections: mockSections }),
    "applications"
  );
  assert.equal(
    resolveActiveSection({ scrollY: 2620, viewportHeight, documentHeight, sections: mockSections }),
    "paynudge"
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
