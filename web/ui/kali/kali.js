/*
 * CantSeeGravity Kali / Security Tooling Surface [DESIGN]
 * Zero external dependencies, zero idle timers.
 *
 * Grounded in:
 *   - src/providers/csg_provider_table.c (7 real providers)
 *   - src/adapter/csg_tool_adapter.c (real native tool names & parameter maps)
 *   - src/providers/csg_harness.c (real harness defaults)
 *   - src/uikit/kali/csg_uikit_kali.c (fail-closed scope verification logic)
 */

export const PROVIDERS = [
  { id: 'antigravity', display: 'Google Antigravity', wire: 'CSG_WIRE_GOOGLE_CLOUD_CODE', baseUrl: 'https://daily-cloudcode-pa.googleapis.com' },
  { id: 'gemini-cli', display: 'Gemini CLI', wire: 'CSG_WIRE_GOOGLE_CLOUD_CODE', baseUrl: 'https://cloudcode-pa.googleapis.com' },
  { id: 'ai-studio', display: 'Google AI Studio', wire: 'CSG_WIRE_GOOGLE_GENAI', baseUrl: 'https://generativelanguage.googleapis.com' },
  { id: 'claude-code', display: 'Claude Code', wire: 'CSG_WIRE_ANTHROPIC_MESSAGES', baseUrl: 'https://api.anthropic.com' },
  { id: 'minimax-code', display: 'MiniMax Agent', wire: 'CSG_WIRE_ANTHROPIC_MESSAGES', baseUrl: 'https://agent.minimax.io' },
  { id: 'opencode', display: 'OpenCode', wire: 'CSG_WIRE_OPENAI_CHAT', baseUrl: 'https://opencode.ai' },
  { id: 'freebuff', display: 'Freebuff', wire: 'CSG_WIRE_OPENAI_CHAT', baseUrl: 'https://api.codebuff.com' }
];

