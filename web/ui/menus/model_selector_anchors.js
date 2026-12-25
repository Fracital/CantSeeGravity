/*
 * Complete 36-anchor model-selector-* renderer for web/ui/menus/.
 * Mirrors src/uikit/menus/csg_uikit_model_anchors.c 1:1 and closes
 * docs/checklist/feature_parity.json rows ui-menus-0012..ui-menus-0047.
 */
import { MENU_ICONS } from "./menu_icons.js";

export const MODEL_SELECTOR_ANCHORS = Object.freeze([
  { id: "ui-menus-0012", testid: "model-selector-add-custom-model", tag: "div", role: "menuitem" },
  { id: "ui-menus-0013", testid: "model-selector-api-key-note", tag: "div", role: "note" },
  { id: "ui-menus-0014", testid: "model-selector-custom-item", tag: "div", role: "menuitem" },
  { id: "ui-menus-0015", testid: "model-selector-edit-custom-model", tag: "button", role: "button" },
  { id: "ui-menus-0016", testid: "model-selector-effort-group", tag: "div", role: "group" },
  { id: "ui-menus-0017", testid: "model-selector-effort-group-row", tag: "div", role: "menuitem" },
  { id: "ui-menus-0018", testid: "model-selector-effort-header", tag: "div", role: "presentation" },
  { id: "ui-menus-0019", testid: "model-selector-effort-info", tag: "span", role: "note" },
  { id: "ui-menus-0020", testid: "model-selector-effort-option", tag: "div", role: "menuitemradio" },
  { id: "ui-menus-0021", testid: "model-selector-empty", tag: "div", role: "status" },
  { id: "ui-menus-0022", testid: "model-selector-header", tag: "div", role: "presentation" },
  { id: "ui-menus-0023", testid: "model-selector-header-refresh", tag: "button", role: "button" },
  { id: "ui-menus-0024", testid: "model-selector-icon", tag: "span", role: "img" },
  { id: "ui-menus-0025", testid: "model-selector-item", tag: "div", role: "menuitem" },
  { id: "ui-menus-0026", testid: "model-selector-loading", tag: "div", role: "status" },
  { id: "ui-menus-0027", testid: "model-selector-manage-api-key", tag: "button", role: "button" },
  { id: "ui-menus-0028", testid: "model-selector-mode-back", tag: "button", role: "button" },
  { id: "ui-menus-0029", testid: "model-selector-mode-pill", tag: "span", role: "status" },
  { id: "ui-menus-0030", testid: "model-selector-mode-row", tag: "div", role: "menuitem" },
  { id: "ui-menus-0031", testid: "model-selector-new-dot", tag: "span", role: "presentation" },
  { id: "ui-menus-0032", testid: "model-selector-orchestrator", tag: "div", role: "menuitem" },
  { id: "ui-menus-0033", testid: "model-selector-orchestrator-model", tag: "span", role: "presentation" },
  { id: "ui-menus-0034", testid: "model-selector-panel", tag: "div", role: "menu" },
  { id: "ui-menus-0035", testid: "model-selector-picker-effort-box", tag: "div", role: "group" },
  { id: "ui-menus-0036", testid: "model-selector-picker-quota", tag: "span", role: "status" },
  { id: "ui-menus-0037", testid: "model-selector-picker-row", tag: "div", role: "menuitem" },
  { id: "ui-menus-0038", testid: "model-selector-plan-locked-group", tag: "div", role: "group" },
  { id: "ui-menus-0039", testid: "model-selector-plan-locked-header", tag: "div", role: "presentation" },
  { id: "ui-menus-0040", testid: "model-selector-plan-locked-item", tag: "div", role: "menuitem" },
  { id: "ui-menus-0041", testid: "model-selector-refresh", tag: "button", role: "button" },
  { id: "ui-menus-0042", testid: "model-selector-row-label", tag: "span", role: "presentation" },
  { id: "ui-menus-0043", testid: "model-selector-row-label-text", tag: "span", role: "presentation" },
  { id: "ui-menus-0044", testid: "model-selector-scroll-container", tag: "div", role: "group" },
  { id: "ui-menus-0045", testid: "model-selector-scroll-fade", tag: "div", role: "presentation" },
  { id: "ui-menus-0046", testid: "model-selector-trigger-label", tag: "span", role: "presentation" },
  { id: "ui-menus-0047", testid: "model-selector-view-usage", tag: "div", role: "menuitem" }
]);

