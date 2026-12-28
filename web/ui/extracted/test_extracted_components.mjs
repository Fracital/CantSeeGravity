/*
 * Unit tests for extracted Antigravity 2.43.1 Review pane and Aux Side Panel tab bar.
 * Covers realistic state (18 changed files, +352 -81), empty/edge states,
 * XSS/injection escaping, verbatim Tailwind classes, tab sizing constraints,
 * and review_diff_view.js wiring.
 *
 * Plain ASCII punctuation only. Run with:
 *   node web/ui/extracted/test_extracted_components.mjs
 */

import assert from "node:assert/strict";
import {
  VERBATIM_CLASSES,
  buildAuxTabStripTree,
  buildReviewPaneTree,
  renderAuxTabStrip,
  renderAuxTabStripHtml,
  renderExtractedAuxAndReview,
  renderReviewPane,
  renderReviewPaneHtml,
  renderVNodeToDom,
  splitFilePath,
  statusMeta
} from "./review_and_aux_tabs.js";
import {
  renderReviewChangesHtml,
  renderUnifiedDiffHtml
} from "../terminal/review_diff_view.js";

function makeRealisticFiles() {
  const specs = [
    ["web/ui/extracted/review_and_aux_tabs.js", 45, 0, "A"],
    ["web/ui/extracted/test_extracted_components.mjs", 38, 0, "A"],
    ["web/ui/terminal/review_diff_view.js", 22, 18, "M"],
    ["web/ui/shell/shell_hydrate.js", 19, 12, "M"],
    ["web/ui/shell/shell_append.css", 14, 9, "M"],
    ["src/web/csg_js2wasm_chat_host.c", 30, 5, "M"],
    ["src/orchestrator/csg_orch_daemon.c", 26, 7, "M"],
    ["web/ui/terminal/overview_panel.js", 17, 4, "M"],
    ["web/ui/terminal/swarm_panel.js", 15, 3, "M"],
    ["web/ui/sidebar/sidebar.js", 21, 6, "M"],
    ["web/ui/chat/chat_renderer.js", 18, 4, "M"],
    ["web/ui/composer/composer.js", 16, 3, "M"],
    ["web/ui/settings/settings_modal.js", 13, 2, "M"],
    ["web/ui/browser/browser.css", 12, 2, "M"],
    ["web/ui/editor/editor_renderer.js", 11, 2, "M"],
    ["docs/parity/ui-parity-ledger.md", 14, 1, "M"],
    ["parity/verify/verify_dom_diff.mjs", 11, 1, "R"],
    ["README.md", 10, 2, "D"]
  ];
  // Verify exact totals: 18 files, +352, -81
  let addSum = 0;
  let delSum = 0;
  const files = specs.map(([filePath, additions, deletions, status], idx) => {
    addSum += additions;
    delSum += deletions;
    return {
      path: filePath,
      additions,
      deletions,
      status,
      hunks: `@@ -1,2 +1,3 @@\n context line ${idx}\n-old line ${idx}\n+new line ${idx}`
    };
  });
  assert.equal(files.length, 18);
  assert.equal(addSum, 352);
  assert.equal(delSum, 81);
  return files;
}

const realisticFiles = makeRealisticFiles();
const realisticState = {
  activeTabId: "review-1",
  activeFile: "web/ui/extracted/review_and_aux_tabs.js",
  tabs: [
    { id: "overview", title: "Overview", icon: "tab", isPinned: true, isClosable: false },
    { id: "review-1", title: "Review Changes", icon: "review", isClosable: true },
    {
      id: "long-file",
      title: "very_long_filename_that_must_truncate_cleanly_in_the_aux_tab_strip.mjs",
      icon: "file",
      isClosable: true
    },
    { id: "term-1", title: "sh", icon: "terminal", isClosable: true }
  ],
  review: {
    title: "Uncommitted",
    uncommittedCount: 18,
    added: 352,
    removed: 81,
    files: realisticFiles
  }
};

/* 1. Aux side panel tab strip verbatim structure and sizing constraints */
const stripHtml = renderAuxTabStripHtml(realisticState);
assert.ok(stripHtml.includes('data-side-panel-strip="true"'), "Missing data-side-panel-strip");
assert.ok(stripHtml.includes('data-active-tab-id="review-1"'), "Missing active tab id");
assert.ok(stripHtml.includes('data-testid="side-panel-tab-strip-scroller"'), "Missing scroller testid");
assert.ok(stripHtml.includes(VERBATIM_CLASSES.scroller), "Missing verbatim scroller classes");
assert.ok(stripHtml.includes("agy-aux-tab group relative flex shrink-0 max-w-full items-center overflow-hidden rounded-lg"), "Missing verbatim .agy-aux-tab classes");
assert.ok(stripHtml.includes("max-w-[200px] truncate"), "Tabs must cap title width at max-w-[200px] truncate");
assert.ok(stripHtml.includes("agy-aux-tab-title-short pr-[18px]"), "Short closable tab ('sh') must apply agy-aux-tab-title-short");
assert.ok(stripHtml.includes('data-testid="fixed-pin-icon"'), "Pinned tab must render fixed-pin-icon");
assert.ok(stripHtml.includes('aria-current="page"'), "Active tab must set aria-current=page");