export const TOOL_BINDINGS = {
  antigravity: {
    run_command: { native: 'run_command', params: (cmd) => ({ CommandLine: cmd, WaitMsBeforeAsync: 5000, toolSummary: 'Authorized security audit command' }) },
    read_file: { native: 'read_file', params: (cmd) => ({ Path: cmd, StartLine: 1, EndLine: 200 }) },
    edit_file: { native: 'edit_file', params: (cmd) => ({ Path: cmd, Target: 'PermitRootLogin yes', Replacement: 'PermitRootLogin no' }) },
    grep_search: { native: 'grep_search', params: (cmd) => ({ pattern: cmd }) },
    glob_files: { native: 'find_by_name', params: (cmd) => ({ pattern: cmd }) },
    web_fetch: { native: 'read_url_content', params: (cmd) => ({ url: cmd }) }
  },
  'gemini-cli': {
    run_command: { native: 'run_shell_command', params: (cmd) => ({ command: cmd, description: 'Authorized security audit command', dir_path: '.' }) },
    read_file: { native: 'read_file', params: (cmd) => ({ file_path: cmd, start_line: 1, end_line: 200 }) },
    edit_file: { native: 'replace', params: (cmd) => ({ file_path: cmd, old_string: 'PermitRootLogin yes', new_string: 'PermitRootLogin no', expected_replacements: 1 }) },
    grep_search: { native: 'grep_search', params: (cmd) => ({ pattern: cmd, dir_path: '.' }) },
    glob_files: { native: 'glob', params: (cmd) => ({ pattern: cmd, dir_path: '.' }) },
    web_fetch: { native: 'web_fetch', params: (cmd) => ({ prompt: cmd }) }
  },
  'ai-studio': {
    run_command: { native: 'run_command', params: (cmd) => ({ CommandLine: cmd, WaitMsBeforeAsync: 5000, toolSummary: 'Authorized security audit command' }) },
    read_file: { native: 'read_file', params: (cmd) => ({ Path: cmd, StartLine: 1, EndLine: 200 }) },
    edit_file: { native: 'edit_file', params: (cmd) => ({ Path: cmd, Target: 'PermitRootLogin yes', Replacement: 'PermitRootLogin no' }) },
    grep_search: { native: 'grep_search', params: (cmd) => ({ pattern: cmd }) },
    glob_files: { native: 'find_by_name', params: (cmd) => ({ pattern: cmd }) },
    web_fetch: { native: 'read_url_content', params: (cmd) => ({ url: cmd }) }
  },
  'claude-code': {
    run_command: { native: 'Bash', params: (cmd) => ({ command: cmd, timeout: 30000, description: 'Authorized security audit command' }) },
    read_file: { native: 'Read', params: (cmd) => ({ file_path: cmd, offset: 1, limit: 200 }) },
    edit_file: { native: 'Edit', params: (cmd) => ({ file_path: cmd, old_string: 'PermitRootLogin yes', new_string: 'PermitRootLogin no', replace_all: false }) },
    grep_search: { native: 'Grep', params: (cmd) => ({ pattern: cmd }) },
    glob_files: { native: 'Glob', params: (cmd) => ({ pattern: cmd }) },
    web_fetch: { native: 'WebFetch', params: (cmd) => ({ url: cmd, prompt: 'Inspect response headers' }) }
  },
  'minimax-code': {
    run_command: { native: 'run_command', params: (cmd) => ({ CommandLine: cmd, WaitMsBeforeAsync: 5000, toolSummary: 'Authorized security audit command' }) },
    read_file: { native: 'read_file', params: (cmd) => ({ Path: cmd, StartLine: 1, EndLine: 200 }) },
    edit_file: { native: 'edit_file', params: (cmd) => ({ Path: cmd, Target: 'PermitRootLogin yes', Replacement: 'PermitRootLogin no' }) },
    grep_search: { native: 'grep_search', params: (cmd) => ({ pattern: cmd }) },
    glob_files: { native: 'find_by_name', params: (cmd) => ({ pattern: cmd }) },
    web_fetch: { native: 'read_url_content', params: (cmd) => ({ url: cmd }) }
  },
  opencode: {
    run_command: { native: 'bash', params: (cmd) => ({ command: cmd, timeout: 30000, description: 'Authorized security audit command' }) },
    read_file: { native: 'read', params: (cmd) => ({ filePath: cmd, offset: 1, limit: 200 }) },
    edit_file: { native: 'edit', params: (cmd) => ({ filePath: cmd, oldString: 'PermitRootLogin yes', newString: 'PermitRootLogin no' }) },
    grep_search: { native: 'grep', params: (cmd) => ({ pattern: cmd }) },
    glob_files: { native: 'glob', params: (cmd) => ({ pattern: cmd }) },
    web_fetch: { native: 'webfetch', params: (cmd) => ({ url: cmd, prompt: 'Inspect response headers' }) }
  },
  freebuff: {
    run_command: { native: 'run_terminal_command', params: (cmd) => ({ command: cmd, timeout_seconds: 30 }) },
    read_file: { native: 'read_files', params: (cmd) => ({ paths: [cmd] }) },
    edit_file: { native: 'str_replace', params: (cmd) => ({ path: cmd, old: 'PermitRootLogin yes', new: 'PermitRootLogin no' }) },
    grep_search: { native: 'code_search', params: (cmd) => ({ pattern: cmd }) },
    glob_files: { native: 'glob', params: (cmd) => ({ pattern: cmd }) },
    web_fetch: { native: 'read_url', params: (cmd) => ({ url: cmd }) }
  }
};

function parseIpv4(str) {
  const parts = str.split('.');
  if (parts.length !== 4) return null;
  let out = 0;
  for (const p of parts) {
    if (!/^\d+$/.test(p)) return null;
    const n = Number(p);
    if (n < 0 || n > 255) return null;
    out = ((out << 8) | n) >>> 0;
  }
  return out;
}

