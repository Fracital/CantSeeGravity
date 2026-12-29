# Cross-Platform 1-Click MCP Connector Linking Design

Status: Design specification for `@mcp-hub-engine` and `@mcp-hub-ui`
Target connectors: IDA Pro, Roblox Studio, holyWisp
Target platforms: Windows, Linux, macOS
Local daemon: `darkmatter-daemon` on `127.0.0.1:29415`
Brand: Darkmatter

## Scope and Grounding

This document specifies the 1-click cross-platform instant linking UX, per-OS install paths, copyable commands, downloadable snippets, `darkmatter://mcp/connect` deep link validation, local `darkmatter-daemon` discovery/call handshake, and live connection state machine for IDA Pro, Roblox Studio, and holyWisp.

Existing repo contracts referenced here:

- `web/ui/mcp/holywisp_mcp_client.js`: same-origin JSON-RPC 2.0 client using `HOLYWISP_MCP_ENDPOINT = "/api/mcp/holywisp/"`, `credentials: "same-origin"`, tool regex `/^[a-zA-Z0-9_.-]{1,64}$/`, and zero tokens in URLs, DOM, `localStorage`, or logs.
- `web/ui/mcp/mcp_data.js`: connector catalogue entry `holywisp-mcp` with `hw_env_list`, `hw_env_create`, `hw_env_destroy`, `hw_env_start_dev`, `hw_env_url`, `hw_env_exec`, `hw_deploy`, `hw_edge_reload`, `hw_ci_latest`, `hw_dns_list`, `hw_tls_check`, `hw_site_status`.
- `web/ui/mcp/mcp_append.css`: surface custom properties (`--background`, `--foreground`, `--primary`, `--secondary`, `--secondary-foreground`, `--muted`, `--muted-foreground`, `--border`, `--card`, `--card-border`, `--sidebar-secondary`, `--cta`, `--success`, `--warning`, `--error`, `--font-sans`).
- `src/daemon/darkmatter_daemon.h` and `src/daemon/darkmatter_daemon.c`: loopback HTTP daemon (`DM_DEFAULT_LISTEN_HOST = "127.0.0.1"`, `DM_DEFAULT_LISTEN_PORT = 29415u`), `dm1.*` HMAC-signed device tokens, strict `Host` and `Origin` allowlists, duplicate-header rejection, `?token=` rejection, and rate limiting.
- `src/orchestrator/csg_orch_mcp.h`: native POSIX stdio JSON-RPC 2.0 MCP client pattern using `fork()` + `execv()` with pipes and zero shell invocation.
- `src/uikit/qr/csg_uikit_qr.c` and `web/ui/dialogs/qr_sync_modal.js`: existing `darkmatter://sync` strict URI validator pattern reused for `darkmatter://mcp/connect`.

Note on local binary shapes inspected during design (no env values or secrets read):

- `/home/user/.local/bin/holywisp-mcp` is a POSIX `sh` wrapper that defaults `HOLYWISP_HOME` to `$HOME/.holywisp` and `HOLYWISP_BIN_DIR` to `$HOME/.local/bin`, then execs `$HOME/.holywisp/bin/holywisp-bin mcp "$@"`.
- `src/orchestrator/csg_orch_mcp.h` also references `/home/dev/.local/bin/holywisp-mcp` on the devbox host.
- `ida-pro-mcp`, `idalib-mcp`, and `roblox-studio-mcp-vinegar` are not installed on this workstation; their connector contracts below define the exact expected CLI invocation, paths, and missing-binary recovery states.

Everything marked "Proposed" in Sections 4 and 5 is a new contract for `@mcp-hub-engine` and `@mcp-hub-ui`; existing daemon routes remain unchanged unless noted.

---

## 1. OS Auto-Detection Heuristic and Manual Pill Switcher

### 1.1 Detection Order

The UI chooses an initial platform ID from the closed enum `"windows" | "linux" | "macos"`. Detection runs once synchronously on mount (no async layout jump) and respects any explicit user override saved in `localStorage` under `dm.mcp.osOverride` (non-secret UI preference only).

```js
const VALID_OS = new Set(["windows", "linux", "macos"]);
const OS_OVERRIDE_KEY = "dm.mcp.osOverride";

/**
 * Pure heuristic: returns "windows" | "linux" | "macos".
 * Fallback is "linux" when no signal matches (matches server/daemon default).
 */
export function detectClientOs(nav = globalThis.navigator, storage = globalThis.localStorage) {
  try {
    const saved = storage ? storage.getItem(OS_OVERRIDE_KEY) : "";
    if (VALID_OS.has(saved)) {
      return { os: saved, source: "manual" };
    }
  } catch {
    // Storage may be blocked in hardened or sandboxed contexts.
  }

  const candidates = [
    nav && nav.userAgentData && typeof nav.userAgentData.platform === "string"
      ? { value: nav.userAgentData.platform, source: "ua-data" }
      : null,
    nav && typeof nav.platform === "string"
      ? { value: nav.platform, source: "platform" }
      : null,
    nav && typeof nav.userAgent === "string"
      ? { value: nav.userAgent, source: "ua" }
      : null,
  ].filter(Boolean);

  for (const item of candidates) {
    const s = item.value.toLowerCase();
    if (s.includes("win")) return { os: "windows", source: item.source };
    if (s.includes("mac") || s.includes("darwin")) return { os: "macos", source: item.source };
    if (s.includes("linux") || s.includes("x11") || s.includes("cros") || s.includes("freebsd")) {
      return { os: "linux", source: item.source };
    }
  }

  return { os: "linux", source: "fallback" };
}
```

Edge cases:

- iPadOS / iOS UAs containing `"mac"` map to `"macos"` only for setup snippet browsing; mobile viewports show a muted hint: `"Local MCP connectors run on a desktop machine. Use the remote holyWisp endpoint or copy commands for your workstation."`
- Brave / privacy-hardened browsers often spoof `navigator.platform` or omit `userAgentData`. The manual switcher is always visible right above the setup instructions so one click fixes a wrong guess.
- When `darkmatter-daemon` connects and responds to `GET /api/mcp/local/discover`, its reported `platform` (`"windows" | "linux" | "macos"`) is used to show a non-intrusive badge (`"Detected daemon: Linux"`) if it differs from the selected tab. It does not silently override a manual selection.
- Calling `setClientOsOverride(os)` validates `VALID_OS.has(os)`, writes `dm.mcp.osOverride`, and updates all connector Setup views simultaneously via a single `CustomEvent("dm:mcp-os-change", { detail: { os } })`.
- No tokens, hostnames, usernames, or filesystem paths are ever stored in `dm.mcp.osOverride`.

### 1.2 Manual `Windows | Linux | macOS` Pill Switcher

Reuse the segmented pill visual grammar from `.csg-mcp-tabs` / `.csg-mcp-tab-btn` in `web/ui/mcp/mcp_append.css`:

- Container class: `.dm-mcp-os-switcher` (`role="radiogroup"`, `aria-label="Target operating system"`).
- Styling: `display: inline-flex; gap: 2px; padding: 3px; border-radius: 9999px; border: 1px solid var(--border); background: var(--card);`.
- Pill button class: `.dm-mcp-os-pill` (`type="button"`, `role="radio"`, `aria-checked="true|false"`, `data-os="windows|linux|macos"`).
- Labels: `Windows`, `Linux`, `macOS` (exact casing).
- Active pill: `background: var(--sidebar-secondary); color: var(--foreground); font-weight: 500;`.
- Inactive pill: `background: transparent; color: var(--muted-foreground);`.
- Auto-detected indicator: small `6px` dot (`background: var(--success)`) next to the detected OS label only when `source !== "manual"`, with `title="Auto-detected from browser"`.
- Keyboard navigation: `ArrowLeft` / `ArrowRight` move and select the previous/next pill with wrap-around; `Home` selects `Windows`; `End` selects `macOS`; roving `tabindex="0"` on the active pill and `-1` on inactive pills.
- Switching OS updates:
  1. Per-OS plugin and config paths
  2. One-line copyable setup command and shell label (`PowerShell`, `bash`, `zsh`)
  3. Downloadable snippet filename and contents (`.ps1`, `.sh`, `.command`, `mcp_config.json`)
  4. Generated `darkmatter://mcp/connect?...&os=<os>` link
  5. Connector transport default badge (for example, Roblox Studio shows `"Vinegar / Wine bridge"` on Linux vs `"Native Studio plugin"` on Windows/macOS).