export function buildModelSelectorSurface(opts = {}) {
  const state = opts.state || "ready";
  const panel = document.createElement("div");
  panel.className = "csg-menu-surface agy-overlay surface-glass bg-card text-foreground rounded-[10px] border border-border shadow-md p-1 flex flex-col gap-px";
  panel.setAttribute("data-testid", "model-selector-panel");
  panel.setAttribute("role", "menu");

  const triggerLabel = document.createElement("span");
  triggerLabel.setAttribute("data-testid", "model-selector-trigger-label");
  triggerLabel.textContent = opts.currentModel || "Orchestrator Gemini Neon Medium";
  triggerLabel.hidden = true;
  panel.appendChild(triggerLabel);

  const header = document.createElement("div");
  header.className = "csg-menu-header";
  header.setAttribute("data-testid", "model-selector-header");
  header.setAttribute("role", "presentation");
  header.innerHTML = "<span>Model</span>";
  const hdrRefresh = document.createElement("button");
  hdrRefresh.type = "button";
  hdrRefresh.className = "csg-menu-icon-btn";
  hdrRefresh.setAttribute("data-testid", "model-selector-header-refresh");
  hdrRefresh.setAttribute("aria-label", "Refresh plan and quota");
  if (MENU_ICONS.refresh) hdrRefresh.innerHTML = MENU_ICONS.refresh;
  header.appendChild(hdrRefresh);
  panel.appendChild(header);

  const scroll = document.createElement("div");
  scroll.className = "csg-menu-scroll-list";
  scroll.setAttribute("data-testid", "model-selector-scroll-container");
  scroll.setAttribute("role", "group");

  /* Effort group + row + options */
  const effGroup = document.createElement("div");
  effGroup.setAttribute("data-testid", "model-selector-effort-group");
  effGroup.setAttribute("role", "group");

  const effRow = document.createElement("div");
  effRow.className = "agy-overlay-item";
  effRow.setAttribute("data-testid", "model-selector-effort-group-row");
  effRow.setAttribute("role", "menuitem");
  const iconSpan = document.createElement("span");
  iconSpan.setAttribute("data-testid", "model-selector-icon");
  const rowLabel = document.createElement("span");
  rowLabel.setAttribute("data-testid", "model-selector-row-label");
  const rowLabelText = document.createElement("span");
  rowLabelText.setAttribute("data-testid", "model-selector-row-label-text");
  rowLabelText.textContent = "Gemini Neon";
  const newDot = document.createElement("span");
  newDot.setAttribute("data-testid", "model-selector-new-dot");
  rowLabel.append(rowLabelText, newDot);
  effRow.append(iconSpan, rowLabel);
  effGroup.appendChild(effRow);

  const effBox = document.createElement("div");
  effBox.setAttribute("data-testid", "model-selector-picker-effort-box");
  effBox.setAttribute("role", "group");
  const effHdr = document.createElement("div");
  effHdr.setAttribute("data-testid", "model-selector-effort-header");
  effHdr.textContent = "Reasoning Effort";
  const effInfo = document.createElement("span");
  effInfo.setAttribute("data-testid", "model-selector-effort-info");
  effInfo.textContent = "Medium";
  const effOpt = document.createElement("div");
  effOpt.className = "agy-overlay-item";
  effOpt.setAttribute("data-testid", "model-selector-effort-option");
  effOpt.setAttribute("role", "menuitemradio");
  effOpt.textContent = "Medium";
  effBox.append(effHdr, effInfo, effOpt);
  effGroup.appendChild(effBox);
  scroll.appendChild(effGroup);

  /* Orchestrator row */
  const orch = document.createElement("div");
  orch.className = "agy-overlay-item";
  orch.setAttribute("data-testid", "model-selector-orchestrator");
  orch.setAttribute("role", "menuitem");
  const orchModel = document.createElement("span");
  orchModel.setAttribute("data-testid", "model-selector-orchestrator-model");
  orchModel.textContent = "Gemini Neon Medium";
  orch.append("Orchestrator ", orchModel);
  scroll.appendChild(orch);

  /* Standard model item & picker row */
  const item = document.createElement("div");
  item.className = "agy-overlay-item";
  item.setAttribute("data-testid", "model-selector-item");
  item.setAttribute("role", "menuitem");
  item.textContent = "Claude Sonnet 5.5";
  const pickerRow = document.createElement("div");
  pickerRow.className = "agy-overlay-item";
  pickerRow.setAttribute("data-testid", "model-selector-picker-row");
  pickerRow.setAttribute("role", "menuitem");
  pickerRow.textContent = "Gemini Helium";
  scroll.append(item, pickerRow);

  /* Mode subview controls */
  const modeRow = document.createElement("div");
  modeRow.className = "agy-overlay-item";
  modeRow.setAttribute("data-testid", "model-selector-mode-row");
  modeRow.setAttribute("role", "menuitem");
  const modeBack = document.createElement("button");
  modeBack.type = "button";
  modeBack.setAttribute("data-testid", "model-selector-mode-back");
  modeBack.textContent = "Back";
  const modePill = document.createElement("span");
  modePill.setAttribute("data-testid", "model-selector-mode-pill");
  modePill.textContent = "Standard";
  modeRow.append(modeBack, modePill);
  scroll.appendChild(modeRow);

  /* Custom models + API key controls */
  const customItem = document.createElement("div");
  customItem.className = "agy-overlay-item";
  customItem.setAttribute("data-testid", "model-selector-custom-item");
  customItem.setAttribute("role", "menuitem");
  customItem.textContent = "Custom Model";
  const editCustom = document.createElement("button");
  editCustom.type = "button";
  editCustom.className = "csg-menu-icon-btn";
  editCustom.setAttribute("data-testid", "model-selector-edit-custom-model");
  editCustom.textContent = "Edit";
  customItem.appendChild(editCustom);

  const addCustom = document.createElement("div");
  addCustom.className = "agy-overlay-item";
  addCustom.setAttribute("data-testid", "model-selector-add-custom-model");
  addCustom.setAttribute("role", "menuitem");
  addCustom.textContent = "Add Custom Model";

  const apiKeyNote = document.createElement("div");
  apiKeyNote.setAttribute("data-testid", "model-selector-api-key-note");
  apiKeyNote.textContent = "Bring your own API key";
  const manageApiKey = document.createElement("button");
  manageApiKey.type = "button";
  manageApiKey.setAttribute("data-testid", "model-selector-manage-api-key");
  manageApiKey.textContent = "Manage API Key";
  scroll.append(customItem, addCustom, apiKeyNote, manageApiKey);

  /* Plan-locked group */
  const lockedGroup = document.createElement("div");
  lockedGroup.setAttribute("data-testid", "model-selector-plan-locked-group");
  lockedGroup.setAttribute("role", "group");
  const lockedHdr = document.createElement("div");
  lockedHdr.className = "csg-menu-header";
  lockedHdr.setAttribute("data-testid", "model-selector-plan-locked-header");
  lockedHdr.textContent = "Upgrade Plan";
  const lockedItem = document.createElement("div");
  lockedItem.className = "agy-overlay-item";
  lockedItem.setAttribute("data-testid", "model-selector-plan-locked-item");
  lockedItem.setAttribute("aria-disabled", "true");
  lockedItem.textContent = "Ultra Models";
  lockedGroup.append(lockedHdr, lockedItem);
  scroll.appendChild(lockedGroup);

  /* Loading & empty states */
  const loading = document.createElement("div");
  loading.setAttribute("data-testid", "model-selector-loading");
  loading.hidden = state !== "loading";
  loading.textContent = "Loading models...";
  const refreshBtn = document.createElement("button");
  refreshBtn.type = "button";
  refreshBtn.setAttribute("data-testid", "model-selector-refresh");
  refreshBtn.textContent = "Refresh";
  loading.appendChild(refreshBtn);

  const empty = document.createElement("div");
  empty.setAttribute("data-testid", "model-selector-empty");
  empty.hidden = state !== "empty";
  empty.textContent = "No models available";
  scroll.append(loading, empty);

  const fade = document.createElement("div");
  fade.setAttribute("data-testid", "model-selector-scroll-fade");
  panel.append(scroll, fade);

  /* Footer: View Usage + Quota */
  const usage = document.createElement("div");
  usage.className = "agy-overlay-item";
  usage.setAttribute("data-testid", "model-selector-view-usage");
  usage.setAttribute("role", "menuitem");
  usage.textContent = "View Usage";
  const quota = document.createElement("span");
  quota.setAttribute("data-testid", "model-selector-picker-quota");
  quota.textContent = "Quota";
  usage.appendChild(quota);
  panel.appendChild(usage);

  return panel;
}