function matchCidr(target, rule) {
  const idx = rule.indexOf('/');
  if (idx <= 0 || idx === rule.length - 1) return false;
  const targetIp = parseIpv4(target);
  const netIp = parseIpv4(rule.slice(0, idx));
  if (targetIp === null || netIp === null) return false;
  const prefixStr = rule.slice(idx + 1);
  if (!/^\d+$/.test(prefixStr)) return false;
  const prefix = Number(prefixStr);
  if (prefix < 0 || prefix > 32) return false;
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  return (targetIp & mask) === (netIp & mask);
}

function normalizeTargetHost(raw) {
  let t = String(raw || '').trim();
  if (/^https?:\/\//i.test(t)) {
    t = t.replace(/^https?:\/\//i, '');
  }
  const stop = t.search(/[/:]/);
  if (stop !== -1) {
    t = t.slice(0, stop);
  }
  return t.toLowerCase();
}

export function verifyTargetScope(targetRaw, scopeRaw, authRefRaw) {
  const target = normalizeTargetHost(targetRaw);
  const scope = String(scopeRaw || '').trim();
  const authRef = String(authRefRaw || '').trim();
  if (!target || !scope || !authRef) {
    return { state: 'INVALID_INPUT', matchedRule: null, target };
  }

  const rules = scope.split(/[\s,;]+/).map((r) => r.trim().toLowerCase()).filter(Boolean);
  for (const rule of rules) {
    if (target === rule) {
      return { state: 'VERIFIED_IN_SCOPE', matchedRule: rule, target };
    }
    if (rule.startsWith('*.') && rule.length > 2) {
      const suffix = rule.slice(1);
      if (target.length > suffix.length && target.endsWith(suffix)) {
        return { state: 'VERIFIED_IN_SCOPE', matchedRule: rule, target };
      }
    }
    if (rule.includes('/') && matchCidr(target, rule)) {
      return { state: 'VERIFIED_IN_SCOPE', matchedRule: rule, target };
    }
  }
  return { state: 'BLOCKED_OUT_OF_SCOPE', matchedRule: null, target };
}

export function translateAuditToolCall(providerId, genericTool, commandArg) {
  const table = TOOL_BINDINGS[providerId] || TOOL_BINDINGS.antigravity;
  const entry = table[genericTool] || table.run_command;
  const provider = PROVIDERS.find((p) => p.id === providerId) || PROVIDERS[0];
  return {
    provider: provider.id,
    providerDisplay: provider.display,
    wire: provider.wire,
    genericTool,
    nativeTool: entry.native,
    params: entry.params(commandArg)
  };
}

function initDom() {
  if (typeof document === 'undefined') return;

  const targetInput = document.getElementById('kali-target-input');
  if (!targetInput) return;
  const scopeInput = document.getElementById('kali-scope-input');
  const authRefInput = document.getElementById('kali-auth-ref-input');
  const stateBadge = document.getElementById('kali-gate-state-badge');
  const gateDetail = document.getElementById('kali-gate-detail');
  const verifyBtn = document.getElementById('kali-verify-scope-btn');
  const resetBtn = document.getElementById('kali-reset-scope-btn');
  const providerSelect = document.getElementById('kali-provider-select');
  const toolSelect = document.getElementById('kali-tool-select');
  const commandInput = document.getElementById('kali-command-input');
  const nativeToolPill = document.getElementById('kali-native-tool-pill');
  const nativePreview = document.getElementById('kali-native-preview');
  const runBtn = document.getElementById('kali-run-audit-btn');
  const outputPre = document.getElementById('kali-output-pre');
  const exitBadge = document.getElementById('kali-exit-badge');
  const copyBtn = document.getElementById('kali-copy-output-btn');
  const clearBtn = document.getElementById('kali-clear-output-btn');
  const sandboxPolicy = document.getElementById('kali-sandbox-policy');

  let gateState = 'UNVERIFIED';

  for (const p of PROVIDERS) {
    const opt = document.createElement('option');
    opt.value = p.id;
    opt.textContent = `${p.id} (${p.display})`;
    providerSelect.appendChild(opt);
  }

  const genericTools = ['run_command', 'read_file', 'edit_file', 'grep_search', 'glob_files', 'web_fetch'];
  for (const t of genericTools) {
    const opt = document.createElement('option');
    opt.value = t;
    opt.textContent = t;
    toolSelect.appendChild(opt);
  }

  function setGateState(nextState, message) {
    gateState = nextState;
    stateBadge.textContent = nextState;
    stateBadge.classList.remove('kali-gate-unverified', 'kali-gate-verified', 'kali-gate-blocked');
    if (nextState === 'VERIFIED_IN_SCOPE') {
      stateBadge.classList.add('kali-gate-verified');
      runBtn.disabled = false;
      runBtn.textContent = 'Run Routed Audit (Scope Verified)';
    } else if (nextState === 'BLOCKED_OUT_OF_SCOPE' || nextState === 'INVALID_INPUT') {
      stateBadge.classList.add('kali-gate-blocked');
      runBtn.disabled = true;
      runBtn.textContent = 'Run Routed Audit (Blocked Out of Scope)';
    } else {
      stateBadge.classList.add('kali-gate-unverified');
      runBtn.disabled = true;
      runBtn.textContent = 'Run Routed Audit (Scope Locked)';
    }
    gateDetail.textContent = message;
  }

  function updatePreview() {
    const routed = translateAuditToolCall(providerSelect.value, toolSelect.value, commandInput.value);
    nativeToolPill.textContent = `native: ${routed.nativeTool}`;
    nativePreview.textContent = JSON.stringify(routed, null, 2);
  }

  function invalidateScope() {
    if (gateState !== 'UNVERIFIED') {
      setGateState('UNVERIFIED', 'Scope inputs changed. Re-verify target against authorized scope before running.');
    }
  }

  targetInput.addEventListener('input', invalidateScope);
  scopeInput.addEventListener('input', invalidateScope);
  authRefInput.addEventListener('input', invalidateScope);

  verifyBtn.addEventListener('click', () => {
    const res = verifyTargetScope(targetInput.value, scopeInput.value, authRefInput.value);
    if (res.state === 'VERIFIED_IN_SCOPE') {
      setGateState(
        'VERIFIED_IN_SCOPE',
        `Verified target "${res.target}" matches allowlist rule "${res.matchedRule}" under ref "${authRefInput.value.trim()}".`
      );
    } else if (res.state === 'BLOCKED_OUT_OF_SCOPE') {
      setGateState(
        'BLOCKED_OUT_OF_SCOPE',
        `Blocked: target "${res.target}" is outside authorized scope "${scopeInput.value.trim()}".`
      );
    } else {
      setGateState(
        'INVALID_INPUT',
        'Invalid input: target, authorized scope, and authorization reference are all required.'
      );
    }
  });

  resetBtn.addEventListener('click', () => {
    setGateState(
      'UNVERIFIED',
      'Fail-closed gate reset. Verify target against authorized scope before dispatching any scan.'
    );
  });

  providerSelect.addEventListener('change', updatePreview);
  toolSelect.addEventListener('change', updatePreview);
  commandInput.addEventListener('input', updatePreview);

  runBtn.addEventListener('click', () => {
    if (gateState !== 'VERIFIED_IN_SCOPE') return;
    const routed = translateAuditToolCall(providerSelect.value, toolSelect.value, commandInput.value);
    const ro = document.getElementById('kali-opt-ro').checked;
    const egress = document.getElementById('kali-opt-egress').checked;
    const lines = [
      `[DESIGN-PREVIEW] CSG1 dispatch -> ${routed.provider} :: ${routed.nativeTool}`,
      `scope_gate=VERIFIED_IN_SCOPE target=${targetInput.value.trim()} ref=${authRefInput.value.trim()}`,
      `sandbox: ro_workspace=${ro} egress_allowlist_only=${egress} harness=Linux/x64`,
      `payload: ${JSON.stringify(routed.params)}`,
      'status: dry-run dispatch recorded (no live external packet emitted from static surface).'
    ];
    outputPre.textContent = lines.join('\n');
    exitBadge.textContent = 'exit 0';
  });

  copyBtn.addEventListener('click', () => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(outputPre.textContent).catch(() => {});
    }
  });

  clearBtn.addEventListener('click', () => {
    outputPre.textContent = '';
    exitBadge.textContent = 'cleared';
  });

  sandboxPolicy.addEventListener('click', () => {
    updatePreview();
  });

  updatePreview();
}