---

## 2. Exact Per-OS Plugin Paths, Config Paths, and Prerequisites

No path below may be hardcoded with a specific username (`user`, `dev`, etc.). Shell commands and downloadable snippets always expand `$HOME`, `%APPDATA%`, `%LOCALAPPDATA%`, or `$env:USERPROFILE` at runtime.

### 2.1 IDA Pro (`connector = "ida-pro"`)

Two supported launch modes:

- GUI plugin mode: `ida-pro-mcp` connects to the plugin inside a running IDA Pro window.
- Headless stdio mode: `idalib-mcp --stdio --max-workers 4` runs Hex-Rays `idalib` headless workers without opening the GUI (recommended for background agent automation).

| OS      | IDA Plugin Directory                                             | Config File Path (`mcp_config.json`)                       | Expected CLI Binaries on `PATH`                               |
| ------- | ---------------------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------- |
| Windows | `%APPDATA%\Hex-Rays\IDA Pro\plugins`                             | `%APPDATA%\Darkmatter\mcp_config.json`                     | `ida-pro-mcp.exe`, `idalib-mcp.exe` (via `Scripts\` or pipx)  |
| Linux   | `~/.idapro/plugins`                                              | `~/.config/darkmatter/mcp_config.json`                     | `ida-pro-mcp`, `idalib-mcp` (`~/.local/bin`)                  |
| macOS   | `~/Library/Application Support/Hex-Rays/IDA Pro/plugins`         | `~/Library/Application Support/Darkmatter/mcp_config.json` | `ida-pro-mcp`, `idalib-mcp` (`~/.local/bin` or Python venv)   |

Prerequisites:

- IDA Pro 8.3+ or 9.x installed with a valid Hex-Rays license.
- For headless mode (`idalib-mcp --stdio --max-workers 4`), Hex-Rays `idalib` (IDA Pro 9.0+) must be activated for the user's Python 3.11+ interpreter (`idapro` package configured against the IDA install directory).
- Python 3.11+ with `pipx` or `uv` (`uv tool install` / `pipx install`) to avoid touching system Python. Do not use `npm` or `npx`.
- Local `darkmatter-daemon` running on `127.0.0.1:29415` for browser-initiated stdio connections.

Canonical stdio command shapes:

```text
# GUI plugin bridge mode
ida-pro-mcp

# Headless multi-worker mode (default worker cap: 4)
idalib-mcp --stdio --max-workers 4
```

Allowed `workers` range for UI selector and deep link: integer `1..16`, default `4`.

### 2.2 Roblox Studio (`connector = "roblox-studio"`)

Platform modes differ intentionally:

- Windows and macOS: native Roblox Studio MCP plugin placed directly in Studio's local `Plugins` directory, paired with the local Studio MCP stdio bridge.
- Linux: Roblox Studio runs through Vinegar (Wine). The native plugin cannot talk directly to a host POSIX process without the Linux Vinegar/Wine bridge binary `roblox-studio-mcp-vinegar`.

| OS      | Roblox Plugins Path                                                                                                          | Config File Path (`mcp_config.json`)                       | Bridge / Binary                                                               |
| ------- | ---------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Windows | `%LOCALAPPDATA%\Roblox\Plugins`                                                                                              | `%APPDATA%\Darkmatter\mcp_config.json`                     | Native Roblox Studio MCP plugin + local stdio bridge                          |
| Linux   | Vinegar prefix: `$XDG_DATA_HOME/vinegar/prefixes/studio/drive_c/users/$USER/AppData/Local/Roblox/Plugins` (Flatpak fallback: `~/.var/app/org.vinegarhq.Vinegar/data/vinegar/prefixes/studio/drive_c/users/$USER/AppData/Local/Roblox/Plugins`) | `~/.config/darkmatter/mcp_config.json`                     | `roblox-studio-mcp-vinegar` (`~/.local/bin/roblox-studio-mcp-vinegar`)        |
| macOS   | `~/Documents/Roblox/Plugins`                                                                                                 | `~/Library/Application Support/Darkmatter/mcp_config.json` | Native Roblox Studio MCP plugin + local stdio bridge                          |

Prerequisites:

- Windows: Roblox Studio installed, local plugins folder writable, HTTP Requests enabled in Studio Game Settings if the plugin uses loopback polling inside Studio.
- Linux: Vinegar installed (native package or Flatpak `org.vinegarhq.Vinegar`), Studio prefix initialized by launching Studio once through Vinegar, and `roblox-studio-mcp-vinegar` installed on `PATH` (typically `~/.local/bin/roblox-studio-mcp-vinegar`). Note in the UI that Wine's `users/$USER` folder may also be `users/steamuser` or match the host UID; the installer script probes existing `drive_c/users/*` directories rather than assuming a username.
- macOS: Roblox Studio installed from the official DMG, `~/Documents/Roblox/Plugins` exists (created automatically on first Studio launch or `mkdir -p`).
- Local `darkmatter-daemon` running on `127.0.0.1:29415` for browser-initiated stdio connections.

Canonical stdio command shapes:

```text
# Linux (Vinegar/Wine bridge)
roblox-studio-mcp-vinegar

# Windows / macOS (native Studio MCP plugin bridge, resolved by daemon allowlist)
roblox-studio-mcp
```

### 2.3 holyWisp (`connector = "holywisp"`)

holyWisp supports three access paths. The web UI MUST prefer the same-origin proxy path first because it works without running `darkmatter-daemon` or installing any CLI binary:

1. **Same-origin HTTP (default in browser)**: `/api/mcp/holywisp/` via `web/ui/mcp/holywisp_mcp_client.js` (`POST`, `credentials: "same-origin"`, JSON-RPC 2.0 `tools/call`). Zero CORS preflight, inherits the trusted `HttpOnly` device cookie automatically.
2. **Direct Streamable HTTP (external MCP clients / remote daemon)**: `https://holywisp-mcp.int.eli.gift/mcp` (requires authenticated ACL / device trust outside browser same-origin).
3. **Local stdio CLI**: `holywisp-mcp` (wrapper invoking `holywisp-bin mcp`).

| OS      | CLI Wrapper / Binary Paths                                                                      | Home Directory           | Remote / Same-Origin URLs                                                       |
| ------- | ----------------------------------------------------------------------------------------------- | ------------------------ | ------------------------------------------------------------------------------- |
| Windows | `%LOCALAPPDATA%\holyWisp\bin\holywisp-mcp.exe` (or `%USERPROFILE%\.local\bin\holywisp-mcp.exe`) | `%USERPROFILE%\.holywisp` | Same-origin: `/api/mcp/holywisp/`, Streamable HTTP: `https://holywisp-mcp.int.eli.gift/mcp` |
| Linux   | `~/.local/bin/holywisp-mcp` (execs `~/.holywisp/bin/holywisp-bin mcp`; devbox: `/home/dev/.local/bin/holywisp-mcp`) | `~/.holywisp`            | Same-origin: `/api/mcp/holywisp/`, Streamable HTTP: `https://holywisp-mcp.int.eli.gift/mcp` |
| macOS   | `~/.local/bin/holywisp-mcp` (execs `~/.holywisp/bin/holywisp-bin mcp`)                          | `~/.holywisp`            | Same-origin: `/api/mcp/holywisp/`, Streamable HTTP: `https://holywisp-mcp.int.eli.gift/mcp` |

Prerequisites:

- Browser same-origin mode: signed into Darkmatter with an active trusted `HttpOnly` device cookie. No local daemon required.
- Direct Streamable HTTP mode: client must reach `holywisp-mcp.int.eli.gift` over TLS (Let's Encrypt) within the allowed network ACL and hold valid credentials.
- Local stdio CLI mode: `holywisp-mcp` executable present in `~/.local/bin` (or on `PATH`) and `darkmatter-daemon` running on `127.0.0.1:29415`.

Security note: `web/ui/mcp/holywisp_mcp_client.js` strictly rejects any endpoint that does not start with `/api/mcp/holywisp/` or that contains `?` or `#`. Keep that invariant intact. Never put tokens or cookies in query strings or config JSON printed in the UI.

---

## 3. Copyable 1-Line Setup Commands and Downloadable Snippets

All copyable commands avoid `npm`, `npx`, and blind `curl ... | sh`. They only prepare directories, verify binary presence, and report clear status without modifying global shell profiles silently or embedding any secret token.

### 3.1 Copyable 1-Line Setup Commands

#### IDA Pro

- **Windows (PowerShell)**:
  ```powershell
  $p="$env:APPDATA\Hex-Rays\IDA Pro\plugins"; New-Item -ItemType Directory -Force -Path $p | Out-Null; if (Get-Command idalib-mcp -ErrorAction SilentlyContinue) { idalib-mcp --help | Out-Null; Write-Host "OK: idalib-mcp ready; plugins=$p" } else { Write-Host "MISSING: install ida-pro-mcp/idalib-mcp with uv or pipx; plugins=$p" }
  ```
- **Linux (bash)**:
  ```bash
  p="$HOME/.idapro/plugins"; mkdir -p "$p" && (command -v idalib-mcp >/dev/null 2>&1 && echo "OK: $(command -v idalib-mcp); plugins=$p" || echo "MISSING: install ida-pro-mcp/idalib-mcp into ~/.local/bin; plugins=$p")
  ```
- **macOS (zsh)**:
  ```zsh
  p="$HOME/Library/Application Support/Hex-Rays/IDA Pro/plugins"; mkdir -p "$p" && (command -v idalib-mcp >/dev/null 2>&1 && echo "OK: $(command -v idalib-mcp); plugins=$p" || echo "MISSING: install ida-pro-mcp/idalib-mcp into ~/.local/bin; plugins=$p")
  ```

#### Roblox Studio

- **Windows (PowerShell)**:
  ```powershell
  $p="$env:LOCALAPPDATA\Roblox\Plugins"; New-Item -ItemType Directory -Force -Path $p | Out-Null; Write-Host "OK: plugins=$p"
  ```
- **Linux (bash, Vinegar/Wine)**:
  ```bash
  command -v roblox-studio-mcp-vinegar >/dev/null 2>&1 && echo "OK: $(command -v roblox-studio-mcp-vinegar)" || echo "MISSING: install roblox-studio-mcp-vinegar in ~/.local/bin"; ls -d "${XDG_DATA_HOME:-$HOME/.local/share}/vinegar/prefixes/studio/drive_c/users"/*/AppData/Local/Roblox "$HOME/.var/app/org.vinegarhq.Vinegar/data/vinegar/prefixes/studio/drive_c/users"/*/AppData/Local/Roblox 2>/dev/null || echo "INFO: launch Roblox Studio via Vinegar once to initialize prefix"
  ```
- **macOS (zsh)**:
  ```zsh
  p="$HOME/Documents/Roblox/Plugins"; mkdir -p "$p" && echo "OK: plugins=$p"
  ```

#### holyWisp

- **Windows (PowerShell)**:
  ```powershell
  $b=Get-Command holywisp-mcp -ErrorAction SilentlyContinue; if ($b) { Write-Host "OK: $($b.Source)" } else { Write-Host "INFO: browser uses /api/mcp/holywisp/; install holywisp-mcp for local stdio" }; Invoke-RestMethod -Uri "http://127.0.0.1:29415/api/health" -TimeoutSec 2
  ```
- **Linux (bash)**:
  ```bash
  command -v holywisp-mcp >/dev/null 2>&1 && echo "OK: $(command -v holywisp-mcp)" || echo "INFO: browser uses /api/mcp/holywisp/; install holywisp-mcp for local stdio"; curl -fsS --max-time 2 http://127.0.0.1:29415/api/health || echo "INFO: darkmatter-daemon not running on :29415"
  ```
- **macOS (zsh)**:
  ```zsh
  command -v holywisp-mcp >/dev/null 2>&1 && echo "OK: $(command -v holywisp-mcp)" || echo "INFO: browser uses /api/mcp/holywisp/; install holywisp-mcp for local stdio"; curl -fsS --max-time 2 http://127.0.0.1:29415/api/health || echo "INFO: darkmatter-daemon not running on :29415"
  ```

UI behavior for copy buttons:

- Show shell badge (`PowerShell`, `bash`, `zsh`) inside the code block header.
- Copy button text changes `Copy command` -> `Copied` for `1800ms` (with `aria-live="polite"` announcement).
- If `navigator.clipboard.writeText` fails (non-HTTPS or denied permission), select the text inside the `<pre><code>` element and show `"Press Ctrl+C (or Cmd+C) to copy"`.

### 3.2 Downloadable Snippets and Config Files

Downloads are generated purely client-side via `Blob` + `URL.createObjectURL` + temporary `<a download>` (revoked immediately after click). Zero server round-trip and zero embedded secrets.

| File Name                          | OS      | MIME Type              | Line Endings | Purpose                                                                 |
| ---------------------------------- | ------- | ---------------------- | ------------ | ----------------------------------------------------------------------- |
| `mcp_config.json`                  | All     | `application/json`     | LF           | Portable MCP client configuration containing only the selected servers  |
| `setup-darkmatter-mcp.ps1`         | Windows | `text/plain`           | CRLF         | Creates plugin/config dirs, checks binaries, writes `mcp_config.json`   |
| `setup-darkmatter-mcp.sh`          | Linux   | `text/x-shellscript`   | LF           | Creates dirs (including Vinegar probe), checks binaries, writes config  |
| `setup-darkmatter-mcp.command`     | macOS   | `text/x-shellscript`   | LF           | Double-clickable zsh script after `chmod +x`; writes config and checks  |

#### Portable `mcp_config.json` Template (zero secrets)

```json
{
  "mcpServers": {
    "ida-pro": {
      "command": "idalib-mcp",
      "args": ["--stdio", "--max-workers", "4"],
      "transport": "stdio"
    },
    "roblox-studio": {
      "command": "roblox-studio-mcp-vinegar",
      "args": [],
      "transport": "stdio"
    },
    "holywisp": {
      "url": "https://holywisp-mcp.int.eli.gift/mcp",
      "transport": "streamable-http"
    }
  }
}
```

Per-OS generator adjustments:

- On Windows/macOS, `roblox-studio.command` switches to `"roblox-studio-mcp"` (native Studio bridge).
- If the user picks GUI mode for IDA Pro, `ida-pro.command` switches to `"ida-pro-mcp"` with `"args": []`.
- If the user picks local stdio for holyWisp, `holywisp` emits `{"command": "holywisp-mcp", "args": [], "transport": "stdio"}` instead of `"url"`.
- Never embed `Authorization`, `Cookie`, `HOLYWISP_TOKEN`, or `dm1.*` tokens in the downloaded JSON. Add a short note in the UI: `"Authentication uses your enrolled daemon session or OS credential store; no tokens are written to mcp_config.json."`

#### `setup-darkmatter-mcp.ps1` (Windows)

```powershell
#Requires -Version 5.1
Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$configDir = Join-Path $env:APPDATA "Darkmatter"
$configPath = Join-Path $configDir "mcp_config.json"
$idaPlugins = Join-Path $env:APPDATA "Hex-Rays\IDA Pro\plugins"
$robloxPlugins = Join-Path $env:LOCALAPPDATA "Roblox\Plugins"

New-Item -ItemType Directory -Force -Path $configDir, $idaPlugins, $robloxPlugins | Out-Null

function Test-Bin([string]$name) {
  $cmd = Get-Command $name -ErrorAction SilentlyContinue
  if ($cmd) { Write-Host "[OK] $name -> $($cmd.Source)" }
  else { Write-Host "[MISSING] $name (not found on PATH)" }
}

Test-Bin "idalib-mcp"
Test-Bin "ida-pro-mcp"
Test-Bin "roblox-studio-mcp"
Test-Bin "holywisp-mcp"

if (Test-Path $configPath) {
  Write-Host "[SKIP] Existing config preserved: $configPath"
} else {
  $cfg = @'
{
  "mcpServers": {
    "ida-pro": { "command": "idalib-mcp", "args": ["--stdio", "--max-workers", "4"], "transport": "stdio" },
    "roblox-studio": { "command": "roblox-studio-mcp", "args": [], "transport": "stdio" },
    "holywisp": { "url": "https://holywisp-mcp.int.eli.gift/mcp", "transport": "streamable-http" }
  }
}
'@
  Set-Content -Path $configPath -Value $cfg -Encoding UTF8
  Write-Host "[OK] Wrote $configPath"
}

try {
  $h = Invoke-RestMethod -Uri "http://127.0.0.1:29415/api/health" -TimeoutSec 2
  Write-Host "[OK] darkmatter-daemon reachable: $($h.service)"
} catch {
  Write-Host "[INFO] darkmatter-daemon not running on 127.0.0.1:29415"
}
```

#### `setup-darkmatter-mcp.sh` (Linux)

```sh
#!/usr/bin/env bash
set -euo pipefail

umask 077
CONFIG_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/darkmatter"
CONFIG_PATH="$CONFIG_DIR/mcp_config.json"
IDA_PLUGINS="$HOME/.idapro/plugins"

mkdir -p "$CONFIG_DIR" "$IDA_PLUGINS"

check_bin() {
  if command -v "$1" >/dev/null 2>&1; then
    printf '[OK] %s -> %s\n' "$1" "$(command -v "$1")"
  else
    printf '[MISSING] %s (install into ~/.local/bin)\n' "$1"
  fi
}

check_bin idalib-mcp
check_bin ida-pro-mcp
check_bin roblox-studio-mcp-vinegar
check_bin holywisp-mcp

found_vinegar=0
for base in \
  "${XDG_DATA_HOME:-$HOME/.local/share}/vinegar/prefixes/studio/drive_c/users" \
  "$HOME/.var/app/org.vinegarhq.Vinegar/data/vinegar/prefixes/studio/drive_c/users"; do
  if [ -d "$base" ]; then
    for udir in "$base"/*/AppData/Local/Roblox; do
      if [ -d "$udir" ]; then
        mkdir -p "$udir/Plugins"
        printf '[OK] Roblox Plugins -> %s/Plugins\n' "$udir"
        found_vinegar=1
      fi
    done
  fi
done
if [ "$found_vinegar" -eq 0 ]; then
  printf '[INFO] No Vinegar Roblox prefix found yet; launch Studio in Vinegar once.\n'
fi

if [ -e "$CONFIG_PATH" ]; then
  printf '[SKIP] Existing config preserved: %s\n' "$CONFIG_PATH"
else
  cat > "$CONFIG_PATH" <<'EOF'
{
  "mcpServers": {
    "ida-pro": { "command": "idalib-mcp", "args": ["--stdio", "--max-workers", "4"], "transport": "stdio" },
    "roblox-studio": { "command": "roblox-studio-mcp-vinegar", "args": [], "transport": "stdio" },
    "holywisp": { "url": "https://holywisp-mcp.int.eli.gift/mcp", "transport": "streamable-http" }
  }
}
EOF
  chmod 0600 "$CONFIG_PATH"
  printf '[OK] Wrote %s\n' "$CONFIG_PATH"
fi

if curl -fsS --max-time 2 http://127.0.0.1:29415/api/health >/dev/null 2>&1; then
  printf '[OK] darkmatter-daemon reachable on 127.0.0.1:29415\n'
else
  printf '[INFO] darkmatter-daemon not running on 127.0.0.1:29415\n'
fi
```

#### `setup-darkmatter-mcp.command` (macOS)

```zsh
#!/usr/bin/env zsh
set -euo pipefail

umask 077
CONFIG_DIR="$HOME/Library/Application Support/Darkmatter"
CONFIG_PATH="$CONFIG_DIR/mcp_config.json"
IDA_PLUGINS="$HOME/Library/Application Support/Hex-Rays/IDA Pro/plugins"
ROBLOX_PLUGINS="$HOME/Documents/Roblox/Plugins"

mkdir -p "$CONFIG_DIR" "$IDA_PLUGINS" "$ROBLOX_PLUGINS"

check_bin() {
  if command -v "$1" >/dev/null 2>&1; then
    printf '[OK] %s -> %s\n' "$1" "$(command -v "$1")"
  else
    printf '[MISSING] %s (install into ~/.local/bin or Python venv)\n' "$1"
  fi
}

check_bin idalib-mcp
check_bin ida-pro-mcp
check_bin roblox-studio-mcp
check_bin holywisp-mcp

if [[ -e "$CONFIG_PATH" ]]; then
  printf '[SKIP] Existing config preserved: %s\n' "$CONFIG_PATH"
else
  cat > "$CONFIG_PATH" <<'EOF'
{
  "mcpServers": {
    "ida-pro": { "command": "idalib-mcp", "args": ["--stdio", "--max-workers", "4"], "transport": "stdio" },
    "roblox-studio": { "command": "roblox-studio-mcp", "args": [], "transport": "stdio" },
    "holywisp": { "url": "https://holywisp-mcp.int.eli.gift/mcp", "transport": "streamable-http" }
  }
}
EOF
  chmod 0600 "$CONFIG_PATH"
  printf '[OK] Wrote %s\n' "$CONFIG_PATH"
fi

if curl -fsS --max-time 2 http://127.0.0.1:29415/api/health >/dev/null 2>&1; then
  printf '[OK] darkmatter-daemon reachable on 127.0.0.1:29415\n'
else
  printf '[INFO] darkmatter-daemon not running on 127.0.0.1:29415\n'
fi
```

Download helper caption on macOS: `"After downloading, run: chmod +x ~/Downloads/setup-darkmatter-mcp.command"`. Do not instruct users to disable Gatekeeper or SmartScreen globally.

---

## 4. Deep Link Schema: `darkmatter://mcp/connect?...` (Proposed)

Consistent with `darkmatter://sync` in `src/uikit/qr/csg_uikit_qr.c` and `web/ui/dialogs/qr_sync_modal.js`, deep links trigger an explicit confirmation sheet showing the decoded connector, transport, and target port. A deep link must NEVER silently install software, spawn a process, overwrite `mcp_config.json`, or pass a credential.

### 4.1 Grammar

```text
darkmatter://mcp/connect?v=1&connector=<id>&transport=<t>[&os=<os>][&mode=<m>][&workers=<n>][&endpoint=<ep>][&daemon_port=<p>]
```

Scheme and authority rules:

- Exact scheme (case-insensitive check, lowercase emitted): `darkmatter://`
- Exact authority/host: `mcp`
- Exact path: `/connect` (no trailing segments, no `..`, no `%2f`, no `%5c`, no `%00`)
- Fragment (`#...`): rejected
- Userinfo (`user:pass@`): rejected
- Port on authority (`darkmatter://mcp:123/...`): rejected
- Max total URI length: `512` bytes
- Control characters (`0x00..0x1f`, `0x7f`), whitespace, quotes, backslashes, backticks, `;`, `|`, `$`: rejected

### 4.2 Allowed Query Parameters

Every key not in this table causes hard rejection (`"unknown_param"`). Duplicate keys cause hard rejection (`"duplicate_param"`). Values are percent-decoded exactly once; if the decoded value still contains `%` followed by two hex digits representing `/`, `\`, `.`, `%`, or control bytes, reject (`"double_encoding"`).

| Key           | Required | Allowed Values / Regex                                                                                   | Default     | Notes                                                           |
| ------------- | -------- | -------------------------------------------------------------------------------------------------------- | ----------- | --------------------------------------------------------------- |
| `v`           | yes      | exact `"1"`                                                                                              | none        | Schema version                                                  |
| `connector`   | yes      | `"ida-pro" \| "roblox-studio" \| "holywisp"`                                                             | none        | Maps to fixed server-side allowlist entry                       |
| `transport`   | yes      | `"stdio" \| "streamable-http" \| "same-origin"`                                                          | none        | Checked against connector compatibility matrix below            |
| `os`          | no       | `"windows" \| "linux" \| "macos"`                                                                        | auto-detect | Selects UI setup view; never changes host OS behavior           |
| `mode`        | no       | `"headless" \| "gui" \| "vinegar" \| "native" \| "default"`                                              | `"default"` | Checked against connector compatibility matrix below            |
| `workers`     | no       | integer regex `^([1-9]\|1[0-6])$` (`1..16`)                                                              | `4`         | Allowed only when `connector=ida-pro` and `mode=headless`       |
| `endpoint`    | no       | exact `"/api/mcp/holywisp/"` (when `transport=same-origin`) or exact `"https://holywisp-mcp.int.eli.gift/mcp"` (when `transport=streamable-http`) | connector default | Strictly allowlisted; arbitrary URLs are rejected |
| `daemon_port` | no       | integer regex `^[0-9]{4,5}$` in range `1024..65535`                                                      | `29415`     | Local loopback only (`127.0.0.1:<port>`); never accepts a host  |

### 4.3 Connector Compatibility Matrix

| `connector`     | Allowed `transport` values               | Allowed `mode` values                     |
| --------------- | ---------------------------------------- | ----------------------------------------- |
| `ida-pro`       | `stdio`                                  | `default`, `headless`, `gui`              |
| `roblox-studio` | `stdio`                                  | `default`, `vinegar`, `native`            |
| `holywisp`      | `same-origin`, `streamable-http`, `stdio`| `default`                                 |

Any combination outside this table is rejected with `"incompatible_connector_options"`.

### 4.4 Forbidden Parameters (Always Reject)

Reject immediately if any of these keys appear (case-insensitive): `token`, `auth`, `authorization`, `bearer`, `cookie`, `secret`, `key`, `api_key`, `password`, `code`, `enroll_code`, `phrase`, `words`, `cmd`, `command`, `arg`, `args`, `shell`, `exec`, `bin`, `path`, `cwd`, `env`, `host`, `hub`, `url`, `redirect`, `callback`.

Rationale: `darkmatter://mcp/connect` selects a known, pre-registered connector template. It cannot inject arbitrary commands, paths, env vars, remote URLs, or credentials.

### 4.5 Valid Examples

```text
darkmatter://mcp/connect?v=1&connector=ida-pro&transport=stdio&mode=headless&workers=4&os=linux
darkmatter://mcp/connect?v=1&connector=roblox-studio&transport=stdio&mode=vinegar&os=linux
darkmatter://mcp/connect?v=1&connector=holywisp&transport=same-origin&endpoint=%2Fapi%2Fmcp%2Fholywisp%2F
darkmatter://mcp/connect?v=1&connector=holywisp&transport=streamable-http&endpoint=https%3A%2F%2Fholywisp-mcp.int.eli.gift%2Fmcp
```

### 4.6 Shared JS/C Validation Contract

Implement matching validators in both:

- Web UI: `parseMcpConnectUri(raw)` returning `{ ok: true, data: { v, connector, transport, os, mode, workers, endpoint, daemonPort } }` or `{ ok: false, code, error }`.
- Native daemon / desktop handler: `dm_parse_mcp_connect_uri(const char *uri, dm_mcp_connect_t *out)` enforcing the identical byte rules and allowlists with zero heap allocation.

Confirmation UI copy before initiating `connecting`:

- Title: `"Connect <Connector Name>?"`
- Summary rows (read-only): `Transport`, `Mode`, `Target` (`127.0.0.1:<daemon_port>` for stdio, or the allowlisted endpoint string).
- Buttons: `Cancel` (secondary) and `Connect` (primary).

---

## 5. Local `darkmatter-daemon` `:29415` Auto-Discovery Handshake

### 5.1 Security Model and Existing Daemon Invariants

All new MCP local routes run inside `darkmatter-daemon` (`src/daemon/darkmatter_daemon.{h,c}`) and inherit every existing hardening invariant:

- Default bind: `127.0.0.1:29415` (`DM_DEFAULT_LISTEN_HOST`, `DM_DEFAULT_LISTEN_PORT`).
- `Host` allowlist (`dm_is_allowed_host`): blocks DNS rebinding.
- `Origin` allowlist (`dm_is_allowed_origin`): currently permits `https://kali.best`, `https://darkmatter-8v9.pages.dev`, single-label `https://<label>.darkmatter-8v9.pages.dev`, `http://localhost[:port]`, and `http://127.0.0.1[:port]`. Never emit `Access-Control-Allow-Origin: *`. If browser-to-loopback requests are issued from `https://cantseegravity.int.eli.gift`, that exact origin must be explicitly added to `dm_is_allowed_origin()` (with unit tests) or routed through same-origin `/api/mcp/holywisp/`.
- Token format: `dm1.<16-hex-id>.<32-hex-secret>.<64-hex-hmac-sha256>` (118 chars, fits `DM_TOKEN_CAP = 160`).
- Auth headers: `Authorization: Bearer dm1.<...>` or `X-CSG-Chain-Token: dm1.<...>`. Duplicate headers return HTTP `400`.
- Query token ban: any `?token=` query parameter returns HTTP `401` (`query_token_rejected`).
- Bounds: `DM_MAX_HEADER_BYTES = 8192`, `DM_MAX_BODY_BYTES = 65536`, `DM_MAX_URI_BYTES = 2048`, `DM_MAX_RESP_BYTES = 73728`, `DM_IDLE_TIMEOUT_SEC = 10`, `DM_TOTAL_REQ_TIMEOUT_SEC = 15`, `DM_MAX_CONNS = 32`, `DM_MAX_CONNS_PER_IP = 8`.
- Rate limiting: reuse `dm_rate_is_locked` / `dm_rate_record_failure` (`5` failures -> `60s` lock with `Retry-After`).
- **Zero-nag when enrolled**: if the browser or desktop client already holds a valid `dm1.*` token from the Sync Chain, discovery and tool calls proceed silently with zero QR modal, zero enrollment prompt, and zero toast spam. Prompt for enrollment ONLY when a daemon is reachable and returns `401`.
- **Fail-closed unauth**: without a valid non-revoked `dm1.*` token, both `GET /api/mcp/local/discover` and `POST /api/mcp/local/call` return HTTP `401` `{"ok":false,"error":"unauthorized"}` with zero connector presence bits, zero filesystem paths, zero tool lists, and zero version strings.
- **Zero shell / `system()` calls**: never call `system()`, `popen()`, `sh -c`, `cmd.exe /c`, or `PowerShell -Command` from `darkmatter-daemon`. Spawn stdio connectors exclusively with direct `fork()` + `execv()` on POSIX (matching `src/orchestrator/csg_orch_mcp.h`) or `CreateProcessW()` with an explicit argument array and inherited stdio pipe handles only on Windows.

### 5.2 Handshake Sequence

```text
Browser UI                         darkmatter-daemon (127.0.0.1:29415)         stdio MCP child
    |                                             |                                   |
    |-- 1. GET /api/health (no auth) ------------>|                                   |
    |<-- 200 {"ok":true,"service":"darkmatter-daemon"}                                |
    |                                             |                                   |
    | [If no dm1.* token in session: state -> auth-required (stop, show Enroll CTA)]  |
    | [If dm1.* token present: proceed silently (zero-nag)]                           |
    |                                             |                                   |
    |-- 2. GET /api/mcp/local/discover ---------->|                                   |
    |      Authorization: Bearer dm1.<...>        |                                   |
    |      (verifies token, checks allowlist bins)|                                   |
    |<-- 200 {ok, platform, daemonVersion,        |                                   |
    |         connectors:[...]}                   |                                   |
    |      (401 -> auth-required, clear stale UI) |                                   |
    |                                             |                                   |
    |-- 3. POST /api/mcp/local/call ------------->|                                   |
    |      Authorization: Bearer dm1.<...>        |-- fork/execv (no shell) --------->|
    |      {connector, method, tool?, args?, ...} |-- JSON-RPC initialize (if cold) ->|
    |                                             |-- JSON-RPC tools/list or call --->|
    |                                             |<-- JSON-RPC response (id match) --|
    |<-- 200 {ok, connector, id, latencyMs,       |                                   |
    |         result}                             |                                   |
```

For `holywisp` in browser default mode (`same-origin`), step 1-3 are skipped completely: the UI calls `POST /api/mcp/holywisp/` directly using `web/ui/mcp/holywisp_mcp_client.js`.

### 5.3 Proposed Route: `GET /api/mcp/local/discover`

Auth: REQUIRED (`Authorization: Bearer dm1.<...>` or `X-CSG-Chain-Token: dm1.<...>`). Placed strictly AFTER the `dm_verify_token()` gate at `src/daemon/darkmatter_daemon.c:2184`.

Response `200 OK` (`Cache-Control: no-store`):

```json
{
  "ok": true,
  "platform": "linux",
  "daemonVersion": "1.0.0",
  "protocolVersion": "2025-03-26",
  "connectors": [
    {
      "id": "ida-pro",
      "available": false,
      "modes": [
        { "id": "headless", "binary": "idalib-mcp", "installed": false },
        { "id": "gui", "binary": "ida-pro-mcp", "installed": false }
      ],
      "pluginDirExists": true,
      "state": "not-installed"
    },
    {
      "id": "roblox-studio",
      "available": false,
      "modes": [
        { "id": "vinegar", "binary": "roblox-studio-mcp-vinegar", "installed": false }
      ],
      "pluginDirExists": false,
      "state": "not-installed"
    },
    {
      "id": "holywisp",
      "available": true,
      "modes": [
        { "id": "default", "binary": "holywisp-mcp", "installed": true }
      ],
      "pluginDirExists": true,
      "state": "ready"
    }
  ]
}
```

Privacy and safety rules for `discover`:

- Return logical connector IDs and boolean `installed` / `pluginDirExists` flags only. Do NOT leak full home directory usernames (no `/home/<user>/...` strings) over HTTP.
- Do NOT execute any binary during `discover`; check existence and execute bit via `stat()` / `access(..., X_OK)` along the fixed search list (`$HOME/.local/bin`, `/usr/local/bin`, `/usr/bin`, or Windows `%LOCALAPPDATA%\holyWisp\bin`, `%USERPROFILE%\.local\bin`, `PATH`).
- Cache the `stat()` scan result for `5s` inside `darkmatter-daemon` to prevent repeated filesystem probing.

### 5.4 Proposed Route: `POST /api/mcp/local/call`

Auth: REQUIRED (`dm1.*` token). Placed strictly AFTER `dm_verify_token()`.

Request headers:

- `Authorization: Bearer dm1.<...>` (or `X-CSG-Chain-Token`)
- `Content-Type: application/json`

Request body (max `DM_MAX_BODY_BYTES = 65536` bytes):

```json
{
  "connector": "ida-pro",
  "mode": "headless",
  "workers": 4,
  "method": "tools/call",
  "tool": "list_functions",
  "arguments": {}
}
```

Strict validation performed before touching any child process:

1. `connector`: must be exact `"ida-pro"`, `"roblox-studio"`, or `"holywisp"`.
2. `mode`: must match the compatibility matrix in Section 4.3 (`"default"` allowed for all).
3. `workers`: optional integer `1..16` (only accepted for `connector: "ida-pro"`, `mode: "headless"`, defaults to `4`).
4. `method`: allowlisted to `"ping"`, `"initialize"`, `"tools/list"`, `"tools/call"`.
5. `tool`: required iff `method == "tools/call"`. Must match `^[a-zA-Z0-9_.-]{1,64}$` (identical to `assertToolName()` in `web/ui/mcp/holywisp_mcp_client.js`). Reject any `\r`, `\n`, `\0`, quote, or backslash to prevent JSON-RPC framing injection on stdio.
6. `arguments`: optional JSON object (default `{}`). Must be a valid JSON object (not array/primitive), serialized through a strict JSON encoder (never interpolated raw into a format string).
7. Fixed `argv[]` construction in C (zero shell, zero caller-supplied command/args):

| `connector`     | `mode`               | Resolved Binary Name        | Fixed `argv[]`                                                   |
| --------------- | -------------------- | --------------------------- | ---------------------------------------------------------------- |
| `ida-pro`       | `headless` / `default` | `idalib-mcp`              | `["idalib-mcp", "--stdio", "--max-workers", "<1..16>"]`          |
| `ida-pro`       | `gui`                | `ida-pro-mcp`               | `["ida-pro-mcp"]`                                                |
| `roblox-studio` | `vinegar` (Linux)    | `roblox-studio-mcp-vinegar` | `["roblox-studio-mcp-vinegar"]`                                  |
| `roblox-studio` | `native` (Win/macOS) | `roblox-studio-mcp`         | `["roblox-studio-mcp"]`                                          |
| `holywisp`      | `default`            | `holywisp-mcp`              | `["holywisp-mcp"]`                                               |

Environment sanitization for spawned child:

- Inherit only a minimal allowlist needed to run (`HOME`, `USERPROFILE`, `APPDATA`, `LOCALAPPDATA`, `XDG_CONFIG_HOME`, `XDG_DATA_HOME`, `XDG_RUNTIME_DIR`, `PATH`, `LANG`, `LC_ALL`, `HOLYWISP_HOME`, `HOLYWISP_BIN_DIR`, `DISPLAY`, `WAYLAND_DISPLAY` for Vinegar GUI).
- Explicitly strip `DM_*`, `CSG_*`, `AUTHORIZATION`, `COOKIE`, and any unrelated secrets from the child environment.
- Close all inherited file descriptors except the 3 pipe endpoints (`stdin`, `stdout`, `stderr` -> `/dev/null` or bounded ring log).
- Match JSON-RPC `id` on every response line; skip out-of-band notifications instead of desyncing the stream.
- Enforce per-call timeout (`10s` default, capped under `DM_TOTAL_REQ_TIMEOUT_SEC = 15s`) and response cap (`DM_MAX_PROXY_RESP_BYTES = 65536` bytes).
- On JSON output, escape all strings strictly via `dm_json_escape()`.

Response `200 OK`:

```json
{
  "ok": true,
  "connector": "ida-pro",
  "mode": "headless",
  "method": "tools/list",
  "id": 2,
  "latencyMs": 74,
  "result": {
    "tools": []
  }
}
```

### 5.5 HTTP Status Code Contract

| Status | Error Code                  | Meaning                                                                  |
| ------ | --------------------------- | ------------------------------------------------------------------------ |
| `200`  | n/a                         | Request succeeded (`result` populated)                                   |
| `204`  | n/a                         | CORS preflight accepted for allowlisted `Origin`                         |
| `400`  | `invalid_request`           | Bad JSON, unknown connector/method/mode, bad tool name, duplicate header |
| `401`  | `unauthorized`              | Missing, invalid, or revoked `dm1.*` token, or `?token=` in URL          |
| `403`  | `origin_forbidden` / `host_forbidden` | Rejected `Origin` or `Host` header (no ACAO header emitted)   |
| `404`  | `connector_not_installed`   | Allowlisted binary not found in trusted paths                            |
| `413`  | `payload_too_large`         | Body exceeds `DM_MAX_BODY_BYTES` (65536)                                 |
| `429`  | `rate_limited`              | Auth failure lockout (`Retry-After` header set)                          |
| `502`  | `mcp_spawn_failed` / `mcp_protocol_error` | Child failed to exec, crashed, or returned malformed JSON-RPC |
| `504`  | `mcp_timeout`               | Child did not answer within timeout window                               |

---

## 6. Live Connection State Machine

Each connector instance tracks its own independent state machine so one offline tool (for example, Roblox Studio closed) never blocks holyWisp or IDA Pro.

### 6.1 States

```text
disconnected
probing
connecting
connected
needs-daemon
auth-required
error
reconnecting
```

Visual dot token mapping (using `web/ui/mcp/mcp_append.css` variables):

- `connected`: `--success` (`#7aae66`), solid dot
- `probing`, `connecting`, `reconnecting`: `--warning` (`#f3c949`), gentle pulse (respects `prefers-reduced-motion: reduce`)
- `needs-daemon`, `auth-required`: `--warning` (`#f3c949`), hollow ring
- `error`: `--error` (`#de5555`), solid dot
- `disconnected`: `--muted-foreground` (`#87888f`), hollow dot

### 6.2 State Diagram

```text
                    +------------------+
       +----------->|   disconnected   |<------------+
       |            +------------------+             |
       |                     | user Connect /        | user Disconnect
       |                     | boot auto-probe       |
       |                     v                       |
       |            +------------------+             |
       |     +------|     probing      |------+      |
       |     |      +------------------+      |      |
       |     | daemon        | ok             | 401  |
       |     | unreachable   v                v      |
       |     |      +------------------+ +---------------+
       |     |      |    connecting    | | auth-required |
       |     |      +------------------+ +---------------+
       |     |         | ok       | fail      | enrolled
       |     v         v          v           |
+--------------+ +-----------+ +-------+      |
| needs-daemon | | connected | | error |<-----+ (retry fails)
+--------------+ +-----------+ +-------+
       |               |          |
       | retry /       | dropped  | auto-retry
       | focus         v          v
       |         +--------------------+
       +-------->|    reconnecting    |
                 +--------------------+
```

### 6.3 Complete Transition Table

| From             | Event                                  | Guard                                     | To              | Action / Side Effect                                                |
| ---------------- | -------------------------------------- | ----------------------------------------- | --------------- | ------------------------------------------------------------------- |
| `disconnected`   | `CONNECT` or `AUTO_PROBE`              | `holywisp` + `same-origin`                | `connecting`    | Call `POST /api/mcp/holywisp/` (`tools/list` or `hw_env_list`)      |
| `disconnected`   | `CONNECT` or `AUTO_PROBE`              | local stdio connector                     | `probing`       | Call `GET http://127.0.0.1:<port>/api/health` (`2s` timeout)        |
| `probing`        | `HEALTH_OK` + token present            | `dm1.*` token exists                      | `connecting`    | Call `GET /api/mcp/local/discover` then `POST /api/mcp/local/call`  |
| `probing`        | `HEALTH_OK` + no token                 | no `dm1.*` token                          | `auth-required` | Do not auto-retry; show `"Link device"` button (zero-nag if enrolled) |
| `probing`        | `HEALTH_TIMEOUT` / `NETWORK_ERROR`     | retries < 1 on initial check              | `needs-daemon`  | Show install/start guidance; enable passive focus-only re-probe     |
| `probing`        | `HTTP_403` (Origin/Host rejected)      | any                                       | `error`         | Record `code = "origin_forbidden"`; do not auto-retry               |
| `connecting`     | `HANDSHAKE_OK`                         | valid JSON-RPC response                   | `connected`     | Reset `attempt = 0`, store tool list & latency, clear error message |
| `connecting`     | `HTTP_401`                             | any                                       | `auth-required` | Clear stale error banner; prompt Sync Chain enrollment              |
| `connecting`     | `HTTP_404` (`connector_not_installed`) | any                                       | `error`         | Jump to Setup tab cue; disable auto-retry until user clicks Retry   |
| `connecting`     | `HTTP_429` (`rate_limited`)            | `Retry-After` present                     | `error`         | Disable retries for `Retry-After` seconds                           |
| `connecting`     | `HTTP_502` / `HTTP_504` / `RPC_ERROR`  | `attempt < MAX_RETRIES`                   | `reconnecting`  | Schedule backoff timer                                              |
| `connecting`     | `HTTP_502` / `HTTP_504` / `RPC_ERROR`  | `attempt >= MAX_RETRIES`                  | `error`         | Surface recovery copy + manual `Retry` button                       |
| `connected`      | `HEALTH_LOST` / `CALL_502` / `CALL_504`| user did not disconnect                   | `reconnecting`  | Keep last known tool schema read-only (marked stale); start backoff |
| `connected`      | `CALL_401`                             | token revoked                             | `auth-required` | Clear tools cache; prompt re-enrollment                             |
| `connected`      | `DISCONNECT`                           | user action                               | `disconnected`  | Abort in-flight `AbortController`, cancel timers, clear live status |
| `reconnecting`   | `BACKOFF_TICK`                         | `!document.hidden`                        | `probing`       | Increment `attempt`, re-run probe (`connecting` if `same-origin`)   |
| `reconnecting`   | `MANUAL_RETRY`                         | user action                               | `probing`       | Reset `attempt = 0`, cancel timer, probe immediately                |
| `reconnecting`   | `DISCONNECT`                           | user action                               | `disconnected`  | Cancel timer, abort in-flight request                               |
| `needs-daemon`   | `WINDOW_FOCUS` or `MANUAL_RETRY`       | `>= 10s` since last passive probe         | `probing`       | Quiet background check; no spinner flash unless user clicked Retry  |
| `auth-required`  | `DEVICE_ENROLLED`                      | valid `dm1.*` token saved                 | `probing`       | Zero-nag immediate transition to connect all previously enabled MCPs|
| `error`          | `MANUAL_RETRY`                         | not rate-limit locked                     | `probing`       | Reset `attempt = 0`, re-run full handshake                          |

### 6.4 Retry and Backoff Schedule

Use exponential backoff with full jitter for transient failures (`reconnecting` state only). Never hammer `127.0.0.1:29415` or `/api/mcp/holywisp/` in a tight loop.

- `BASE_DELAY_MS = 1000`
- `MAX_DELAY_MS = 30000`
- `MAX_RETRIES = 6`
- Formula: `delay = Math.floor(Math.random() * Math.min(MAX_DELAY_MS, BASE_DELAY_MS * Math.pow(2, attempt)))`
- Typical upper bounds per attempt: `1s`, `2s`, `4s`, `8s`, `16s`, `30s` (then transition to `error`).
- `document.hidden === true`: pause timer firing until `visibilitychange` restores visibility, then run one check if backoff elapsed.
- `needs-daemon`: passive re-probe only on `window` `focus` event (debounced `>= 10s`) or explicit user click. Zero background polling timers while tab is idle.
- `auth-required`: zero automatic retries until `DEVICE_ENROLLED` event or explicit click.
- `connector_not_installed` (`404`) and `origin_forbidden` (`403`): zero automatic retries.
- `rate_limited` (`429`): strictly obey server `Retry-After` header (minimum `10s`, clamped to `300s`).
- `connected`: reset `attempt = 0`.
- All in-flight fetches use an `AbortController` cancelled immediately on `DISCONNECT`, drawer close where appropriate, or route teardown.

### 6.5 Exact User-Facing Recovery Copy

Plain, concise, action-oriented copy with zero secrets, zero internal stack traces, and zero em dashes.

| State / Code                                 | Primary Label    | Status Copy                                                                                                       | Primary CTA          | Secondary CTA     |
| -------------------------------------------- | ---------------- | ----------------------------------------------------------------------------------------------------------------- | -------------------- | ----------------- |
| `disconnected`                               | `Disconnected`   | `Not connected. Connect to load live tools and run requests.`                                                     | `Connect`            | `Setup`           |
| `probing`                                    | `Checking...`    | `Checking local darkmatter-daemon on 127.0.0.1:29415.`                                                            | `Cancel`             | none              |
| `connecting`                                 | `Connecting...`  | `Starting handshake with <Connector Name>.`                                                                       | `Cancel`             | none              |
| `connected`                                  | `Connected`      | `<N> tools ready (<ms> ms).`                                                                                      | `Test Ping`          | `Disconnect`      |
| `needs-daemon`                               | `Daemon offline` | `Local connectors need darkmatter-daemon running on 127.0.0.1:29415. Start it, then click Retry.`                 | `Retry`              | `Setup`           |
| `auth-required` (daemon)                     | `Link required`  | `darkmatter-daemon is running, but this browser is not enrolled in the Sync Chain yet.`                           | `Link Device`        | `Retry`           |
| `auth-required` (holyWisp same-origin)       | `Sign in needed` | `holyWisp needs an active Darkmatter session cookie for /api/mcp/holywisp/.`                                      | `Refresh Session`    | `Setup`           |
| `reconnecting`                               | `Reconnecting`   | `Connection lost. Retrying automatically (attempt <k> of 6) in <s>s.`                                             | `Retry Now`          | `Disconnect`      |
| `error` (`connector_not_installed`, IDA Pro) | `Not installed`  | `idalib-mcp (or ida-pro-mcp) was not found on this machine. Open Setup to verify your IDA plugins path and CLI.`  | `Open Setup`         | `Retry`           |
| `error` (`connector_not_installed`, Roblox Linux) | `Bridge missing` | `roblox-studio-mcp-vinegar was not found in PATH. Install the Linux Vinegar/Wine bridge, then click Retry.`  | `Open Setup`         | `Retry`           |
| `error` (`connector_not_installed`, Roblox Win/macOS) | `Plugin missing` | `Native Roblox Studio MCP bridge was not found. Check your Studio Plugins folder in Setup, then click Retry.` | `Open Setup`      | `Retry`           |
| `error` (`connector_not_installed`, holyWisp CLI) | `CLI missing` | `holywisp-mcp was not found locally. Switch to same-origin /api/mcp/holywisp/ or install the CLI.`               | `Use Same-Origin`    | `Open Setup`      |
| `error` (`mcp_timeout`)                      | `Timed out`      | `<Connector Name> did not respond within 10s. Confirm the app or bridge is ready and try again.`                  | `Retry`              | `View Logs`       |
| `error` (`mcp_spawn_failed`)                 | `Launch failed`  | `darkmatter-daemon could not start <Connector Name>. Check binary permissions and prerequisites in Setup.`        | `Open Setup`         | `Retry`           |
| `error` (`origin_forbidden`)                 | `Origin blocked` | `This page origin is not on darkmatter-daemon's allowlist. Use same-origin /api/mcp/holywisp/ or an allowed host.`| `Open Setup`         | `Dismiss`         |
| `error` (`rate_limited`)                     | `Rate limited`   | `Too many failed auth attempts. Wait <s>s before trying again.`                                                   | `Wait (<s>s)`        | `Dismiss`         |

Zero-nag note: when `connected` via an enrolled `dm1.*` token or active same-origin cookie, show only the compact green dot + tool count + latency. Do not display enrollment reminders, warning banners, or "daemon detected" popups.

---

## 7. Implementation Split and Verification Checklist

### Engine (`@mcp-hub-engine`)

1. Add `GET /api/mcp/local/discover` and `POST /api/mcp/local/call` behind the existing `dm_verify_token()` gate in `src/daemon/darkmatter_daemon.c`.
2. Reuse `src/orchestrator/csg_orch_mcp.h` stdio framing rules with `fork()` + `execv()` (no shell, strict `dm_json_escape()`, JSON-RPC `id` matching, minimal child env, fixed connector `argv[]` allowlist).
3. Add `dm_parse_mcp_connect_uri()` implementing Section 4 byte rules, allowlists, and forbidden-param rejections.
4. Decide explicitly whether `https://cantseegravity.int.eli.gift` needs direct loopback access in `dm_is_allowed_origin()` (with unit tests in `test_darkmatter_daemon.c`).
5. Extend `test_darkmatter_daemon.c`:
   - `401` fail-closed on `discover` and `call` with missing, invalid, revoked, and `?token=` credentials (verify zero path/tool leaks in error JSON).
   - `400` on unknown connector, unknown mode, out-of-range `workers`, invalid tool name containing `\n` or `"`, non-object `arguments`, duplicate `Authorization`.
   - `403` on disallowed `Origin` (no ACAO header).
   - `dm_parse_mcp_connect_uri()` rejects every forbidden key, double encoding, trailing path segments, fragments, and incompatible connector/mode pairs; accepts all 4 valid examples.
   - `holywisp-mcp` live smoke call if present locally, plus clean `404` when an allowlisted binary is absent.

### UI (`@mcp-hub-ui`)

1. Implement `detectClientOs()`, `setClientOsOverride()`, and `.dm-mcp-os-switcher` (`Windows | Linux | macOS`) with keyboard nav and `aria-checked`.
2. Render exact per-OS paths, prerequisites, copyable 1-line commands (PowerShell / bash / zsh), and Blob-generated downloads (`mcp_config.json`, `.ps1`, `.sh`, `.command`) with zero secrets and zero `npm`/`npx`.
3. Implement `parseMcpConnectUri()` + read-only confirmation modal before connecting.
4. Implement the 8-state machine per connector with jittered backoff, `document.hidden` pause, passive focus re-probe for `needs-daemon`, zero-nag enrolled flow, and the exact copy table in Section 6.5.
5. Keep `holywisp` defaulted to `web/ui/mcp/holywisp_mcp_client.js` (`/api/mcp/holywisp/`, `credentials: "same-origin"`) so it connects even when `darkmatter-daemon` is stopped.
6. Verify with `node --check` and targeted state-machine / parser unit tests (no `npm`/`npx`), plus manual keyboard check of the OS switcher and confirmation dialog.