// Ensure tabs are NOT stretched wide (no flex-1 or w-full on .agy-aux-tab)
const stripTree = buildAuxTabStripTree(realisticState);
const scrollerNode = stripTree.children[0];
assert.equal(scrollerNode.children.length, 4);
for (const tabNode of scrollerNode.children) {
  const tokens = String(tabNode.attrs.class || "").split(/\s+/);
  assert.ok(tokens.includes("shrink-0"), "Tab must be shrink-0");
  assert.ok(tokens.includes("max-w-full"), "Tab must include verbatim max-w-full");
  assert.ok(!tokens.includes("flex-1"), "Tab must not have flex-1 (causes too-wide tabs)");
  assert.ok(!tokens.includes("w-full"), "Tab must not have w-full (causes too-wide tabs)");
}

/* 2. Review pane realistic state (18 files, +352 -81) */
const reviewHtml = renderReviewPaneHtml(realisticState);
assert.ok(reviewHtml.includes('data-testid="review-changes-header"'), "Missing review header");
assert.ok(reviewHtml.includes(">Uncommitted<"), "Missing Uncommitted header label");
assert.ok(reviewHtml.includes(">18<"), "Missing 18 uncommitted file count badge");
assert.ok(reviewHtml.includes("+352"), "Missing +352 total additions");
assert.ok(reviewHtml.includes("-81"), "Missing -81 total deletions");
assert.ok(reviewHtml.includes('data-testid="review-changes-section-agentEdits"'), "Missing verbatim section testid");
assert.equal((reviewHtml.match(/data-testid="changed-file-row"/g) || []).length, 18, "Expected 18 changed-file-row items");
assert.equal((reviewHtml.match(/data-testid="file-diff-accordion-toggle"/g) || []).length, 18, "Expected 18 accordion toggles");
assert.ok(reviewHtml.includes('data-testid="file-title-name"'), "Missing verbatim file-title-name");
assert.ok(reviewHtml.includes("direction: rtl; text-align: left; text-overflow: ellipsis"), "Missing verbatim nGb RTL dirname styling");
assert.ok(reviewHtml.includes("direction: ltr; unicode-bidi: embed"), "Missing verbatim nGb LTR inner span");
assert.ok(reviewHtml.includes("review_and_aux_tabs.js"), "Missing basename");
assert.ok(reviewHtml.includes("web/ui/extracted"), "Missing dirname");
assert.ok(!reviewHtml.includes("csg-review-file-row"), "Must not contain invented csg-review-file-row class");
assert.ok(!reviewHtml.includes("csg-review-diff-frame"), "Must not contain invented csg-review-diff-frame class");

/* 3. Collapsible groups and file accordions */
const collapsedHtml = renderReviewPaneHtml({
  ...realisticState,
  collapsedGroups: { agentEdits: true },
  collapsedFiles: { "web/ui/extracted/review_and_aux_tabs.js": true }
});
assert.equal((collapsedHtml.match(/data-testid="changed-file-row"/g) || []).length, 0, "Collapsed group must hide file rows");
assert.ok(collapsedHtml.includes('aria-expanded="false"'), "Collapsed group/file must set aria-expanded=false");

/* 4. Multi-group state (staged + workingDirectory) */
const multiGroupHtml = renderReviewPaneHtml({
  review: {
    title: "Uncommitted",
    uncommittedCount: 2,
    added: 10,
    removed: 3,
    groups: [
      { key: "staged", title: "Staged Changes", files: [{ path: "a/b.c", additions: 6, deletions: 1, status: "A" }] },
      { key: "workingDirectory", title: "Uncommitted", files: [{ path: "c/d.c", additions: 4, deletions: 2, status: "M" }] }
    ]
  }
});
assert.ok(multiGroupHtml.includes('data-testid="review-changes-section-staged"'));
assert.ok(multiGroupHtml.includes('data-testid="review-changes-section-workingDirectory"'));
assert.equal((multiGroupHtml.match(/data-testid="changed-file-row"/g) || []).length, 2);

/* 5. Empty, loading, and error edge states */
const emptyCombined = renderExtractedAuxAndReview({ tabs: [], activeTabId: "", review: { uncommittedCount: 0, added: 0, removed: 0, files: [] } }, { asHtml: true });
assert.ok(emptyCombined.tabStrip.includes('data-active-tab-id="newTab__empty"'), "Empty tab strip must use newTab__empty");
assert.ok(emptyCombined.reviewPane.includes("No file changes"), "Empty review pane must show verbatim 'No file changes'");
assert.ok(!emptyCombined.reviewPane.includes('data-testid="changed-file-row"'), "Empty review pane must have zero file rows");

