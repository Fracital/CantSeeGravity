/*
 * Workbench Status Bar & Footer runtime (web/ui/footer/footer.js).
 * Zero npm/npx, zero bundler, pure vanilla script.
 *
 * Data-driven status bar items: add a new indicator by appending one object to
 * FOOTER_STATUS_ITEMS. Live quota/usage values come from @infra
 * (csg_usage_render_json / csg_usage_render_html in src/accounts/csg_usage_ui.h),
 * and model/mode/provider values come from @oauth (src/providers/csg_provider.h).
 */
(function () {
	"use strict";

	/*
	 * Data-driven status bar indicator table.
	 * Maps 1:1 to src/uikit/footer/csg_uikit_footer.c k_footer_status_items[] and k_footer_nodes[].
	 */
	const FOOTER_STATUS_ITEMS = [
		{
			id: "status-branch-repo",
			key: "branch-repo",
			action: "footer.status.open_branch",
			align: "left",
			x: 265,
			w: 156,
			ariaLabel: "Current repository and git branch",
			artifact: "parity/dom/geometry.json",
			locator: "elements[832..846]",
			provenance: "CAPTURED",
			value: "cantseegravity / main",
			dot: null,
			onClick: function (api) {
				api.pushToast({
					tag: "branch",
					title: "Workspace Branch",
					message: "Repository cantseegravity on branch " + api.state.branch + " (" + api.state.environment + ")."
				});
			}
		},
		{
			id: "status-sync-indicator",
			key: "sync-status",
			action: "footer.status.sync",
			align: "left",
			x: 425,
			w: 72,
			ariaLabel: "Workspace and local bridge sync status",
			artifact: "parity/reverse/bundles/main.js",
			locator: "L15364",
			provenance: "DESIGN",
			value: "Synced",
			dot: "ok",
			onClick: function (api) {
				api.setSyncState("Syncing...");
				window.setTimeout(function () {
					api.setSyncState("Synced");
				}, 350);
			}
		},
		{
			id: "status-model-mode",
			key: "model-mode",
			action: "footer.composer.select_model",
			align: "left",
			x: 505,
			w: 260,
			ariaLabel: "Current model and execution mode",
			artifact: "parity/dom/geometry.json",
			locator: "elements[865..874]",
			provenance: "CAPTURED",
			value: "Orchestrator Gemini Neon Medium | Turbo",
			dot: null,
			onClick: function (api) {
				api.toggleUsagePopover();
			}
		},
		{
			id: "status-quota-usage",
			key: "token-quota",
			action: "footer.status.open_usage",
			align: "left",
			x: 773,
			w: 148,
			ariaLabel: "Live model quota and usage readout",
			artifact: "parity/dom/menus/05_model_picker.json",
			locator: "overlay.nodes[2].items[6]",
			provenance: "CAPTURED",
			value: "Quota: 100%",
			dot: "ok",
			onClick: function (api) {
				api.toggleUsagePopover();
			}
		},
		{
			id: "status-connection-latency",
			key: "connection-latency",
			action: "footer.status.open_connection",
			align: "right",
			x: 1320,
			w: 124,
			ariaLabel: "Language server connection and latency",
			artifact: "parity/screenshots/00_live_antigravity_main.png",
			locator: "connection-banner+main.js:L22045",
			provenance: "DESIGN",
			value: "Connected 12ms",
			dot: "ok",
			onClick: function (api) {
				api.toggleConnectionBanner();
			}
		},
		{
			id: "status-problems-counter",
			key: "problems",
			action: "footer.status.open_problems",
			align: "right",
			x: 1450,
			w: 96,
			ariaLabel: "Error and warning counters",
			artifact: "parity/reverse/bundles/main.js",
			locator: "L18356",
			provenance: "DESIGN",
			value: "0 err 0 warn",
			dot: null,
			onClick: function (api) {
				api.toggleBottomTerminal();
			}
		},
		{
			id: "app-version",
			key: "app-version",
			action: "footer.status.open_version",
			align: "right",
			x: 1552,
			w: 64,
			ariaLabel: "Application version",
			artifact: "parity/reverse/bundles/main.js",
			locator: "L14224",
			provenance: "DESIGN",
			value: "v2.42.0",
			dot: null,
			onClick: function (api) {
				api.pushToast({
					tag: "version",
					title: "Antigravity Version",
					message: "CantSeeGravity Workbench " + api.state.appVersion
				});
			}
		},
		{
			id: "status-tray-agents",
			key: "tray-agents",
			action: "footer.status.open_tray",
			align: "right",
			x: 1622,
			w: 126,
			ariaLabel: "System tray running agent status",
			artifact: "parity/reverse/asar/dist/tray.js",
			locator: "L50-54",
			provenance: "DESIGN",
			value: "No agents running",
			dot: null,
			onClick: function (api) {
				api.toggleBottomSheet();
			}
		},
		{
			id: "status-notifications-trigger",
			key: "notifications",
			action: "footer.status.toggle_notifications",
			align: "right",
			x: 1754,
			w: 64,
			ariaLabel: "Notifications and bottom-right toast region",
			artifact: "parity/reverse/bundles/main.js",
			locator: "L19899-L19906",
			provenance: "DESIGN",
			value: "0",
			dot: null,
			onClick: function (api) {
				api.pushToast({
					tag: "quota-status",
					title: "Usage & Quota Status",
					message: api.state.quotaSummary || "Primary account quota active."
				});
			}
		}
	];

	/*
	 * Complete 87-row checklist anchor table (shell-footer-0001..shell-footer-0087).
	 */
	const FOOTER_CHECKLIST_ANCHORS = [
		["shell-footer-0001", "agents-section-badge", "span", "parity/reverse/bundles/main.js", "L22579", "DESIGN"],
		["shell-footer-0002", "app-version", "span", "parity/reverse/bundles/main.js", "L14224", "DESIGN"],
		["shell-footer-0003", "archived-chat-banner", "div", "parity/reverse/bundles/main.js", "L22340", "DESIGN"],
		["shell-footer-0004", "ask-question-progress", "span", "parity/reverse/bundles/main.js", "L17749", "DESIGN"],
		["shell-footer-0005", "ask-question-shortcut-badge", "div", "parity/reverse/bundles/main.js", "L17723", "DESIGN"],
		["shell-footer-0006", "ask-question-writein-shortcut-badge", "div", "parity/reverse/bundles/main.js", "L17727", "DESIGN"],
		["shell-footer-0007", "aux-pane-floating-composer-attachment-badge", "span", "parity/reverse/bundles/main.js", "L23538", "DESIGN"],
		["shell-footer-0008", "aux-pane-floating-composer-comment-badge", "span", "parity/reverse/bundles/main.js", "L23537", "DESIGN"],
		["shell-footer-0009", "aux-pane-floating-composer-status", "button", "parity/reverse/bundles/main.js", "L23511", "DESIGN"],
		["shell-footer-0010", "banked-reset-success-banner", "div", "parity/reverse/bundles/main.js", "L15175", "DESIGN"],
		["shell-footer-0011", "banked-reset-success-banner-dismiss", "button", "parity/reverse/bundles/main.js", "L15175", "DESIGN"],
		["shell-footer-0012", "banked-resets-covered-badge", "span", "parity/reverse/bundles/main.js", "L15176", "DESIGN"],
		["shell-footer-0013", "battle-auto-trigger-banner", "div", "parity/reverse/bundles/main.js", "L20434", "DESIGN"],
		["shell-footer-0014", "best-of-n-recommendation-banner", "div", "parity/reverse/bundles/main.js", "L20441", "DESIGN"],
		["shell-footer-0015", "bottom-sheet", "div", "parity/reverse/bundles/main.js", "L5715", "DESIGN"],
		["shell-footer-0016", "bottom-sheet-backdrop", "div", "parity/reverse/bundles/main.js", "L7558", "DESIGN"],
		["shell-footer-0017", "bottom-sheet-grabber", "div", "parity/reverse/bundles/main.js", "L7560", "DESIGN"],
		["shell-footer-0018", "bottom-sticky-shelves", "div", "parity/reverse/bundles/main.js", "L20208", "DESIGN"],
		["shell-footer-0019", "bottom-terminal-panel", "div", "parity/reverse/bundles/main.js", "L19736", "DESIGN"],
		["shell-footer-0020", "bottom-terminal-panel-active-shell", "button", "parity/reverse/bundles/main.js", "L22924", "DESIGN"],
		["shell-footer-0021", "bottom-terminal-panel-empty", "div", "parity/reverse/bundles/main.js", "L23056", "DESIGN"],
		["shell-footer-0022", "bottom-terminal-panel-empty-new", "button", "parity/reverse/bundles/main.js", "L23056", "DESIGN"],
		["shell-footer-0023", "bottom-terminal-panel-menu-kill", "button", "parity/reverse/bundles/main.js", "L22925", "DESIGN"],
		["shell-footer-0024", "bottom-terminal-panel-menu-split", "button", "parity/reverse/bundles/main.js", "L22925", "DESIGN"],
		["shell-footer-0025", "bottom-terminal-panel-resize-handle", "div", "parity/reverse/bundles/main.js", "L23053", "DESIGN"],
		["shell-footer-0026", "bottom-terminal-panel-starting", "div", "parity/reverse/bundles/main.js", "L23055", "DESIGN"],
		["shell-footer-0027", "bottom-terminal-panel-title", "span", "parity/reverse/bundles/main.js", "L23053", "DESIGN"],
		["shell-footer-0028", "branch-list-status", "div", "parity/reverse/bundles/main.js", "L20617", "DESIGN"],
		["shell-footer-0029", "builtin-browser-caa-banner", "div", "parity/reverse/bundles/main.js", "L13626", "DESIGN"],
		["shell-footer-0030", "credentials-error-banner", "div", "parity/reverse/bundles/main.js", "L14757", "DESIGN"],
		["shell-footer-0031", "customization-hooks-badge", "span", "parity/reverse/bundles/main.js", "L18156", "DESIGN"],
		["shell-footer-0032", "customization-needs-review-badge", "span", "parity/reverse/bundles/main.js", "L15308", "DESIGN"],
		["shell-footer-0033", "customization-new-badge", "span", "parity/reverse/bundles/main.js", "L18136", "DESIGN"],
		["shell-footer-0034", "ephemeral-tool-status", "div", "parity/reverse/bundles/main.js", "L17425", "DESIGN"],
		["shell-footer-0035", "feature-banner", "div", "parity/reverse/bundles/main.js", "L22285", "DESIGN"],
		["shell-footer-0036", "feed-card-exit-progress", "div", "parity/reverse/bundles/main.js", "L21735", "DESIGN"],
		["shell-footer-0037", "feed-card-step-progress", "div", "parity/reverse/bundles/main.js", "L21758", "DESIGN"],
		["shell-footer-0038", "feedback-chat-space-card", "div", "parity/reverse/bundles/main.js", "L14814", "DESIGN"],
		["shell-footer-0039", "feedback-description-hint", "div", "parity/reverse/bundles/main.js", "L14818", "DESIGN"],
		["shell-footer-0040", "feedback-steps-hint", "div", "parity/reverse/bundles/main.js", "L14819", "DESIGN"],
		["shell-footer-0041", "file-title-badge", "span", "parity/reverse/bundles/main.js", "L17830", "DESIGN"],
		["shell-footer-0042", "file-viewer-reconnecting-banner", "div", "parity/reverse/bundles/main.js", "L18743", "DESIGN"],
		["shell-footer-0043", "fork-banner-deleted-parent", "div", "parity/reverse/bundles/main.js", "L22218", "DESIGN"],
		["shell-footer-0044", "gcp-project-combobox-banner", "div", "parity/reverse/bundles/main.js", "L14397", "DESIGN"],
		["shell-footer-0045", "hover-card-status-item", "div", "parity/reverse/bundles/main.js", "L8287", "DESIGN"],
		["shell-footer-0046", "hover-card-status-item-copy", "button", "parity/reverse/bundles/main.js", "L8287", "DESIGN"],
		["shell-footer-0047", "idle-status-text", "span", "parity/reverse/bundles/main.js", "L17777", "DESIGN"],
		["shell-footer-0048", "inline-card-recommended-badge", "span", "parity/reverse/bundles/main.js", "L11761", "DESIGN"],
		["shell-footer-0049", "jetbox-service-announcement-banner", "div", "parity/reverse/bundles/main.js", "L22137", "DESIGN"],
		["shell-footer-0050", "live-browser-status", "div", "parity/reverse/bundles/main.js", "L27352", "DESIGN"],
		["shell-footer-0051", "live-status-hover", "div", "parity/reverse/bundles/main.js", "L17560", "DESIGN"],
		["shell-footer-0052", "live-status-trailing", "div", "parity/reverse/bundles/main.js", "L17561", "DESIGN"],
		["shell-footer-0053", "load-more-status-pill", "div", "parity/reverse/bundles/main.js", "L22156", "DESIGN"],
		["shell-footer-0054", "load-newer-status", "div", "parity/reverse/bundles/main.js", "L22218", "DESIGN"],
		["shell-footer-0055", "local-machine-bridge-status-text", "div", "parity/reverse/bundles/main.js", "L15364", "DESIGN"],
		["shell-footer-0056", "location-composer-banner", "div", "parity/reverse/bundles/main.js", "L20491", "DESIGN"],
		["shell-footer-0057", "media-modal-footer", "div", "parity/reverse/bundles/main.js", "L6324", "DESIGN"],
		["shell-footer-0058", "media-modal-video-feedback", "div", "parity/reverse/bundles/main.js", "L6232", "DESIGN"],
		["shell-footer-0059", "preview-banner-switch-to-workspace", "button", "parity/reverse/bundles/main.js", "L13332", "DESIGN"],
		["shell-footer-0060", "preview-slow-guard-banner", "div", "parity/reverse/bundles/main.js", "L13332", "DESIGN"],
		["shell-footer-0061", "product-name-badge", "sup", "parity/reverse/bundles/main.js", "L23597", "DESIGN"],
		["shell-footer-0062", "progress-updates-timeline", "div", "parity/reverse/bundles/main.js", "L17337", "DESIGN"],
		["shell-footer-0063", "project-selector-item-badge", "span", "parity/reverse/bundles/main.js", "L20304", "DESIGN"],
		["shell-footer-0064", "project-selector-trigger-badge", "span", "parity/reverse/bundles/main.js", "L20330", "CAPTURED"],
		["shell-footer-0065", "queued-messages-status", "span", "parity/reverse/bundles/main.js", "L20949", "DESIGN"],
		["shell-footer-0066", "rc-pairing-expired-banner", "div", "parity/reverse/bundles/main.js", "L14679", "DESIGN"],
		["shell-footer-0067", "rc-status-pill", "button", "parity/reverse/bundles/main.js", "L22045", "DESIGN"],
		["shell-footer-0068", "rc-status-popover", "div", "parity/reverse/bundles/main.js", "L22045", "DESIGN"],
		["shell-footer-0069", "run-command-target-badge", "span", "parity/reverse/bundles/main.js", "L19120", "DESIGN"],
		["shell-footer-0070", "running-status", "div", "parity/reverse/bundles/main.js", "L15059", "DESIGN"],
		["shell-footer-0071", "setup-script-status", "div", "parity/reverse/bundles/main.js", "L14496", "DESIGN"],
		["shell-footer-0072", "side-panel-link-drop-indicator", "div", "parity/reverse/bundles/main.js", "L23073", "DESIGN"],
		["shell-footer-0073", "side-question-tool-status", "div", "parity/reverse/bundles/main.js", "L20391", "DESIGN"],
		["shell-footer-0074", "side-question-waiting-status", "div", "parity/reverse/bundles/main.js", "L20392", "DESIGN"],
		["shell-footer-0075", "sidecar-error-banner", "div", "parity/reverse/bundles/main.js", "L18356", "DESIGN"],
		["shell-footer-0076", "status-icon-stack", "span", "parity/reverse/bundles/main.js", "L8282", "DESIGN"],
		["shell-footer-0077", "status-loading-spinner", "span", "parity/dom/live_dom.json", "main.js:L17065", "CAPTURED"],
		["shell-footer-0078", "status-task-running", "svg", "parity/reverse/bundles/main.js", "L17066", "DESIGN"],
		["shell-footer-0079", "suggested-input-tab-badge", "button", "parity/reverse/bundles/main.js", "L21103", "DESIGN"],
		["shell-footer-0080", "url-security-indicator", "button", "parity/reverse/bundles/main.js", "L13567", "DESIGN"],
		["shell-footer-0081", "workflow-deprecation-banner", "div", "parity/reverse/bundles/main.js", "L20511", "DESIGN"],
		["shell-footer-0082", "workspace-mismatch-banner", "div", "parity/reverse/bundles/main.js", "L20515", "DESIGN"],
		["shell-footer-0083", "workspace-trust-banner-error", "span", "parity/reverse/bundles/main.js", "L20494", "DESIGN"],
		["shell-footer-0084", "workspace-trust-banner-text", "span", "parity/reverse/bundles/main.js", "L20493", "DESIGN"],
		["shell-footer-0085", "workspace-trust-banner-trust-btn", "button", "parity/reverse/bundles/main.js", "L20494", "DESIGN"],
		["shell-footer-0086", "workspace-trust-restricted-banner", "div", "parity/reverse/bundles/main.js", "L20493", "DESIGN"],
		["shell-footer-0087", "system-tray-menu", "menu", "parity/reverse/asar/dist/tray.js", "module root", "DESIGN"]
	];

	function formatRunningAgentsLabel(count) {
		return (count > 0 ? String(count) : "No") + " agent" + (count === 1 ? "" : "s") + " running";
	}

	function formatTrayToolTip(appName, title) {
		var base = appName || "Antigravity";
		return title ? base + " (" + title + ")" : base;
	}

	function quotaColor(pct) {
		if (pct >= 50) return "#7aae66";
		if (pct >= 15) return "#f3c949";
		return "#de5555";
	}

	function escapeHtml(s) {
		return String(s == null ? "" : s)
			.replace(/&/g, "&amp;")
			.replace(/</g, "&lt;")
			.replace(/>/g, "&gt;")
			.replace(/"/g, "&quot;");
	}

	var state = {
		repo: "cantseegravity",
		branch: "main",
		environment: "Local Checkout",
		sync: "Synced",
		provider: "Google Antigravity",
		model: "Orchestrator Gemini Neon Medium",
		mode: "Turbo",
		latencyMs: 12,
		connected: true,
		errors: 0,
		warnings: 0,
		appVersion: "v2.42.0",
		runningAgents: 0,
		quotaSummary: ""
	};

	var itemMap = {};
	FOOTER_STATUS_ITEMS.forEach(function (it) {
		itemMap[it.key] = it;
	});

	function renderStatusBar() {
		var bar = document.getElementById("csg-workbench-statusbar");
		if (!bar) return;
		bar.innerHTML = "";

		FOOTER_STATUS_ITEMS.forEach(function (item) {
			var btn = document.createElement("button");
			btn.type = "button";
			btn.className = "csg-status-item";
			btn.id = item.id;
			btn.style.left = item.x + "px";
			btn.style.width = item.w + "px";
			btn.setAttribute("data-action", item.action);
			btn.setAttribute("data-provenance", item.provenance);
			btn.setAttribute("aria-label", item.ariaLabel);
			btn.title = item.ariaLabel + " (" + item.artifact + " " + item.locator + ")";

			if (item.dot) {
				var dot = document.createElement("span");
				dot.className = "csg-status-dot";
				dot.setAttribute("data-state", item.dot);
				dot.setAttribute("aria-hidden", "true");
				btn.appendChild(dot);
			}

			var txt = document.createElement("span");
			txt.textContent = item.value;
			btn.appendChild(txt);

			btn.addEventListener("click", function () {
				if (typeof item.onClick === "function") {
					item.onClick(api);
				}
			});

			bar.appendChild(btn);
		});
	}

	function pushToast(opts) {
		var item = document.getElementById("toast-notification");
		if (!item) return 0;
		item.hidden = false;
		var titleEl = item.querySelector(".csg-toast-title");
		if (titleEl) {
			titleEl.textContent = (opts && opts.title) ? opts.title : "Notification";
		}
		if (itemMap.notifications) {
			itemMap.notifications.value = "1";
			renderStatusBar();
		}
		return 1;
	}

	function dismissToast() {
		var item = document.getElementById("toast-notification");
		if (item) item.hidden = true;
		if (itemMap.notifications) {
			itemMap.notifications.value = "0";
			renderStatusBar();
		}
	}

	function updateUsageFromJson(payload) {
		var data = typeof payload === "string" ? JSON.parse(payload) : payload;
		if (!data || !data.primary) return;

		var primary = data.primary;
		var models = Array.isArray(primary.models) ? primary.models : [];
		var active = models.find(function (m) {
			return m.displayName === state.model || m.modelId === state.model;
		}) || models[0];

		if (active) {
			var pct = Number(active.remainingPct || 0);
			var tier = primary.planTier || "Ultra";
			var summary = "Quota " + Math.round(pct) + "% (" + active.used + "/" + active.limit + ") | " + tier;
			state.quotaSummary = summary;
			if (itemMap["token-quota"]) {
				itemMap["token-quota"].value = summary;
				itemMap["token-quota"].dot = pct >= 50 ? "ok" : (pct >= 15 ? "warning" : "error");
			}
		}

		var body = document.querySelector("[data-role=\"usage-popover-body\"]");
		if (body && !body.getAttribute("data-infra-html")) {
			var rows = models.map(function (m) {
				var pct = Number(m.remainingPct || 0);
				var col = quotaColor(pct);
				return "<div style=\"margin-bottom:8px\">"
					+ "<div style=\"display:flex;justify-content:space-between;font-size:12px;margin-bottom:3px\">"
					+ "<span>" + escapeHtml(m.displayName || m.modelId) + "</span>"
					+ "<span style=\"color:" + col + "\">" + Math.round(pct) + "% (" + escapeHtml(m.resetIn || "Ready") + ")</span>"
					+ "</div>"
					+ "<div style=\"height:4px;border-radius:99px;background:rgb(255 255 255 / 0.08);overflow:hidden\">"
					+ "<div style=\"height:100%;width:" + Math.max(0, Math.min(100, pct)) + "%;background:" + col + "\"></div>"
					+ "</div></div>";
			}).join("");
			body.innerHTML = "<div style=\"font-size:12px;color:#87888F;margin-bottom:8px\">"
				+ escapeHtml(primary.email || "") + " | " + escapeHtml(primary.planTier || "Ultra")
				+ "</div>" + rows;
		}
		renderStatusBar();
	}

	function updateUsageHtml(htmlFragment) {
		var body = document.querySelector("[data-role=\"usage-popover-body\"]");
		if (!body) return;
		body.setAttribute("data-infra-html", "1");
		body.innerHTML = htmlFragment;
	}

	function updateModelAndMode(modelName, modeName, providerName) {
		if (modelName) state.model = modelName;
		if (modeName) state.mode = modeName;
		if (providerName) state.provider = providerName;

		var modelLabel = document.getElementById("composer-model-label");
		if (modelLabel) modelLabel.textContent = state.model;
		var modeLabel = document.getElementById("composer-mode-label");
		if (modeLabel) modeLabel.textContent = state.mode;

		if (itemMap["model-mode"]) {
			itemMap["model-mode"].value = state.model + " | " + state.mode;
		}
		renderStatusBar();
	}

	function setSyncState(syncText) {
		state.sync = syncText;
		if (itemMap["sync-status"]) {
			itemMap["sync-status"].value = syncText;
			itemMap["sync-status"].dot = syncText === "Synced" ? "ok" : "warning";
		}
		renderStatusBar();
	}

	function setConnectionState(connected, latencyMs) {
		state.connected = !!connected;
		if (typeof latencyMs === "number") state.latencyMs = latencyMs;
		if (itemMap["connection-latency"]) {
			itemMap["connection-latency"].value = state.connected
				? ("Connected " + state.latencyMs + "ms")
				: "Disconnected";
			itemMap["connection-latency"].dot = state.connected ? "ok" : "error";
		}
		var connBanner = document.getElementById("sidecar-error-banner");
		if (connBanner) {
			connBanner.hidden = state.connected;
		}
		renderStatusBar();
	}

	function setRunningAgents(count) {
		state.runningAgents = Math.max(0, Number(count) || 0);
		if (itemMap["tray-agents"]) {
			itemMap["tray-agents"].value = formatRunningAgentsLabel(state.runningAgents);
		}
		renderStatusBar();
	}

	function toggleUsagePopover(forceOpen) {
		var el = document.querySelector("[data-role=\"usage-popover\"]");
		if (!el) return;
		el.hidden = typeof forceOpen === "boolean" ? !forceOpen : !el.hidden;
	}

	function toggleConnectionBanner() {
		setConnectionState(!state.connected, state.latencyMs);
	}

	function toggleBottomTerminal() {
		var el = document.getElementById("bottom-terminal-panel");
		if (el) el.hidden = !el.hidden;
	}

	function toggleBottomSheet() {
		var el = document.getElementById("bottom-sheet");
		if (el) el.hidden = !el.hidden;
	}

	function registerStatusItem(entry) {
		if (!entry || !entry.id) return false;
		var k = entry.key || entry.id;
		if (itemMap[k]) {
			Object.assign(itemMap[k], entry);
		} else {
			FOOTER_STATUS_ITEMS.push(entry);
			itemMap[k] = entry;
		}
		renderStatusBar();
		return true;
	}

	var api = {
		state: state,
		items: FOOTER_STATUS_ITEMS,
		anchors: FOOTER_CHECKLIST_ANCHORS,
		formatRunningAgentsLabel: formatRunningAgentsLabel,
		formatTrayToolTip: formatTrayToolTip,
		registerStatusItem: registerStatusItem,
		updateUsageFromJson: updateUsageFromJson,
		updateUsageHtml: updateUsageHtml,
		updateModelAndMode: updateModelAndMode,
		setSyncState: setSyncState,
		setConnectionState: setConnectionState,
		setRunningAgents: setRunningAgents,
		pushToast: pushToast,
		dismissToast: dismissToast,
		toggleUsagePopover: toggleUsagePopover,
		toggleConnectionBanner: toggleConnectionBanner,
		toggleBottomTerminal: toggleBottomTerminal,
		toggleBottomSheet: toggleBottomSheet
	};

	window.CsgFooterSurface = api;

	function bindClick(id, fn) {
		var el = document.getElementById(id);
		if (el) el.addEventListener("click", fn);
	}

	document.addEventListener("DOMContentLoaded", function () {
		renderStatusBar();

		var holidayCard = document.getElementById("holiday-hat-card-wrapper");
		bindClick("holiday-hat-dismiss", function () { if (holidayCard) holidayCard.hidden = true; });
		bindClick("holiday-hat-got-it", function () { if (holidayCard) holidayCard.hidden = true; });
		bindClick("workspace-trust-banner-trust-btn", function () {
			var b = document.getElementById("workspace-trust-restricted-banner");
			if (b) b.hidden = true;
		});
		bindClick("banked-reset-success-banner-dismiss", function () {
			var b = document.getElementById("banked-reset-success-banner");
			if (b) b.hidden = true;
		});
		bindClick("project-selector-trigger", function () {
			pushToast({ title: "Project: " + state.repo });
		});
		bindClick("environment-selector-trigger", function () {
			pushToast({ title: "Environment: " + state.environment });
		});
		bindClick("composer-add-context-btn", function () {
			pushToast({ title: "Add Context" });
		});
		bindClick("composer-model-selector", function () {
			toggleUsagePopover();
		});
		bindClick("composer-mode-selector", function () {
			updateModelAndMode(state.model, state.mode === "Turbo" ? "Review" : "Turbo", state.provider);
		});
		bindClick("composer-send-button", function () {
			pushToast({ title: "Message Dispatched" });
		});
		bindClick("toast-notification-dismiss", function () {
			dismissToast();
		});
		bindClick("toast-notification-action", function () {
			toggleUsagePopover(true);
		});
		bindClick("bottom-terminal-panel-active-shell", function () {
			toggleBottomTerminal();
		});

		var usageClose = document.querySelector("[data-role=\"usage-popover-close\"]");
		if (usageClose) {
			usageClose.addEventListener("click", function () {
				toggleUsagePopover(false);
			});
		}

		if (typeof window.fetch === "function" && window.location && window.location.protocol !== "file:") {
			window.fetch("/api/usage", { cache: "no-store" })
				.then(function (r) { return r.ok ? r.json() : null; })
				.then(function (j) { if (j) updateUsageFromJson(j); })
				.catch(function () {});
		}
	});
})();
