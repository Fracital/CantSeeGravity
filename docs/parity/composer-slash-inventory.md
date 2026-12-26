# Composer Slash Menu, Inline Chips, and Shortcut Inventory (Wave 42b)

## 1. Popout Anchor & Surface Parity

- **Anchor target**: outer `.surface-composer` wrapper (`#antigravity.agentSidePanelInputBox`), positioned strictly ABOVE the composer and snow ridge:
  - `position: absolute; bottom: calc(100% + 8px); left: 0; right: 0; z-index: 60;`
  - Never rendered inside or below `#agent-input-box`.
- **Visual surface**: frosted dark card (`backdrop-filter: blur(20px) saturate(1.4)`, `border-radius: 12px`, `border: 1px solid rgba(255, 255, 255, 0.10)`, `background: color-mix(in srgb, var(--agy-theme-bg, var(--card, #131317)) 86%, transparent)`).
- **Row layout** (ported from `T_b` / `R_b` in `parity/reverse/bundles/main.js:4853500-4858300` and `parity/dom/live_rip/slash_menu.html`):
  - Leading icon: verbatim Material Symbols `code_blocks` / `file` / `project` / `conversation` / `skill` / `agent` / `mcp` SVG (zero `<>` code brackets).
  - Primary label: bold command name WITHOUT leading `/` (e.g. `swarm`, `blunt-rotation`, `compact`, `goal`).
  - Description: muted truncated text inline right next to the command name (`text-sm opacity-50 min-w-0 shrink-[8] truncate`).
  - Trailing source label: subtle right-aligned source label only when present (e.g. `Vida Global Rules`); zero uppercase `COMMAND` badge for built-ins.

## 2. Inline Slash & Mention Chips

- Triggering `Tab`, `Enter`, or click on a slash (`/`) or `@`-mention option embeds a non-editable inline chip (`<span contenteditable="false" data-csg-chip="slash|mention" data-chip-token="...">`) directly inside `#csg-shell-prompt` followed by a trailing space text node.
- Caret stays immediately after the chip and focus remains in `#csg-shell-prompt`.
- `Backspace` immediately after a chip removes the entire chip atomically.

## 3. Keyboard Ergonomics

| Key | Behavior |
| --- | --- |
| `/` (at start or after whitespace) | Opens slash command popout above `#agent-input-box` |
| `@` (at start or after whitespace) | Opens `@`-mention popout above `#agent-input-box` |
| `ArrowDown` / `ArrowUp` | Moves active selection in open popout; navigates prompt history when closed |
| `Enter` / `Tab` | Embeds selected slash/mention inline chip and closes popout |
| `Escape` | Dismisses popout without losing input focus |
| `Backspace` | Atomically deletes inline chip immediately preceding caret |

## 4. Upload / Composer Error Card & Snow Isolation

- `this.errorEl` (`role="alert"`, verbatim `rounded-lg border border-error/20 bg-error/10 p-3 text-sm text-error` with Material `error` icon and working `Retry` button) is inserted as a sibling BEFORE the outer `.surface-composer` wrapper (`#antigravity.agentSidePanelInputBox`), never inside `#agent-input-box`, so `[data-testid="holiday-snow-overlay"]` and `[data-testid="holiday-frost-overlay"]` are never shifted or broken.
- Attachment uploads (`POST /api/attachments/upload` with `/api/upload` 404 fallback) include `credentials: "include"`, `Content-Type: application/json`, `X-CSG-CSRF: 1`, and chunked base64 encoding.