const loadingHtml = renderReviewPaneHtml({ loading: true });
assert.ok(loadingHtml.includes('data-testid="review-changes-loading"'));

const errorHtml = renderReviewPaneHtml({ error: "git diff failed: exit 128", review: { uncommittedCount: 0, added: 0, removed: 0, files: [] } });
assert.ok(errorHtml.includes("Failed to fetch diffs"));
assert.ok(errorHtml.includes("git diff failed: exit 128"));

/* 6. Zero innerHTML / XSS injection safety */
const xssPath = 'src/<img src=x onerror=alert(1)>/evil"file.js';
const xssHtml = renderExtractedAuxAndReview(
  {
    tabs: [{ id: 't"<1>', title: '<script>alert(1)</script>', isClosable: true }],
    activeTabId: 't"<1>',
    review: {
      title: '<svg onload=alert(1)>',
      uncommittedCount: 1,
      added: 1,
      removed: 0,
      files: [{ path: xssPath, additions: 1, deletions: 0, status: "M", hunks: "+<script>alert(2)</script>" }]
    }
  },
  { asHtml: true }
);
assert.ok(!xssHtml.tabStrip.includes("<script>"), "Tab strip must escape script tags");
assert.ok(!xssHtml.reviewPane.includes("<script>"), "Review pane must escape script tags");
assert.ok(!xssHtml.reviewPane.includes("<img src=x"), "Review pane must escape injected img tags");
assert.ok(!xssHtml.reviewPane.includes("<svg onload="), "Review pane must escape injected svg tags");

/* 7. Pure DOM rendering (fake minimal document proving zero innerHTML usage) */
function makeMockDoc() {
  const makeEl = (tag, ns = null) => {
    const el = {
      tagName: tag,
      ns,
      attrs: {},
      children: [],
      setAttribute(k, v) {
        this.attrs[k] = String(v);
      },
      appendChild(child) {
        this.children.push(child);
        return child;
      },
      set innerHTML(_v) {
        throw new Error("innerHTML must never be used by extracted DOM renderers");
      }
    };
    return el;
  };
  return {
    createElement: (tag) => makeEl(tag, null),
    createElementNS: (ns, tag) => makeEl(tag, ns),
    createTextNode: (text) => ({ nodeType: 3, textContent: String(text) })
  };
}

const mockDoc = makeMockDoc();
const domStrip = renderAuxTabStrip(realisticState, { doc: mockDoc });
const domReview = renderReviewPane(realisticState, { doc: mockDoc });
assert.equal(domStrip.attrs["data-side-panel-strip"], "true");
assert.equal(domReview.tagName, "div");
const domViaHelper = renderVNodeToDom(buildReviewPaneTree(realisticState), mockDoc);
assert.equal(domViaHelper.tagName, "div");

/* 8. review_diff_view.js wiring verification */
const wiredHtml = renderReviewChangesHtml({
  loading: false,
  activeFile: "src/foo.c",
  diff: {
    file_count: 1,
    total_additions: 2,
    total_deletions: 1,
    files: [{ path: "src/foo.c", additions: 2, deletions: 1, status: "M", hunks: "@@ -1,2 +1,3 @@\n int a;\n-int b;\n+int c;\n+int d;" }]
  }
});
assert.ok(wiredHtml.includes('data-testid="review-changes-section-agentEdits"'));
assert.ok(wiredHtml.includes('data-testid="changed-file-row"'));
assert.ok(wiredHtml.includes('data-testid="file-title-name"'));
assert.ok(wiredHtml.includes("--diffEditor-insertedLineBackground"));
assert.ok(wiredHtml.includes("--diffEditor-removedLineBackground"));
assert.ok(renderUnifiedDiffHtml({ hunks: "+added\n-removed" }).includes("--diffEditor-insertedLineBackground"));

/* 9. Helper unit checks */
assert.deepEqual(splitFilePath("README.md"), { base: "README.md", dir: "", full: "README.md" });
assert.deepEqual(splitFilePath("staged:web/ui/extracted/review_and_aux_tabs.js"), {
  base: "review_and_aux_tabs.js",
  dir: "web/ui/extracted",
  full: "web/ui/extracted/review_and_aux_tabs.js"
});
assert.equal(statusMeta("A").ch, "A");
assert.equal(statusMeta("U").ch, "U");
assert.equal(statusMeta("D").ch, "D");
assert.equal(statusMeta("R").ch, "R");
assert.equal(statusMeta("M").ch, "M");

console.log("PASS test_extracted_components.mjs (all assertions passed)");
