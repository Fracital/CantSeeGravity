/* Auto-synced 1:1 data twin of src/uikit/ports/sidebar-port/csg_sidebar_port.c */
/* Grounded in parity/dom/live_dom.json, parity/dom/geometry.json, parity/reverse/bundles/main.js. */
export const SIDEBAR_PORT_SURFACE_ID = 17;
export const SIDEBAR_PORT_EVENT_BASE = 2900;
export const SIDEBAR_PORT_VIEWPORT = Object.freeze({ w: 1829, h: 983 });
export const SIDEBAR_PORT_CONSTANTS = Object.freeze({
  defaultWidth: 256, minWidth: 256, maxWidth: 456, sashWidth: 8,
  topSpacerHeight: 40, rowPitch: 33, rowInnerHeight: 32, headerHeight: 24, sectionGapHeight: 14
});
export const SIDEBAR_PORT_NODES = Object.freeze([
  {
    "id": 1,
    "parentId": 0,
    "tag": "div",
    "domId": "sidebar-split",
    "classes": "relative flex w-full h-full outline-none",
    "attrs": { "data-split-root": "true" },
    "text": "",
    "x": 0.0,
    "y": 0.0,
    "w": 1829.0,
    "h": 983.0,
    "eventId": 0
  },
  {
    "id": 2,
    "parentId": 1,
    "tag": "div",
    "domId": "sidebar-pane",
    "classes": "flex",
    "text": "",
    "x": 0.0,
    "y": 0.0,
    "w": 256.0,
    "h": 983.0,
    "eventId": 0
  },
  {
    "id": 3,
    "parentId": 2,
    "tag": "div",
    "domId": "sidebar-pane-inner",
    "classes": "h-full w-full",
    "text": "",
    "x": 0.0,
    "y": 0.0,
    "w": 256.0,
    "h": 983.0,
    "eventId": 0
  },
  {
    "id": 4,
    "parentId": 3,
    "tag": "div",
    "domId": "sidebar-contents-vars",
    "classes": "contents",
    "style": "--color-sidebar: var(--shell-canvas); --sidebar: var(--shell-canvas);",
    "text": "",
    "x": 0.0,
    "y": 0.0,
    "w": 0.0,
    "h": 0.0,
    "eventId": 0
  },
  {
    "id": 5,
    "parentId": 4,
    "tag": "div",
    "domId": "sidebar-nav-root",
    "classes": "h-full w-full flex flex-col pb-2 bg-sidebar",
    "text": "",
    "x": 0.0,
    "y": 0.0,
    "w": 256.0,
    "h": 983.0,
    "eventId": 0
  },
  {
    "id": 6,
    "parentId": 5,
    "tag": "div",
    "domId": "sidebar-top-spacer",
    "classes": "shrink-0 flex items-center pr-2",
    "text": "",
    "x": 0.0,
    "y": 0.0,
    "w": 256.0,
    "h": 40.0,
    "eventId": 0
  },
  {
    "id": 7,
    "parentId": 6,
    "tag": "div",
    "domId": "sidebar-top-spacer-inner",
    "classes": "",
    "text": "",
    "x": 0.0,
    "y": 20.0,
    "w": 0.0,
    "h": 0.0,
    "eventId": 0
  },
  {
    "id": 8,
    "parentId": 5,
    "tag": "div",
    "domId": "sidebar-nav-wrap",
    "classes": "px-2",
    "text": "",
    "x": 0.0,
    "y": 40.0,
    "w": 256.0,
    "h": 104.0,
    "eventId": 0
  },
  {
    "id": 9,
    "parentId": 8,
    "tag": "div",
    "domId": "sidebar-navigation-items",
    "classes": "flex flex-col gap-1",
    "text": "",
    "x": 8.0,
    "y": 40.0,
    "w": 240.0,
    "h": 104.0,
    "eventId": 0
  },
  {
    "id": 10,
    "parentId": 9,
    "tag": "a",
    "domId": "new-conversation-button",
    "classes": "agy-button agy-button-custom inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer disabled:opacity-50 group/sidebar-button @container/sidebar-button select-none font-normal rounded-lg py-1.5 flex-grow w-full justify-start min-w-0 gap-2 px-2.5 overflow-hidden agy-sidebar-raised bg-background text-foreground shadow-sm ring-1 ring-inset ring-border hover:bg-card",
    "text": "",
    "x": 8.0,
    "y": 40.0,
    "w": 240.0,
    "h": 32.0,
    "eventId": 2901
  },
  {
    "id": 61,
    "parentId": 10,
    "tag": "span",
    "domId": "new-conversation-icon-outer",
    "classes": "shrink-0 flex items-center",
    "text": "",
    "x": 18.0,
    "y": 48.0,
    "w": 16.0,
    "h": 16.0,
    "eventId": 0
  },
  {
    "id": 62,
    "parentId": 61,
    "tag": "span",
    "domId": "new-conversation-icon-inner",
    "classes": "flex shrink-0 [&_svg]:size-4",
    "text": "",
    "x": 18.0,
    "y": 48.0,
    "w": 16.0,
    "h": 16.0,
    "eventId": 0
  },
  {
    "id": 11,
    "parentId": 62,
    "tag": "svg",
    "domId": "new-conversation-icon",
    "classes": "flex shrink-0",
    "text": "",
    "x": 18.0,
    "y": 48.0,
    "w": 16.0,
    "h": 16.0,
    "eventId": 0
  },
  {
    "id": 12,
    "parentId": 10,
    "tag": "span",
    "domId": "new-conversation-label",
    "classes": "truncate",
    "text": "New Conversation",
    "x": 42.0,
    "y": 46.0,
    "w": 116.0,
    "h": 20.0,
    "eventId": 0
  },
  {
    "id": 13,
    "parentId": 10,
    "tag": "kbd",
    "domId": "new-conversation-shortcut",
    "classes": "agy-sidebar-shortcut-hint agy-shortcut-keycap font-sans ml-auto -mr-0.5 shrink-0 items-center justify-center hidden group-hover/sidebar-button:inline-flex group-focus-visible/sidebar-button:inline-flex",
    "text": "Ctrl+Shift+O",
    "x": 0.0,
    "y": 0.0,
    "w": 0.0,
    "h": 0.0,
    "eventId": 0
  },
  {
    "id": 14,
    "parentId": 9,
    "tag": "button",
    "domId": "automations-button",
    "classes": "agy-button agy-button-custom inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer disabled:opacity-50 group/sidebar-button @container/sidebar-button select-none font-normal rounded-lg py-1.5 flex-grow w-full justify-start min-w-0 gap-2 px-2.5 overflow-hidden bg-transparent text-foreground hover:bg-sidebar-muted",
    "text": "",
    "x": 8.0,
    "y": 76.0,
    "w": 240.0,
    "h": 32.0,
    "eventId": 2902
  },
  {
    "id": 63,
    "parentId": 14,
    "tag": "span",
    "domId": "automations-icon-outer",
    "classes": "shrink-0 flex items-center",
    "text": "",
    "x": 18.0,
    "y": 84.0,
    "w": 16.0,
    "h": 16.0,
    "eventId": 0
  },
  {
    "id": 64,
    "parentId": 63,
    "tag": "span",
    "domId": "automations-icon-inner",
    "classes": "flex shrink-0 [&_svg]:size-4",
    "text": "",
    "x": 18.0,
    "y": 84.0,
    "w": 16.0,
    "h": 16.0,
    "eventId": 0
  },
  {
    "id": 15,
    "parentId": 64,
    "tag": "svg",
    "domId": "automations-icon",
    "classes": "flex shrink-0",
    "text": "",
    "x": 18.0,
    "y": 84.0,
    "w": 16.0,
    "h": 16.0,
    "eventId": 0
  },
  {
    "id": 16,
    "parentId": 14,
    "tag": "span",
    "domId": "automations-label",
    "classes": "truncate",
    "text": "Automations",
    "x": 42.0,
    "y": 82.0,
    "w": 81.6,
    "h": 20.0,
    "eventId": 0
  },
  {
    "id": 17,
    "parentId": 9,
    "tag": "div",
    "domId": "plugins-group",
    "classes": "group relative flex w-full items-center",
    "text": "",
    "x": 8.0,
    "y": 112.0,
    "w": 240.0,
    "h": 32.0,
    "eventId": 0
  },
  {
    "id": 18,
    "parentId": 17,
    "tag": "a",
    "domId": "plugins-button",
    "classes": "agy-button agy-button-custom inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer disabled:opacity-50 group/sidebar-button @container/sidebar-button select-none font-normal rounded-lg py-1.5 flex-grow w-full justify-start min-w-0 gap-2 px-2.5 overflow-hidden bg-transparent text-foreground hover:bg-sidebar-muted",
    "text": "",
    "x": 8.0,
    "y": 112.0,
    "w": 240.0,
    "h": 32.0,
    "eventId": 2903
  },
  {
    "id": 65,
    "parentId": 18,
    "tag": "span",
    "domId": "plugins-icon-outer",
    "classes": "shrink-0 flex items-center",
    "text": "",
    "x": 18.0,
    "y": 120.0,
    "w": 16.0,
    "h": 16.0,
    "eventId": 0
  },
  {
    "id": 66,
    "parentId": 65,
    "tag": "span",
    "domId": "plugins-icon-inner",
    "classes": "flex shrink-0 [&_svg]:size-4",
    "text": "",
    "x": 18.0,
    "y": 120.0,
    "w": 16.0,
    "h": 16.0,
    "eventId": 0
  },
  {
    "id": 19,
    "parentId": 66,
    "tag": "svg",
    "domId": "plugins-icon",
    "classes": "flex shrink-0",
    "text": "",
    "x": 18.0,
    "y": 120.0,
    "w": 16.0,
    "h": 16.0,
    "eventId": 0
  },
  {
    "id": 20,
    "parentId": 18,
    "tag": "span",
    "domId": "plugins-label",
    "classes": "truncate",
    "text": "Plugins",
    "x": 42.0,
    "y": 118.0,
    "w": 45.4,
    "h": 20.0,
    "eventId": 0
  },
  {
    "id": 21,
    "parentId": 5,
    "tag": "div",
    "domId": "sidebar-top-divider",
    "classes": "mt-3 h-px shrink-0",
    "text": "",
    "x": 0.0,
    "y": 156.0,
    "w": 256.0,
    "h": 1.0,
    "eventId": 0
  },
  {
    "id": 22,
    "parentId": 5,
    "tag": "div",
    "domId": "sidebar-scroll-outer",
    "classes": "relative flex-1 min-h-0 overflow-y-auto outline-none flex flex-col py-3",
    "text": "",
    "x": 0.0,
    "y": 157.0,
    "w": 256.0,
    "h": 777.0,
    "eventId": 0
  },
  {
    "id": 23,
    "parentId": 22,
    "tag": "div",
    "domId": "sidebar-scroll-rel",
    "classes": "w-full relative flex-1 min-h-0 h-full",
    "text": "",
    "x": 0.0,
    "y": 169.0,
    "w": 256.0,
    "h": 753.0,
    "eventId": 0
  },
  {
    "id": 24,
    "parentId": 23,
    "tag": "div",
    "domId": "sidebar-scroll-inner",
    "classes": "relative h-full w-full",
    "text": "",
    "x": 0.0,
    "y": 169.0,
    "w": 256.0,
    "h": 753.0,
    "eventId": 0
  },
  {
    "id": 25,
    "parentId": 24,
    "tag": "div",
    "domId": "conversation-list-sidebar",
    "classes": "relative w-full h-full overflow-y-auto overscroll-none outline-none px-2",
    "text": "",
    "x": 0.0,
    "y": 169.0,
    "w": 256.0,
    "h": 753.0,
    "eventId": 0
  },
  {
    "id": 26,
    "parentId": 25,
    "tag": "div",
    "domId": "conversation-list-canvas",
    "classes": "w-full relative",
    "text": "",
    "x": 8.0,
    "y": 169.0,
    "w": 240.0,
    "h": 3498.0,
    "eventId": 0
  },
  {
    "id": 27,
    "parentId": 26,
    "tag": "div",
    "domId": "pinned-sticky-wrap",
    "classes": "bg-sidebar",
    "text": "",
    "x": 8.0,
    "y": 169.0,
    "w": 240.0,
    "h": 24.0,
    "eventId": 0
  },
  {
    "id": 28,
    "parentId": 27,
    "tag": "div",
    "domId": "pinned-section-header",
    "classes": "group/section-header flex items-center justify-between select-none pl-2 py-1 pr-1 bg-sidebar",
    "text": "",
    "x": 8.0,
    "y": 169.0,
    "w": 240.0,
    "h": 24.0,
    "eventId": 0
  },
  {
    "id": 67,
    "parentId": 28,
    "tag": "div",
    "domId": "pinned-title-wrap",
    "classes": "flex min-w-0 flex-1 items-center gap-1.5",
    "text": "",
    "x": 16.0,
    "y": 173.0,
    "w": 176.0,
    "h": 16.0,
    "eventId": 0
  },
  {
    "id": 68,
    "parentId": 67,
    "tag": "h2",
    "domId": "pinned-heading",
    "classes": "text-sm select-none m-0 min-w-0 flex items-center text-foreground/50 font-medium",
    "text": "",
    "x": 16.0,
    "y": 173.0,
    "w": 57.9,
    "h": 16.0,
    "eventId": 0
  },
  {
    "id": 29,
    "parentId": 68,
    "tag": "button",
    "domId": "pinned-toggle-btn",
    "classes": "flex min-w-0 items-center border-none bg-transparent p-0 text-left cursor-pointer font-inherit text-inherit rounded focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring gap-1.5",
    "text": "",
    "x": 16.0,
    "y": 173.0,
    "w": 57.9,
    "h": 16.0,
    "eventId": 2904
  },
  {
    "id": 30,
    "parentId": 29,
    "tag": "span",
    "domId": "pinned-label",
    "classes": "truncate",
    "text": "Pinned",
    "x": 16.0,
    "y": 173.0,
    "w": 39.9,
    "h": 16.0,
    "eventId": 0
  },
  {
    "id": 31,
    "parentId": 29,
    "tag": "svg",
    "domId": "pinned-chevron",
    "classes": "shrink-0 transition-[opacity,transform] duration-150 opacity-0 group-hover/section-header:opacity-100 group-focus-within/section-header:opacity-100",
    "text": "",
    "x": 61.9,
    "y": 175.0,
    "w": 12.0,
    "h": 12.0,
    "eventId": 0
  },
  {
    "id": 69,
    "parentId": 28,
    "tag": "div",
    "domId": "pinned-actions-wrap",
    "classes": "flex items-center justify-end shrink-0 gap-1 -my-1",
    "text": "",
    "x": 200.0,
    "y": 171.0,
    "w": 44.0,
    "h": 20.0,
    "eventId": 0
  },
  {
    "id": 70,
    "parentId": 69,
    "tag": "span",
    "domId": "pinned-actions-hover-reveal",
    "classes": "flex items-center gap-1 opacity-0 group-hover/section-header:opacity-100 group-focus-within/section-header:opacity-100",
    "text": "",
    "x": 200.0,
    "y": 171.0,
    "w": 20.0,
    "h": 20.0,
    "eventId": 0
  },
  {
    "id": 32,
    "parentId": 70,
    "tag": "button",
    "domId": "pinned-actions-button",
    "classes": "agy-button agy-button-icon-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-5 w-5 shrink-0 flex items-center justify-center rounded-md hover:bg-sidebar-secondary",
    "text": "",
    "x": 200.0,
    "y": 171.0,
    "w": 20.0,
    "h": 20.0,
    "eventId": 2905
  },
  {
    "id": 33,
    "parentId": 69,
    "tag": "button",
    "domId": "customize-sidebar-button",
    "classes": "agy-button agy-button-icon-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-5 w-5 shrink-0 flex items-center justify-center rounded-md hover:bg-sidebar-secondary",
    "text": "",
    "x": 224.0,
    "y": 171.0,
    "w": 20.0,
    "h": 20.0,
    "eventId": 2906
  },
  {
    "id": 34,
    "parentId": 26,
    "tag": "div",
    "domId": "conversation-row-sidebar",
    "classes": "relative w-full select-none [-webkit-touch-callout:none] cursor-pointer flex flex-row justify-between rounded-lg agy-sidebar-row group rounded-[7px] px-2 py-1.5 items-center hover:bg-sidebar-muted hover:![--row-bg:var(--sidebar-muted)]",
    "text": "",
    "x": 8.0,
    "y": 193.0,
    "w": 240.0,
    "h": 32.0,
    "eventId": 0
  },
  {
    "id": 35,
    "parentId": 34,
    "tag": "a",
    "domId": "conversation-row-link",
    "classes": "agy-button agy-button-custom inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 absolute inset-0 no-underline focus-visible:![--tw-ring-inset:inset] rounded-lg",
    "text": "",
    "x": 8.0,
    "y": 194.0,
    "w": 240.0,
    "h": 31.0,
    "eventId": 2907
  },
  {
    "id": 71,
    "parentId": 34,
    "tag": "div",
    "domId": "conversation-row-title-outer",
    "classes": "relative flex gap-2 grow min-w-0 items-center pointer-events-none",
    "text": "",
    "x": 16.0,
    "y": 199.0,
    "w": 200.0,
    "h": 20.0,
    "eventId": 0
  },
  {
    "id": 72,
    "parentId": 71,
    "tag": "div",
    "domId": "conversation-row-title-col",
    "classes": "flex flex-col items-start min-w-0 transition-opacity w-full text-secondary-foreground group-hover:text-foreground",
    "text": "",
    "x": 16.0,
    "y": 199.0,
    "w": 200.0,
    "h": 20.0,
    "eventId": 0
  },
  {
    "id": 73,
    "parentId": 72,
    "tag": "div",
    "domId": "conversation-row-title-inner",
    "classes": "flex items-center gap-1.5 min-w-0 w-full",
    "text": "",
    "x": 16.0,
    "y": 199.0,
    "w": 200.0,
    "h": 20.0,
    "eventId": 0
  },
  {
    "id": 36,
    "parentId": 73,
    "tag": "span",
    "domId": "conversation-row-title",
    "classes": "truncate inline-block truncate text-left w-full",
    "text": "powerMouse",
    "x": 16.0,
    "y": 199.0,
    "w": 200.0,
    "h": 20.0,
    "eventId": 0
  },
  {
    "id": 74,
    "parentId": 34,
    "tag": "div",
    "domId": "conversation-row-right",
    "classes": "relative flex items-center shrink-0 ml-2 pointer-events-none",
    "text": "",
    "x": 224.0,
    "y": 199.0,
    "w": 16.0,
    "h": 20.0,
    "eventId": 0
  },
  {
    "id": 75,
    "parentId": 74,
    "tag": "div",
    "domId": "conversation-row-right-inner",
    "classes": "relative flex items-center min-h-[1lh]",
    "text": "",
    "x": 224.0,
    "y": 199.0,
    "w": 16.0,
    "h": 20.0,
    "eventId": 0
  },
  {
    "id": 37,
    "parentId": 75,
    "tag": "div",
    "domId": "conversation-row-actions",
    "classes": "agy-row-actions flex items-center justify-end gap-0.5 z-10 absolute top-0 bottom-0 -right-1 pl-6 [&>*]:pointer-events-auto can-hover:opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 group-has-[:focus-visible]:opacity-100 has-[:focus-visible]:opacity-100",
    "text": "",
    "x": 170.0,
    "y": 199.0,
    "w": 74.0,
    "h": 20.0,
    "eventId": 0
  },
  {
    "id": 38,
    "parentId": 37,
    "tag": "button",
    "domId": "conversation-archive-button",
    "classes": "agy-button agy-button-icon inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-6 w-6 shrink-0 flex items-center justify-center rounded-md",
    "text": "",
    "x": 194.0,
    "y": 197.0,
    "w": 24.0,
    "h": 24.0,
    "eventId": 2908
  },
  {
    "id": 39,
    "parentId": 37,
    "tag": "button",
    "domId": "conversation-kebab",
    "classes": "agy-button agy-button-icon inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-6 w-6 shrink-0 flex items-center justify-center rounded-md",
    "text": "",
    "x": 220.0,
    "y": 197.0,
    "w": 24.0,
    "h": 24.0,
    "eventId": 2909
  },
  {
    "id": 76,
    "parentId": 75,
    "tag": "div",
    "domId": "conversation-row-status",
    "classes": "agy-row-status items-center gap-1.5 flex group-hover:opacity-0 group-has-[:focus-visible]:opacity-0 has-[:focus-visible]:opacity-0",
    "text": "",
    "x": 224.0,
    "y": 201.0,
    "w": 16.0,
    "h": 16.0,
    "eventId": 0
  },
  {
    "id": 40,
    "parentId": 76,
    "tag": "span",
    "domId": "conversation-row-age",
    "classes": "text-sm text-foreground opacity-60 min-w-4 shrink-0 text-right tabular-nums",
    "text": "1h",
    "x": 224.0,
    "y": 201.0,
    "w": 16.0,
    "h": 16.0,
    "eventId": 0
  },
  {
    "id": 41,
    "parentId": 76,
    "tag": "span",
    "domId": "status-loading-spinner",
    "classes": "grid place-content-center shrink-0 opacity-70",
    "style": "width: 16px; height: 16px; grid-template-columns: repeat(2, 4px); gap: 2px;",
    "text": "",
    "x": 224.0,
    "y": 234.0,
    "w": 16.0,
    "h": 16.0,
    "eventId": 0
  },
  {
    "id": 77,
    "parentId": 41,
    "tag": "span",
    "domId": "status-loading-dot-1",
    "classes": "rounded-full bg-current",
    "attrs": { "data-agent-state-dot": "" },
    "style": "width: 4px; height: 4px; animation: 1.4s ease-in-out 0s infinite normal none running agentStateDot;",
    "text": "",
    "x": 224.0,
    "y": 234.0,
    "w": 4.0,
    "h": 4.0,
    "eventId": 0
  },
  {
    "id": 78,
    "parentId": 41,
    "tag": "span",
    "domId": "status-loading-dot-2",
    "classes": "rounded-full bg-current",
    "attrs": { "data-agent-state-dot": "" },
    "style": "width: 4px; height: 4px; animation: 1.4s ease-in-out -1.05s infinite normal none running agentStateDot;",
    "text": "",
    "x": 230.0,
    "y": 234.0,
    "w": 4.0,
    "h": 4.0,
    "eventId": 0
  },
  {
    "id": 79,
    "parentId": 41,
    "tag": "span",
    "domId": "status-loading-dot-3",
    "classes": "rounded-full bg-current",
    "attrs": { "data-agent-state-dot": "" },
    "style": "width: 4px; height: 4px; animation: 1.4s ease-in-out -0.35s infinite normal none running agentStateDot;",
    "text": "",
    "x": 224.0,
    "y": 240.0,
    "w": 4.0,
    "h": 4.0,
    "eventId": 0
  },
  {
    "id": 80,
    "parentId": 41,
    "tag": "span",
    "domId": "status-loading-dot-4",
    "classes": "rounded-full bg-current",
    "attrs": { "data-agent-state-dot": "" },
    "style": "width: 4px; height: 4px; animation: 1.4s ease-in-out -0.7s infinite normal none running agentStateDot;",
    "text": "",
    "x": 230.0,
    "y": 240.0,
    "w": 4.0,
    "h": 4.0,
    "eventId": 0
  },
  {
    "id": 42,
    "parentId": 76,
    "tag": "div",
    "domId": "status-unread-dot",
    "classes": "relative flex items-center justify-center",
    "style": "width: 16px; height: 16px;",
    "text": "",
    "x": 224.0,
    "y": 267.0,
    "w": 16.0,
    "h": 16.0,
    "eventId": 0
  },
  {
    "id": 81,
    "parentId": 42,
    "tag": "div",
    "domId": "status-unread-halo",
    "classes": "absolute h-3.5 w-3.5 bg-primary rounded-full opacity-10",
    "text": "",
    "x": 225.0,
    "y": 268.0,
    "w": 14.0,
    "h": 14.0,
    "eventId": 0
  },
  {
    "id": 82,
    "parentId": 42,
    "tag": "div",
    "domId": "status-unread-core",
    "classes": "h-1.5 w-1.5 bg-primary rounded-full",
    "text": "",
    "x": 229.0,
    "y": 272.0,
    "w": 6.0,
    "h": 6.0,
    "eventId": 0
  },
  {
    "id": 43,
    "parentId": 26,
    "tag": "div",
    "domId": "section-gap",
    "classes": "",
    "text": "",
    "x": 8.0,
    "y": 622.0,
    "w": 240.0,
    "h": 14.0,
    "eventId": 0
  },
  {
    "id": 44,
    "parentId": 26,
    "tag": "div",
    "domId": "section-header",
    "classes": "",
    "attrs": {
      "data-testid": "section-header",
      "data-section-id": "status-unread",
      "data-title": "Unread",
      "data-collapsed": "false"
    },
    "text": "",
    "x": 8.0,
    "y": 636.0,
    "w": 240.0,
    "h": 24.0,
    "eventId": 0
  },
  {
    "id": 83,
    "parentId": 44,
    "tag": "div",
    "domId": "unread-section-header-inner",
    "classes": "group/section-header flex items-center justify-between select-none pl-2 py-1 pr-1 bg-sidebar",
    "text": "",
    "x": 8.0,
    "y": 636.0,
    "w": 240.0,
    "h": 24.0,
    "eventId": 0
  },
  {
    "id": 84,
    "parentId": 83,
    "tag": "div",
    "domId": "unread-title-wrap",
    "classes": "flex min-w-0 flex-1 items-center gap-1.5",
    "text": "",
    "x": 16.0,
    "y": 640.0,
    "w": 200.0,
    "h": 16.0,
    "eventId": 0
  },
  {
    "id": 85,
    "parentId": 84,
    "tag": "h2",
    "domId": "unread-heading",
    "classes": "text-sm select-none m-0 min-w-0 flex items-center text-foreground/50 font-medium",
    "text": "",
    "x": 16.0,
    "y": 640.0,
    "w": 60.0,
    "h": 16.0,
    "eventId": 0
  },
  {
    "id": 45,
    "parentId": 85,
    "tag": "button",
    "domId": "unread-toggle-btn",
    "classes": "flex min-w-0 items-center border-none bg-transparent p-0 text-left cursor-pointer font-inherit text-inherit rounded focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring gap-1.5",
    "text": "",
    "x": 16.0,
    "y": 640.0,
    "w": 60.0,
    "h": 16.0,
    "eventId": 2910
  },
  {
    "id": 46,
    "parentId": 45,
    "tag": "span",
    "domId": "unread-label",
    "classes": "truncate",
    "text": "Unread",
    "x": 16.0,
    "y": 640.0,
    "w": 42.0,
    "h": 16.0,
    "eventId": 0
  },
  {
    "id": 47,
    "parentId": 45,
    "tag": "svg",
    "domId": "unread-chevron",
    "classes": "shrink-0 transition-[opacity,transform] duration-150 opacity-0 group-hover/section-header:opacity-100 group-focus-within/section-header:opacity-100",
    "text": "",
    "x": 64.0,
    "y": 642.0,
    "w": 12.0,
    "h": 12.0,
    "eventId": 0
  },
  {
    "id": 86,
    "parentId": 83,
    "tag": "div",
    "domId": "unread-actions-wrap",
    "classes": "flex items-center justify-end shrink-0 gap-1 -my-1",
    "text": "",
    "x": 224.0,
    "y": 638.0,
    "w": 20.0,
    "h": 20.0,
    "eventId": 0
  },
  {
    "id": 87,
    "parentId": 86,
    "tag": "span",
    "domId": "unread-actions-span",
    "classes": "flex items-center gap-1",
    "text": "",
    "x": 224.0,
    "y": 638.0,
    "w": 20.0,
    "h": 20.0,
    "eventId": 0
  },
  {
    "id": 88,
    "parentId": 87,
    "tag": "span",
    "domId": "section-hover-reveal",
    "classes": "flex items-center gap-1 transition-opacity duration-100 opacity-0 group-hover/section-header:opacity-100 group-focus-within/section-header:opacity-100",
    "attrs": {
      "data-testid": "section-hover-reveal",
      "data-section-active": "false"
    },
    "text": "",
    "x": 224.0,
    "y": 638.0,
    "w": 20.0,
    "h": 20.0,
    "eventId": 0
  },
  {
    "id": 48,
    "parentId": 88,
    "tag": "button",
    "domId": "sidebar-add-project-button",
    "classes": "agy-button agy-button-icon-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-5 w-5 shrink-0 flex items-center justify-center rounded-md hover:bg-sidebar-secondary",
    "text": "",
    "x": 224.0,
    "y": 638.0,
    "w": 20.0,
    "h": 20.0,
    "eventId": 2911
  },
  {
    "id": 49,
    "parentId": 5,
    "tag": "div",
    "domId": "sidebar-bottom-divider",
    "classes": "mx-2 h-px shrink-0",
    "text": "",
    "x": 8.0,
    "y": 934.0,
    "w": 240.0,
    "h": 1.0,
    "eventId": 0
  },
  {
    "id": 50,
    "parentId": 5,
    "tag": "div",
    "domId": "sidebar-footer-wrap",
    "classes": "flex flex-col gap-px pt-2 px-2",
    "text": "",
    "x": 0.0,
    "y": 935.0,
    "w": 256.0,
    "h": 40.0,
    "eventId": 0
  },
  {
    "id": 51,
    "parentId": 50,
    "tag": "button",
    "domId": "settings-button",
    "classes": "agy-button agy-button-custom inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer disabled:opacity-50 group/sidebar-button @container/sidebar-button select-none font-normal rounded-lg py-1.5 flex-grow w-full justify-start min-w-0 gap-2 px-2.5 overflow-hidden bg-transparent text-foreground hover:bg-sidebar-muted",
    "text": "",
    "x": 8.0,
    "y": 943.0,
    "w": 240.0,
    "h": 32.0,
    "eventId": 2912
  },
  {
    "id": 89,
    "parentId": 51,
    "tag": "span",
    "domId": "settings-icon-outer",
    "classes": "shrink-0 flex items-center",
    "text": "",
    "x": 18.0,
    "y": 951.0,
    "w": 16.0,
    "h": 16.0,
    "eventId": 0
  },
  {
    "id": 90,
    "parentId": 89,
    "tag": "span",
    "domId": "settings-icon-inner",
    "classes": "flex shrink-0 [&_svg]:size-4",
    "text": "",
    "x": 18.0,
    "y": 951.0,
    "w": 16.0,
    "h": 16.0,
    "eventId": 0
  },
  {
    "id": 52,
    "parentId": 90,
    "tag": "svg",
    "domId": "settings-icon",
    "classes": "flex shrink-0",
    "text": "",
    "x": 18.0,
    "y": 951.0,
    "w": 16.0,
    "h": 16.0,
    "eventId": 0
  },
  {
    "id": 53,
    "parentId": 51,
    "tag": "span",
    "domId": "settings-label",
    "classes": "truncate",
    "text": "Settings",
    "x": 42.0,
    "y": 949.0,
    "w": 51.7,
    "h": 20.0,
    "eventId": 0
  },
  {
    "id": 54,
    "parentId": 1,
    "tag": "div",
    "domId": "sidebar-sash-wrap",
    "classes": "flex-shrink-0 relative z-30 bg-transparent w-[1px] h-full",
    "attrs": { "data-split-sash": "true" },
    "text": "",
    "x": 256.0,
    "y": 0.0,
    "w": 1.0,
    "h": 983.0,
    "eventId": 0
  },
  {
    "id": 55,
    "parentId": 54,
    "tag": "div",
    "domId": "sidebar-sash",
    "classes": "absolute z-10 bg-transparent flex items-center justify-center touch-none flex-row top-0 h-full cursor-col-resize transition-all shrink-0 group",
    "text": "",
    "x": 252.5,
    "y": 0.0,
    "w": 8.0,
    "h": 983.0,
    "eventId": 2913
  },
  {
    "id": 91,
    "parentId": 55,
    "tag": "div",
    "domId": "sidebar-sash-line-outer",
    "classes": "bg-transparent flex group w-fit h-full",
    "text": "",
    "x": 256.0,
    "y": 0.0,
    "w": 1.0,
    "h": 983.0,
    "eventId": 0
  },
  {
    "id": 92,
    "parentId": 91,
    "tag": "div",
    "domId": "sidebar-sash-line-inner",
    "classes": "bg-border transition-all opacity-0 group-hover:opacity-50 w-[1px] h-full group-hover:w-[7px]",
    "text": "",
    "x": 256.0,
    "y": 0.0,
    "w": 1.0,
    "h": 983.0,
    "eventId": 0
  },
  {
    "id": 56,
    "parentId": 1,
    "tag": "div",
    "domId": "sidebar-topleft-overlay",
    "classes": "absolute left-0 top-0 flex items-center shrink-0 z-50",
    "text": "",
    "x": 0.0,
    "y": 0.0,
    "w": 159.6,
    "h": 40.0,
    "eventId": 0
  },
  {
    "id": 93,
    "parentId": 56,
    "tag": "div",
    "domId": "sidebar-topleft-inner",
    "classes": "flex items-center pl-2",
    "text": "",
    "x": 8.0,
    "y": 0.0,
    "w": 151.6,
    "h": 40.0,
    "eventId": 0
  },
  {
    "id": 94,
    "parentId": 93,
    "tag": "span",
    "domId": "sidebar-header-wordmark-wrap",
    "classes": "flex items-center gap-1.5 shrink-0 pl-2 pr-1.5 mr-1",
    "text": "",
    "x": 16.0,
    "y": 10.0,
    "w": 73.6,
    "h": 20.0,
    "eventId": 0
  },
  {
    "id": 57,
    "parentId": 94,
    "tag": "span",
    "domId": "sidebar-header-wordmark",
    "classes": "font-semibold truncate text-lg",
    "text": "Antigravity",
    "x": 16.0,
    "y": 10.0,
    "w": 73.6,
    "h": 20.0,
    "eventId": 0
  },
  {
    "id": 95,
    "parentId": 93,
    "tag": "div",
    "domId": "sidebar-topleft-actions",
    "classes": "flex items-center gap-1",
    "text": "",
    "x": 99.6,
    "y": 6.0,
    "w": 60.0,
    "h": 28.0,
    "eventId": 0
  },
  {
    "id": 58,
    "parentId": 95,
    "tag": "button",
    "domId": "sidebar-toggle",
    "classes": "agy-button agy-button-icon-lg inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 h-7 w-7 shrink-0 flex items-center justify-center rounded-lg group bg-transparent text-secondary-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary",
    "text": "",
    "x": 99.6,
    "y": 6.0,
    "w": 28.0,
    "h": 28.0,
    "eventId": 2914
  },
  {
    "id": 96,
    "parentId": 58,
    "tag": "span",
    "domId": "sidebar-toggle-icon-outer",
    "classes": "relative flex items-center justify-center",
    "style": "width: 18px; height: 18px;",
    "text": "",
    "x": 104.6,
    "y": 11.0,
    "w": 18.0,
    "h": 18.0,
    "eventId": 0
  },
  {
    "id": 97,
    "parentId": 96,
    "tag": "span",
    "domId": "sidebar-toggle-icon-inner",
    "classes": "absolute inset-0 flex items-center justify-center",
    "text": "",
    "x": 104.6,
    "y": 11.0,
    "w": 18.0,
    "h": 18.0,
    "eventId": 0
  },
  {
    "id": 98,
    "parentId": 97,
    "tag": "svg",
    "domId": "sidebar-toggle-icon",
    "classes": "pointer-events-none outline-none",
    "attrs": { "data-glyph": "dock_to_right_fill" },
    "text": "",
    "x": 104.6,
    "y": 11.0,
    "w": 18.0,
    "h": 18.0,
    "eventId": 0
  },
  {
    "id": 59,
    "parentId": 95,
    "tag": "button",
    "domId": "sidebar-search-button",
    "classes": "agy-button agy-button-icon-lg inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 h-7 w-7 shrink-0 flex items-center justify-center rounded-lg group bg-transparent text-secondary-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary",
    "text": "",
    "x": 131.6,
    "y": 6.0,
    "w": 28.0,
    "h": 28.0,
    "eventId": 2915
  },
  {
    "id": 99,
    "parentId": 59,
    "tag": "span",
    "domId": "sidebar-search-icon-outer",
    "classes": "relative flex items-center justify-center",
    "style": "width: 18px; height: 18px;",
    "text": "",
    "x": 136.6,
    "y": 11.0,
    "w": 18.0,
    "h": 18.0,
    "eventId": 0
  },
  {
    "id": 100,
    "parentId": 99,
    "tag": "span",
    "domId": "sidebar-search-icon-inner",
    "classes": "absolute inset-0 flex items-center justify-center",
    "text": "",
    "x": 136.6,
    "y": 11.0,
    "w": 18.0,
    "h": 18.0,
    "eventId": 0
  },
  {
    "id": 101,
    "parentId": 100,
    "tag": "svg",
    "domId": "sidebar-search-icon",
    "classes": "pointer-events-none outline-none",
    "attrs": { "data-glyph": "search" },
    "text": "",
    "x": 136.6,
    "y": 11.0,
    "w": 18.0,
    "h": 18.0,
    "eventId": 0
  },
  {
    "id": 102,
    "parentId": 1,
    "tag": "div",
    "domId": "sidebar-topright-overlay",
    "classes": "absolute right-0 z-50 flex items-center shrink-0",
    "text": "",
    "x": 1785.0,
    "y": 0.0,
    "w": 44.0,
    "h": 40.0,
    "eventId": 0
  },
  {
    "id": 103,
    "parentId": 102,
    "tag": "div",
    "domId": "sidebar-topright-cluster",
    "classes": "relative flex items-center gap-1 bg-[var(--shell-canvas)] pr-2",
    "text": "",
    "x": 1785.0,
    "y": 6.0,
    "w": 44.0,
    "h": 28.0,
    "eventId": 0
  },
  {
    "id": 60,
    "parentId": 103,
    "tag": "button",
    "domId": "toggle-aux-sidebar",
    "classes": "agy-button agy-button-icon-lg inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 h-7 w-7 shrink-0 flex items-center justify-center rounded-lg group bg-transparent text-secondary-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary",
    "text": "",
    "x": 1793.0,
    "y": 6.0,
    "w": 28.0,
    "h": 28.0,
    "eventId": 2916
  },
  {
    "id": 104,
    "parentId": 60,
    "tag": "span",
    "domId": "toggle-aux-sidebar-icon-outer",
    "classes": "relative flex items-center justify-center",
    "style": "width: 18px; height: 18px;",
    "text": "",
    "x": 1798.0,
    "y": 11.0,
    "w": 18.0,
    "h": 18.0,
    "eventId": 0
  },
  {
    "id": 105,
    "parentId": 104,
    "tag": "span",
    "domId": "toggle-aux-sidebar-icon-inner",
    "classes": "absolute inset-0 flex items-center justify-center",
    "text": "",
    "x": 1798.0,
    "y": 11.0,
    "w": 18.0,
    "h": 18.0,
    "eventId": 0
  },
  {
    "id": 106,
    "parentId": 105,
    "tag": "svg",
    "domId": "toggle-aux-sidebar-icon",
    "classes": "pointer-events-none outline-none",
    "attrs": { "data-glyph": "dock_to_left" },
    "text": "",
    "x": 1798.0,
    "y": 11.0,
    "w": 18.0,
    "h": 18.0,
    "eventId": 0
  }
]);
export const SIDEBAR_PORT_TOKENS = Object.freeze([
  {
    "cssVar": "--background",
    "value": "#070708"
  },
  {
    "cssVar": "--color-background",
    "value": "#070708"
  },
  {
    "cssVar": "--sidebar",
    "value": "#111114"
  },
  {
    "cssVar": "--color-sidebar",
    "value": "#111114"
  },
  {
    "cssVar": "--shell",
    "value": "#111114"
  },
  {
    "cssVar": "--shell-canvas",
    "value": "var(--sidebar)"
  },
  {
    "cssVar": "--sidebar-muted",
    "value": "rgb(255 255 255 / 0.048)"
  },
  {
    "cssVar": "--sidebar-secondary",
    "value": "rgb(255 255 255 / 0.09)"
  },
  {
    "cssVar": "--card",
    "value": "#131317"
  },
  {
    "cssVar": "--border",
    "value": "rgb(255 255 255 / 0.06)"
  },
  {
    "cssVar": "--foreground",
    "value": "#FFFFFF"
  },
  {
    "cssVar": "--secondary",
    "value": "rgb(255 255 255 / 0.075)"
  },
  {
    "cssVar": "--secondary-foreground",
    "value": "#BCBDC6"
  },
  {
    "cssVar": "--muted",
    "value": "rgb(255 255 255 / 0.042)"
  },
  {
    "cssVar": "--muted-foreground",
    "value": "#87888F"
  },
  {
    "cssVar": "--primary",
    "value": "#2F71E3"
  },
  {
    "cssVar": "--primary-foreground",
    "value": "#FFFFFF"
  },
  {
    "cssVar": "--ease-expo-out",
    "value": "cubic-bezier(0.16, 1, 0.3, 1)"
  },
  {
    "cssVar": "--ease-cubic-out",
    "value": "cubic-bezier(0.23, 1, 0.32, 1)"
  },
  {
    "cssVar": "--sidebar-width",
    "value": "min(256px, max(0px, 100vw - 309px))"
  }
]);
export const SIDEBAR_PORT_EVENTS = Object.freeze([
  {
    "eventId": 2901,
    "domEvent": "click",
    "actionName": "route:/"
  },
  {
    "eventId": 2902,
    "domEvent": "click",
    "actionName": "action:automations.open"
  },
  {
    "eventId": 2903,
    "domEvent": "click",
    "actionName": "route:/customizations"
  },
  {
    "eventId": 2904,
    "domEvent": "click",
    "actionName": "sidebar:section.toggle.pinned"
  },
  {
    "eventId": 2905,
    "domEvent": "click",
    "actionName": "sidebar:pinned.actions"
  },
  {
    "eventId": 2906,
    "domEvent": "click",
    "actionName": "sidebar:customize.open"
  },
  {
    "eventId": 2907,
    "domEvent": "click",
    "actionName": "route:/c/:id"
  },
  {
    "eventId": 2908,
    "domEvent": "click",
    "actionName": "action:history.archive"
  },
  {
    "eventId": 2909,
    "domEvent": "click",
    "actionName": "menu:conversation.kebab"
  },
  {
    "eventId": 2910,
    "domEvent": "click",
    "actionName": "sidebar:section.toggle.unread"
  },
  {
    "eventId": 2911,
    "domEvent": "click",
    "actionName": "action:project.create"
  },
  {
    "eventId": 2912,
    "domEvent": "click",
    "actionName": "action:settings.open"
  },
  {
    "eventId": 2913,
    "domEvent": "mousedown/touchstart/pointerdown",
    "actionName": "sidebar:resize"
  },
  {
    "eventId": 2914,
    "domEvent": "click",
    "actionName": "action:sidebar.toggleSidebar"
  },
  {
    "eventId": 2915,
    "domEvent": "click",
    "actionName": "command:openConvoPicker"
  },
  {
    "eventId": 2916,
    "domEvent": "click",
    "actionName": "action:auxSidebar.toggle"
  }
]);
export const SIDEBAR_PORT_GLYPHS = Object.freeze([
  {
    "id": 1,
    "name": "add",
    "viewBox": "0 -960 960 960",
    "width": 16,
    "height": 16,
    "mainJsOffset": 2938430,
    "pathLen": 242,
    "d": "M450-450H250q-12.75,0-21.37-8.63T220-480.01t8.62-21.37T250-510H450V-710q0-12.75 8.63-21.37T480.01-740t21.37,8.62T510-710v200H710q12.75,0 21.37,8.63T740-479.99t-8.62,21.37T710-450H510v200q0,12.75-8.63,21.37T479.99-220t-21.37-8.62T450-250V-450Z"
  },
  {
    "id": 2,
    "name": "schedule",
    "viewBox": "0 -960 960 960",
    "width": 16,
    "height": 16,
    "mainJsOffset": 3095005,
    "pathLen": 492,
    "d": "M510-492.15V-650q0-12.75-8.63-21.37T479.99-680t-21.37,8.62T450-650v167.08q0,7.06 2.62,13.69T460.85-457l137,137q8.31,8.31 20.88,8.5T640-320t8.69-21.08T640-362.15l-130-130ZM480.07-100q-78.84,0-148.2-29.92T211.18-211.13T129.93-331.76T100-479.93t29.92-148.2t81.21-120.68t120.63-81.25T479.93-860t148.2,29.92t120.68,81.21t81.25,120.63T860-480.07t-29.92,148.2T748.87-211.18T628.24-129.93T480.07-100ZM480-480Zm0,320q133,0 226.5-93.5T800-480T706.5-706.5T480-800T253.5-706.5T160-480t93.5,226.5T480-160Z"
  },
  {
    "id": 3,
    "name": "dashboard_customize",
    "viewBox": "0 -960 960 960",
    "width": 16,
    "height": 16,
    "mainJsOffset": 2981083,
    "pathLen": 874,
    "d": "M166.15-530q-15.37,0-25.76-10.39T130-566.15V-793.85q0-15.37 10.39-25.76T166.15-830H393.85q15.37,0 25.76,10.39T430-793.85v227.69q0,15.37-10.39,25.76T393.85-530H166.15ZM190-770v180V-770ZM566.15-530q-15.37,0-25.76-10.39T530-566.15V-793.85q0-15.37 10.39-25.76T566.15-830H793.85q15.37,0 25.76,10.39T830-793.85v227.69q0,15.37-10.39,25.76T793.85-530H566.15ZM590-770v180V-770ZM166.15-130q-15.37,0-25.76-10.39T130-166.15V-393.85q0-15.37 10.39-25.76T166.15-430H393.85q15.37,0 25.76,10.39T430-393.85v227.69q0,15.37-10.39,25.76T393.85-130H166.15ZM190-370v180V-370ZM679.99-130q-12.76,0-21.37-8.62T650-160v-90H559q-12.38,0-20.69-8.63T530-280.01t8.62-21.37T560-310h90v-91q0-12.38 8.63-20.69T680.01-430t21.37,8.62T710-400v90h91q12.38,0 20.69,8.63T830-279.99t-8.62,21.37T800-250H710v91q0,12.38-8.63,20.69T679.99-130ZM590-770v180H770V-770H590Zm-400,0v180H370V-770H190Zm0,400v180H370V-370H190Z"
  },
  {
    "id": 4,
    "name": "keyboard_arrow_down",
    "viewBox": "0 -960 960 960",
    "width": 12,
    "height": 12,
    "mainJsOffset": 3043089,
    "pathLen": 241,
    "d": "M466.54-375.23q-6.23-2.31-11.85-7.92L274.92-562.92q-8.31-8.31-8.5-20.88t8.5-21.27T296-613.77t21.08,8.69L480-442.15L642.92-605.08q8.31-8.31 20.88-8.5t21.27,8.5T693.77-584t-8.69,21.08L505.31-383.15q-5.62,5.62-11.85,7.92T480-372.92t-13.46-2.31Z"
  },
  {
    "id": 5,
    "name": "more_vert",
    "viewBox": "0 -960 960 960",
    "width": 16,
    "height": 16,
    "mainJsOffset": 3064665,
    "pathLen": 325,
    "d": "M480-189.23q-24.75,0-42.37-17.62T420-249.23t17.62-42.37T480-309.23t42.37,17.62T540-249.23t-17.62,42.37T480-189.23ZM480-420q-24.75,0-42.37-17.62T420-480t17.62-42.37T480-540t42.37,17.62T540-480t-17.62,42.37T480-420Zm0-230.77q-24.75,0-42.37-17.62T420-710.77t17.62-42.37T480-770.77t42.37,17.62T540-710.77t-17.62,42.37T480-650.77Z"
  },
  {
    "id": 6,
    "name": "tune",
    "viewBox": "0 -960 960 960",
    "width": 16,
    "height": 16,
    "mainJsOffset": 3123725,
    "pathLen": 934,
    "d": "M458.62-138.63Q450-147.25 450-160V-320q0-12.75 8.63-21.37T480.01-350t21.37,8.62T510-320v50H800q12.75,0 21.37,8.63T830-239.99t-8.62,21.37T800-210H510v50q0,12.75-8.63,21.37T479.99-130t-21.37-8.62ZM160-210q-12.75,0-21.37-8.63T130-240.01t8.62-21.37T160-270H320q12.75,0 21.37,8.63T350-239.99t-8.62,21.37T320-210H160ZM298.62-378.63Q290-387.25 290-400v-50H160q-12.75,0-21.37-8.63T130-480.01t8.62-21.37T160-510H290v-50q0-12.75 8.63-21.37T320.01-590t21.37,8.62T350-560v160q0,12.75-8.63,21.37T319.99-370t-21.37-8.62ZM480-450q-12.75,0-21.37-8.63T450-480.01t8.62-21.37T480-510H800q12.75,0 21.37,8.63T830-479.99t-8.62,21.37T800-450H480ZM618.62-618.63Q610-627.25 610-640V-800q0-12.75 8.63-21.37T640.01-830t21.37,8.62T670-800v50H800q12.75,0 21.37,8.63T830-719.99t-8.62,21.37T800-690H670v50q0,12.75-8.63,21.37T639.99-610t-21.37-8.62ZM160-690q-12.75,0-21.37-8.63T130-720.01t8.62-21.37T160-750H480q12.75,0 21.37,8.63T510-719.99t-8.62,21.37T480-690H160Z"
  },
  {
    "id": 7,
    "name": "archive",
    "viewBox": "0 -960 960 960",
    "width": 16,
    "height": 16,
    "mainJsOffset": 2945280,
    "pathLen": 555,
    "d": "M480-256.16L626.15-402.31L584-444.46l-74,74v-178H450v178l-74-74l-42.15,42.15L480-256.16ZM200-643.85v431.54q0,5.39 3.46,8.85t8.85,3.46H747.69q5.39,0 8.85-3.46t3.46-8.85V-643.85H200ZM215.39-140q-29.92,0-52.65-22.73T140-215.39V-679.77q0-12.85 4.12-24.5t12.35-21.5l56.15-67.92q9.85-12.85 24.62-19.58T268.46-820h422.3q16.46,0 31.42,6.73T747-793.69L803.54-725q8.23,9.85 12.35,21.69T820-678.61v463.23q0,29.92-22.73,52.65T744.61-140H215.39Zm0.23-563.84H744l-43.62-51.92q-1.92-1.92-4.42-3.08T690.77-760H268.85q-2.69,0-5.19,1.15t-4.42,3.08l-43.62,51.92ZM480-421.92Z"
  },
  {
    "id": 8,
    "name": "create_new_folder_base",
    "viewBox": "0 0 24 24",
    "width": 16,
    "height": 16,
    "mainJsOffset": 3321921,
    "pathLen": 1025,
    "d": "M4 18V6V10.3672V10V18ZM4.30775 19.5C3.80258 19.5 3.375 19.325 3.025 18.975C2.675 18.625 2.5 18.1974 2.5 17.6922V6.30775C2.5 5.80258 2.675 5.375 3.025 5.025C3.375 4.675 3.80258 4.5 4.30775 4.5H9.05C9.291 4.5 9.52275 4.54683 9.74525 4.6405C9.96758 4.734 10.1608 4.86283 10.325 5.027L11.798 6.5H19.6923C20.1974 6.5 20.625 6.675 20.975 7.025C21.325 7.375 21.5 7.80258 21.5 8.30775V10.3172C21.5 10.5301 21.4282 10.7083 21.2845 10.852C21.141 10.9955 20.9628 11.0672 20.75 11.0672C20.5372 11.0672 20.359 10.9955 20.2155 10.852C20.0718 10.7083 20 10.5301 20 10.3172V8.30775C20 8.21792 19.9712 8.14417 19.9135 8.0865C19.8558 8.02883 19.7821 8 19.6923 8H11.1845L9.1845 6H4.30775C4.21792 6 4.14417 6.02883 4.0865 6.0865C4.02883 6.14417 4 6.21792 4 6.30775V17.6922C4 17.7821 4.02883 17.8558 4.0865 17.9135C4.14417 17.9712 4.21792 18 4.30775 18H11.3942C11.6071 18 11.7853 18.0718 11.9288 18.2155C12.0724 18.359 12.1442 18.5372 12.1442 18.75C12.1442 18.9628 12.0724 19.141 11.9288 19.2845C11.7853 19.4282 11.6071 19.5 11.3942 19.5H4.30775Z"
  },
  {
    "id": 9,
    "name": "create_new_folder_plus",
    "viewBox": "0 0 24 24",
    "width": 16,
    "height": 16,
    "mainJsOffset": 3328813,
    "pathLen": 699,
    "d": "M17.5 20V17.75H15.25C15.0372 17.75 14.859 17.6782 14.7155 17.5345C14.5718 17.391 14.5 17.2128 14.5 17C14.5 16.7872 14.5718 16.609 14.7155 16.4655C14.859 16.3218 15.0372 16.25 15.25 16.25H17.5V14C17.5 13.7872 17.5718 13.609 17.7155 13.4655C17.859 13.3218 18.0372 13.25 18.25 13.25C18.4628 13.25 18.641 13.3218 18.7845 13.4655C18.9282 13.609 19 13.7872 19 14V16.25H21.25C21.4628 16.25 21.641 16.3218 21.7845 16.4655C21.9282 16.609 22 16.7872 22 17C22 17.2128 21.9282 17.391 21.7845 17.5345C21.641 17.6782 21.4628 17.75 21.25 17.75H19V20C19 20.2128 18.9282 20.391 18.7845 20.5345C18.641 20.6782 18.4628 20.75 18.25 20.75C18.0372 20.75 17.859 20.6782 17.7155 20.5345C17.5718 20.391 17.5 20.2128 17.5 20Z"
  },
  {
    "id": 10,
    "name": "settings",
    "viewBox": "0 -960 960 960",
    "width": 16,
    "height": 16,
    "mainJsOffset": 3100538,
    "pathLen": 1452,
    "d": "M435.69-100q-20.46,0-35.35-13.58T382.23-147l-9.77-74.85q-16.08-5.38-32.96-15.08t-30.19-20.77L240-228.23q-18.85,8.31-37.88,1.62t-29.58-24.31l-45.08-78.15q-10.54-17.61-6.08-37.27t20.46-32.42l59.92-45q-1.38-8.92-1.96-17.92t-0.58-17.92q0-8.54 0.58-17.35t1.96-19.27l-59.92-45q-16-12.77-20.27-32.61t6.27-37.46l44.69-77q10.54-17.23 29.58-24.11T240-731l68.92,29.08q14.46-11.46 30.89-20.96t32.27-15.27L382.23-813q3.23-19.85 18.11-33.42T435.69-860h88.61q20.46,0 35.35,13.58T577.77-813l9.77,75.23q18,6.54 32.58,15.27t29.42,20.58L720.39-731q18.85-8.31 37.88-1.42t29.58,24.11l44.69,77.38q10.54,17.61 6.08,37.27t-20.46,32.42l-61.46,46.15q2.15,9.69 2.35,18.12T759.23-480q0,8.15-0.38,16.58t-2.77,19.27l60.31,45.39q16,12.77 20.65,32.42t-5.88,37.27l-45.31,77.77Q775.31-233.69 756.08-227T718-228.62l-68.46-29.46q-14.85,11.85-30.31,20.96t-31.69,14.88L577.77-147q-3.23,19.85-18.11,33.42T524.31-100H435.69ZM440-160h78.62L533-267.15q30.62-8 55.96-22.73t48.88-37.88L737.23-286l39.38-68l-86.77-65.38q5-15.54 6.81-30.46T698.46-480q0-15.62-1.81-30.15t-6.81-29.69L777.38-606L738-674L637.46-631.62q-20.08-21.46-48.12-37.92t-56.73-23.31L520-800H440.62L427.38-693.23q-30.62,7.23-56.54,22.15t-49.46,38.46L222-674l-39.38,68L269-541.62q-5,14.23-7,29.62t-2,32.38Q260-464 262-449t6.62,29.62l-86,65.38L222-286l99-42q22.77,23.38 48.69,38.31T427-266.77L440-160Zm40.46-200q49.92,0 84.96-35.04T600.46-480t-35.04-84.96T480.46-600q-50.54,0-85.27,35.04T360.46-480t34.73,84.96T480.46-360ZM480-480Z"
  },
  {
    "id": 11,
    "name": "dock_to_right_fill",
    "viewBox": "0 -960 960 960",
    "width": 18,
    "height": 18,
    "mainJsOffset": 2988968,
    "pathLen": 253,
    "d": "M212.31-140q-29.92,0-51.11-21.19T140-212.31V-747.69q0-29.92 21.19-51.11T212.31-820H747.69q29.92,0 51.11,21.19T820-747.69v535.38q0,29.92-21.19,51.11T747.69-140H212.31ZM380-200H747.69q4.62,0 8.46-3.85t3.85-8.46V-747.69q0-4.62-3.85-8.46T747.69-760H380v560Z"
  },
  {
    "id": 12,
    "name": "search",
    "viewBox": "0 -960 960 960",
    "width": 18,
    "height": 18,
    "mainJsOffset": 3096776,
    "pathLen": 360,
    "d": "M380.77-335.39q-102.46,0-173.54-71.08T136.16-580t71.08-173.54t173.54-71.08t173.54,71.08T625.38-580q0,42.85-14.38,81.85t-38.38,67.85L802.77-200.15q8.31,8.31 8.5,20.88T802.77-158t-21.08,8.69T760.62-158L530.46-388.16q-30,24.77-69,38.77t-80.69,14Zm0-60q77.31,0 130.96-53.65T565.39-580T511.73-710.96T380.77-764.62T249.81-710.96T196.15-580t53.65,130.96t130.96,53.65Z"
  },
  {
    "id": 13,
    "name": "dock_to_left",
    "viewBox": "0 -960 960 960",
    "width": 18,
    "height": 18,
    "mainJsOffset": 2987261,
    "pathLen": 387,
    "d": "M212.31-140q-29.92,0-51.11-21.19T140-212.31V-747.69q0-29.92 21.19-51.11T212.31-820H747.69q29.92,0 51.11,21.19T820-747.69v535.38q0,29.92-21.19,51.11T747.69-140H212.31ZM640-200H747.69q4.62,0 8.46,0t3.85,0V-747.69q0-4.62-3.85-8.46T747.69-760H640v560Zm-60,0V-760H212.31q-4.62,0-8.46,3.85T200-747.69v535.38q0,4.62 3.85,8.46t8.46,3.85H580Zm60,0H747.69q4.62,0 8.46,0t3.85,0t-3.85,0t-8.46,0H640Z"
  }
]);
export const SIDEBAR_PORT_CAPTURED_ROWS = Object.freeze([
  {
    "index": 0,
    "section": "pinned",
    "id": "01a8cacf-b620-46f7-81e6-911a9275fb20",
    "href": "/c/01a8cacf-b620-46f7-81e6-911a9275fb20",
    "title": "powerMouse",
    "status": "age",
    "age": "1h",
    "rect": {
      "x": 8,
      "y": 193,
      "w": 240,
      "h": 33
    }
  },
  {
    "index": 1,
    "section": "pinned",
    "id": "036e8c31-eabc-4b8a-91b6-4315a5a1fe84",
    "href": "/c/036e8c31-eabc-4b8a-91b6-4315a5a1fe84",
    "title": "kruger",
    "status": "spinner",
    "age": "",
    "rect": {
      "x": 8,
      "y": 226,
      "w": 240,
      "h": 33
    }
  },
  {
    "index": 2,
    "section": "pinned",
    "id": "2411d36b-d176-4ac1-ad5c-993c757cc7ed",
    "href": "/c/2411d36b-d176-4ac1-ad5c-993c757cc7ed",
    "title": "holyWisp",
    "status": "unread",
    "age": "",
    "rect": {
      "x": 8,
      "y": 259,
      "w": 240,
      "h": 33
    }
  },
  {
    "index": 3,
    "section": "pinned",
    "id": "c83b9aa3-e36d-495d-989c-24b829f94229",
    "href": "/c/c83b9aa3-e36d-495d-989c-24b829f94229",
    "title": "cantseegravity",
    "status": "spinner",
    "age": "",
    "rect": {
      "x": 8,
      "y": 292,
      "w": 240,
      "h": 33
    }
  },
  {
    "index": 4,
    "section": "pinned",
    "id": "cc2d7e88-3b3b-467b-84ff-d5587c44944c",
    "href": "/c/cc2d7e88-3b3b-467b-84ff-d5587c44944c",
    "title": "lil xan",
    "status": "age",
    "age": "1h",
    "rect": {
      "x": 8,
      "y": 325,
      "w": 240,
      "h": 33
    }
  },
  {
    "index": 5,
    "section": "pinned",
    "id": "d02e8dfa-ffb7-4737-905a-0b3ab7206e65",
    "href": "/c/d02e8dfa-ffb7-4737-905a-0b3ab7206e65",
    "title": "vibeOS",
    "status": "age",
    "age": "12m",
    "rect": {
      "x": 8,
      "y": 358,
      "w": 240,
      "h": 33
    }
  },
  {
    "index": 6,
    "section": "pinned",
    "id": "1afbb6bb-1fce-4eab-830e-669035ae4f0f",
    "href": "/c/1afbb6bb-1fce-4eab-830e-669035ae4f0f",
    "title": "holt",
    "status": "age",
    "age": "20h",
    "rect": {
      "x": 8,
      "y": 391,
      "w": 240,
      "h": 33
    }
  },
  {
    "index": 7,
    "section": "pinned",
    "id": "52716813-2b07-4831-8d08-147ff2972f5a",
    "href": "/c/52716813-2b07-4831-8d08-147ff2972f5a",
    "title": "fracital",
    "status": "age",
    "age": "2d",
    "rect": {
      "x": 8,
      "y": 424,
      "w": 240,
      "h": 33
    }
  },
  {
    "index": 8,
    "section": "pinned",
    "id": "9fa88e0c-33da-4e10-ad80-b5beaa1a2c09",
    "href": "/c/9fa88e0c-33da-4e10-ad80-b5beaa1a2c09",
    "title": "poppytroppy",
    "status": "age",
    "age": "2d",
    "rect": {
      "x": 8,
      "y": 457,
      "w": 240,
      "h": 33
    }
  },
  {
    "index": 9,
    "section": "pinned",
    "id": "e611560f-2c79-49b2-9038-58f8c481e22d",
    "href": "/c/e611560f-2c79-49b2-9038-58f8c481e22d",
    "title": "trolling",
    "status": "age",
    "age": "2d",
    "rect": {
      "x": 8,
      "y": 490,
      "w": 240,
      "h": 33
    }
  },
  {
    "index": 10,
    "section": "pinned",
    "id": "1c3ca0bc-5399-4f3a-936a-00ef5c448d65",
    "href": "/c/1c3ca0bc-5399-4f3a-936a-00ef5c448d65",
    "title": "estrogen",
    "status": "age",
    "age": "2d",
    "rect": {
      "x": 8,
      "y": 523,
      "w": 240,
      "h": 33
    }
  },
  {
    "index": 11,
    "section": "pinned",
    "id": "c27d4339-324e-4d38-a8c1-aafbd342ac40",
    "href": "/c/c27d4339-324e-4d38-a8c1-aafbd342ac40",
    "title": "wisp.baby stuff",
    "status": "age",
    "age": "2d",
    "rect": {
      "x": 8,
      "y": 556,
      "w": 240,
      "h": 33
    }
  },
  {
    "index": 12,
    "section": "pinned",
    "id": "e85b9c41-899c-40ad-8626-16312183f052",
    "href": "/c/e85b9c41-899c-40ad-8626-16312183f052",
    "title": "Flying Gorilla",
    "status": "age",
    "age": "2d",
    "rect": {
      "x": 8,
      "y": 589,
      "w": 240,
      "h": 33
    }
  },
  {
    "index": 13,
    "section": "unread",
    "id": "6e67841d-e98d-445a-9dba-55ac2c0c8cb5",
    "href": "/c/6e67841d-e98d-445a-9dba-55ac2c0c8cb5",
    "title": "Casual Greeting",
    "status": "unread",
    "age": "",
    "rect": {
      "x": 8,
      "y": 660,
      "w": 240,
      "h": 33
    }
  },
  {
    "index": 14,
    "section": "unread",
    "id": "b6350e74-d5d7-49d0-aba7-1e20650c0616",
    "href": "/c/b6350e74-d5d7-49d0-aba7-1e20650c0616",
    "title": "General Greeting",
    "status": "unread",
    "age": "",
    "rect": {
      "x": 8,
      "y": 693,
      "w": 240,
      "h": 33
    }
  },
  {
    "index": 15,
    "section": "unread",
    "id": "815fb822-a6a9-4979-88fc-999e2a16f89c",
    "href": "/c/815fb822-a6a9-4979-88fc-999e2a16f89c",
    "title": "Casual Greeting",
    "status": "unread",
    "age": "",
    "rect": {
      "x": 8,
      "y": 726,
      "w": 240,
      "h": 33
    }
  },
  {
    "index": 16,
    "section": "unread",
    "id": "f4912247-cd6b-4cfa-b3d1-02618e798195",
    "href": "/c/f4912247-cd6b-4cfa-b3d1-02618e798195",
    "title": "Casual Greeting",
    "status": "unread",
    "age": "",
    "rect": {
      "x": 8,
      "y": 759,
      "w": 240,
      "h": 33
    }
  },
  {
    "index": 17,
    "section": "unread",
    "id": "55b1b432-0f0b-4658-b613-5daadd0f97f7",
    "href": "/c/55b1b432-0f0b-4658-b613-5daadd0f97f7",
    "title": "Casual Greeting",
    "status": "unread",
    "age": "",
    "rect": {
      "x": 8,
      "y": 792,
      "w": 240,
      "h": 33
    }
  },
  {
    "index": 18,
    "section": "unread",
    "id": "16ddc831-e60b-4f0d-9cf0-a6f0b95332df",
    "href": "/c/16ddc831-e60b-4f0d-9cf0-a6f0b95332df",
    "title": "Hide Claude Code Coauthoring",
    "status": "unread",
    "age": "",
    "rect": {
      "x": 8,
      "y": 825,
      "w": 240,
      "h": 33
    }
  },
  {
    "index": 19,
    "section": "unread",
    "id": "ef199d2b-046c-467f-99e9-c628b2f0d15d",
    "href": "/c/ef199d2b-046c-467f-99e9-c628b2f0d15d",
    "title": "Remove Claude Code Coauthoring Metadata",
    "status": "unread",
    "age": "",
    "rect": {
      "x": 8,
      "y": 858,
      "w": 240,
      "h": 33
    }
  },
  {
    "index": 20,
    "section": "unread",
    "id": "c2e21b0d-41f9-454a-abc0-802b39592e82",
    "href": "/c/c2e21b0d-41f9-454a-abc0-802b39592e82",
    "title": "Gcore deploy tutorials and repo quickstarts",
    "status": "unread",
    "age": "",
    "rect": {
      "x": 8,
      "y": 891,
      "w": 240,
      "h": 33
    }
  },
  {
    "index": 21,
    "section": "unread",
    "id": "9cb1feb8-6147-4c5e-9db1-857f38251a4a",
    "href": "/c/9cb1feb8-6147-4c5e-9db1-857f38251a4a",
    "title": "kewl (fork)",
    "status": "unread",
    "age": "",
    "rect": {
      "x": 8,
      "y": 924,
      "w": 240,
      "h": 33
    }
  },
  {
    "index": 22,
    "section": "unread",
    "id": "d90004f6-b4bd-4cb7-a61b-423a40b07581",
    "href": "/c/d90004f6-b4bd-4cb7-a61b-423a40b07581",
    "title": "fix my vnc server running on this machjne not listening",
    "status": "unread",
    "age": "",
    "rect": {
      "x": 8,
      "y": 957,
      "w": 240,
      "h": 33
    }
  },
  {
    "index": 23,
    "section": "unread",
    "id": "b74b8695-f380-496c-93ac-a18b499b8466",
    "href": "/c/b74b8695-f380-496c-93ac-a18b499b8466",
    "title": "Finish the JS notifyd and its settings",
    "status": "unread",
    "age": "",
    "rect": {
      "x": 8,
      "y": 990,
      "w": 240,
      "h": 33
    }
  },
  {
    "index": 24,
    "section": "unread",
    "id": "cf9b0d7b-35ef-476a-b032-fceaa6baeb86",
    "href": "/c/cf9b0d7b-35ef-476a-b032-fceaa6baeb86",
    "title": "Gemini accessory GLBs, then exterior pipeline",
    "status": "unread",
    "age": "",
    "rect": {
      "x": 8,
      "y": 1023,
      "w": 240,
      "h": 33
    }
  },
  {
    "index": 25,
    "section": "unread",
    "id": "07ac090f-c1b4-44c4-af65-fc79348b6368",
    "href": "/c/07ac090f-c1b4-44c4-af65-fc79348b6368",
    "title": "SystemYA: rewriterLib has no __ctjdxDeferred error",
    "status": "unread",
    "age": "",
    "rect": {
      "x": 8,
      "y": 1056,
      "w": 240,
      "h": 33
    }
  },
  {
    "index": 26,
    "section": "unread",
    "id": "d2dd05f5-cece-47bd-95db-d25fe60a0e11",
    "href": "/c/d2dd05f5-cece-47bd-95db-d25fe60a0e11",
    "title": "Casino art overhaul with Gemini assets",
    "status": "unread",
    "age": "",
    "rect": {
      "x": 8,
      "y": 1089,
      "w": 240,
      "h": 33
    }
  },
  {
    "index": 27,
    "section": "unread",
    "id": "f83a7c6f-1a71-4d2e-9967-4d44bdc36019",
    "href": "/c/f83a7c6f-1a71-4d2e-9967-4d44bdc36019",
    "title": "Flip the JS Task Manager port on by default",
    "status": "unread",
    "age": "",
    "rect": {
      "x": 8,
      "y": 1122,
      "w": 240,
      "h": 33
    }
  },
  {
    "index": 28,
    "section": "unread",
    "id": "2027d043-0d25-4165-bd66-81567f0c2ac3",
    "href": "/c/2027d043-0d25-4165-bd66-81567f0c2ac3",
    "title": "Finish the JS terminal and its dsh seam",
    "status": "unread",
    "age": "",
    "rect": {
      "x": 8,
      "y": 1155,
      "w": 240,
      "h": 33
    }
  },
  {
    "index": 29,
    "section": "unread",
    "id": "c0f6494d-ba42-4310-9148-e5e992ef9e06",
    "href": "/c/c0f6494d-ba42-4310-9148-e5e992ef9e06",
    "title": "Close vgtk Pango header residual (device-grid snap)",
    "status": "unread",
    "age": "",
    "rect": {
      "x": 8,
      "y": 1188,
      "w": 240,
      "h": 33
    }
  },
  {
    "index": 30,
    "section": "unread",
    "id": "863dfab5-397e-40b5-8b9c-8d4b3ce3cb1e",
    "href": "/c/863dfab5-397e-40b5-8b9c-8d4b3ce3cb1e",
    "title": "Finish the JS xfdesktop port",
    "status": "unread",
    "age": "",
    "rect": {
      "x": 8,
      "y": 1221,
      "w": 240,
      "h": 33
    }
  }
]);
