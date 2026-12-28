/*
 * Browser/Node bridge exposing verbatim Antigravity Astro surface components
 * on window.CSGAstroSurfaces and as ES module exports.
 *
 * Components staged into dist/web/ui/components/ by Makefile:
 *   - overview_aux_panel.mjs
 *   - plugins_automations.mjs
 *   - settings_dialog.mjs
 *   - menus_dropdowns.mjs
 *   - usage_dialogs.mjs
 *
 * When imported directly from source under Node (web/ui/extracted/), resolves
 * to ../../astro/src/components/. Plain ASCII punctuation only.
 */

const IS_NODE = typeof process !== "undefined" && Boolean(process.versions && process.versions.node);
const COMPONENT_BASE = IS_NODE
  ? "../../astro/src/components"
  : "/ui/components";

const [
  overviewMod,
  pluginsAutomationsMod,
  settingsMod,
  menusMod,
  usageMod,
] = await Promise.all([
  import(`${COMPONENT_BASE}/overview_aux_panel.mjs`),
  import(`${COMPONENT_BASE}/plugins_automations.mjs`),
  import(`${COMPONENT_BASE}/settings_dialog.mjs`),
  import(`${COMPONENT_BASE}/menus_dropdowns.mjs`),
  import(`${COMPONENT_BASE}/usage_dialogs.mjs`),
]);

export const overview = overviewMod;
export const pluginsAutomations = pluginsAutomationsMod;
export const settings = settingsMod;
export const menus = menusMod;
export const usage = usageMod;

function escapeFallback(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/*
 * Overview row bridges: normalize legacy client field aliases into the
 * verbatim overview_aux_panel.mjs component schema.
 */
export function renderReviewDetail(review) {
  if (!review) return "";
  if (typeof review === "string") return escapeFallback(review);
  const add = Number(review.additions ?? review.added ?? 0);
  const del = Number(review.deletions ?? review.deleted ?? review.removed ?? 0);
  return overviewMod.renderReviewDiffStatsHtml(add, del);
}

export function renderSubagentRow(agent) {
  if (!agent || typeof agent !== "object") return "";
  return overviewMod.renderSubagentRowHtml({
    id: agent.id || agent.cascadeId || "subagent",
    title: agent.title || agent.name || agent.id || agent.cascadeId || "subagent",
    state: agent.state || agent.status || (agent.running ? "running" : "done"),
    running: agent.running === true,
  });
}

export function renderBackgroundTaskRow(task) {
  if (!task || typeof task !== "object") return "";
  return overviewMod.renderBackgroundTaskRowHtml({
    id: task.id || task.taskId || "task",
    label: task.label || task.title || task.command || task.name || task.id || "task",
    kind: task.kind || "command",
    status: task.status || (task.running ? "running" : "done"),
    running: task.running === true || task.status === "running",
    remainingSec: task.remainingSec ?? task.remaining_sec,
    cronLabel: task.cronLabel ?? task.cron_label ?? task.cron ?? "",
  });
}

export function renderGoalRow(goal) {
  if (!goal || typeof goal !== "object") return "";
  const done =
    goal.done === true ||
    goal.completed === true ||
    goal.status === "done" ||
    goal.status === "completed" ||
    goal.status === "cancelled" ||
    goal.active === false;
  return overviewMod.renderGoalRowHtml({
    id: goal.id || "goal",
    text: goal.text || goal.goal || goal.title || goal.name || goal.summary || goal.id || "goal",
    active: !done,
  });
}

export function renderArtifactRow(artifact) {
  if (!artifact || typeof artifact !== "object") return "";
  const id = artifact.id || artifact.name || artifact.uri || artifact.path || "artifact";
  return overviewMod.renderArtifactRowHtml({
    id,
    title: artifact.title || artifact.name || artifact.displayName || id,
    uri: artifact.path || artifact.uri || "",
  });
}

/*
 * Automations card bridges: inject data-action attributes onto the verbatim
 * plugins_automations.mjs buttons so existing delegated click handlers work
 * without modification.
 */
export function renderAutomationsConnectBanner(state = {}) {
  const html = pluginsAutomationsMod.renderAutomationsConnectBannerHtml({
    showConnectBanner: Boolean(state.showConnectBanner ?? state.oauthConsentRequired),
    pendingOptionNames: Array.isArray(state.pendingOptionNames) ? state.pendingOptionNames : [],
    isAuthorizingCredentials: Boolean(state.isAuthorizingCredentials),
  });
  if (!html) return "";
  return html.replace(
    'data-testid="remote-automation-authorize-credentials"',
    'data-testid="remote-automation-authorize-credentials" data-action="authorize-offline-credentials"'
  );
}

export function renderAutomationsSetupChatCard(state = {}) {
  const html = pluginsAutomationsMod.renderAutomationsSetupChatCardHtml({
    showSetupInChatCard: Boolean(state.showSetupInChatCard ?? state.showRemoteChatCard),
  });
  if (!html) return "";
  return html.replace(
    'data-testid="remote-automation-chat-setup"',
    'data-testid="remote-automation-chat-setup" data-action="setup-remote-in-chat"'
  );
}

export function renderSettingsDialog(state = {}) {
  return settingsMod.renderSettingsDialogHtml(state);
}

export function renderUsageMatrix(state = {}) {
  return usageMod.renderUsageMatrixHtml(state);
}

export function renderProfileDropdown(state = {}) {
  return menusMod.renderProfileDropdownHtml(state);
}

export const CSGAstroSurfaces = Object.freeze({
  overview: overviewMod,
  pluginsAutomations: pluginsAutomationsMod,
  settings: settingsMod,
  menus: menusMod,
  usage: usageMod,
  renderReviewDetail,
  renderSubagentRow,
  renderBackgroundTaskRow,
  renderGoalRow,
  renderArtifactRow,
  renderAutomationsConnectBanner,
  renderAutomationsSetupChatCard,
  renderSettingsDialog,
  renderUsageMatrix,
  renderProfileDropdown,
});

if (typeof window !== "undefined") {
  window.CSGAstroSurfaces = CSGAstroSurfaces;
}

export default CSGAstroSurfaces;
