/*
 * Composer Toolbar, Banners, Toasts & Usage Footer runtime (web/ui/footer/footer.js).
 * Zero npm/npx, zero bundler, pure vanilla script.
 *
 * Uses upstream Antigravity 2.43.1 selectors and classes from
 * parity/dom/live_rip/{composer,usage}.html and parity/reverse/bundles/main.js.
 */
(function () {
	"use strict";

	/*
	 * Complete 85-row checklist anchor table (shell-footer-0001..shell-footer-0085).
	 */
	const FOOTER_CHECKLIST_ANCHORS = [
		["shell-footer-0001", "agents-section-badge", "span", "parity/reverse/bundles/main.js", "L22579", "DESIGN"],
		["shell-footer-0002", "app-version", "span", "parity/reverse/bundles/main.js", "L14224", "DESIGN"],
		["shell-footer-0003", "archived-chat-banner", "div", "parity/reverse/bundles/main.js", "L22340", "DESIGN"],
		["shell-footer-0004", "ask-question-progress", "span", "parity/reverse/bundles/main.js", "L17749", "DESIGN"],
		["shell-footer-0005", "aux-pane-floating-composer-attachment-badge", "span", "parity/reverse/bundles/main.js", "L23538", "DESIGN"],
		["shell-footer-0006", "aux-pane-floating-composer-comment-badge", "span", "parity/reverse/bundles/main.js", "L23537", "DESIGN"],
		["shell-footer-0007", "aux-pane-floating-composer-status", "button", "parity/reverse/bundles/main.js", "L23511", "DESIGN"],
		["shell-footer-0008", "banked-reset-success-banner", "div", "parity/reverse/bundles/main.js", "L15175", "DESIGN"],
		["shell-footer-0009", "banked-reset-success-banner-dismiss", "button", "parity/reverse/bundles/main.js", "L15175", "DESIGN"],
		["shell-footer-0010", "banked-resets-covered-badge", "span", "parity/reverse/bundles/main.js", "L15176", "DESIGN"],
		["shell-footer-0011", "battle-auto-trigger-banner", "div", "parity/reverse/bundles/main.js", "L20434", "DESIGN"],
		["shell-footer-0012", "best-of-n-recommendation-banner", "div", "parity/reverse/bundles/main.js", "L20441", "DESIGN"],
		["shell-footer-0013", "bottom-sheet", "div", "parity/reverse/bundles/main.js", "L5715", "DESIGN"],
		["shell-footer-0014", "bottom-sheet-backdrop", "div", "parity/reverse/bundles/main.js", "L7558", "DESIGN"],
		["shell-footer-0015", "bottom-sheet-grabber", "div", "parity/reverse/bundles/main.js", "L7560", "DESIGN"],
		["shell-footer-0016", "bottom-sticky-shelves", "div", "parity/reverse/bundles/main.js", "L20208", "DESIGN"],
		["shell-footer-0017", "bottom-terminal-panel", "div", "parity/reverse/bundles/main.js", "L19736", "DESIGN"],
		["shell-footer-0018", "bottom-terminal-panel-active-shell", "button", "parity/reverse/bundles/main.js", "L22924", "DESIGN"],
		["shell-footer-0019", "bottom-terminal-panel-empty", "div", "parity/reverse/bundles/main.js", "L23056", "DESIGN"],
		["shell-footer-0020", "bottom-terminal-panel-empty-new", "button", "parity/reverse/bundles/main.js", "L23056", "DESIGN"],
		["shell-footer-0021", "bottom-terminal-panel-menu-kill", "button", "parity/reverse/bundles/main.js", "L22925", "DESIGN"],
		["shell-footer-0022", "bottom-terminal-panel-menu-split", "button", "parity/reverse/bundles/main.js", "L22925", "DESIGN"],
		["shell-footer-0023", "bottom-terminal-panel-resize-handle", "div", "parity/reverse/bundles/main.js", "L23053", "DESIGN"],
		["shell-footer-0024", "bottom-terminal-panel-starting", "div", "parity/reverse/bundles/main.js", "L23055", "DESIGN"],
		["shell-footer-0025", "bottom-terminal-panel-title", "span", "parity/reverse/bundles/main.js", "L23053", "DESIGN"],
		["shell-footer-0026", "branch-list-status", "div", "parity/reverse/bundles/main.js", "L20617", "DESIGN"],
		["shell-footer-0027", "builtin-browser-caa-banner", "div", "parity/reverse/bundles/main.js", "L13626", "DESIGN"],
		["shell-footer-0028", "credentials-error-banner", "div", "parity/reverse/bundles/main.js", "L14757", "DESIGN"],
		["shell-footer-0029", "customization-hooks-badge", "span", "parity/reverse/bundles/main.js", "L18156", "DESIGN"],
		["shell-footer-0030", "customization-needs-review-badge", "span", "parity/reverse/bundles/main.js", "L15308", "DESIGN"],
		["shell-footer-0031", "customization-new-badge", "span", "parity/reverse/bundles/main.js", "L18136", "DESIGN"],
		["shell-footer-0032", "ephemeral-tool-status", "div", "parity/reverse/bundles/main.js", "L17425", "DESIGN"],
		["shell-footer-0033", "feature-banner", "div", "parity/reverse/bundles/main.js", "L22285", "DESIGN"],
		["shell-footer-0034", "feed-card-exit-progress", "div", "parity/reverse/bundles/main.js", "L21735", "DESIGN"],
		["shell-footer-0035", "feed-card-step-progress", "div", "parity/reverse/bundles/main.js", "L21758", "DESIGN"],
		["shell-footer-0036", "feedback-chat-space-card", "div", "parity/reverse/bundles/main.js", "L14814", "DESIGN"],
		["shell-footer-0037", "feedback-description-hint", "div", "parity/reverse/bundles/main.js", "L14818", "DESIGN"],
		["shell-footer-0038", "feedback-steps-hint", "div", "parity/reverse/bundles/main.js", "L14819", "DESIGN"],
		["shell-footer-0039", "file-title-badge", "span", "parity/reverse/bundles/main.js", "L17830", "DESIGN"],
		["shell-footer-0040", "file-viewer-reconnecting-banner", "div", "parity/reverse/bundles/main.js", "L18743", "DESIGN"],
		["shell-footer-0041", "fork-banner-deleted-parent", "div", "parity/reverse/bundles/main.js", "L22218", "DESIGN"],
		["shell-footer-0042", "gcp-project-combobox-banner", "div", "parity/reverse/bundles/main.js", "L14397", "DESIGN"],
		["shell-footer-0043", "hover-card-status-item", "div", "parity/reverse/bundles/main.js", "L8287", "DESIGN"],
		["shell-footer-0044", "hover-card-status-item-copy", "button", "parity/reverse/bundles/main.js", "L8287", "DESIGN"],
		["shell-footer-0045", "idle-status-text", "span", "parity/reverse/bundles/main.js", "L17777", "DESIGN"],
		["shell-footer-0046", "inline-card-recommended-badge", "span", "parity/reverse/bundles/main.js", "L11761", "DESIGN"],
		["shell-footer-0047", "jetbox-service-announcement-banner", "div", "parity/reverse/bundles/main.js", "L22137", "DESIGN"],
		["shell-footer-0048", "live-browser-status", "div", "parity/reverse/bundles/main.js", "L27352", "DESIGN"],
		["shell-footer-0049", "live-status-hover", "div", "parity/reverse/bundles/main.js", "L17560", "DESIGN"],
		["shell-footer-0050", "live-status-trailing", "div", "parity/reverse/bundles/main.js", "L17561", "DESIGN"],
		["shell-footer-0051", "load-more-status-pill", "div", "parity/reverse/bundles/main.js", "L22156", "DESIGN"],
		["shell-footer-0052", "load-newer-status", "div", "parity/reverse/bundles/main.js", "L22218", "DESIGN"],
		["shell-footer-0053", "local-machine-bridge-status-text", "div", "parity/reverse/bundles/main.js", "L15364", "DESIGN"],
		["shell-footer-0054", "location-composer-banner", "div", "parity/reverse/bundles/main.js", "L20491", "DESIGN"],
		["shell-footer-0055", "media-modal-footer", "div", "parity/reverse/bundles/main.js", "L6324", "DESIGN"],
		["shell-footer-0056", "media-modal-video-feedback", "div", "parity/reverse/bundles/main.js", "L6232", "DESIGN"],
		["shell-footer-0057", "preview-banner-switch-to-workspace", "button", "parity/reverse/bundles/main.js", "L13332", "DESIGN"],
		["shell-footer-0058", "preview-slow-guard-banner", "div", "parity/reverse/bundles/main.js", "L13332", "DESIGN"],
		["shell-footer-0059", "product-name-badge", "sup", "parity/reverse/bundles/main.js", "L23597", "DESIGN"],
		["shell-footer-0060", "progress-updates-timeline", "div", "parity/reverse/bundles/main.js", "L17337", "DESIGN"],
		["shell-footer-0061", "project-selector-item-badge", "span", "parity/reverse/bundles/main.js", "L20304", "DESIGN"],
		["shell-footer-0062", "project-selector-trigger-badge", "span", "parity/reverse/bundles/main.js", "L20330", "CAPTURED"],
		["shell-footer-0063", "queued-messages-status", "span", "parity/reverse/bundles/main.js", "L20949", "DESIGN"],
		["shell-footer-0064", "rc-pairing-expired-banner", "div", "parity/reverse/bundles/main.js", "L14679", "DESIGN"],
		["shell-footer-0065", "rc-status-pill", "button", "parity/reverse/bundles/main.js", "L22045", "DESIGN"],
		["shell-footer-0066", "rc-status-popover", "div", "parity/reverse/bundles/main.js", "L22045", "DESIGN"],
		["shell-footer-0067", "run-command-target-badge", "span", "parity/reverse/bundles/main.js", "L19120", "DESIGN"],
		["shell-footer-0068", "running-status", "div", "parity/reverse/bundles/main.js", "L15059", "DESIGN"],
		["shell-footer-0069", "setup-script-status", "div", "parity/reverse/bundles/main.js", "L14496", "DESIGN"],
		["shell-footer-0070", "side-panel-link-drop-indicator", "div", "parity/reverse/bundles/main.js", "L23073", "DESIGN"],
		["shell-footer-0071", "side-question-tool-status", "div", "parity/reverse/bundles/main.js", "L20391", "DESIGN"],
		["shell-footer-0072", "side-question-waiting-status", "div", "parity/reverse/bundles/main.js", "L20392", "DESIGN"],
		["shell-footer-0073", "sidecar-error-banner", "div", "parity/reverse/bundles/main.js", "L18356", "DESIGN"],
		["shell-footer-0074", "status-icon-stack", "span", "parity/reverse/bundles/main.js", "L8282", "DESIGN"],
		["shell-footer-0075", "status-loading-spinner", "span", "parity/reverse/bundles/main.js", "L17065", "CAPTURED"],
		["shell-footer-0076", "status-task-running", "svg", "parity/reverse/bundles/main.js", "L17066", "DESIGN"],
		["shell-footer-0077", "suggested-input-tab-badge", "button", "parity/reverse/bundles/main.js", "L21103", "DESIGN"],
		["shell-footer-0078", "url-security-indicator", "button", "parity/reverse/bundles/main.js", "L13567", "DESIGN"],
		["shell-footer-0079", "workflow-deprecation-banner", "div", "parity/reverse/bundles/main.js", "L20511", "DESIGN"],
		["shell-footer-0080", "workspace-mismatch-banner", "div", "parity/reverse/bundles/main.js", "L20515", "DESIGN"],
		["shell-footer-0081", "workspace-trust-banner-error", "span", "parity/reverse/bundles/main.js", "L20494", "DESIGN"],
		["shell-footer-0082", "workspace-trust-banner-text", "span", "parity/reverse/bundles/main.js", "L20493", "DESIGN"],
		["shell-footer-0083", "workspace-trust-banner-trust-btn", "button", "parity/reverse/bundles/main.js", "L20494", "DESIGN"],
		["shell-footer-0084", "workspace-trust-restricted-banner", "div", "parity/reverse/bundles/main.js", "L20493", "DESIGN"],
		["shell-footer-0085", "system-tray-menu", "menu", "parity/reverse/asar/dist/tray.js", "module root", "DESIGN"]
	];

	/*
	 * Upstream AgentPermissionPreset values (main.js:L7280-7291).
	 */
	const PERMISSION_PRESETS = ["request_review", "default", "auto", "turbo"];
	const PERMISSION_LABELS = {
		request_review: "Request Review",
		"default": "Default",
		auto: "Auto",
		turbo: "Turbo"
	};

	function byTestId(id) {
		return document.querySelector('[data-testid="' + id + '"]');
	}

	function quotaToneClass(pct) {
		if (pct >= 50) return "bg-success";
		if (pct >= 15) return "bg-warning";
		return "bg-error";
	}

	function escapeHtml(s) {
		return String(s == null ? "" : s)
			.replace(/&/g, "&amp;")
			.replace(/</g, "&lt;")
			.replace(/>/g, "&gt;")
			.replace(/"/g, "&quot;")
			.replace(/'/g, "&#39;");
	}

	var state = {
		project: "",
		environment: "",
		sync: "Synced",
		provider: "Google Antigravity",
		model: "No Model Selected",
		permissionPreset: "turbo",
		mode: "Turbo",
		latencyMs: 0,
		connected: true,
		appVersion: (typeof window !== "undefined" && ((window.__APP_CONFIG__ && window.__APP_CONFIG__.appVersion) || window.__CSG_VERSION__)) || "",
		quotaSummary: ""
	};

	function pushToast(opts) {
		var item = byTestId("toast-notification");
		if (!item) return 0;
		item.hidden = false;
		if (opts && opts.tag) {
			item.setAttribute("data-notification-tag", String(opts.tag));
		}
		var titleEl = item.querySelector(".flex-1.min-w-0 span");
		if (titleEl) {
			titleEl.textContent = (opts && opts.title) ? opts.title : "Notification";
		}
		var msgEl = item.querySelector(".whitespace-pre-line");
		if (msgEl && opts && opts.message != null) {
			msgEl.textContent = String(opts.message);
		}
		return 1;
	}

	function dismissToast() {
		var item = byTestId("toast-notification");
		if (item) item.hidden = true;
	}

	function getUsageHost() {
		return document.querySelector('[data-agy-usage-host="sidebar-menu"]')
			|| document.querySelector("[data-agy-usage-host]");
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
			state.quotaSummary = "Quota " + Math.round(pct) + "% (" + active.used + "/" + active.limit + ") | " + tier;
		}

		var host = getUsageHost();
		if (host && !host.getAttribute("data-infra-html")) {
			var rows = models.map(function (m) {
				var pct = Math.max(0, Math.min(100, Number(m.remainingPct || 0)));
				var tone = quotaToneClass(pct);
				return '<div class="agy-usage-row">'
					+ '<div class="agy-usage-row-head">'
					+ '<span class="agy-usage-model">' + escapeHtml(m.displayName || m.modelId) + '</span>'
					+ '<span class="agy-usage-pct">' + Math.round(pct) + '%</span>'
					+ '</div>'
					+ '<div class="agy-usage-bar">'
					+ '<div class="agy-usage-bar-fill ' + tone + '" style="width:' + pct + '%"></div>'
					+ '</div>'
					+ '<div class="agy-usage-reset">' + escapeHtml(m.resetIn || "Ready") + '</div>'
					+ '</div>';
			}).join("");

			var plan = escapeHtml(primary.planTier || "Ultra");
			var emailLine = primary.email
				? '<div class="text-xs text-muted-foreground mb-2">' + escapeHtml(primary.email) + '</div>'
				: "";

			host.innerHTML = '<div class="agy-usage-card">'
				+ '<div class="agy-usage-header">'
				+ '<span class="agy-usage-title">Model Usage</span>'
				+ '<span class="agy-usage-plan">' + plan + '</span>'
				+ '</div>'
				+ emailLine
				+ rows
				+ '</div>';
		}
	}

	function updateUsageHtml(htmlFragment) {
		var host = getUsageHost();
		if (!host) return;
		host.setAttribute("data-infra-html", "1");
		host.innerHTML = htmlFragment;
	}

	function updateModelAndMode(modelName, modeName, providerName) {
		if (modelName) state.model = modelName;
		if (modeName) {
			var normalized = String(modeName).toLowerCase();
			if (PERMISSION_LABELS[normalized]) {
				state.permissionPreset = normalized;
				state.mode = PERMISSION_LABELS[normalized];
			} else {
				state.mode = modeName;
			}
		}
		if (providerName) state.provider = providerName;

		var modelLabel = byTestId("model-selector-trigger-label");
		if (modelLabel) modelLabel.textContent = state.model;
		var modelTrigger = byTestId("model-selector-trigger");
		if (modelTrigger) {
			modelTrigger.setAttribute("data-model-label", state.model);
			modelTrigger.setAttribute("data-model-selected", state.model !== "No Model Selected" ? "true" : "false");
			modelTrigger.setAttribute("aria-label", "Select model, current: " + state.model);
		}

		var permTrigger = byTestId("permissions-selector-trigger");
		if (permTrigger) {
			permTrigger.setAttribute("aria-label", "Agent permissions preset selector, current: " + state.mode);
			var permLabel = permTrigger.querySelector("span");
			if (permLabel) permLabel.textContent = state.mode;
		}
	}

	function setSyncState(syncText) {
		state.sync = syncText;
		var bridgeStatus = byTestId("local-machine-bridge-status-text");
		if (bridgeStatus) bridgeStatus.textContent = syncText;
	}

	function setConnectionState(connected, latencyMs) {
		state.connected = !!connected;
		if (typeof latencyMs === "number") state.latencyMs = latencyMs;
		var connBanner = byTestId("sidecar-error-banner");
		if (connBanner) {
			connBanner.hidden = state.connected;
		}
		var rcPill = byTestId("rc-status-pill");
		if (rcPill) {
			rcPill.setAttribute("data-connected", state.connected ? "true" : "false");
		}
	}

	function toggleUsagePopover(forceOpen) {
		var wrap = document.querySelector('[data-submenu-key="View Usage"]');
		if (!wrap) return;
		var isOpen = wrap.getAttribute("data-open") === "1";
		var nextOpen = typeof forceOpen === "boolean" ? forceOpen : !isOpen;
		wrap.setAttribute("data-open", nextOpen ? "1" : "0");
		var trigger = wrap.querySelector(".agy-menu-item");
		if (trigger) {
			trigger.setAttribute("aria-expanded", nextOpen ? "true" : "false");
		}
		var submenu = wrap.querySelector(".agy-menu-usage-submenu");
		if (submenu) {
			submenu.hidden = !nextOpen;
		}
	}

	function toggleConnectionBanner() {
		setConnectionState(!state.connected, state.latencyMs);
	}

	function toggleBottomTerminal() {
		var el = byTestId("bottom-terminal-panel");
		if (el) el.hidden = !el.hidden;
	}

	function toggleBottomSheet() {
		var el = byTestId("bottom-sheet");
		if (el) el.hidden = !el.hidden;
	}

	var api = {
		state: state,
		anchors: FOOTER_CHECKLIST_ANCHORS,
		permissionPresets: PERMISSION_PRESETS,
		updateUsageFromJson: updateUsageFromJson,
		updateUsageHtml: updateUsageHtml,
		updateModelAndMode: updateModelAndMode,
		setSyncState: setSyncState,
		setConnectionState: setConnectionState,
		pushToast: pushToast,
		dismissToast: dismissToast,
		toggleUsagePopover: toggleUsagePopover,
		toggleConnectionBanner: toggleConnectionBanner,
		toggleBottomTerminal: toggleBottomTerminal,
		toggleBottomSheet: toggleBottomSheet
	};

	window.CsgFooterSurface = api;

	function bindClickByTestId(testid, fn) {
		var el = byTestId(testid);
		if (el) el.addEventListener("click", fn);
	}

	function toggleExpanded(el) {
		if (!el) return;
		var expanded = el.getAttribute("aria-expanded") === "true";
		el.setAttribute("aria-expanded", expanded ? "false" : "true");
	}

	document.addEventListener("DOMContentLoaded", function () {
		var versionEl = byTestId("app-version");
		if (versionEl && !versionEl.textContent.trim()) {
			versionEl.textContent = state.appVersion;
		}

		var holidayCard = byTestId("holiday-hat-card-wrapper");
		function dismissHolidayCard() {
			if (!holidayCard) return;
			holidayCard.hidden = true;
			holidayCard.setAttribute("data-open", "false");
			holidayCard.setAttribute("aria-hidden", "true");
		}
		bindClickByTestId("holiday-hat-close-button", dismissHolidayCard);
		bindClickByTestId("holiday-hat-celebrate-button", dismissHolidayCard);

		bindClickByTestId("workspace-trust-banner-trust-btn", function () {
			var b = byTestId("workspace-trust-restricted-banner");
			if (b) b.hidden = true;
		});
		bindClickByTestId("banked-reset-success-banner-dismiss", function () {
			var b = byTestId("banked-reset-success-banner");
			if (b) b.hidden = true;
		});

		bindClickByTestId("project-selector-trigger", function (ev) {
			toggleExpanded(ev.currentTarget);
		});
		bindClickByTestId("environment-selector-trigger", function (ev) {
			toggleExpanded(ev.currentTarget);
		});
		bindClickByTestId("add-context-button", function (ev) {
			toggleExpanded(ev.currentTarget);
		});
		bindClickByTestId("model-selector-trigger", function (ev) {
			toggleExpanded(ev.currentTarget);
		});
		bindClickByTestId("permissions-selector-trigger", function () {
			var idx = PERMISSION_PRESETS.indexOf(state.permissionPreset);
			var nextPreset = PERMISSION_PRESETS[(idx + 1) % PERMISSION_PRESETS.length];
			updateModelAndMode(state.model, nextPreset, state.provider);
		});
		bindClickByTestId("send-button", function () {
			var btn = byTestId("send-button");
			if (btn && btn.disabled) return;
			pushToast({ tag: "composer", title: "Message Dispatched" });
		});

		bindClickByTestId("rc-status-pill", function () {
			var pop = byTestId("rc-status-popover");
			if (pop) pop.hidden = !pop.hidden;
		});
		bindClickByTestId("toast-notification-dismiss", function () {
			dismissToast();
		});
		bindClickByTestId("toast-notification-action", function () {
			toggleUsagePopover(true);
		});
		bindClickByTestId("bottom-terminal-panel-active-shell", function () {
			toggleBottomTerminal();
		});

		var usageTrigger = document.querySelector('[data-submenu-key="View Usage"] .agy-menu-item');
		if (usageTrigger) {
			usageTrigger.addEventListener("click", function () {
				toggleUsagePopover();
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
