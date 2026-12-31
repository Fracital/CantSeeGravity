/*
 * CantSeeGravity Kali / Security Tooling Surface [DESIGN].
 * Grounded in src/providers/csg_provider_table.c and src/adapter/csg_tool_adapter.c.
 * Zero idle timers, plain ASCII punctuation.
 */

export const PROVIDERS = Object.freeze([
  { slug: "antigravity",  displayName: "Google Antigravity", baseUrl: "https://daily-cloudcode-pa.googleapis.com" },
  { slug: "gemini-cli",   displayName: "Gemini CLI",         baseUrl: "https://cloudcode-pa.googleapis.com" },
  { slug: "ai-studio",    displayName: "Google AI Studio",   baseUrl: "https://generativelanguage.googleapis.com" },
  { slug: "claude-code",  displayName: "Claude Code",        baseUrl: "https://api.anthropic.com" },
  { slug: "minimax-code", displayName: "MiniMax Agent",      baseUrl: "https://agent.minimax.io" },
  { slug: "opencode",     displayName: "OpenCode",           baseUrl: "https://opencode.ai" },
  { slug: "freebuff",     displayName: "Freebuff",           baseUrl: "https://api.codebuff.com" }
]);

const TOOL_BINDINGS = Object.freeze({
  read_file: {
    antigravity: "read_file",
    "gemini-cli": "read_file",
    "ai-studio": "read_file",
    "claude-code": "Read",
    "minimax-code": "Read",
    opencode: "read",
    freebuff: "read_files"
  },
  write_file: {
    antigravity: "write_file",
    "gemini-cli": "write_file",
    "ai-studio": "write_file",
    "claude-code": "Write",
    "minimax-code": "Write",
    opencode: "write",
    freebuff: "write_file"
  },
  edit_file: {
    antigravity: "edit_file",
    "gemini-cli": "replace",
    "ai-studio": "replace",
    "claude-code": "Edit",
    "minimax-code": "Edit",
    opencode: "edit",
    freebuff: "str_replace"
  },
  run_command: {
    antigravity: "run_command",
    "gemini-cli": "run_shell_command",
    "ai-studio": "run_shell_command",
    "claude-code": "Bash",
    "minimax-code": "Bash",
    opencode: "bash",
    freebuff: "run_terminal_command"
  },
  grep_search: {
    antigravity: "grep_search",
    "gemini-cli": "grep_search",
    "ai-studio": "grep_search",
    "claude-code": "Grep",
    "minimax-code": "Grep",
    opencode: "grep",
    freebuff: "code_search"
  },
  glob_files: {
    antigravity: "find_by_name",
    "gemini-cli": "glob",
    "ai-studio": "glob",
    "claude-code": "Glob",
    "minimax-code": "Glob",
    opencode: "glob",
    freebuff: "glob"
  },
  list_dir: {
    antigravity: "list_dir",
    "gemini-cli": "list_directory",
    "ai-studio": "list_directory",
    "claude-code": "Glob",
    "minimax-code": "Glob",
    opencode: "",
    freebuff: "list_directory"
  },
  web_search: {
    antigravity: "search_web",
    "gemini-cli": "google_web_search",
    "ai-studio": "google_web_search",
    "claude-code": "WebSearch",
    "minimax-code": "WebSearch",
    opencode: "websearch",
    freebuff: "web_search"
  },
  web_fetch: {
    antigravity: "read_url_content",
    "gemini-cli": "web_fetch",
    "ai-studio": "web_fetch",
    "claude-code": "WebFetch",
    "minimax-code": "WebFetch",
    opencode: "webfetch",
    freebuff: "read_url"
  }
});

export const GENERIC_TOOLS = Object.freeze(Object.keys(TOOL_BINDINGS));

export function translateAuditToolCall(providerSlug, genericTool, arg = "") {
  const slug = String(providerSlug || "").trim();
  const tool = String(genericTool || "").trim();
  const table = TOOL_BINDINGS[tool];
  const nativeTool = table && Object.prototype.hasOwnProperty.call(table, slug) ? table[slug] : "";
  const supported = Boolean(nativeTool);

  const params = {};
  if (tool === "run_command") {
    if (slug === "antigravity") {
      params.CommandLine = String(arg);
      params.WaitMsBeforeAsync = 5000;
      params.toolSummary = "Security audit command";
    } else if (slug === "gemini-cli" || slug === "ai-studio") {
      params.command = String(arg);
    } else if (slug === "claude-code" || slug === "minimax-code" || slug === "opencode") {
      params.command = String(arg);
    } else if (slug === "freebuff") {
      params.command = String(arg);
    }
  } else if (tool === "edit_file") {
    params.file_path = String(arg);
  } else if (tool === "read_file" || tool === "write_file" || tool === "list_dir") {
    params.path = String(arg);
  } else if (arg) {
    params.query = String(arg);
  }

  return {
    provider: slug,
    genericTool: tool,
    nativeTool,
    supported,
    params
  };
}