/*
 * Side-pane lifecycle controller (open, close, resize, persisted width and
 * scroll position) for integration into the main shell aux side pane.
 * Reference aux pane geometry from parity/dom/geometry.json[884]: 628.8x983.
 */
const KALI_PANE_STORAGE_KEY = 'csg.kali.pane.v1';

export function createKaliPaneController(options = {}) {
  const storage = options.storage || (typeof localStorage !== 'undefined' ? localStorage : null);
  const minW = options.minWidth || 320;
  const maxW = options.maxWidth || 960;
  const defaultW = options.defaultWidth || 628.8;

  const state = {
    open: false,
    width: defaultW,
    scrollTop: 0,
    activeTab: 'scope-gate',
    tabs: ['scope-gate', 'routing', 'sandbox', 'output', 'diff']
  };

  if (storage && typeof storage.getItem === 'function') {
    try {
      const saved = JSON.parse(storage.getItem(KALI_PANE_STORAGE_KEY) || 'null');
      if (saved && typeof saved === 'object') {
        if (typeof saved.width === 'number' && saved.width >= minW && saved.width <= maxW) {
          state.width = saved.width;
        }
        if (typeof saved.scrollTop === 'number' && saved.scrollTop >= 0) {
          state.scrollTop = saved.scrollTop;
        }
        if (typeof saved.activeTab === 'string' && state.tabs.includes(saved.activeTab)) {
          state.activeTab = saved.activeTab;
        }
      }
    } catch (_) {
      /* ignore malformed storage */
    }
  }

  function persist() {
    if (storage && typeof storage.setItem === 'function') {
      try {
        storage.setItem(KALI_PANE_STORAGE_KEY, JSON.stringify({
          width: state.width,
          scrollTop: state.scrollTop,
          activeTab: state.activeTab
        }));
      } catch (_) {
        /* ignore storage quota errors */
      }
    }
  }

  function open(containerEl) {
    state.open = true;
    if (containerEl) {
      containerEl.hidden = false;
      containerEl.style.width = `${state.width}px`;
      containerEl.scrollTop = state.scrollTop;
    }
    return { ...state };
  }

  function close(containerEl) {
    if (containerEl) {
      state.scrollTop = containerEl.scrollTop || state.scrollTop;
      containerEl.hidden = true;
    }
    state.open = false;
    persist();
    return { ...state };
  }

  function resize(nextWidth, containerEl) {
    const clamped = Math.max(minW, Math.min(maxW, Number(nextWidth) || defaultW));
    state.width = clamped;
    if (containerEl) {
      containerEl.style.width = `${clamped}px`;
    }
    persist();
    return clamped;
  }

  function setScrollTop(y, containerEl) {
    const clamped = Math.max(0, Number(y) || 0);
    state.scrollTop = clamped;
    if (containerEl) {
      containerEl.scrollTop = clamped;
    }
    persist();
    return clamped;
  }

  function selectTab(tabId) {
    if (state.tabs.includes(tabId)) {
      state.activeTab = tabId;
      persist();
    }
    return state.activeTab;
  }

  function getState() {
    return { ...state };
  }

  return { open, close, resize, setScrollTop, selectTab, getState };
}

if (typeof window !== 'undefined') {
  window.CSGKaliSurface = {
    PROVIDERS,
    TOOL_BINDINGS,
    verifyTargetScope,
    translateAuditToolCall,
    createKaliPaneController
  };
}

initDom();
