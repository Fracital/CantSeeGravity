/*
 * CantSeeGravity Editor, Diff & File Viewer Renderer (web/ui/editor/editor_renderer.js).
 *
 * Rebuilds the real Darkmatter editor surfaces grounded in parity/reverse/bundles/main.js:
 *   - Side panel tab strip (data-side-panel-strip, data-active-tab-id, side-panel-tab-strip-scroller)
 *   - File tree (sidePanelV2/fileTreeTab @2633416 + ConversationFiles)
 *   - Breadcrumb (nav[aria-label="Breadcrumb"], live.css @136556)
 *   - Review/TurnDiff toolbar (Search, Split/Unified renderSideBySide, Ignore Whitespace, Word Wrap, Expand/Collapse All)
 *   - Diff rows & gutter (Wdc @5620265, YP @5621563, bec/cec/dec @5621895..5623715, eec @5625035, wec @5633900)
 *   - Code viewer & shared inline diff card (compatible with @ui-chat .csg-codeblock)
 *
 * 1:1 DOM ID & event action contract with src/uikit/editor/csg_uikit_editor.c.
 * Zero external dependencies.
 */
(function (root) {
  'use strict';

  var E = root.CsgDiffEngine;

  /* Canonical numeric surface ID matching CSG_SURF_ID_EDITOR (34) in src/web/csg_uikit.h */
  var EDITOR_SURFACE_ID = 34;

  var J2W_EDITOR_NODE = Object.freeze({
    fileOpen: 601,
    tabSwitch: 602,
    diffSplitToggle: 603,
    treeFilter: 604
  });
  var J2W_EV_CLICK = 1 << 1;
  var J2W_EV_INPUT = 1 << 2;

  function getHotStatus() {
    var hot = typeof globalThis !== 'undefined' ? globalThis.CSGHot : null;
    var ready = Boolean(hot && typeof hot.isReady === 'function' && hot.isReady());
    var version = (ready && typeof hot.getVersion === 'function') ? hot.getVersion() : 0;
    return {
      ready: ready,
      version: version,
      engine: ready ? 'csg_hot_wasm' : 'js',
      diffLines: Boolean(hot && typeof hot.diffLines === 'function'),
      tokenizeLine: Boolean(hot && typeof hot.tokenizeLine === 'function')
    };
  }

  function shouldUseCustomEditor() {
    try {
      var applier = typeof window !== 'undefined' ? window.CSGVdomApplier : null;
      return Boolean(applier && typeof applier.shouldUseCustom === 'function' && applier.shouldUseCustom('editor'));
    } catch (_e) {
      return false;
    }
  }

  function mountEditorSurfaceAB(containerEl, opts) {
    if (!containerEl || !shouldUseCustomEditor()) {
      if (containerEl && typeof containerEl.setAttribute === 'function') {
        containerEl.setAttribute('data-ab-mode', 'js');
      }
      return { mode: 'js', mounted: false, surfaceId: EDITOR_SURFACE_ID };
    }
    containerEl.setAttribute('data-ab-mode', 'custom');
    containerEl.setAttribute('data-csg-surface-id', String(EDITOR_SURFACE_ID));
    var applier = typeof window !== 'undefined' ? window.CSGVdomApplier : null;
    if (!applier) {
      return { mode: 'custom', mounted: false, reason: 'no_applier', surfaceId: EDITOR_SURFACE_ID };
    }
    var surfaceId = (opts && typeof opts.surfaceId === 'number') ? opts.surfaceId : EDITOR_SURFACE_ID;
    var directPatch = (opts && opts.patchBuffer) ||
      (typeof window !== 'undefined' ? window.CSGEditorWasmPatch : null);
    if (directPatch && typeof applier.applyPatchBuffer === 'function') {
      try {
        var applied = applier.applyPatchBuffer(containerEl, directPatch);
        containerEl.setAttribute('data-csg-vdom-mounted', 'true');
        return { mode: 'custom', mounted: true, direct: true, opsApplied: applied, surfaceId: surfaceId };
      } catch (_e) {
        containerEl.setAttribute('data-csg-vdom-fallback', 'js');
      }
    }
    if (typeof applier.mountSurface !== 'function') {
      return { mode: 'custom', mounted: false, reason: 'no_mount_surface', surfaceId: surfaceId };
    }
    var slot = null;
    if (typeof document !== 'undefined') {
      slot = document.getElementById('csg-slot-editor-vdom');
      if (!slot && document.body) {
        slot = document.createElement('div');
        slot.id = 'csg-slot-editor-vdom';
        slot.setAttribute('data-owner', 'ui-editor-vdom');
        slot.setAttribute('data-ab-mode', 'custom');
        slot.setAttribute('data-csg-surface-id', String(surfaceId));
        slot.hidden = true;
        document.body.appendChild(slot);
      }
    }
    if (slot) {
      Promise.resolve(applier.mountSurface(surfaceId, slot, {
        bindEvents: Boolean(opts && opts.bindEvents),
        surface: 'editor'
      })).then(function (res) {
        if (res && res.opsApplied > 0 && containerEl && typeof containerEl.setAttribute === 'function') {
          containerEl.setAttribute('data-csg-vdom-mounted', 'true');
        }
      }).catch(function () {
        if (containerEl && typeof containerEl.setAttribute === 'function') {
          containerEl.setAttribute('data-csg-vdom-fallback', 'js');
        }
      });
    }
    return { mode: 'custom', mounted: Boolean(slot), surfaceId: surfaceId };
  }

  function dispatchEditorJs2Wasm(nodeId, eventMask, payload) {
    try {
      var client = typeof window !== 'undefined' ? window.CSGJs2WasmClient : null;
      if (!client || typeof client.dispatchEvent !== 'function') return;
      var raw = typeof payload === 'string' ? payload : JSON.stringify(payload || {});
      Promise.resolve(client.dispatchEvent(nodeId, eventMask, raw)).catch(function () {});
    } catch (_e) {}
  }

  /* Verbatim Material Symbols SVG paths from parity/reverse/bundles/main.js */
  var GLYPHS = {
    chevron_right: 'M517.85-480L354.92-642.92q-8.31-8.31-8.5-20.88t8.5-21.27T376-693.77t21.08,8.69L576.85-505.31q5.62,5.62 7.92,11.85T587.08-480t-2.31,13.46t-7.92,11.85L397.08-274.92q-8.31,8.31-20.88,8.5t-21.27-8.5T346.23-296t8.69-21.08L517.85-480Z',
    keyboard_arrow_down: 'M466.54-375.23q-6.23-2.31-11.85-7.92L274.92-562.92q-8.31-8.31-8.5-20.88t8.5-21.27T296-613.77t21.08,8.69L480-442.15L642.92-605.08q8.31-8.31 20.88-8.5t21.27,8.5T693.77-584t-8.69,21.08L505.31-383.15q-5.62,5.62-11.85,7.92T480-372.92t-13.46-2.31Z',
    keyboard_arrow_up: 'M480-541.85l-184,184L253.85-400L480-626.15L706.15-400L664-357.85l-184-184Z',
    close: 'M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z',
    folder: 'M172.31-180Q142-180 121-201t-21-51.31V-707.69Q100-738 121-759t51.31-21H362q14.46,0 27.81,5.62T413-758.92L471.92-700H787.69Q818-700 839-679t21,51.31v375.38Q860-222 839-201t-51.31,21H172.31Zm0-60H787.69q5.39,0 8.85-3.46t3.46-8.85V-627.69q0-5.39-3.46-8.85T787.69-640H447.38l-76.54-76.54q-1.92-1.92-4.04-2.69T362.38-720H172.31q-5.39,0-8.85,3.46T160-707.69v455.38q0,5.39 3.46,8.85t8.85,3.46ZM160-240q0,0 0-3.46t0-8.85V-707.69q0-5.39 0-8.85t0-3.46t0,0.77t0,2.69V-640q0,0 0,3.46t0,8.85v375.38q0,5.39 0,8.85t0,3.46Z',
    draft: 'M252.31-100Q222-100 201-121t-21-51.31V-787.69Q180-818 201-839t51.31-21H570L780-650v477.69Q780-142 759-121t-51.31,21H252.31ZM540-620V-800H252.31q-4.62,0-8.46,3.85T240-787.69v615.38q0,4.62 3.85,8.46t8.46,3.85H707.69q4.62,0 8.46-3.85t3.85-8.46V-620H540ZM240-800v180V-800v180v447.69q0,4.62 0,8.46t0,3.85t0-3.85t0-8.46V-787.69q0-4.62 0-8.46t0-3.85Z',
    content_copy: 'M362.31-260Q332-260 311-281t-21-51.31V-787.69Q290-818 311-839t51.31-21H697.69Q728-860 749-839t21,51.31v455.38Q770-302 749-281t-51.31,21H362.31Zm0-60H697.69q4.62,0 8.46-3.85t3.85-8.46V-787.69q0-4.62-3.85-8.46T697.69-800H362.31q-4.62,0-8.46,3.85T350-787.69v455.38q0,4.62 3.85,8.46t8.46,3.85Zm-140,200Q192-120 171-141t-21-51.31V-677.69q0-12.77 8.62-21.38T180-707.69t21.38,8.62T210-677.69v485.38q0,4.62 3.85,8.46t8.46,3.85H587.69q12.77,0 21.38,8.62T617.69-150t-8.62,21.38T587.69-120H222.31ZM350-320q0,0 0-3.85t0-8.46V-787.69q0-4.62 0-8.46t0-3.85t0,3.85t0,8.46v455.38q0,4.62 0,8.46t0,3.85Z',
    check: 'M382-339.38L727.54-684.92q8.92-8.92 20.88-9.12t21.27,9.12T779-663.54t-9.31,21.38l-362.38,363Q396.46-268.31 382-268.31t-25.31-10.85l-167-167q-8.92-8.92-8.81-21.19t9.42-21.58t21.38-9.31t21.38,9.31L382-339.38Z',
    notes: 'M140-254.62v-60H580v60H140ZM140-450v-60H820v60H140Zm0-195.38v-60H820v60H140Z',
    search: 'M100-220.77v-60H491.15v60H100Zm0-195.77v-60H289.23v60H100Zm0-195.77v-60H289.23v60H100ZM817.85-220L663.08-373.62Q640.23-357 613.27-348.31t-54.81,8.69q-75.18,0-128.17-52.54T377.31-519.81t53.01-127.65T558.55-700t128.14,52.54T739.61-520q0,27.85-8.69,54.81t-25.69,49.42L860-262.15L817.85-220ZM558.46-399.62q50.48,0 85.82-35t35.34-85.19T644.28-605t-85.82-35t-85.82,35t-35.34,85.19t35.34,85.19t85.82,35Z',
    splitscreen: 'M212.31-527.31q-30.31,0-51.31-21t-21-51.31V-747.69Q140-778 161-799t51.31-21H747.69Q778-820 799-799t21,51.31v148.08q0,30.31-21,51.31t-51.31,21H212.31Zm0-60H747.69q5.39,0 8.85-3.46t3.46-8.85V-747.69q0-5.39-3.46-8.85T747.69-760H212.31q-5.39,0-8.85,3.46T200-747.69v148.08q0,5.39 3.46,8.85t8.85,3.46Zm0,447.31Q182-140 161-161t-21-51.31V-360q0-30.31 21-51.31t51.31-21H747.69q30.31,0 51.31,21T820-360v147.69Q820-182 799-161t-51.31,21H212.31Zm0-60H747.69q5.39,0 8.85-3.46t3.46-8.85V-360q0-5.39-3.46-8.85t-8.85-3.46H212.31q-5.39,0-8.85,3.46T200-360v147.69q0,5.39 3.46,8.85t8.85,3.46ZM200-587.31q0,0 0-3.46t0-8.85V-747.69q0-5.39 0-8.85t0-3.46t0,3.46t0,8.85v148.08q0,5.39 0,8.85t0,3.46ZM200-200q0,0 0-3.46t0-8.85V-360q0-5.39 0-8.85t0-3.46t0,3.46t0,8.85v147.69q0,5.39 0,8.85t0,3.46Z',
    view_column_2: 'M600-140q-30.31,0-51.31-21t-21-51.31V-747.69q0-30.31 21-51.31T600-820H735.38q30.31,0 51.31,21t21,51.31v535.38q0,30.31-21,51.31t-51.31,21H600ZM587.69-747.69v535.38q0,4.62 3.85,8.46T600-200H735.38q4.62,0 8.46-3.85t3.85-8.46V-747.69q0-4.62-3.85-8.46T735.38-760H600q-4.62,0-8.46,3.85t-3.85,8.46ZM224.62-140q-30.31,0-51.31-21t-21-51.31V-747.69q0-30.31 21-51.31t51.31-21H360q30.31,0 51.31,21t21,51.31v535.38q0,30.31-21,51.31T360-140H224.62ZM212.31-747.69v535.38q0,4.62 3.85,8.46t8.46,3.85H360q4.62,0 8.46-3.85t3.85-8.46V-747.69q0-4.62-3.85-8.46T360-760H224.62q-4.62,0-8.46,3.85t-3.85,8.46ZM747.69-760q0,0-3.46,0t-8.85,0H600q-5.39,0-8.85,0t-3.46,0t3.46,0t8.85,0H735.38q5.39,0 8.85,0t3.46,0Zm-375.38,0q0,0-3.46,0T360-760H224.62q-5.39,0-8.85,0t-3.46,0t3.46,0t8.85,0H360q5.39,0 8.85,0t3.46,0Z',
    space_bar: 'M180-380V-600h60v160H720V-600h60v220H180Z',
    expand_all: 'M480-93.85L253.85-320l42.77-42.77L480-180.15L663.38-362.77L706.15-320L480-93.85Zm-182.77-504L253.85-640L480-866.15L706.15-640l-43.38,42.15L480-779.85l-182.77,182Z',
    collapse_all: 'M296-93.85L253.85-136L480-362.15L706.15-136L664-93.85l-184-184l-184,184Zm184-504L253.85-824L296-866.15l184,184l184-184L706.15-824L480-597.85Z',
    more_vert: 'M480-189.23q-24.75,0-42.37-17.62T420-249.23t17.62-42.37T480-309.23t42.37,17.62T540-249.23t-17.62,42.37T480-189.23ZM480-420q-24.75,0-42.37-17.62T420-480t17.62-42.37T480-540t42.37,17.62T540-480t-17.62,42.37T480-420Zm0-230.77q-24.75,0-42.37-17.62T420-710.77t17.62-42.37T480-770.77t42.37,17.62T540-710.77t-17.62,42.37T480-650.77Z',
    chat_bubble: 'M100-118.46V-787.69Q100-818 121-839t51.31-21H787.69Q818-860 839-839t21,51.31v455.38Q860-302 839-281t-51.31,21H241.54L100-118.46ZM216-320H787.69q4.62,0 8.46-3.85t3.85-8.46V-787.69q0-4.62-3.85-8.46T787.69-800H172.31q-4.62,0-8.46,3.85T160-787.69v523.08L216-320Zm-56,0V-787.69q0-4.62 0-8.46t0-3.85t0,3.85t0,8.46v455.38q0,4.62 0,8.46t0,3.85Z',
    add_comment: 'M450-410h60V-530H630v-60H510V-710H450v120H330v60H450v120ZM100-118.46V-787.69Q100-818 121-839t51.31-21H787.69Q818-860 839-839t21,51.31v455.38Q860-302 839-281t-51.31,21H241.54L100-118.46ZM216-320H787.69q4.62,0 8.46-3.85t3.85-8.46V-787.69q0-4.62-3.85-8.46T787.69-800H172.31q-4.62,0-8.46,3.85T160-787.69v523.08L216-320Zm-56,0V-787.69q0-4.62 0-8.46t0-3.85t0,3.85t0,8.46v455.38q0,4.62 0,8.46t0,3.85Z',
    progress_activity: 'M332.55-129.9q-69.29-29.9-121.02-81.63T129.9-332.55T100-480.35t29.96-147.5t81.58-120.61t121.04-81.58T480-860q12.75,0 21.37,8.63T510-829.99t-8.62,21.37T480-800q-133,0-226.5,93.5T160-480t93.5,226.5T480-160t226.5-93.5T800-480q0-12.77 8.63-21.38T830.01-510t21.37,8.62T860-480q0,77.99-29.96,147.42T748.46-211.54T627.85-129.96T480.35-100t-147.8-29.9Z'
  };

  /* Verbatim i18n strings from parity/assets/fetched/i18n/en.json */
  var I18N = {
    copyCode: 'Copy code',
    copied: 'Copied',
    preview: 'Preview',
    raw: 'Raw',
    search: 'Search',
    viewSplitDiff: 'View Split Diff',
    viewStackedDiff: 'View Stacked Diff',
    hideWhitespace: 'Hide Whitespace Changes',
    showWhitespace: 'Show Whitespace Changes',
    expandAll: 'Expand All',
    collapseAll: 'Collapse All'
  };

  function svgGlyph(name, size, extraClass) {
    var sz = size || 14;
    var d = GLYPHS[name] || '';
    var cls = extraClass ? 'shrink-0 ' + extraClass : 'shrink-0';
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + sz + '" height="' + sz +
      '" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="' + cls + '"><path d="' + d + '"></path></svg>';
  }

  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function renderTokensHtml(line, lang) {
    var toks = E.tokenizeLine(line, lang);
    var out = '';
    for (var i = 0; i < toks.length; i++) {
      var t = toks[i];
      if (t.type) out += '<span class="' + t.type + '">' + escHtml(t.text) + '</span>';
      else out += escHtml(t.text);
    }
    return out || '&#8203;';
  }

  function renderIntraLineHtml(intraDiff, side, lang) {
    if (!intraDiff) return null;
    var isOrig = side === 'original';
    var out = '';
    for (var i = 0; i < intraDiff.length; i++) {
      var seg = intraDiff[i];
      if (isOrig && seg.added) continue;
      if (!isOrig && seg.removed) continue;
      var inner = renderTokensHtml(seg.text, lang);
      if (isOrig && seg.removed) {
        out += '<span class="bg-diffEditor-removedTextBackground pt-0.5 pb-1.5 group-data-[wrapped]/line:pt-px group-data-[wrapped]/line:pb-px">' + inner + '</span>';
      } else if (!isOrig && seg.added) {
        out += '<span class="bg-diffEditor-insertedTextBackground pt-0.5 pb-1.5 group-data-[wrapped]/line:pt-px group-data-[wrapped]/line:pb-px">' + inner + '</span>';
      } else {
        out += inner;
      }
    }
    return out || '&#8203;';
  }

  /* Gutter cell verbatim from main.js @5620265 (Wdc) */
  function renderGutterHtml(lineNumberWidth, lineNumber, side, gutterTitle) {
    var stripColor = side === 'original' ? 'bg-rose-500' : 'bg-emerald-500';
    var strip = side
      ? '<span data-testid="diff-gutter-strip" aria-hidden="true" class="pointer-events-none absolute right-0 top-[-0.5px] bottom-[-0.5px] w-[3px] forced-colors:[forced-color-adjust:none] ' + stripColor + '"></span>'
      : '';
    var num = lineNumber != null ? '<span class="text-right">' + lineNumber + '</span>' : '';
    var sideAttr = side ? ' data-gutter-side="' + side + '"' : '';
    var titleAttr = gutterTitle ? ' title="' + escHtml(gutterTitle) + '"' : '';
    return '<span data-testid="code-gutter-diff"' + sideAttr + titleAttr +
      ' class="text-editorLineNumber-foreground relative inline-flex justify-end box-content pl-1 pr-[9px] flex-shrink-0 select-none" style="width:' + lineNumberWidth + '">' +
      num + strip + '</span>';
  }

  /* Inline comment button verbatim from main.js oJ (@5622100) */
  function renderCommentButtonHtml(lineNum, side, fileUri) {
    if (lineNum == null) return '';
    return '<button type="button" data-testid="gutter-comment-button" data-action="editor.diff.comment_line" data-line-num="' + lineNum +
      '" data-side="' + escHtml(side || 'modified') + '" data-file-uri="' + escHtml(fileUri || '') +
      '" title="Add comment" class="bg-primary text-primary-foreground border-none cursor-pointer h-[18px] w-[18px] shrink-0 flex items-center justify-center rounded-md opacity-0 pointer-events-none group-[:hover]:opacity-100 group-[:hover]:pointer-events-auto group-focus-within:opacity-100 group-focus-within:pointer-events-auto focus-within:opacity-100 focus-within:pointer-events-auto transition-opacity absolute left-0 top-[0.6rem] -translate-x-1/2 -translate-y-1/2 z-30">' +
      svgGlyph('add_comment', 12) + '</button>';
  }

  /* Row background class verbatim from main.js YP (@5621563) */
  function diffRowBgClass(diffType, hasIntra) {
    if (diffType === 0) {
      return hasIntra
        ? 'bg-diffEditor-insertedLineBackground'
        : 'bg-diffEditor-insertedLineBackground bg-gradient-to-r from-diffEditor-insertedTextBackground to-diffEditor-insertedTextBackground';
    }
    if (diffType === 1) {
      return hasIntra
        ? 'bg-diffEditor-removedLineBackground'
        : 'bg-diffEditor-removedLineBackground bg-gradient-to-r from-diffEditor-removedTextBackground to-diffEditor-removedTextBackground';
    }
    return '';
  }

  function renderInlineCommentComposerHtml(fileUri, lineNum, side, draft) {
    return '<div data-testid="inline-comment-composer" class="mx-4 my-2 rounded-lg border border-border bg-card p-2 shadow-sm">' +
      '<div class="text-xs text-muted-foreground mb-1.5">' + escHtml(fileUri) + ':' + lineNum + ' (' + escHtml(side) + ')</div>' +
      '<textarea data-testid="inline-comment-input" rows="2" class="w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm text-foreground outline-none focus:border-ring" placeholder="Add a comment...">' + escHtml(draft || '') + '</textarea>' +
      '<div class="flex items-center justify-end gap-1.5 mt-1.5">' +
        '<button type="button" class="px-2 h-6 text-xs rounded-md bg-secondary text-secondary-foreground hover:bg-secondary/80 cursor-pointer border-none" data-action="editor.diff.comment_cancel">Cancel</button>' +
        '<button type="button" class="px-2 h-6 text-xs rounded-md bg-primary text-primary-foreground hover:opacity-90 cursor-pointer border-none" data-action="editor.diff.comment_submit">Comment</button>' +
      '</div></div>';
  }

  /* Render a single file diff card (used both in Review pane and inside @ui-chat messages) */
  function renderDiffCardHtml(fileDiff, opts) {
    var renderSideBySide = !!(opts && opts.renderSideBySide);
    var wordWrap = opts && opts.wordWrap !== undefined ? !!opts.wordWrap : true;
    var expandAll = !!(opts && opts.expandAll);
    var collapsed = !!(opts && opts.collapsed);
    var expansionState = (opts && opts.expansionState) || {};
    var compact = !!(opts && opts.compact);
    var fileIdx = (opts && opts.fileIndex) || 0;
    var isPrimary = fileIdx === 0 && !compact;

    /* Normalize chat_renderer.js compact TurnDiff shape { path, additions, deletions, hunk } */
    if (!fileDiff) fileDiff = {};
    if (!Array.isArray(fileDiff.chunks)) {
      var hunkStr = String(fileDiff.hunk || '');
      var normChunks = [];
      if (hunkStr) {
        var hunkLines = hunkStr.split('\n');
        var curBucket = null;
        for (var hi = 0; hi < hunkLines.length; hi++) {
          var hl = hunkLines[hi];
          if (hl.indexOf('@@') === 0 || hl.indexOf('--- ') === 0 || hl.indexOf('+++ ') === 0) continue;
          var isAdd = hl[0] === '+' && hl.indexOf('+++') !== 0;
          var isDel = hl[0] === '-' && hl.indexOf('---') !== 0;
          var content = (isAdd || isDel) ? hl.slice(1) : (hl[0] === ' ' ? hl.slice(1) : hl);
          if (!curBucket || curBucket.added !== isAdd || curBucket.removed !== isDel) {
            curBucket = { value: [content], count: 1, added: isAdd, removed: isDel };
            normChunks.push(curBucket);
          } else {
            curBucket.value.push(content);
            curBucket.count++;
          }
        }
      }
      var normUri = fileDiff.uri || fileDiff.path || '';
      fileDiff = {
        uri: normUri,
        chunks: normChunks,
        stats: fileDiff.stats || {
          additions: Number(fileDiff.additions) || 0,
          deletions: Number(fileDiff.deletions) || 0
        },
        status: fileDiff.status || 'M',
        language: fileDiff.language || E.detectLanguage(normUri),
        lineNumberWidth: fileDiff.lineNumberWidth || '3ch',
        modifiedContent: fileDiff.modifiedContent != null ? fileDiff.modifiedContent : hunkStr
      };
    }

    var blocks = E.buildDiffBlocks(fileDiff.chunks, renderSideBySide);
    var rows = E.buildVisibleRows(blocks, expansionState, expandAll);
    var lw = fileDiff.lineNumberWidth;
    var lang = fileDiff.language;
    var fileUriEsc = escHtml(fileDiff.uri);
    var activeComment = opts && opts.activeCommentTarget;
    var commentDraft = (opts && opts.commentDraft) || '';

    function maybeCommentComposer(lineNum, side) {
      if (!activeComment || activeComment.fileUri !== fileDiff.uri) return '';
      if (Number(activeComment.lineNumber) !== Number(lineNum) || activeComment.side !== side) return '';
      return renderInlineCommentComposerHtml(fileDiff.uri, lineNum, side, commentDraft);
    }

    function renderSplitHalf(side, diffType, lineNum, bgCls, contentHtml) {
      var isOrig = side === 'original';
      var isEmpty = lineNum == null;
      var stripMatch = diffType === 3 || diffType === (isOrig ? 1 : 0);
      var gutterSide = !isEmpty && stripMatch ? side : null;
      var lineAttr = !isEmpty
        ? (isOrig ? ' data-current-original-line="' + lineNum + '"' : ' data-current-modified-line="' + lineNum + '"') +
          ' data-line-start="' + lineNum + '" data-line-end="' + lineNum + '"'
        : ' data-empty-line="true"';
      return '<div class="w-1/2 code-line group flex flex-nowrap select-contain' + (isOrig ? ' pl-1' : '') + '" style="min-height:1.2rem" data-file-uri="' + fileUriEsc + '" data-diff-type="' + diffType + '" data-side="' + side + '"' + lineAttr + '>' +
        '<div class="select-none flex">' + renderGutterHtml(lw, lineNum, gutterSide, null) + '</div>' +
        '<div class="relative flex-1 pl-1.5 pr-8 whitespace-pre-wrap ' + bgCls + '" style="word-break:break-word">' +
          (!isEmpty ? renderCommentButtonHtml(lineNum, side, fileDiff.uri) : '') +
          (contentHtml != null ? '<div class="line-content group/line overflow-y-clip" style="min-height:1.2rem">' + contentHtml + '</div>' : '') +
        '</div></div>';
    }

    function renderUnifiedRow(diffType, origLine, modLine, gutterSide, bgCls, contentHtml) {
      var pLine = modLine != null ? modLine : origLine;
      var side = modLine != null ? 'modified' : 'original';
      var origAttr = origLine != null ? ' data-current-original-line="' + origLine + '"' : '';
      var modAttr = modLine != null ? ' data-current-modified-line="' + modLine + '"' : '';
      var lnStart = origLine != null ? origLine : (modLine != null ? modLine : 1);
      var gutterTitle = (origLine != null && modLine != null && origLine !== modLine)
        ? ('Line ' + origLine + ' -> ' + modLine)
        : null;
      var isCommenting = activeComment && activeComment.fileUri === fileDiff.uri &&
        Number(activeComment.lineNumber) === Number(pLine) && activeComment.side === side;
      return '<div class="code-line group flex flex-nowrap select-contain' + (isCommenting ? ' active-commenting' : '') + '" style="min-height:1.2rem" data-file-uri="' + fileUriEsc + '" data-diff-type="' + diffType + '" data-side="' + side + '"' + origAttr + modAttr + ' data-line-start="' + lnStart + '" data-line-end="' + lnStart + '">' +
        renderGutterHtml(lw, pLine, gutterSide, gutterTitle) +
        '<div class="relative flex-1 pl-1.5 pr-8 whitespace-pre-wrap ' + bgCls + '" style="word-break:break-word">' +
          renderCommentButtonHtml(pLine, side, fileDiff.uri) +
          '<div class="line-content group/line overflow-y-clip" style="min-height:1.2rem">' + contentHtml + '</div>' +
        '</div></div>' + maybeCommentComposer(pLine, side);
    }

    var bodyHtml = '';
    if (!collapsed) {
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        if (r.type === 'expansion_banner') {
          var moreLabel = r.collapsedCount === 1 ? '+1 more line' : ('+' + r.collapsedCount + ' more lines');
          bodyHtml += '<div class="relative py-0.5 flex items-center justify-center select-none bg-muted/20">' +
            '<div class="absolute inset-x-0 border-t-2"></div>' +
            '<div class="relative flex items-center gap-1 text-sm font-medium font-sans text-secondary-foreground">' +
              '<button type="button" class="group relative border rounded-md bg-muted hover:bg-secondary hover:text-foreground p-0 overflow-hidden transition-all px-2 py-0.5" data-action="editor.diff.expand_context_all" data-file="' + fileIdx + '" data-block="' + r.blockIndex + '">' +
                moreLabel + '</button>' +
              (r.collapsedCount >= 10
                ? '<div class="flex flex-col gap-0.5">' +
                    '<button type="button" class="group relative border rounded-t-md bg-muted hover:bg-secondary hover:text-foreground p-0 overflow-hidden transition-all px-1 py-0.5" data-action="editor.diff.expand_context_top10" data-file="' + fileIdx + '" data-block="' + r.blockIndex + '">+10</button>' +
                    '<button type="button" class="group relative border rounded-b-md bg-muted hover:bg-secondary hover:text-foreground p-0 overflow-hidden transition-all px-1 py-0.5" data-action="editor.diff.expand_context_bot10" data-file="' + fileIdx + '" data-block="' + r.blockIndex + '">+10</button>' +
                  '</div>'
                : '') +
            '</div></div>';
          continue;
        }

        if (renderSideBySide) {
          if (r.type === 'context') {
            var ctxHtml = renderTokensHtml(r.text, lang);
            bodyHtml += '<div class="flex w-full" data-diff-type="2">' +
              renderSplitHalf('original', 2, r.originalLineNumber, '', ctxHtml) +
              renderSplitHalf('modified', 2, r.modifiedLineNumber, '', ctxHtml) +
              '</div>' +
              maybeCommentComposer(r.originalLineNumber, 'original') +
              maybeCommentComposer(r.modifiedLineNumber, 'modified');
          } else if (r.type === 'removed') {
            bodyHtml += '<div class="flex w-full" data-diff-type="1">' +
              renderSplitHalf('original', 1, r.originalLineNumber, diffRowBgClass(1, false), renderTokensHtml(r.text, lang)) +
              renderSplitHalf('modified', 1, null, '', null) +
              '</div>' + maybeCommentComposer(r.originalLineNumber, 'original');
          } else if (r.type === 'added') {
            bodyHtml += '<div class="flex w-full" data-diff-type="0">' +
              renderSplitHalf('original', 0, null, '', null) +
              renderSplitHalf('modified', 0, r.modifiedLineNumber, diffRowBgClass(0, false), renderTokensHtml(r.text, lang)) +
              '</div>' + maybeCommentComposer(r.modifiedLineNumber, 'modified');
          } else if (r.type === 'modified') {
            var hasIntra = !!r.intraDiff;
            var oHtml = hasIntra ? renderIntraLineHtml(r.intraDiff, 'original', lang) : renderTokensHtml(r.originalLine, lang);
            var mHtml = hasIntra ? renderIntraLineHtml(r.intraDiff, 'modified', lang) : renderTokensHtml(r.modifiedLine, lang);
            bodyHtml += '<div class="flex w-full" data-diff-type="3">' +
              renderSplitHalf('original', 3, r.originalLineNumber, diffRowBgClass(1, hasIntra), oHtml) +
              renderSplitHalf('modified', 3, r.modifiedLineNumber, diffRowBgClass(0, hasIntra), mHtml) +
              '</div>' +
              maybeCommentComposer(r.originalLineNumber, 'original') +
              maybeCommentComposer(r.modifiedLineNumber, 'modified');
          }
        } else {
          /* Unified diff view */
          if (r.type === 'context') {
            bodyHtml += renderUnifiedRow(2, r.originalLineNumber, r.modifiedLineNumber, null, '', renderTokensHtml(r.text, lang));
          } else if (r.type === 'removed') {
            bodyHtml += renderUnifiedRow(1, r.originalLineNumber, null, 'original', diffRowBgClass(1, false), renderTokensHtml(r.text, lang));
          } else if (r.type === 'added') {
            bodyHtml += renderUnifiedRow(0, null, r.modifiedLineNumber, 'modified', diffRowBgClass(0, false), renderTokensHtml(r.text, lang));
          } else if (r.type === 'modified') {
            var hasIn = !!r.intraDiff;
            var origH = hasIn ? renderIntraLineHtml(r.intraDiff, 'original', lang) : renderTokensHtml(r.originalLine, lang);
            var modH = hasIn ? renderIntraLineHtml(r.intraDiff, 'modified', lang) : renderTokensHtml(r.modifiedLine, lang);
            bodyHtml += renderUnifiedRow(1, r.originalLineNumber, null, 'original', diffRowBgClass(1, hasIn), origH);
            bodyHtml += renderUnifiedRow(0, null, r.modifiedLineNumber, 'modified', diffRowBgClass(0, hasIn), modH);
          }
        }
      }
    }

    return '<article class="rounded-lg border border-border bg-card overflow-hidden" data-file-uri="' + fileUriEsc + '">' +
      '<header class="flex items-center justify-between gap-2 border-b border-border px-2.5 py-1.5 bg-muted/30">' +
        '<button type="button" class="flex items-center gap-1.5 min-w-0 bg-transparent border-0 p-0 cursor-pointer text-left text-sm text-foreground" data-action="editor.diff.toggle_file" data-file="' + fileIdx + '">' +
          svgGlyph(collapsed ? 'chevron_right' : 'keyboard_arrow_down', 14) +
          '<span class="font-mono text-xs truncate text-foreground">' + fileUriEsc + '</span>' +
        '</button>' +
        '<div class="flex items-center gap-2 shrink-0">' +
          '<span data-testid="diff-line-count" class="text-sm flex flex-row gap-1 whitespace-nowrap">' +
            '<span class="text-green-500">+' + fileDiff.stats.additions + '</span>' +
            '<span class="text-red-500">-' + fileDiff.stats.deletions + '</span>' +
          '</span>' +
          '<button type="button" class="appearance-none bg-transparent border-0 p-0 cursor-pointer text-secondary-foreground hover:text-foreground transition-colors" aria-label="' + I18N.copyCode + '" title="' + I18N.copyCode + '" data-action="editor.code.copy" data-file="' + fileIdx + '">' + svgGlyph('content_copy', 14, 'h-3.5 w-3.5') + '</button>' +
        '</div>' +
      '</header>' +
      (collapsed ? '' : '<div class="overflow-x-auto font-mono text-sm">' + bodyHtml + '</div>') +
    '</article>';
  }

  /* Render a standalone read-only code viewer aligned with main.js @5167009 */
  function renderCodeViewerHtml(file) {
    if (!file) {
      return '<div class="flex items-center justify-center p-6 text-sm text-muted-foreground select-none"></div>';
    }
    var lines = String(file.modifiedContent || '').split('\n');
    var lw = Math.max(2, String(lines.length).length) + 'ch';
    var lang = file.language || E.detectLanguage(file.uri);

    var rowsHtml = '';
    for (var i = 0; i < lines.length; i++) {
      rowsHtml += '<div class="code-line group flex flex-nowrap select-contain" style="min-height:1.2rem">' +
        renderGutterHtml(lw, i + 1, null, null) +
        '<div class="relative flex-1 pl-1.5 pr-8 whitespace-pre-wrap" style="word-break:break-word">' +
          '<div class="line-content group/line overflow-y-clip" style="min-height:1.2rem">' + renderTokensHtml(lines[i], lang) + '</div>' +
        '</div></div>';
    }

    return '<div class="code-block relative rounded border border-border bg-card overflow-hidden m-3">' +
      '<div class="min-h-7 relative box-border flex flex-row items-center justify-between rounded-t border-b border-border px-2 py-0.5">' +
        '<div class="font-sans text-base text-muted-foreground">' + escHtml(lang) + '</div>' +
        '<div class="flex flex-row items-center gap-2 justify-end">' +
          '<button type="button" class="appearance-none bg-transparent border-0 p-0 cursor-pointer text-secondary-foreground hover:text-foreground transition-colors" aria-label="' + I18N.copyCode + '" title="' + I18N.copyCode + '" data-action="editor.code.copy">' + svgGlyph('content_copy', 14, 'h-3.5 w-3.5') + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="overflow-x-auto py-1.5 font-mono text-sm">' + rowsHtml + '</div>' +
    '</div>';
  }

  /* Demo TurnDiff payload matching cortex_pb.TrajectoryFileDiff shape */
  var SAMPLE_TURN_DIFFS = [
    {
      uri: 'src/web/csg_uikit.h',
      isArtifactFile: false,
      hasModelEdited: true,
      originalContent: [
        '#ifndef CSG_UIKIT_H',
        '#define CSG_UIKIT_H',
        '',
        '#include <stddef.h>',
        '#include <stdint.h>',
        '',
        '/* Shared static-const descriptor ABI */',
        '/* Zero heap allocation, zero idle timers */',
        '/* Consumed by csg_vdom_mount_surface() */',
        '/* Layout rects grounded in geometry.json */',
        '/* Token values grounded in custom_properties.json */',
        '/* Event masks match csg_dom_event_type_t */',
        '/* Verified under -O3 -DNDEBUG -Wpedantic */',
        '/* Keep struct alignment deterministic */',
        '/* End header preamble */',
        '',
        'typedef struct csg_uikit_node {',
        '    uint16_t id;',
        '    uint16_t parent_id;',
        '    const char *tag;',
        '    const char *classes;',
        '    const char *text;',
        '    float x;',
        '    float y;',
        '    float w;',
        '    float h;',
        '} csg_uikit_node_t;',
        '',
        'typedef struct csg_uikit_token {',
        '    const char *css_var;',
        '    const char *value;',
        '} csg_uikit_token_t;',
        '',
        'typedef struct csg_uikit_surface {',
        '    const char *name;',
        '    const csg_uikit_node_t *nodes;',
        '    size_t node_count;',
        '} csg_uikit_surface_t;',
        '',
        '#endif /* CSG_UIKIT_H */'
      ].join('\n'),
      modifiedContent: [
        '#ifndef CSG_UIKIT_H',
        '#define CSG_UIKIT_H',
        '',
        '#include <stddef.h>',
        '#include <stdint.h>',
        '',
        '/* Shared static-const descriptor ABI */',
        '/* Zero heap allocation, zero idle timers */',
        '/* Consumed by csg_vdom_mount_surface() */',
        '/* Layout rects grounded in geometry.json */',
        '/* Token values grounded in custom_properties.json */',
        '/* Event masks match csg_dom_event_type_t */',
        '/* Verified under -O3 -DNDEBUG -Wpedantic */',
        '/* Keep struct alignment deterministic */',
        '/* End header preamble */',
        '',
        'typedef struct csg_uikit_node {',
        '    uint16_t    id;',
        '    uint16_t    parent_id;',
        '    const char *tag;',
        '    const char *dom_id;',
        '    const char *classes;',
        '    const char *text;',
        '    float       x;',
        '    float       y;',
        '    float       w;',
        '    float       h;',
        '    uint16_t    event_id;',
        '    uint8_t     event_mask;',
        '} csg_uikit_node_t;',
        '',
        'typedef struct csg_uikit_token {',
        '    const char *css_var;',
        '    const char *value;',
        '} csg_uikit_token_t;',
        '',
        'typedef struct csg_uikit_event_binding {',
        '    uint16_t    event_id;',
        '    const char *dom_event;',
        '    const char *action_name;',
        '} csg_uikit_event_binding_t;',
        '',
        'typedef struct csg_uikit_surface {',
        '    const char                      *name;',
        '    const csg_uikit_node_t          *nodes;',
        '    size_t                           node_count;',
        '    const csg_uikit_token_t         *tokens;',
        '    size_t                           token_count;',
        '    const csg_uikit_event_binding_t *events;',
        '    size_t                           event_count;',
        '} csg_uikit_surface_t;',
        '',
        '#endif /* CSG_UIKIT_H */'
      ].join('\n')
    },
    {
      uri: 'src/uikit/editor/csg_uikit_editor.c',
      isArtifactFile: false,
      hasModelEdited: true,
      originalContent: '',
      modifiedContent: [
        '#include "csg_uikit_editor.h"',
        '',
        'static const csg_uikit_token_t k_editor_tokens[] = {',
        '    { "--editor-diff-inserted-line-background", "#1e863829" },',
        '    { "--editor-diff-removed-line-background",  "#ff00001f" },',
        '    { "--editor-line-number-foreground",        "#636D83" }',
        '};',
        '',
        'const csg_uikit_surface_t *csg_uikit_editor_surface(void) {',
        '    return &k_diff_surface;',
        '}'
      ].join('\n')
    },
    {
      uri: 'web/ui/editor/editor_append.css',
      isArtifactFile: false,
      hasModelEdited: true,
      originalContent: [
        ':root {',
        '  --editor-diff-inserted-line-background: #22c55e22;',
        '  --editor-diff-removed-line-background: #ef444422;',
        '  --editor-line-number-foreground: #6b7280;',
        '}'
      ].join('\n'),
      modifiedContent: [
        ':root, .theme-dark {',
        '  /* Atom One Dark verbatim from parity/reverse/bundles/main.js @2084103 */',
        '  --editor-diff-inserted-line-background: #1e863829;',
        '  --editor-diff-inserted-text-background: #1e86383c;',
        '  --editor-diff-removed-line-background: #ff00001f;',
        '  --editor-diff-removed-text-background: #ff000034;',
        '  --editor-line-number-foreground: #636D83;',
        '}'
      ].join('\n')
    }
  ];

  function resolveInitialRoute() {
    if (typeof window === 'undefined' || !window.location) return { activeTab: 'review', route: '/files' };
    var p = window.location.pathname || '';
    var sp = new URLSearchParams(window.location.search || '');
    var fileParam = sp.get('file');
    var modeParam = sp.get('mode');
    if (fileParam) return { activeTab: fileParam, route: '/files' };
    if (p === '/files' || p.endsWith('/files')) return { activeTab: modeParam === 'files' ? 'files' : 'review', route: '/files' };
    return { activeTab: 'review', route: '/files' };
  }

  function mountEditorApp(container, payloads, opts) {
    var rawPayloads = payloads || SAMPLE_TURN_DIFFS;
    var initRoute = resolveInitialRoute();
    var state = {
      route: initRoute.route,
      activeTab: initRoute.activeTab,
      openTabs: ['review', 'files', 'src/web/csg_uikit.h'],
      renderSideBySide: false,
      ignoreWhitespace: false,
      wordWrap: true,
      findVisible: false,
      findQuery: '',
      findMatchIndex: 0,
      findMatchCount: 0,
      expandAll: false,
      apiBase: '',
      convId: '',
      diffViewMode: 'working-tree',
      diffModeMenuOpen: false,
      codePreviewMode: 'raw',
      loadingChanges: false,
      treePaused: false,
      workspaceName: (opts && opts.workspaceName) || '',
      activeCommentTarget: null,
      commentDraft: '',
      comments: [],
      treeFilter: '',
      expandedDirs: { 'src': true, 'src/web': true, 'src/uikit/editor': true, 'web/ui/editor': true },
      collapsedFiles: {},
      expansionStates: {}
    };

    function getDiffs() {
      return rawPayloads.map(function (p) {
        return E.fromTurnDiffPayload(p, { ignoreWhitespace: state.ignoreWhitespace });
      });
    }

    var lastRenderedTab = null;

    function render() {
      var prevScrollEl = container.querySelector('[data-testid="diff-scroll-container"]');
      var prevScrollTop = (prevScrollEl && lastRenderedTab === state.activeTab) ? prevScrollEl.scrollTop : 0;
      var sameTab = lastRenderedTab === state.activeTab;
      lastRenderedTab = state.activeTab;
      var diffs = getDiffs();
      var totalAdd = 0, totalDel = 0;
      for (var i = 0; i < diffs.length; i++) {
        totalAdd += diffs[i].stats.additions;
        totalDel += diffs[i].stats.deletions;
      }

      /* 1. Tab strip (side-panel-tab-strip-scroller, main.js @11956078) */
      var tabsHtml = state.openTabs.map(function (tabId) {
        var isActive = state.activeTab === tabId;
        var isFileTab = tabId !== 'review' && tabId !== 'files';
        var label = tabId === 'review' ? 'Review' : (tabId === 'files' ? 'Files' : tabId.split('/').pop());
        var tabIcon = tabId === 'review' ? 'splitscreen' : (tabId === 'files' ? 'folder' : 'draft');
        var outerCls = 'agy-aux-tab group relative flex shrink-0 max-w-full items-center overflow-hidden rounded-lg min-w-12 ' +
          (isActive ? 'bg-secondary text-foreground' : 'bg-transparent text-secondary-foreground hover:bg-muted hover:text-foreground');
        var btnCls = 'flex min-w-0 cursor-pointer items-center border-none bg-transparent py-1 text-left text-inherit outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary grow ' +
          (isFileTab ? 'gap-1 pl-1.5 pr-0.5' : 'gap-1 pl-1.5 pr-2');
        var closeBtn = isFileTab
          ? '<button type="button" class="agy-hover-actions flex shrink-0 items-center justify-center rounded p-0.5 text-muted-foreground hover:text-foreground hover:bg-secondary border-none bg-transparent cursor-pointer" aria-label="Close" data-action="editor.tab.close" data-tab="' + escHtml(tabId) + '">' + svgGlyph('close', 12) + '</button>'
          : '';
        return '<div class="' + outerCls + '">' +
          '<button type="button" data-tab-id="' + escHtml(tabId) + '" data-action="editor.tab.select" data-tab="' + escHtml(tabId) + '"' + (isActive ? ' aria-current="page"' : '') + ' class="' + btnCls + '">' +
            '<div class="relative flex shrink-0 items-center justify-center w-4 h-4">' + svgGlyph(tabIcon, 16) + '</div>' +
            '<div class="agy-aux-tab-title min-w-0 whitespace-nowrap truncate grow">' + escHtml(label) + '</div>' +
          '</button>' + closeBtn + '</div>';
      }).join('');

      /* 2. Recursive File tree (main.js oFe @11872966 & rFe) */
      var q = state.treeFilter.trim().toLowerCase();
      var filterErr = '';
      if (q.startsWith('[') && q.indexOf(']') === -1) filterErr = 'Invalid filter pattern';
      var matchedCount = 0;
      var rootTree = { children: {}, files: [] };
      for (var d = 0; d < diffs.length; d++) {
        var fd = diffs[d];
        if (!filterErr && q && fd.uri.toLowerCase().indexOf(q) === -1) continue;
        matchedCount++;
        var parts = fd.uri.split('/');
        var curNode = rootTree;
        var accPath = '';
        for (var pi = 0; pi < parts.length - 1; pi++) {
          var segName = parts[pi];
          accPath = accPath ? (accPath + '/' + segName) : segName;
          if (!curNode.children[segName]) {
            curNode.children[segName] = { name: segName, path: accPath, children: {}, files: [] };
          }
          curNode = curNode.children[segName];
        }
        curNode.files.push(fd);
      }

      function renderIndentGuides(depth) {
        var guides = '';
        for (var g = 0; g < depth; g++) {
          guides += '<div class="w-2.5 shrink-0 border-r border-border opacity-0 group-hover/tree:opacity-100 transition-opacity"></div>';
        }
        return guides;
      }

      function renderTreeNode(node, depth) {
        var out = '';
        var dirKeys = Object.keys(node.children).sort();
        for (var di = 0; di < dirKeys.length; di++) {
          var child = node.children[dirKeys[di]];
          var isOpen = state.expandedDirs[child.path] !== false;
          out += '<button type="button" class="w-full flex items-stretch text-left bg-transparent border-0 p-0 cursor-pointer text-sm text-secondary-foreground hover:text-foreground hover:bg-muted/60 rounded" data-action="editor.tree.toggle_dir" data-dir="' + escHtml(child.path) + '">' +
            renderIndentGuides(depth) +
            '<div class="flex items-center gap-1.5 py-1 pl-2 pr-2 flex-grow min-w-0">' +
              svgGlyph(isOpen ? 'keyboard_arrow_down' : 'chevron_right', 14) +
              '<div data-testid="file-tree-node-icon" class="shrink-0 h-4 w-4 flex items-center justify-center">' + svgGlyph('folder', 16) + '</div>' +
              '<div class="whitespace-nowrap truncate flex-grow min-w-0">' + escHtml(child.name) + '</div>' +
            '</div></button>';
          if (isOpen) {
            out += renderTreeNode(child, depth + 1);
          }
        }
        var sortedFiles = node.files.slice().sort(function (a, b) { return a.uri.localeCompare(b.uri); });
        for (var fi2 = 0; fi2 < sortedFiles.length; fi2++) {
          var fileItem = sortedFiles[fi2];
          var isAct = state.activeTab === fileItem.uri;
          var dotColor = fileItem.status === 'A' ? 'bg-emerald-500' : (fileItem.status === 'D' ? 'bg-rose-500' : (fileItem.status === 'U' ? 'bg-teal-400' : 'bg-amber-500'));
          var vcsTitle = fileItem.status === 'A' ? 'Added' : (fileItem.status === 'D' ? 'Deleted' : (fileItem.status === 'U' ? 'Untracked' : 'Modified'));
          out += '<button type="button" class="w-full flex items-stretch text-left border-0 p-0 cursor-pointer text-sm rounded ' + (isAct ? 'bg-secondary text-foreground' : 'bg-transparent text-secondary-foreground hover:text-foreground hover:bg-muted/60') + '" data-action="editor.tree.open_file" data-uri="' + escHtml(fileItem.uri) + '">' +
            renderIndentGuides(depth) +
            '<div class="flex items-center gap-1.5 py-1 pl-2 pr-2 flex-grow min-w-0">' +
              '<div data-testid="file-tree-node-icon" class="shrink-0 h-4 w-4 flex items-center justify-center">' + svgGlyph('draft', 16) + '</div>' +
              '<div class="whitespace-nowrap truncate flex-grow min-w-0">' + escHtml(fileItem.uri.split('/').pop()) + '</div>' +
              '<span data-testid="file-tree-vcs-dot" data-vcs-status="' + fileItem.status + '" title="' + vcsTitle + '" aria-label="' + vcsTitle + '" class="h-2 w-2 shrink-0 rounded-full ' + dotColor + '"></span>' +
            '</div></button>';
        }
        return out;
      }
      var treeHtml = renderTreeNode(rootTree, 0);

      /* 3. Breadcrumb (main.js wFe/vFe @11884830) */
      var bcSegs = state.activeTab === 'review'
        ? (state.workspaceName ? [state.workspaceName, 'TurnDiff', 'Review'] : ['TurnDiff', 'Review'])
        : (state.activeTab === 'files'
          ? (state.workspaceName ? [state.workspaceName, 'Files'] : ['Files'])
          : (state.workspaceName ? [state.workspaceName].concat(state.activeTab.split('/')) : state.activeTab.split('/')));
      var bcOffset = state.workspaceName ? 1 : 0;
      var bcHtml = '<nav aria-label="File path breadcrumbs" class="flex-1 min-w-0"><div class="flex items-center overflow-x-auto scrollbar-none gap-0.5 py-0.5">' +
        bcSegs.map(function (seg, idx) {
          var isLeaf = idx === bcSegs.length - 1;
          var segPrefix = (state.activeTab === 'review' || state.activeTab === 'files' || idx < bcOffset)
            ? ''
            : bcSegs.slice(bcOffset, idx + 1).join('/');
          var leafIcon = state.activeTab === 'review' ? 'splitscreen' : (state.activeTab === 'files' ? 'folder' : 'draft');
          var btnCls = 'flex items-center gap-1 transition-colors outline-none focus-visible:ring-1 focus-visible:ring-ring rounded px-0.5 whitespace-nowrap font-normal bg-transparent border-0 cursor-pointer ' +
            (isLeaf ? 'text-foreground hover:text-foreground' : 'text-muted-foreground hover:text-secondary-foreground');
          return (idx > 0 ? '<span class="text-muted-foreground shrink-0 select-none text-sm">' + svgGlyph('chevron_right', 14) + '</span>' : '') +
            '<div class="flex items-center gap-1 shrink-0" data-uri="' + escHtml(segPrefix || seg) + '">' +
              '<button type="button" class="' + btnCls + '" data-action="editor.breadcrumb.navigate" data-bc-path="' + escHtml(segPrefix) + '" data-bc-idx="' + idx + '">' +
                (isLeaf ? '<div class="shrink-0 h-4 w-4 flex items-center justify-center">' + svgGlyph(leafIcon, 16) + '</div>' : '') +
                escHtml(seg) +
              '</button>' +
            '</div>';
        }).join('') + '</div></nav>';

      /* 4. Main content (Review Diff or Code File Viewer) */
      var findBarHtml = state.findVisible
        ? '<div data-testid="find-bar" class="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-border bg-card">' +
            '<div class="flex items-center gap-1.5 flex-1 min-w-0">' +
              '<div class="flex items-center gap-1.5 rounded-md border border-border bg-secondary/40 px-2 py-0.5 focus-within:border-ring max-w-[260px] flex-1">' +
                svgGlyph('search', 14) +
                '<input data-testid="find-input" type="text" class="flex-1 min-w-0 bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none border-none" placeholder="Find in diff..." value="' + escHtml(state.findQuery) + '" />' +
              '</div>' +
              '<span data-testid="find-count" class="text-xs text-muted-foreground font-mono">' + (state.findQuery ? (state.findMatchCount > 0 ? ((state.findMatchIndex + 1) + '/' + state.findMatchCount) : '0/0') : '') + '</span>' +
            '</div>' +
            '<div class="flex items-center gap-1">' +
              '<button type="button" class="h-6 w-6 flex items-center justify-center rounded bg-transparent border-0 text-secondary-foreground hover:text-foreground hover:bg-secondary cursor-pointer" data-action="editor.find.prev" aria-label="Previous match" title="Previous match">' + svgGlyph('keyboard_arrow_up', 14) + '</button>' +
              '<button type="button" class="h-6 w-6 flex items-center justify-center rounded bg-transparent border-0 text-secondary-foreground hover:text-foreground hover:bg-secondary cursor-pointer" data-action="editor.find.next" aria-label="Next match" title="Next match">' + svgGlyph('keyboard_arrow_down', 14) + '</button>' +
              '<button type="button" class="h-6 w-6 flex items-center justify-center rounded bg-transparent border-0 text-secondary-foreground hover:text-foreground hover:bg-secondary cursor-pointer" data-action="editor.find.close" aria-label="Close find" title="Close find">' + svgGlyph('close', 14) + '</button>' +
            '</div>' +
          '</div>'
        : '';
      var contentHtml = '';
      if (state.activeTab === 'review' || state.activeTab === 'files') {
        var expandAction = state.expandAll ? 'editor.diff.collapse_all' : 'editor.diff.expand_all';
        var modeLabel = state.diffViewMode === 'working-tree' ? 'All Changes' : 'Turn Diff';
        var sourceLabel = state.diffViewMode === 'working-tree' ? 'Working Tree' : 'Turn Diff';
        var modeOptLabel = state.diffViewMode === 'working-tree' ? 'Turn Diff' : 'Working Tree';
        var modeOptDetail = state.diffViewMode === 'working-tree' ? 'Current turn edits' : 'Uncommitted edits';
        var nextModeId = state.diffViewMode === 'working-tree' ? 'turn-diff' : 'working-tree';
        var hzBtnBase = 'agy-button agy-button-icon-lg inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 h-7 w-7 shrink-0 rounded-lg group focus-visible:text-foreground focus-visible:bg-secondary border-0 ';
        var hzNormal = hzBtnBase + 'bg-transparent text-secondary-foreground hover:text-foreground hover:bg-secondary';
        var hzSelected = hzBtnBase + 'bg-secondary text-foreground';
        contentHtml = '<div class="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-border shrink-0">' +
          '<div class="flex items-center gap-2 text-xs min-w-0">' +
            '<span class="text-muted-foreground">' + diffs.length + ' files changed</span>' +
            '<span data-testid="diff-line-count" class="text-sm flex flex-row gap-1 whitespace-nowrap"><span class="text-green-500">+' + totalAdd + '</span><span class="text-red-500">-' + totalDel + '</span></span>' +
            '<span data-testid="diff-source-label" class="text-sm text-muted-foreground shrink-0">' + sourceLabel + '</span>' +
          '</div>' +
          '<div class="relative flex items-center gap-1 shrink-0">' +
            '<button type="button" data-testid="diff-view-mode-trigger" data-current-mode-id="' + escHtml(state.diffViewMode) + '" class="px-2 h-6 text-sm text-foreground rounded-md bg-secondary hover:bg-secondary/80 focus:outline-none flex items-center justify-between gap-1 select-none min-w-0 overflow-hidden border-0 cursor-pointer" data-action="editor.diff.select_mode">' +
              '<span class="truncate min-w-0">' + modeLabel + '</span>' +
              '<span data-testid="diff-view-mode-detail" class="text-secondary-foreground truncate min-w-0 max-w-[160px]" title="' + sourceLabel + '">' + sourceLabel + '</span>' +
              svgGlyph('keyboard_arrow_down', 12, 'text-secondary-foreground shrink-0') +
            '</button>' +
            (state.diffModeMenuOpen
              ? '<div data-testid="diff-view-mode-option" class="absolute right-0 top-7 p-1.5 border border-border rounded-lg min-w-[200px] max-w-[400px] bg-card shadow-md z-[100] cursor-pointer text-sm text-foreground hover:bg-secondary" data-mode-id="' + nextModeId + '" data-mode-pick="true" data-action="editor.diff.select_mode">' +
                  '<span class="flex items-baseline justify-between gap-2"><span>' + modeOptLabel + '</span><span data-testid="diff-view-mode-detail" class="text-muted-foreground truncate text-xs">' + modeOptDetail + '</span></span>' +
                '</div>'
              : '') +
            '<button type="button" class="' + (state.findVisible ? hzSelected : hzNormal) + '" title="' + I18N.search + '" aria-label="' + I18N.search + '" data-action="editor.view.toggle_find" aria-pressed="' + state.findVisible + '">' + svgGlyph('search', 18) + '</button>' +
            '<button type="button" class="' + (state.renderSideBySide ? hzSelected : hzNormal) + '" title="' + (state.renderSideBySide ? I18N.viewStackedDiff : I18N.viewSplitDiff) + '" aria-label="' + (state.renderSideBySide ? I18N.viewStackedDiff : I18N.viewSplitDiff) + '" data-action="editor.diff.toggle_split" aria-pressed="' + state.renderSideBySide + '">' + svgGlyph(state.renderSideBySide ? 'splitscreen' : 'view_column_2', 18) + '</button>' +
            '<button type="button" class="' + (state.ignoreWhitespace ? hzSelected : hzNormal) + '" title="' + (state.ignoreWhitespace ? I18N.showWhitespace : I18N.hideWhitespace) + '" aria-label="' + (state.ignoreWhitespace ? I18N.showWhitespace : I18N.hideWhitespace) + '" data-action="editor.diff.toggle_whitespace" aria-pressed="' + state.ignoreWhitespace + '">' + svgGlyph('space_bar', 18) + '</button>' +
            '<button type="button" class="' + (state.expandAll ? hzSelected : hzNormal) + '" title="' + (state.expandAll ? I18N.collapseAll : I18N.expandAll) + '" aria-label="' + (state.expandAll ? I18N.collapseAll : I18N.expandAll) + '" data-action="' + expandAction + '" aria-pressed="' + state.expandAll + '">' + svgGlyph(state.expandAll ? 'collapse_all' : 'expand_all', 18) + '</button>' +
          '</div>' +
        '</div>' +
        findBarHtml +
        (state.loadingChanges
          ? '<div data-testid="review-changes-loading" class="flex items-center justify-center h-full w-full bg-background">' + svgGlyph('progress_activity', 40, 'animate-spin') + '</div>'
          : '<div data-testid="diff-scroll-container" class="flex-1 min-h-0 overflow-y-auto p-3 flex flex-col gap-3">' +
              (diffs.length === 0
                ? '<div class="flex items-center justify-center p-6 text-sm text-muted-foreground select-none">No changes to review</div>'
                : diffs.map(function (fd, idx) {
                    return renderDiffCardHtml(fd, {
                      fileIndex: idx,
                      renderSideBySide: state.renderSideBySide,
                      wordWrap: state.wordWrap,
                      expandAll: state.expandAll,
                      collapsed: !!state.collapsedFiles[idx],
                      expansionState: state.expansionStates[idx] || {},
                      activeCommentTarget: state.activeCommentTarget,
                      commentDraft: state.commentDraft
                    });
                  }).join('')) +
            '</div>');
      } else {
        var activeFile = diffs.find(function (f) { return f.uri === state.activeTab; }) || diffs[0];
        contentHtml = findBarHtml + '<div data-testid="diff-scroll-container" class="flex-1 min-h-0 overflow-y-auto">' +
          renderCodeViewerHtml(activeFile) +
        '</div>';
      }

      container.innerHTML =
        '<div class="h-full w-full flex flex-col browser-hole-ancestor" data-side-panel-focus-scope="true" data-route="' + escHtml(state.route) + '">' +
          '<div data-side-panel-strip="true" class="agy-layout-vars shrink-0 flex items-center gap-0.5 border-b pl-1.5" data-active-tab-id="' + escHtml(state.activeTab) + '" style="height: 40px; padding-top: 0px; --strip-top-padding: 0px; --strip-row-height: 40px;">' +
            '<div data-testid="side-panel-tab-strip-scroller" class="flex items-center overflow-x-auto select-none scrollbar-none min-w-0 gap-px py-1" style="scrollbar-width: none; overscroll-behavior-y: none;">' + tabsHtml + '</div>' +
          '</div>' +
          '<div class="flex-1 min-h-0 flex">' +
            '<aside class="w-60 shrink-0 border-r border-border flex flex-col min-h-0">' +
              '<div class="p-2 border-b border-border">' +
                '<div class="flex items-center gap-1.5 rounded-md border border-border bg-secondary/40 px-2 py-1 focus-within:border-ring">' +
                  svgGlyph('search', 14) +
                  '<input data-testid="file-tree-filter-input" aria-label="Filter files" class="flex-1 min-w-0 bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none border-none" data-action="editor.tree.filter" type="text" placeholder="Filter files..." value="' + escHtml(state.treeFilter) + '" />' +
                  (state.treeFilter.length > 0
                    ? '<button type="button" data-testid="file-tree-filter-clear" aria-label="Clear filter" title="Clear filter" class="flex items-center justify-center rounded p-0.5 text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer border-none bg-transparent" data-action="editor.tree.clear_filter">' + svgGlyph('close', 14) + '</button>'
                    : '') +
                '</div>' +
              '</div>' +
              (filterErr ? '<div data-testid="file-tree-filter-error" role="status" class="px-1 pt-2 pb-0.5 text-xs text-muted-foreground">' + escHtml(filterErr) + '</div>' : '') +
              (!filterErr && matchedCount === 0 ? '<div data-testid="file-tree-filter-empty" role="status" class="px-1 pt-2 pb-0.5 text-sm text-muted-foreground">Empty directory</div>' : '') +
              (state.treePaused ? '<div data-testid="file-tree-paused-notice" class="p-2 shrink-0 text-xs text-muted-foreground">Resume it to browse workspace files.</div>' : '') +
              '<div class="group/tree flex-1 min-h-0 overflow-y-auto p-1.5">' + treeHtml + '</div>' +
            '</aside>' +
            '<div class="flex-1 min-w-0 flex flex-col min-h-0">' +
              '<div class="flex items-center px-3 py-1 border-b border-border shrink-0">' + bcHtml + '</div>' +
              contentHtml +
            '</div>' +
          '</div>' +
        '</div>';

      /* Bind filter input (matches main.js @11823600 Escape-to-clear) */
      var filterEl = container.querySelector('[data-testid="file-tree-filter-input"]');
      if (filterEl) {
        filterEl.addEventListener('input', function (ev) {
          state.treeFilter = ev.target.value;
          dispatchEditorJs2Wasm(J2W_EDITOR_NODE.treeFilter, J2W_EV_INPUT, {
            length: state.treeFilter.length
          });
          render();
          var nextFilter = container.querySelector('[data-testid="file-tree-filter-input"]');
          if (nextFilter) {
            nextFilter.focus();
            nextFilter.setSelectionRange(state.treeFilter.length, state.treeFilter.length);
          }
        });
        filterEl.addEventListener('keydown', function (ev) {
          if (ev.key === 'Escape' && state.treeFilter) {
            ev.preventDefault();
            ev.stopPropagation();
            state.treeFilter = '';
            dispatchEditorJs2Wasm(J2W_EDITOR_NODE.treeFilter, J2W_EV_INPUT, {
              length: 0,
              cleared: true
            });
            render();
            var nextFilter = container.querySelector('[data-testid="file-tree-filter-input"]');
            if (nextFilter) nextFilter.focus();
          }
        });
      }

      /* Bind inline comment composer textarea if open */
      var commentInput = container.querySelector('[data-testid="inline-comment-input"]');
      if (commentInput) {
        commentInput.addEventListener('input', function (ev) {
          state.commentDraft = ev.target.value;
        });
      }

      /* Apply find highlights & bind find input when Find bar is visible */
      if (state.findVisible) {
        applyFindHighlights();
        var findInput = container.querySelector('[data-testid="find-input"]');
        if (findInput) {
          findInput.addEventListener('input', function (ev) {
            state.findQuery = ev.target.value;
            state.findMatchIndex = 0;
            applyFindHighlights();
          });
          findInput.addEventListener('keydown', function (ev) {
            if (ev.key === 'Escape') {
              ev.preventDefault();
              state.findVisible = false;
              state.findQuery = '';
              state.findMatchCount = 0;
              render();
            } else if (ev.key === 'Enter') {
              ev.preventDefault();
              stepFindMatch(ev.shiftKey ? -1 : 1);
            }
          });
        }
      }

      var abCustom = shouldUseCustomEditor();
      if (container && typeof container.setAttribute === 'function') {
        container.setAttribute('data-ab-mode', abCustom ? 'custom' : 'js');
        if (abCustom) {
          container.setAttribute('data-csg-surface-id', String(EDITOR_SURFACE_ID));
        } else if (typeof container.removeAttribute === 'function') {
          container.removeAttribute('data-csg-surface-id');
        }
      }
      var nextScrollEl = container.querySelector('[data-testid="diff-scroll-container"]');
      if (nextScrollEl) {
        nextScrollEl.scrollTop = sameTab ? prevScrollTop : 0;
      }
      if (abCustom && (!container.__csgEditorVdomMounted)) {
        container.__csgEditorVdomMounted = true;
        mountEditorSurfaceAB(container, { bindEvents: false });
      }
    }

    function applyFindHighlights() {
      var cells = container.querySelectorAll('.line-content');
      var matches = [];
      var q = state.findQuery.toLowerCase();
      for (var i = 0; i < cells.length; i++) {
        cells[i].classList.remove('bg-find-match', 'bg-find-current', 'text-foreground');
        if (q && (cells[i].textContent || '').toLowerCase().indexOf(q) !== -1) {
          cells[i].classList.add('bg-find-match', 'text-foreground');
          matches.push(cells[i]);
        }
      }
      state.findMatchCount = matches.length;
      if (matches.length > 0) {
        if (state.findMatchIndex >= matches.length) state.findMatchIndex = 0;
        if (state.findMatchIndex < 0) state.findMatchIndex = matches.length - 1;
        var cur = matches[state.findMatchIndex];
        cur.classList.remove('bg-find-match');
        cur.classList.add('bg-find-current', 'text-foreground');
        if (typeof cur.scrollIntoView === 'function') {
          cur.scrollIntoView({ block: 'nearest' });
        }
      }
      var countEl = container.querySelector('[data-testid="find-count"]');
      if (countEl) {
        countEl.textContent = q ? (matches.length > 0 ? ((state.findMatchIndex + 1) + '/' + matches.length) : '0/0') : '';
      }
    }

    function stepFindMatch(delta) {
      if (state.findMatchCount <= 0) return;
      state.findMatchIndex = (state.findMatchIndex + delta + state.findMatchCount) % state.findMatchCount;
      applyFindHighlights();
    }

    function onKeyDown(ev) {
      if ((ev.ctrlKey || ev.metaKey) && !ev.altKey && (ev.key === 'f' || ev.key === 'F')) {
        ev.preventDefault();
        state.findVisible = true;
        render();
        var fi = container.querySelector('[data-testid="find-input"]');
        if (fi) { fi.focus(); fi.select(); }
      } else if (ev.key === 'Escape' && (state.findVisible || state.diffModeMenuOpen)) {
        ev.preventDefault();
        state.findVisible = false;
        state.findQuery = '';
        state.findMatchCount = 0;
        state.diffModeMenuOpen = false;
        render();
      }
    }
    if (container.__csgEditorCleanup) {
      container.__csgEditorCleanup();
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('keydown', onKeyDown);
    }

    function onClick(ev) {
      var btn = ev.target.closest('[data-action]');
      if (!btn) return;
      var act = btn.getAttribute('data-action');
      var diffs = getDiffs();

      if (act === 'editor.tab.select') {
        state.activeTab = btn.getAttribute('data-tab');
        dispatchEditorJs2Wasm(J2W_EDITOR_NODE.tabSwitch, J2W_EV_CLICK, {
          tab: state.activeTab || ''
        });
      } else if (act === 'editor.tab.close') {
        ev.stopPropagation();
        var t = btn.getAttribute('data-tab');
        state.openTabs = state.openTabs.filter(function (x) { return x !== t; });
        if (state.activeTab === t) {
          state.activeTab = 'review';
          dispatchEditorJs2Wasm(J2W_EDITOR_NODE.tabSwitch, J2W_EV_CLICK, {
            tab: state.activeTab,
            closedTab: t || ''
          });
        }
      } else if (act === 'editor.tree.open_file') {
        var uri = btn.getAttribute('data-uri');
        if (state.openTabs.indexOf(uri) === -1) state.openTabs.push(uri);
        state.activeTab = uri;
        dispatchEditorJs2Wasm(J2W_EDITOR_NODE.fileOpen, J2W_EV_CLICK, {
          uri: uri || ''
        });
      } else if (act === 'editor.tree.toggle_dir') {
        var dir = btn.getAttribute('data-dir');
        state.expandedDirs[dir] = state.expandedDirs[dir] === false;
      } else if (act === 'editor.diff.toggle_split') {
        state.renderSideBySide = !state.renderSideBySide;
        dispatchEditorJs2Wasm(J2W_EDITOR_NODE.diffSplitToggle, J2W_EV_CLICK, {
          renderSideBySide: state.renderSideBySide
        });
      } else if (act === 'editor.diff.toggle_whitespace') {
        state.ignoreWhitespace = !state.ignoreWhitespace;
      } else if (act === 'editor.view.toggle_word_wrap') {
        state.wordWrap = !state.wordWrap;
      } else if (act === 'editor.view.toggle_find') {
        state.findVisible = !state.findVisible;
        if (!state.findVisible) { state.findQuery = ''; state.findMatchCount = 0; }
        render();
        if (state.findVisible) {
          var findFocus = container.querySelector('[data-testid="find-input"]');
          if (findFocus) { findFocus.focus(); findFocus.select(); }
        }
        return;
      } else if (act === 'editor.find.next') {
        stepFindMatch(1);
        return;
      } else if (act === 'editor.find.prev') {
        stepFindMatch(-1);
        return;
      } else if (act === 'editor.find.close') {
        state.findVisible = false;
        state.findQuery = '';
        state.findMatchCount = 0;
      } else if (act === 'editor.diff.expand_all') {
        state.expandAll = true;
      } else if (act === 'editor.diff.collapse_all') {
        state.expandAll = false;
      } else if (act === 'editor.theme.toggle') {
        state.theme = state.theme === 'dark' ? 'light' : 'dark';
      } else if (act === 'editor.diff.toggle_file') {
        var fi = Number(btn.getAttribute('data-file'));
        state.collapsedFiles[fi] = !state.collapsedFiles[fi];
      } else if (act === 'editor.diff.expand_context_all' || act === 'editor.diff.expand_context_top10' || act === 'editor.diff.expand_context_bot10') {
        var fIdx = Number(btn.getAttribute('data-file'));
        var bIdx = Number(btn.getAttribute('data-block'));
        var fExp = state.expansionStates[fIdx] || (state.expansionStates[fIdx] = {});
        var cur = fExp[bIdx] || { top: E.DEFAULT_CONTEXT, bottom: E.DEFAULT_CONTEXT };
        if (act === 'editor.diff.expand_context_all') fExp[bIdx] = { top: 1e9, bottom: 0 };
        else if (act === 'editor.diff.expand_context_top10') fExp[bIdx] = { top: cur.top + E.EXPAND_STEP, bottom: cur.bottom };
        else if (act === 'editor.diff.expand_context_bot10') fExp[bIdx] = { top: cur.top, bottom: cur.bottom + E.EXPAND_STEP };
      } else if (act === 'editor.code.copy') {
        var fileAttr = btn.getAttribute('data-file');
        var text = '';
        if (fileAttr != null) {
          var fd = diffs[Number(fileAttr)];
          text = fd ? fd.modifiedContent : '';
        } else {
          var af = diffs.find(function (f) { return f.uri === state.activeTab; });
          text = af ? af.modifiedContent : '';
        }
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).catch(function () {});
        }
        btn.setAttribute('aria-label', I18N.copied);
        btn.setAttribute('title', I18N.copied);
        btn.innerHTML = svgGlyph('check', 14);
        setTimeout(function () {
          btn.setAttribute('aria-label', I18N.copyCode);
          btn.setAttribute('title', I18N.copyCode);
          btn.innerHTML = svgGlyph('content_copy', 14);
        }, 1200);
        return;
      } else if (act === 'editor.tree.clear_filter') {
        state.treeFilter = '';
        dispatchEditorJs2Wasm(J2W_EDITOR_NODE.treeFilter, J2W_EV_INPUT, {
          length: 0,
          cleared: true
        });
      } else if (act === 'editor.diff.select_mode') {
        if (btn.getAttribute('data-mode-pick') === 'true') {
          var nextMode = btn.getAttribute('data-mode-id');
          if (nextMode) state.diffViewMode = nextMode;
          state.diffModeMenuOpen = false;
        } else {
          state.diffModeMenuOpen = !state.diffModeMenuOpen;
        }
      } else if (act === 'editor.breadcrumb.navigate') {
        var bcPath = btn.getAttribute('data-bc-path') || '';
        var bcIdx = Number(btn.getAttribute('data-bc-idx') || 0);
        if (bcIdx === 0 && !bcPath) {
          state.treeFilter = '';
          state.activeTab = 'review';
          dispatchEditorJs2Wasm(J2W_EDITOR_NODE.tabSwitch, J2W_EV_CLICK, {
            tab: 'review'
          });
        } else if (bcPath) {
          var exactFile = diffs.find(function (f) { return f.uri === bcPath; });
          if (exactFile) {
            if (state.openTabs.indexOf(bcPath) === -1) state.openTabs.push(bcPath);
            state.activeTab = bcPath;
            dispatchEditorJs2Wasm(J2W_EDITOR_NODE.fileOpen, J2W_EV_CLICK, {
              uri: bcPath
            });
          } else {
            state.treeFilter = bcPath;
            state.expandedDirs[bcPath] = true;
            dispatchEditorJs2Wasm(J2W_EDITOR_NODE.treeFilter, J2W_EV_INPUT, {
              length: bcPath.length
            });
          }
        }
      } else if (act === 'editor.diff.comment_line') {
        ev.stopPropagation();
        var lineNum = Number(btn.getAttribute('data-line-num'));
        var side = btn.getAttribute('data-side') || 'modified';
        var cardEl = btn.closest('[data-file-uri]');
        var uriPath = btn.getAttribute('data-file-uri') || (cardEl ? cardEl.getAttribute('data-file-uri') : '') || '';
        if (uriPath && !isNaN(lineNum)) {
          state.activeCommentTarget = { fileUri: uriPath, lineNumber: lineNum, side: side };
          state.commentDraft = '';
          render();
          var commentEl = container.querySelector('[data-testid="inline-comment-input"]');
          if (commentEl) commentEl.focus();
          return;
        }
      } else if (act === 'editor.diff.comment_cancel') {
        state.activeCommentTarget = null;
        state.commentDraft = '';
      } else if (act === 'editor.diff.comment_submit') {
        if (state.activeCommentTarget && state.commentDraft.trim()) {
          state.comments.push({
            fileUri: state.activeCommentTarget.fileUri,
            lineNumber: state.activeCommentTarget.lineNumber,
            side: state.activeCommentTarget.side,
            body: state.commentDraft.trim()
          });
        }
        state.activeCommentTarget = null;
        state.commentDraft = '';
      }
      render();
    }

    container.addEventListener('click', onClick);

    function destroy() {
      if (typeof document !== 'undefined') document.removeEventListener('keydown', onKeyDown);
      container.removeEventListener('click', onClick);
      if (container.__csgEditorCleanup === destroy) container.__csgEditorCleanup = null;
    }
    container.__csgEditorCleanup = destroy;

    render();
    return {
      render: render,
      state: state,
      setPayloads: function (nextPayloads) {
        rawPayloads = Array.isArray(nextPayloads) && nextPayloads.length > 0 ? nextPayloads : SAMPLE_TURN_DIFFS;
        render();
      },
      openFilePayload: function (uri, content) {
        var existing = rawPayloads.find(function (p) { return p.uri === uri; });
        if (existing) {
          existing.modifiedContent = content;
        } else {
          rawPayloads.push({ uri: uri, originalContent: content, modifiedContent: content, hasModelEdited: false });
        }
        if (state.openTabs.indexOf(uri) === -1) state.openTabs.push(uri);
        state.activeTab = uri;
        dispatchEditorJs2Wasm(J2W_EDITOR_NODE.fileOpen, J2W_EV_CLICK, {
          uri: uri || ''
        });
        render();
      },
      destroy: destroy
    };
  }

  /* Live API loaders for GET /api/diff and GET /api/file (fallback to SAMPLE_TURN_DIFFS only offline) */
  function normalizeDiffResponse(data) {
    if (!data) return null;
    if (Array.isArray(data)) return data;
    if (Array.isArray(data.files)) {
      return data.files.map(function (f) {
        return {
          uri: f.uri || f.path || f.file || 'untitled',
          originalContent: f.originalContent != null ? f.originalContent : (f.original || ''),
          modifiedContent: f.modifiedContent != null ? f.modifiedContent : (f.modified || f.content || ''),
          hasModelEdited: !!f.hasModelEdited
        };
      });
    }
    if (data.fileDiffs && typeof data.fileDiffs === 'object') {
      return Object.keys(data.fileDiffs).map(function (uri) {
        var d = data.fileDiffs[uri] || {};
        return {
          uri: uri,
          originalContent: d.originalContent != null ? d.originalContent : (d.originalContents || ''),
          modifiedContent: d.modifiedContent != null ? d.modifiedContent : (d.modifiedContents || ''),
          hasModelEdited: !!d.hasModelEdited
        };
      });
    }
    return null;
  }

  function loadLiveDiff(apiBase, convId) {
    var base = String(apiBase || '').replace(/\/+$/, '');
    var qs = convId ? ('?id=' + encodeURIComponent(convId)) : '';
    var url = base + '/api/diff' + qs;
    if (typeof fetch !== 'function') return Promise.resolve(SAMPLE_TURN_DIFFS);
    return fetch(url, { credentials: 'include' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        var norm = normalizeDiffResponse(data);
        return (norm && norm.length > 0) ? norm : SAMPLE_TURN_DIFFS;
      })
      .catch(function () { return SAMPLE_TURN_DIFFS; });
  }

  function loadLiveFile(apiBase, filePath, convId) {
    var base = String(apiBase || '').replace(/\/+$/, '');
    var params = ['path=' + encodeURIComponent(filePath || '')];
    if (convId) params.push('id=' + encodeURIComponent(convId));
    var url = base + '/api/file?' + params.join('&');
    if (typeof fetch !== 'function') return Promise.resolve({ uri: filePath, content: '' });
    return fetch(url, { credentials: 'include' })
      .then(function (r) {
        if (!r.ok) return null;
        var ct = (r.headers && r.headers.get('content-type')) || '';
        if (ct.indexOf('application/json') !== -1) return r.json();
        return r.text().then(function (t) { return { uri: filePath, content: t }; });
      })
      .then(function (data) {
        if (!data) return { uri: filePath, content: '' };
        return {
          uri: data.uri || data.path || filePath,
          content: data.content != null ? data.content : (data.modifiedContent || '')
        };
      })
      .catch(function () { return { uri: filePath, content: '' }; });
  }

  /* Public API (also consumable by @ui-chat for inline message diffs and shell Review/Files pane) */
  root.CsgEditorSurface = {
    mount: mountEditorApp,
    mountFromRealFiles: function (container, filePairs) {
      return mountEditorApp(container, filePairs);
    },
    loadLiveDiff: loadLiveDiff,
    loadLiveFile: loadLiveFile,
    renderDiffCardHtml: renderDiffCardHtml,
    renderCodeViewerHtml: renderCodeViewerHtml,
    EDITOR_SURFACE_ID: EDITOR_SURFACE_ID,
    shouldUseCustomEditor: shouldUseCustomEditor,
    mountEditorSurfaceAB: mountEditorSurfaceAB,
    getHotStatus: getHotStatus,
    SAMPLE_TURN_DIFFS: SAMPLE_TURN_DIFFS
  };

  if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', function () {
      var el = document.getElementById('csg-editor-diff-panel');
      if (el) {
        var initial = (root.__CSG_EDITOR_FILES__ && Array.isArray(root.__CSG_EDITOR_FILES__))
          ? root.__CSG_EDITOR_FILES__
          : SAMPLE_TURN_DIFFS;
        mountEditorApp(el, initial);
      }
    });
  }
}(typeof globalThis !== 'undefined' ? globalThis : this));