function parseIpv4(raw) {
  const parts = String(raw || "").trim().split(".");
  if (parts.length !== 4) return null;
  let out = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const n = Number(part);
    if (n < 0 || n > 255) return null;
    out = ((out << 8) | n) >>> 0;
  }
  return out;
}

function extractHost(rawTarget) {
  const trimmed = String(rawTarget || "").trim();
  if (!trimmed) return "";
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed)) {
    try {
      return new URL(trimmed).hostname.toLowerCase();
    } catch {
      return "";
    }
  }
  const withoutPath = trimmed.split(/[/?#]/)[0];
  if (withoutPath.startsWith("[")) {
    const closeIdx = withoutPath.indexOf("]");
    return closeIdx > 0 ? withoutPath.slice(1, closeIdx).toLowerCase() : "";
  }
  return withoutPath.replace(/:\d+$/, "").toLowerCase();
}

function matchesScopePattern(host, pattern) {
  const cleanPattern = String(pattern || "").trim().toLowerCase();
  if (!cleanPattern || !host) return false;

  if (cleanPattern.includes("/")) {
    const [baseRaw, prefixRaw] = cleanPattern.split("/");
    const baseIp = parseIpv4(baseRaw);
    const targetIp = parseIpv4(host);
    const prefix = Number(prefixRaw);
    if (baseIp === null || targetIp === null || !Number.isInteger(prefix) || prefix < 0 || prefix > 32) {
      return false;
    }
    const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
    return ((targetIp & mask) >>> 0) === ((baseIp & mask) >>> 0);
  }

  if (cleanPattern.startsWith("*.")) {
    const suffix = cleanPattern.slice(1); // includes leading dot
    return host.length > suffix.length && host.endsWith(suffix);
  }

  return host === cleanPattern;
}

export function verifyTargetScope(target, scopeAllowlist, authRef) {
  const rawTarget = String(target || "").trim();
  const rawScope = String(scopeAllowlist || "").trim();
  const rawAuthRef = String(authRef || "").trim();

  if (!rawTarget || !rawScope || !rawAuthRef) {
    return {
      state: "INVALID_INPUT",
      allowed: false,
      host: "",
      matchedRule: "",
      authRef: rawAuthRef,
      reason: "Target, authorized scope allowlist, and authorization reference are all required."
    };
  }

  const host = extractHost(rawTarget);
  if (!host) {
    return {
      state: "INVALID_INPUT",
      allowed: false,
      host: "",
      matchedRule: "",
      authRef: rawAuthRef,
      reason: "Could not extract a valid hostname or IP address from target."
    };
  }

  const rules = rawScope
    .split(/[\n,;]+/)
    .map((item) => item.trim())
    .filter(Boolean);

  for (const rule of rules) {
    if (matchesScopePattern(host, rule)) {
      return {
        state: "VERIFIED_IN_SCOPE",
        allowed: true,
        host,
        matchedRule: rule,
        authRef: rawAuthRef,
        reason: `Host ${host} matched authorized scope rule ${rule} (ref ${rawAuthRef}).`
      };
    }
  }

  return {
    state: "BLOCKED_OUT_OF_SCOPE",
    allowed: false,
    host,
    matchedRule: "",
    authRef: rawAuthRef,
    reason: `Host ${host} is outside the authorized scope allowlist.`
  };
}

const KALI_PANE_STORAGE_KEY = "csg.kali.pane.state";
const DEFAULT_KALI_PANE_WIDTH_PX = 420;
const MIN_KALI_PANE_WIDTH_PX = 280;
const MAX_KALI_PANE_WIDTH_PX = 960;

export function createKaliPaneController(options = {}) {
  const storage = options.storage || (typeof localStorage !== "undefined" ? localStorage : null);
  const state = {
    open: false,
    width: DEFAULT_KALI_PANE_WIDTH_PX,
    scrollTop: 0,
    activeTab: "scope"
  };

  if (storage && typeof storage.getItem === "function") {
    try {
      const raw = storage.getItem(KALI_PANE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          if (typeof parsed.width === "number" && Number.isFinite(parsed.width)) {
            state.width = Math.max(MIN_KALI_PANE_WIDTH_PX, Math.min(MAX_KALI_PANE_WIDTH_PX, Math.round(parsed.width)));
          }
          if (typeof parsed.scrollTop === "number" && Number.isFinite(parsed.scrollTop) && parsed.scrollTop >= 0) {
            state.scrollTop = Math.round(parsed.scrollTop);
          }
          if (typeof parsed.activeTab === "string" && parsed.activeTab.trim()) {
            state.activeTab = parsed.activeTab.trim();
          }
        }
      }
    } catch {
      /* ignore malformed storage */
    }
  }

  function persist() {
    if (storage && typeof storage.setItem === "function") {
      try {
        storage.setItem(
          KALI_PANE_STORAGE_KEY,
          JSON.stringify({
            width: state.width,
            scrollTop: state.scrollTop,
            activeTab: state.activeTab
          })
        );
      } catch {
        /* ignore storage quota errors */
      }
    }
  }

  function open(el) {
    state.open = true;
    if (el) {
      el.hidden = false;
      if (el.style) {
        el.style.width = `${state.width}px`;
      }
      if (typeof el.scrollTop === "number") {
        el.scrollTop = state.scrollTop;
      }
    }
    return { ...state };
  }

  function close(el) {
    state.open = false;
    if (el) {
      el.hidden = true;
    }
    persist();
    return { ...state };
  }

  function resize(widthPx, el) {
    const n = Number(widthPx);
    if (!Number.isFinite(n)) return state.width;
    const clamped = Math.max(MIN_KALI_PANE_WIDTH_PX, Math.min(MAX_KALI_PANE_WIDTH_PX, Math.round(n)));
    state.width = clamped;
    if (el && el.style) {
      el.style.width = `${clamped}px`;
    }
    persist();
    return clamped;
  }

  function setScrollTop(scrollTopPx, el) {
    const n = Number(scrollTopPx);
    if (!Number.isFinite(n)) return state.scrollTop;
    const clamped = Math.max(0, Math.round(n));
    state.scrollTop = clamped;
    if (el && typeof el.scrollTop === "number") {
      el.scrollTop = clamped;
    }
    persist();
    return clamped;
  }

  function selectTab(tabId) {
    const clean = String(tabId || "").trim();
    if (!clean) return state.activeTab;
    state.activeTab = clean;
    persist();
    return state.activeTab;
  }

  function getState() {
    return { ...state };
  }

  return { open, close, resize, setScrollTop, selectTab, getState };
}

function initKaliSurface() {
  if (typeof document === "undefined") return null;
  const root = document.getElementById("kali-security-surface");
  if (!root) return null;

  const providerSel = document.getElementById("kali-provider-select");
  const toolSel = document.getElementById("kali-tool-select");
  const cmdInput = document.getElementById("kali-command-input");
  const nativePill = document.getElementById("kali-native-tool-pill");
  const nativePre = document.getElementById("kali-native-preview");
  const targetInput = document.getElementById("kali-target-input");
  const scopeInput = document.getElementById("kali-scope-input");
  const authRefInput = document.getElementById("kali-auth-ref-input");
  const verifyBtn = document.getElementById("kali-verify-scope-btn");
  const resetBtn = document.getElementById("kali-reset-scope-btn");
  const gateBadge = document.getElementById("kali-gate-state-badge");
  const gateDetail = document.getElementById("kali-gate-detail");
  const runBtn = document.getElementById("kali-run-audit-btn");
  const outputPre = document.getElementById("kali-output-pre");
  const exitBadge = document.getElementById("kali-exit-badge");

  if (providerSel && providerSel.options.length === 0) {
    for (const p of PROVIDERS) {
      const opt = document.createElement("option");
      opt.value = p.slug;
      opt.textContent = `${p.displayName} (${p.slug})`;
      providerSel.appendChild(opt);
    }
  }
  if (toolSel && toolSel.options.length === 0) {
    for (const t of GENERIC_TOOLS) {
      const opt = document.createElement("option");
      opt.value = t;
      opt.textContent = t;
      toolSel.appendChild(opt);
    }
    toolSel.value = "run_command";
  }

  let verified = false;

  function renderPreview() {
    const prov = providerSel?.value || "antigravity";
    const tool = toolSel?.value || "run_command";
    const arg = cmdInput?.value || "";
    const translated = translateAuditToolCall(prov, tool, arg);
    if (nativePill) {
      nativePill.textContent = translated.supported ? `native: ${translated.nativeTool}` : "native: (unsupported)";
    }
    if (nativePre) {
      nativePre.textContent = JSON.stringify(translated, null, 2);
    }
  }

  function applyGate(result) {
    verified = Boolean(result.allowed);
    if (gateBadge) gateBadge.textContent = result.state;
    if (gateDetail) gateDetail.textContent = result.reason;
    if (runBtn) {
      runBtn.disabled = !verified;
      runBtn.textContent = verified ? "Run Routed Audit (Scope Verified)" : "Run Routed Audit (Scope Locked)";
    }
  }

  providerSel?.addEventListener("change", renderPreview);
  toolSel?.addEventListener("change", renderPreview);
  cmdInput?.addEventListener("input", renderPreview);

  verifyBtn?.addEventListener("click", () => {
    const res = verifyTargetScope(targetInput?.value, scopeInput?.value, authRefInput?.value);
    applyGate(res);
    if (outputPre) outputPre.textContent = `Gate state: ${res.state}.\n${res.reason}`;
  });

  resetBtn?.addEventListener("click", () => {
    applyGate({
      state: "UNVERIFIED",
      allowed: false,
      reason: "Fail-closed gate: scan execution stays locked until target matches the authorized scope."
    });
    if (exitBadge) exitBadge.textContent = "idle";
  });

  renderPreview();
  return { root };
}

initKaliSurface();
