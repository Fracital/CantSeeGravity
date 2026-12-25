# CantSeeGravity Motion & Interaction State Table

Extracted verbatim from the read-only `parity/` capture baseline. Zero values invented; any non-captured toggle mechanism is explicitly marked **DESIGN**.

## Category Counts

| Category | Count | Breakdown / Source |
| --- | ---: | --- |
| `@keyframes` | 45 | `compiled_tailwind.css`: 36, `live.css`: 7, `jetbox.css`: 2 |
| `animation` / `animation-*` declarations | 78 | `compiled_tailwind.css`: 64, `live.css`: 12, `jetbox.css`: 2 |
| `transition` / `transition-*` declarations | 330 | `compiled_tailwind.css`: 226, `live.css`: 84, `jetbox.css`: 20 |
| `cubic-bezier(...)` curves | 52 (18 unique) | Across all 3 stylesheets |
| Motion CSS custom property tokens | 38 | `compiled_tailwind.css`: 35, `jetbox.css`: 3 (`--ease-*`, `--animate-*`, `--default-transition-*`, `--tw-duration`, `--tw-ease`, `--sdk-transition-*`) |
| Inline motion styles (`live_dom.json`) | 19 | 8 `agentStateDot` animations + 11 layout/composer/hat transitions (+ 33 virtualized `translateY` list transforms) |
| `computed_styles.json` transition/animation keys | 0 (not sampled) | `computed_styles.json` samples 36 properties (`cursor`, `opacity`, `overflow-x/y`, `box-shadow`, `z-index`, colors, box model); `transition` & `animation` were not captured in that JSON |
| `cursor` declarations | 166 | 20 unique values in stylesheets; 5 computed values across 916 nodes (`pointer`: 678, default/empty: 231, `col-resize`: 3, `not-allowed`: 3, `text`: 1) |
| Scrollbar declarations | 201 | `.overlay-scrollbars`, `.scrollbar-none`, `[data-native-scrollbar]`, `.scrollbar-muted`, `.pdf-sdk-root` |
| `prefers-reduced-motion` declarations | 67 | `compiled_tailwind.css` + `live.css:7470` |

## 1. `@keyframes` (All 45 Verbatim)

| # | Name | Stylesheet & Lines | Steps | Summary |
| ---: | --- | --- | ---: | --- |
| 1 | `fade-in` | `compiled_tailwind.css:13065-13072` | 2 | `0%`: `opacity: 0;`; `100%`: `opacity: 1;` |
| 2 | `unread-ping` | `compiled_tailwind.css:13073-13086` | 3 | `0%`: `transform: scale(0.375); opacity: 0.5;`; `50%`: `transform: scale(1.25); opacity: 0;`; `100%`: `transform: scale(0.375); opacity: 0;` |
| 3 | `download-drop` | `compiled_tailwind.css:13087-13100` | 3 | `0%`: `transform: translateY(-6px) scale(0.92); opacity: 0.45;`; `60%`: `transform: translateY(1.5px) scale(1.06); opacity: 1;`; `100%`: `transform: translateY(0) scale(1); opacity: 1;` |
| 4 | `download-halo` | `compiled_tailwind.css:13101-13110` | 2 | `0%`: `transform: scale(0.65); opacity: 0.75;`; `100%`: `transform: scale(1.45); opacity: 0;` |
| 5 | `agentStateDot` | `compiled_tailwind.css:13111-13118` | 2 | `0%, 100%`: `opacity: 0.2;`; `30%`: `opacity: 1;` |
| 6 | `agentStateCaret` | `compiled_tailwind.css:13119-13126` | 2 | `0%, 50%, 100%`: `opacity: 1;`; `75%`: `opacity: 0;` |
| 7 | `mention-glow` | `compiled_tailwind.css:13127-13137` | 3 | `0%, 20%`: `box-shadow: 0 0 0 1px var(--card), 0 0 0 2.5px color-mix(in srgb, var(--primary) 82%, var(--primary-foreground)), 0 0 10px 2px color-mix(in srgb, var(--primary) 50%, transparent);`; `60%`: `box-shadow: 0 0 0 1px color-mix(in srgb, var(--card) 90%, transparent), 0 0 0 2px color-mix(in srgb, var(--primary) 70%, transparent), 0 0 8px 1px color-mix(in srgb, var(--primary) 34%, transparent);`; `100%`: `box-shadow: 0 0 0 0 transparent, 0 0 0 0 transparent, 0 0 0 0 transparent;` |
| 8 | `mention-row-glow` | `compiled_tailwind.css:13138-13148` | 3 | `0%, 20%`: `box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--primary) 65%, transparent), 0 0 0 2px color-mix(in srgb, var(--primary) 28%, transparent), 0 0 12px color-mix(in srgb, var(--primary) 24%, transparent);`; `60%`: `box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--primary) 50%, transparent), 0 0 0 1.5px color-mix(in srgb, var(--primary) 18%, transparent), 0 0 8px color-mix(in srgb, var(--primary) 16%, transparent);`; `100%`: `box-shadow: inset 0 0 0 1px transparent, 0 0 0 0 transparent, 0 0 0 transparent;` |
| 9 | `message-highlight-ring` | `compiled_tailwind.css:13166-13176` | 3 | `0%`: `opacity: 0;`; `8%, 68%`: `opacity: 1;`; `100%`: `opacity: 0;` |
| 10 | `skeleton-shimmer` | `compiled_tailwind.css:13267-13274` | 2 | `0%`: `background-position: 200% 0;`; `100%`: `background-position: -200% 0;` |
| 11 | `shimmer-text-mask` | `compiled_tailwind.css:13300-13307` | 2 | `0%`: `transform: translateX(-50%);`; `68.1818%, 100%`: `transform: translateX(0);` |
| 12 | `shimmer-text-content` | `compiled_tailwind.css:13308-13315` | 2 | `0%`: `transform: translateX(50%);`; `68.1818%, 100%`: `transform: translateX(0);` |
| 13 | `agentStateDotTick` | `compiled_tailwind.css:13370-13470` | 33 | `0%`: `opacity: 0.20;`; `3.125%`: `opacity: 0.24;`; `6.25%`: `opacity: 0.31;` ... (+30 more steps) |
| 14 | `agentStateDotTick-q1` | `compiled_tailwind.css:13471-13571` | 33 | `0%`: `opacity: 0.98;`; `3.125%`: `opacity: 1.00;`; `6.25%`: `opacity: 1.00;` ... (+30 more steps) |
| 15 | `agentStateDotTick-q2` | `compiled_tailwind.css:13572-13672` | 33 | `0%`: `opacity: 0.84;`; `3.125%`: `opacity: 0.79;`; `6.25%`: `opacity: 0.74;` ... (+30 more steps) |
| 16 | `agentStateDotTick-q3` | `compiled_tailwind.css:13673-13773` | 33 | `0%`: `opacity: 0.39;`; `3.125%`: `opacity: 0.34;`; `6.25%`: `opacity: 0.30;` ... (+30 more steps) |
| 17 | `pulse-strong` | `compiled_tailwind.css:13790-13794` | 1 | `50%`: `opacity: 0.25;` |
| 18 | `working-count-flash` | `compiled_tailwind.css:13795-13807` | 3 | `0%`: `opacity: 0; animation-timing-function: ease-out;`; `16%`: `opacity: 1; animation-timing-function: ease-in-out;`; `100%`: `opacity: 0;` |
| 19 | `onboardingIntroFadeIn` | `compiled_tailwind.css:13875-13879` | 1 | `from`: `opacity: 0;` |
| 20 | `onboardingIntroUnblur` | `compiled_tailwind.css:13880-13887` | 2 | `from`: `opacity: 1;`; `to`: `opacity: 0;` |
| 21 | `onboardingIntroRise` | `compiled_tailwind.css:13888-13892` | 1 | `from`: `transform: translate(var(--intro-dx), var(--intro-dy));` |
| 22 | `onboardingIntroWait` | `compiled_tailwind.css:13893-13897` | 1 | `from, to`: `opacity: 0;` |
| 23 | `onboardingContentExit` | `compiled_tailwind.css:13898-13904` | 1 | `to`: `opacity: 0; translate: 0 -12px; filter: blur(3px);` |
| 24 | `onboardingContentEnter` | `compiled_tailwind.css:13905-13910` | 1 | `from`: `opacity: 0; translate: 0 var(--intro-content-dy, 12px);` |
| 25 | `imageGenBananaBob` | `compiled_tailwind.css:15856-15863` | 2 | `0%, 50%, 100%`: `transform: translateY(0) rotate(0deg);`; `25%, 75%`: `transform: translateY(-1px) rotate(-2.5deg);` |
| 26 | `imageGenSparkTwinkle` | `compiled_tailwind.css:15864-15873` | 2 | `0%, 50%, 100%`: `opacity: 0.45; transform: scale(0.8);`; `25%, 75%`: `opacity: 1; transform: scale(1.14);` |
| 27 | `imageGenSparkMiniTwinkle` | `compiled_tailwind.css:15874-15887` | 3 | `0%, 50%, 100%`: `opacity: 0.85; transform: scale(1.04);`; `15%, 65%`: `opacity: 0.45; transform: scale(0.8);`; `40%, 90%`: `opacity: 1; transform: scale(1.14);` |
| 28 | `imageGenPillSheen` | `compiled_tailwind.css:15888-15895` | 2 | `0%, 58%`: `transform: translateX(-130%);`; `100%`: `transform: translateX(130%);` |
| 29 | `banked-vault-float` | `compiled_tailwind.css:16419-16426` | 2 | `0%, 100%`: `transform: translateY(0);`; `50%`: `transform: translateY(-2.5px);` |
| 30 | `banked-vault-ripple` | `compiled_tailwind.css:16427-16436` | 2 | `0%`: `opacity: 0.7; transform: scale(0.8);`; `100%`: `opacity: 0; transform: scale(1.75);` |
| 31 | `banked-vault-star-1` | `compiled_tailwind.css:16437-16447` | 3 | `0%, 100%`: `transform: scale(0) rotate(-20deg);`; `40%`: `transform: scale(1) rotate(20deg);`; `80%`: `transform: scale(0) rotate(-20deg);` |
| 32 | `banked-vault-star-2` | `compiled_tailwind.css:16448-16455` | 2 | `0%, 20%, 100%`: `transform: scale(0) rotate(-20deg);`; `60%`: `transform: scale(1) rotate(20deg);` |
| 33 | `banked-vault-star-3` | `compiled_tailwind.css:16456-16463` | 2 | `0%, 35%, 100%`: `transform: scale(0) rotate(-20deg);`; `75%`: `transform: scale(1) rotate(20deg);` |
| 34 | `banked-vault-row-flash` | `compiled_tailwind.css:16464-16471` | 2 | `0%, 100%`: `opacity: 0;`; `25%`: `opacity: 1;` |
| 35 | `spin` | `compiled_tailwind.css:16840-16844` | 1 | `to`: `transform: rotate(360deg);` |
| 36 | `pulse` | `compiled_tailwind.css:16845-16849` | 1 | `50%`: `opacity: 0.5;` |
| 37 | `sdk-slide-in-left` | `jetbox.css:1258-1267` | 2 | `from`: `transform: translateX(-100%); opacity: 0;`; `to`: `transform: translateX(0); opacity: 1;` |
| 38 | `sdk-slide-in-right` | `jetbox.css:1269-1278` | 2 | `from`: `transform: translateX(100%); opacity: 0;`; `to`: `transform: translateX(0); opacity: 1;` |
| 39 | `agy-acct-spin` | `live.css:514-521` | 2 | `from`: `transform: rotate(0deg);`; `to`: `transform: rotate(360deg);` |
| 40 | `agy-collab-pulse` | `live.css:2039-2049` | 2 | `0%, 100%`: `opacity: 0.45; transform: scale(0.9);`; `50%`: `opacity: 1; transform: scale(1.1);` |
| 41 | `agy-fade-in` | `live.css:3042-3049` | 2 | `from`: `opacity: 0;`; `to`: `opacity: 1;` |
| 42 | `agy-dialog-in` | `live.css:3051-3060` | 2 | `from`: `opacity: 0; transform: scale(0.96) translateY(4px);`; `to`: `opacity: 1; transform: scale(1) translateY(0);` |
| 43 | `agy-tab-spin` | `live.css:5495-5502` | 2 | `from`: `transform: rotate(0deg);`; `to`: `transform: rotate(360deg);` |
| 44 | `agy-pulse-dot` | `live.css:6560-6570` | 2 | `0%, 100%`: `opacity: 0.5; transform: scale(0.9);`; `50%`: `opacity: 1; transform: scale(1.15);` |
| 45 | `agyVoicePulse` | `live.css:7343-7346` | 2 | `0%, 100%`: `opacity: 0.65;`; `50%`: `opacity: 1;` |

## 2. `cubic-bezier(...)` Curves (18 Unique, 52 Occurrences)

| # | Token Name | Curve | Occurrences | Source Locations (first 4) |
| ---: | --- | --- | ---: | --- |
| 1 | `ease-in-out-default` | `cubic-bezier(0.4, 0, 0.2, 1)` | 16 | `compiled_tailwind.css:136`, `compiled_tailwind.css:145`, `compiled_tailwind.css:14070`, `compiled_tailwind.css:14137` (+12) |
| 2 | `ease-expo-out` | `cubic-bezier(0.16, 1, 0.3, 1)` | 9 | `compiled_tailwind.css:13822`, `live.css:3022`, `live.css:3038`, `live.css:6013` (+5) |
| 3 | `ease-quint-out` | `cubic-bezier(0.22, 1, 0.36, 1)` | 7 | `compiled_tailwind.css:149`, `compiled_tailwind.css:150`, `compiled_tailwind.css:151`, `compiled_tailwind.css:15496` (+3) |
| 4 | `ease-m3-standard` | `cubic-bezier(0.2, 0, 0, 1)` | 2 | `jetbox.css:3218`, `jetbox.css:3218` |
| 5 | `ease-pill-slide` | `cubic-bezier(0.2, 0.8, 0.2, 1)` | 2 | `live.css:5928`, `live.css:5928` |
| 6 | `ease-back-out` | `cubic-bezier(0.34,1.56,0.64,1)` | 2 | `compiled_tailwind.css:6955`, `compiled_tailwind.css:6956` |
| 7 | `ease-pulse` | `cubic-bezier(0.4, 0, 0.6, 1)` | 2 | `compiled_tailwind.css:138`, `compiled_tailwind.css:153` |
| 8 | `ease-switcher-tab` | `cubic-bezier(0.5, 0, 0.3, 1)` | 2 | `compiled_tailwind.css:16127`, `compiled_tailwind.css:16267` |
| 9 | `ease-out` | `cubic-bezier(0, 0, 0.2, 1)` | 1 | `compiled_tailwind.css:135` |
| 10 | `ease-quad-in` | `cubic-bezier(0.11, 0, 0.5, 0)` | 1 | `compiled_tailwind.css:14182` |
| 11 | `ease-cubic-out` | `cubic-bezier(0.23, 1, 0.32, 1)` | 1 | `compiled_tailwind.css:13823` |
| 12 | `ease-spring-soft` | `cubic-bezier(0.3, 1.2, 0.4, 1)` | 1 | `compiled_tailwind.css:16372` |
| 13 | `ease-spring-med` | `cubic-bezier(0.3, 1.25, 0.4, 1)` | 1 | `compiled_tailwind.css:16380` |
| 14 | `ease-spring-snappy` | `cubic-bezier(0.3, 1.3, 0.5, 1)` | 1 | `compiled_tailwind.css:16394` |
| 15 | `ease-spring-pop` | `cubic-bezier(0.3, 1.55, 0.5, 1)` | 1 | `compiled_tailwind.css:16389` |
| 16 | `ease-in` | `cubic-bezier(0.4, 0, 1, 1)` | 1 | `compiled_tailwind.css:134` |
| 17 | `ease-smooth-out` | `cubic-bezier(0.5, 0, 0.2, 1)` | 1 | `compiled_tailwind.css:16376` |
| 18 | `ease-quad-out` | `cubic-bezier(0.5, 1, 0.89, 1)` | 1 | `compiled_tailwind.css:14193` |

## 3. Motion CSS Custom Property Tokens (38 Declarations)

| Property | Value | Source |
| --- | --- | --- |
| `--ease-in` | `cubic-bezier(0.4, 0, 1, 1)` | `compiled_tailwind.css:134` |
| `--ease-out` | `cubic-bezier(0, 0, 0.2, 1)` | `compiled_tailwind.css:135` |
| `--ease-in-out` | `cubic-bezier(0.4, 0, 0.2, 1)` | `compiled_tailwind.css:136` |
| `--animate-spin` | `spin 1s linear infinite` | `compiled_tailwind.css:137` |
| `--animate-pulse` | `pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite` | `compiled_tailwind.css:138` |
| `--default-transition-duration` | `150ms` | `compiled_tailwind.css:144` |
| `--default-transition-timing-function` | `cubic-bezier(0.4, 0, 0.2, 1)` | `compiled_tailwind.css:145` |
| `--animate-fade-in` | `fade-in 0.2s ease-in-out` | `compiled_tailwind.css:148` |
| `--animate-unread-ping` | `unread-ping 4s cubic-bezier(0.22, 1, 0.36, 1) infinite` | `compiled_tailwind.css:149` |
| `--animate-download-drop` | `download-drop 0.55s cubic-bezier(0.22, 1, 0.36, 1)` | `compiled_tailwind.css:150` |
| `--animate-download-halo` | `download-halo 0.65s cubic-bezier(0.22, 1, 0.36, 1)` | `compiled_tailwind.css:151` |
| `--animate-shimmer` | `skeleton-shimmer 1.5s ease-in-out infinite` | `compiled_tailwind.css:152` |
| `--animate-pulse-strong` | `pulse-strong 2s cubic-bezier(0.4, 0, 0.6, 1) infinite` | `compiled_tailwind.css:153` |
| `--tw-duration` | `150ms !important` | `compiled_tailwind.css:6907` |
| `--tw-duration` | `10ms` | `compiled_tailwind.css:6911` |
| `--tw-duration` | `50ms` | `compiled_tailwind.css:6915` |
| `--tw-duration` | `100ms` | `compiled_tailwind.css:6919` |
| `--tw-duration` | `150ms` | `compiled_tailwind.css:6923` |
| `--tw-duration` | `200ms` | `compiled_tailwind.css:6927` |
| `--tw-duration` | `240ms` | `compiled_tailwind.css:6931` |
| `--tw-duration` | `300ms` | `compiled_tailwind.css:6935` |
| `--tw-duration` | `500ms` | `compiled_tailwind.css:6939` |
| `--tw-duration` | `700ms` | `compiled_tailwind.css:6943` |
| `--tw-duration` | `250ms` | `compiled_tailwind.css:6947` |
| `--tw-duration` | `3000ms` | `compiled_tailwind.css:6951` |
| `--tw-ease` | `cubic-bezier(0.34,1.56,0.64,1)` | `compiled_tailwind.css:6955` |
| `--tw-ease` | `var(--ease-in)` | `compiled_tailwind.css:6959` |
| `--tw-ease` | `var(--ease-in-out)` | `compiled_tailwind.css:6963` |
| `--tw-ease` | `linear` | `compiled_tailwind.css:6967` |
| `--tw-ease` | `var(--ease-out)` | `compiled_tailwind.css:6971` |
| `--tw-duration` | `0ms` | `compiled_tailwind.css:10352` |
| `--ease-expo-out` | `cubic-bezier(0.16, 1, 0.3, 1)` | `compiled_tailwind.css:13822` |
| `--ease-cubic-out` | `cubic-bezier(0.23, 1, 0.32, 1)` | `compiled_tailwind.css:13823` |
| `--tw-duration` | `initial` | `compiled_tailwind.css:16924` |
| `--tw-ease` | `initial` | `compiled_tailwind.css:16925` |
| `--sdk-transition-fast` | `150ms cubic-bezier(0.4, 0, 0.2, 1)` | `jetbox.css:802` |
| `--sdk-transition-normal` | `150ms cubic-bezier(0.4, 0, 0.2, 1)` | `jetbox.css:808` |
| `--sdk-transition-slow` | `250ms cubic-bezier(0.4, 0, 0.2, 1)` | `jetbox.css:809` |

## 4. Inline Motion Styles in `parity/dom/live_dom.json` (19 Elements)

| # | Tag | DOM Path | Inline Style |
| ---: | --- | --- | --- |
| 1 | `<div>` | `root/0/0/0/0/0/0/2/0/0` | `position: relative; width: min(256px, min(456px, 100% - 309px)); flex-shrink: 0; overflow: hidden; transition: width 500ms var(--ease-expo-out), height 500ms var(--ease-expo-out);` |
| 2 | `<span>` | `root/0/0/0/0/0/0/2/0/0/0/0/0/3/0/0/0/0/2/0/0/0/2/0/1/0/0` | `width: 4px; height: 4px; animation: 1.4s ease-in-out 0s infinite normal none running agentStateDot;` |
| 3 | `<span>` | `root/0/0/0/0/0/0/2/0/0/0/0/0/3/0/0/0/0/2/0/0/0/2/0/1/0/1` | `width: 4px; height: 4px; animation: 1.4s ease-in-out -1.05s infinite normal none running agentStateDot;` |
| 4 | `<span>` | `root/0/0/0/0/0/0/2/0/0/0/0/0/3/0/0/0/0/2/0/0/0/2/0/1/0/2` | `width: 4px; height: 4px; animation: 1.4s ease-in-out -0.35s infinite normal none running agentStateDot;` |
| 5 | `<span>` | `root/0/0/0/0/0/0/2/0/0/0/0/0/3/0/0/0/0/2/0/0/0/2/0/1/0/3` | `width: 4px; height: 4px; animation: 1.4s ease-in-out -0.7s infinite normal none running agentStateDot;` |
| 6 | `<span>` | `root/0/0/0/0/0/0/2/0/0/0/0/0/3/0/0/0/0/4/0/0/0/2/0/1/0/0` | `width: 4px; height: 4px; animation: 1.4s ease-in-out 0s infinite normal none running agentStateDot;` |
| 7 | `<span>` | `root/0/0/0/0/0/0/2/0/0/0/0/0/3/0/0/0/0/4/0/0/0/2/0/1/0/1` | `width: 4px; height: 4px; animation: 1.4s ease-in-out -1.05s infinite normal none running agentStateDot;` |
| 8 | `<span>` | `root/0/0/0/0/0/0/2/0/0/0/0/0/3/0/0/0/0/4/0/0/0/2/0/1/0/2` | `width: 4px; height: 4px; animation: 1.4s ease-in-out -0.35s infinite normal none running agentStateDot;` |
| 9 | `<span>` | `root/0/0/0/0/0/0/2/0/0/0/0/0/3/0/0/0/0/4/0/0/0/2/0/1/0/3` | `width: 4px; height: 4px; animation: 1.4s ease-in-out -0.7s infinite normal none running agentStateDot;` |
| 10 | `<div>` | `root/0/0/0/0/0/0/2/0/0/0/0/0/4` | `background-color: transparent; transition: background-color 150ms;` |
| 11 | `<div>` | `root/0/0/0/0/0/0/2/0/2` | `position: relative; flex-grow: 1; flex-basis: 0px; min-width: 308px; transition: width 500ms var(--ease-expo-out), height 500ms var(--ease-expo-out);` |
| 12 | `<div>` | `root/0/0/0/0/0/0/2/0/2/0/0/0` | `position: relative; flex-grow: 1; flex-basis: 0px; min-width: 300px; transition: width 500ms var(--ease-expo-out), height 500ms var(--ease-expo-out), visibility 500ms step-end;` |
| 13 | `<div>` | `root/0/0/0/0/0/0/2/0/2/0/0/0/0/0/0/0/0` | `transition: padding-left 500ms var(--ease-expo-out); padding-left: max(8px, calc(var(--static-cluster-width, 150px) - var(--sidebar-width) - var(--card-gap-left, 0px)));` |
| 14 | `<div>` | `root/0/0/0/0/0/0/2/0/2/0/0/0/0/0/0/0/2` | `transition: padding-right 500ms var(--ease-expo-out), opacity 80ms ease-out; padding-right: max(8px, calc(var(--right-cluster-width, 44px) - 4px - var(--aux-pane-width) - var(--card-gap-right, 0px)));` |
| 15 | `<button>` | `root/0/0/0/0/0/0/2/0/2/0/0/0/0/0/1/1/0/0/0/0/1/0/0/0/0/0/1/0` | `width: 70px; transform: translate(-34px, -42px); transform-origin: 62% 88%; filter: drop-shadow(rgba(0, 0, 0, 0.6) 0px 5px 7px); opacity: 1; pointer-events: auto; transition: opacity 300ms;` |
| 16 | `<div>` | `root/0/0/0/0/0/0/2/0/2/0/0/0/0/0/1/1/0/0/0/0/1/0/0/0/0/0/1/1` | `height: 0px; margin-inline: 14px; transition: height 460ms cubic-bezier(0.22, 1, 0.36, 1);` |
| 17 | `<div>` | `root/0/0/0/0/0/0/2/0/2/0/0/0/0/0/1/1/0/0/0/0/1/0/0/0/0/0/2/1` | `grid-template-rows: 1fr; transition-duration: 300ms;` |
| 18 | `<div>` | `root/0/0/0/0/0/0/2/0/2/0/0/2` | `position: relative; width: 0px; flex-shrink: 0; overflow: hidden; visibility: hidden; transition: width 500ms var(--ease-expo-out), height 500ms var(--ease-expo-out), visibility 500ms step-end;` |
| 19 | `<div>` | `root/0/0/0/0/0/0/2/0/2/0/0/2/0/0/0/0/0/0` | `height: 40px; padding-top: 0px; --strip-top-padding: 0px; --strip-row-height: 40px; transition: padding-left 500ms var(--ease-expo-out); padding-right: max(8px, var(--right-cluster-width, 76px));` |

## 5. Animation Declarations (All 78)

| Source | Selector | Property | Value |
| --- | --- | --- | --- |
| `compiled_tailwind.css:2711` | `@layer utilities > .animate-\[fade-in_200ms_var\(--ease-expo-out\)\]` | `animation` | `fade-in 200ms var(--ease-expo-out)` |
| `compiled_tailwind.css:2714` | `@layer utilities > .animate-\[fade-in_500ms_var\(--ease-expo-out\)\]` | `animation` | `fade-in 500ms var(--ease-expo-out)` |
| `compiled_tailwind.css:2717` | `@layer utilities > .animate-\[mediaFeedback_700ms_ease-out_forwards\]` | `animation` | `mediaFeedback 700ms ease-out forwards` |
| `compiled_tailwind.css:2720` | `@layer utilities > .animate-download-drop` | `animation` | `var(--animate-download-drop)` |
| `compiled_tailwind.css:2723` | `@layer utilities > .animate-download-halo` | `animation` | `var(--animate-download-halo)` |
| `compiled_tailwind.css:2726` | `@layer utilities > .animate-fade-in` | `animation` | `var(--animate-fade-in)` |
| `compiled_tailwind.css:2729` | `@layer utilities > .animate-pulse` | `animation` | `var(--animate-pulse)` |
| `compiled_tailwind.css:2732` | `@layer utilities > .animate-pulse-strong` | `animation` | `var(--animate-pulse-strong)` |
| `compiled_tailwind.css:2735` | `@layer utilities > .animate-spin` | `animation` | `var(--animate-spin)` |
| `compiled_tailwind.css:2738` | `@layer utilities > .animate-unread-ping` | `animation` | `var(--animate-unread-ping)` |
| `compiled_tailwind.css:10301` | `@layer utilities > .motion-safe\:animate-pulse > @media (prefers-reduced` | `animation` | `var(--animate-pulse)` |
| `compiled_tailwind.css:10337` | `@layer utilities > .motion-reduce\:animate-none > @media (prefers-reduce` | `animation` | `none` |
| `compiled_tailwind.css:13155` | `[data-mention-highlighted="true"] [data-mention-self="true"]` | `animation` | `mention-glow 2.4s ease-out forwards` |
| `compiled_tailwind.css:13163` | `[data-mention-highlighted="true"]:not(:has([data-mention-self="true"]))` | `animation` | `mention-row-glow 2.4s ease-out forwards` |
| `compiled_tailwind.css:13228` | `[data-session-message-id][data-quote-highlighted="true"]:not( [data-sear` | `animation` | `message-highlight-ring 2s ease-out forwards` |
| `compiled_tailwind.css:13238` | `@media (prefers-reduced-motion: reduce) > [data-agent-state-dot]` | `animation` | `none !important` |
| `compiled_tailwind.css:13242` | `@media (prefers-reduced-motion: reduce) > [data-agent-state-caret]` | `animation` | `none !important` |
| `compiled_tailwind.css:13249` | `@media (prefers-reduced-motion: reduce) > [data-mention-highlighted="tru` | `animation` | `none !important` |
| `compiled_tailwind.css:13253` | `.no-animations [data-agent-state-dot]` | `animation` | `none !important` |
| `compiled_tailwind.css:13257` | `.no-animations [data-agent-state-caret]` | `animation` | `none !important` |
| `compiled_tailwind.css:13264` | `.no-animations [data-mention-highlighted="true"] [data-mention-self="tru` | `animation` | `none !important` |
| `compiled_tailwind.css:13281` | `.skeleton-shimmer` | `animation` | `var(--animate-shimmer)` |
| `compiled_tailwind.css:13291` | `@media (prefers-reduced-motion: reduce) > .skeleton-shimmer` | `animation` | `none !important` |
| `compiled_tailwind.css:13296` | `.no-animations .skeleton-shimmer` | `animation` | `none !important` |
| `compiled_tailwind.css:13336` | `.animate-shimmer-text > .shimmer-text-mask` | `animation` | `shimmer-text-mask 1.925s steps(30) infinite` |
| `compiled_tailwind.css:13342` | `.animate-shimmer-text > .shimmer-text-mask > .shimmer-text-track` | `animation` | `shimmer-text-content 1.925s steps(30) infinite` |
| `compiled_tailwind.css:13361` | `@media (prefers-reduced-motion: reduce) > .animate-shimmer-text > .shimm` | `animation` | `none` |
| `compiled_tailwind.css:13775` | `@media (prefers-reduced-motion: no-preference) > [data-agent-state-dot]` | `animation-name` | `agentStateDotTick !important` |
| `compiled_tailwind.css:13776` | `@media (prefers-reduced-motion: no-preference) > [data-agent-state-dot]` | `animation-timing-function` | `step-end !important` |
| `compiled_tailwind.css:13777` | `@media (prefers-reduced-motion: no-preference) > [data-agent-state-dot]` | `animation-delay` | `0s !important` |
| `compiled_tailwind.css:13780` | `@media (prefers-reduced-motion: no-preference) > [data-agent-state-dot]:` | `animation-name` | `agentStateDotTick-q3 !important` |
| `compiled_tailwind.css:13783` | `@media (prefers-reduced-motion: no-preference) > [data-agent-state-dot]:` | `animation-name` | `agentStateDotTick-q1 !important` |
| `compiled_tailwind.css:13786` | `@media (prefers-reduced-motion: no-preference) > [data-agent-state-dot]:` | `animation-name` | `agentStateDotTick-q2 !important` |
| `compiled_tailwind.css:13809` | `.working-count-flash` | `animation` | `working-count-flash 1900ms forwards` |
| `compiled_tailwind.css:13814` | `@media (prefers-reduced-motion: reduce) > .working-count-flash` | `animation` | `none !important` |
| `compiled_tailwind.css:13819` | `.no-animations .working-count-flash` | `animation` | `none !important` |
| `compiled_tailwind.css:14159` | `.onboarding-intro-mark` | `animation` | `onboardingIntroFadeIn var(--intro-in) var(--intro-in-ease) var(--intro-in-at) both, onboardingIntroRise var(--intro-rise) var(--intro-rise-ease) var(--intro-rise-at) both` |
| `compiled_tailwind.css:14162` | `.onboarding-intro-mark .onboarding-intro-mark-sharp` | `animation` | `onboardingIntroFadeIn var(--intro-in) var(--intro-sharp-ease) var(--intro-in-at) both` |
| `compiled_tailwind.css:14167` | `.onboarding-intro-mark-blur` | `animation` | `onboardingIntroUnblur var(--intro-in) var(--intro-unblur-ease) var(--intro-in-at) both` |
| `compiled_tailwind.css:14170` | `.onboarding-shell[data-intro='logo'] :is(.entrance-title, .entrance-auth` | `animation` | `onboardingIntroWait 60s` |
| `compiled_tailwind.css:14173` | `.onboarding-shell[data-intro='content'] :is(.entrance-title, .entrance-a` | `animation` | `onboardingContentEnter var(--intro-content) var(--intro-content-ease) both` |
| `compiled_tailwind.css:14176` | `.onboarding-shell[data-intro='content'] .entrance-auth-panel` | `animation-delay` | `var(--intro-card-at)` |
| `compiled_tailwind.css:14179` | `.onboarding-shell[data-intro='content'] .entrance-footer` | `animation-delay` | `var(--intro-footer-at)` |
| `compiled_tailwind.css:14182` | `.onboarding-shell[data-motion='up-exit'] :is(.entrance-title, .entrance-` | `animation` | `onboardingContentExit 350ms cubic-bezier(0.11, 0, 0.5, 0) both` |
| `compiled_tailwind.css:14185` | `.onboarding-shell[data-motion='up-exit'] .entrance-auth-panel` | `animation-delay` | `40ms` |
| `compiled_tailwind.css:14188` | `.onboarding-shell[data-motion='up-exit'] .entrance-footer` | `animation-delay` | `80ms` |
| `compiled_tailwind.css:14189` | `.onboarding-shell[data-motion='up-exit'] .entrance-footer` | `animation-duration` | `300ms` |
| `compiled_tailwind.css:14193` | `.onboarding-shell[data-motion='up-enter'] .entrance-step` | `animation` | `onboardingContentEnter 800ms cubic-bezier(0.5, 1, 0.89, 1) calc(var(--entrance-step) * 300ms) both` |
| `compiled_tailwind.css:14197` | `@media (prefers-reduced-motion: reduce) > .onboarding-shell[data-motion]` | `animation` | `none` |
| `compiled_tailwind.css:14201` | `.onboarding-shell[data-intro] .no-animations :is(.entrance-title, .entra` | `animation` | `none !important` |
| `compiled_tailwind.css:15896` | `.image-gen-mascot-running` | `animation` | `imageGenBananaBob 3.8s ease-in-out infinite` |
| `compiled_tailwind.css:15900` | `.image-gen-mascot-running .image-gen-mascot-spark` | `animation` | `imageGenSparkTwinkle 3.8s ease-in-out infinite` |
| `compiled_tailwind.css:15904` | `.image-gen-mascot-running .image-gen-mascot-spark-mini` | `animation` | `imageGenSparkMiniTwinkle 3.8s ease-in-out infinite` |
| `compiled_tailwind.css:15943` | `.image-gen-pair-pill-sheen` | `animation` | `imageGenPillSheen 3.8s ease-in-out infinite` |
| `compiled_tailwind.css:15965` | `.no-animations .image-gen-mascot-running, .no-animations .image-gen-masc` | `animation` | `none` |
| `compiled_tailwind.css:15970` | `@media (prefers-reduced-motion: reduce) > .image-gen-mascot-running, .im` | `animation` | `none` |
| `compiled_tailwind.css:16397` | `.banked-vault-card.is-open .banked-vault-float` | `animation` | `banked-vault-float 3.4s ease-in-out infinite` |
| `compiled_tailwind.css:16400` | `.banked-vault-card.is-open .banked-vault-ripple` | `animation` | `banked-vault-ripple 1s ease-out 1.3s both` |
| `compiled_tailwind.css:16407` | `.banked-vault-card.is-open .banked-vault-star-1` | `animation` | `banked-vault-star-1 3.4s ease-in-out infinite` |
| `compiled_tailwind.css:16410` | `.banked-vault-card.is-open .banked-vault-star-2` | `animation` | `banked-vault-star-2 3.4s ease-in-out infinite` |
| `compiled_tailwind.css:16413` | `.banked-vault-card.is-open .banked-vault-star-3` | `animation` | `banked-vault-star-3 3.4s ease-in-out infinite` |
| `compiled_tailwind.css:16416` | `.banked-vault-card.is-open .banked-vault-row-flash` | `animation` | `banked-vault-row-flash 1.8s ease-out 1.25s` |
| `compiled_tailwind.css:16474` | `@media (prefers-reduced-motion: reduce) > .banked-vault-card :is( .banke` | `animation` | `none !important` |
| `compiled_tailwind.css:16479` | `.no-animations .banked-vault-card :is( .banked-vault-stage, .banked-vaul` | `animation` | `none !important` |
| `jetbox.css:1247` | `@scope (.pdf-sdk-root) > .pdf-panel-overlay--left` | `animation` | `sdk-slide-in-left 200ms ease forwards` |
| `jetbox.css:1254` | `@scope (.pdf-sdk-root) > .pdf-panel-overlay--right` | `animation` | `sdk-slide-in-right 200ms ease forwards` |
| `live.css:524` | `.agy-m3-refresh-btn.is-spinning svg, .agy-provider-refresh-all-btn.is-sp` | `animation` | `agy-acct-spin 700ms linear infinite` |
| `live.css:2020` | `.agy-collab-typing-dot` | `animation` | `agy-collab-pulse 1.2s ease-in-out infinite` |
| `live.css:3022` | `#agy-add-account-backdrop` | `animation` | `agy-fade-in 150ms var(--ease-expo-out, cubic-bezier(0.16, 1, 0.3, 1))` |
| `live.css:3038` | `#agy-add-account-modal` | `animation` | `agy-dialog-in 200ms var(--ease-expo-out, cubic-bezier(0.16, 1, 0.3, 1))` |
| `live.css:3157` | `.agy-geminiweb-spinner` | `animation` | `agy-acct-spin 700ms linear infinite` |
| `live.css:5460` | `.agy-tab-status--working` | `animation` | `agy-tab-spin 0.9s linear infinite` |
| `live.css:6013` | `#agy-sidebar-usage-backdrop` | `animation` | `agy-fade-in 150ms var(--ease-expo-out, cubic-bezier(0.16, 1, 0.3, 1))` |
| `live.css:6029` | `#agy-sidebar-usage-modal` | `animation` | `agy-dialog-in 200ms var(--ease-expo-out, cubic-bezier(0.16, 1, 0.3, 1))` |
| `live.css:6556` | `.agy-mm-mini-pane[data-running="1"] .agy-mm-mini-dot` | `animation` | `agy-pulse-dot 1.3s ease-in-out infinite` |
| `live.css:7074` | `html[data-agy-voice="recording"] button[aria-label*="dictat" i], html[da` | `animation` | `agyVoicePulse 1.35s ease-in-out infinite` |
| `live.css:7106` | `.agy-voice-pill[data-state="recording"] .agy-voice-pill-dot, .agy-voice-` | `animation` | `agyVoicePulse 1.1s ease-in-out infinite` |
| `live.css:7470` | `@media (prefers-reduced-motion: reduce) > .agy-effort-flyout, .agy-effor` | `animation` | `none !important` |

## 6. Transition Declarations Summary (All 330 in `motion_inventory.json`)

Full 330-entry transition list is stored verbatim in `web/ui/motion/motion_inventory.json` (`transition_decls`). Core wired transitions:

| ID | Selector | Properties | Duration | Timing | Source |
| --- | --- | --- | ---: | --- | --- |
| `sidebar-pane-resize` | `div.flex (sidebar shell)` | `width, height` | `500ms` | `var(--ease-expo-out)` | `live_dom.json:root/0/0/0/0/0/0/2/0/0` |
| `main-pane-resize` | `div (main workspace pane)` | `width, height` | `500ms` | `var(--ease-expo-out)` | `live_dom.json:root/0/0/0/0/0/0/2/0/2` |
| `chat-pane-visibility` | `div.flex (chat pane)` | `width, height, visibility` | `500ms` | `var(--ease-expo-out) / step-end` | `live_dom.json:root/0/0/0/0/0/0/2/0/2/0/0/0` |
| `aux-pane-visibility` | `div (aux pane)` | `width, height, visibility` | `500ms` | `var(--ease-expo-out) / step-end` | `live_dom.json:root/0/0/0/0/0/0/2/0/2/0/0/2` |
| `header-left-cluster` | `.agy-layout-vars (left)` | `padding-left` | `500ms` | `var(--ease-expo-out)` | `live_dom.json:root/.../0/0/0/0/0` |
| `header-right-cluster` | `.agy-layout-vars (right)` | `padding-right, opacity` | `500ms` | `var(--ease-expo-out) / 80ms ease-out` | `live_dom.json:root/.../0/0/0/0/2` |
| `composer-drawer-height` | `div.relative.overflow-hidden` | `height` | `460ms` | `cubic-bezier(0.22, 1, 0.36, 1)` | `live_dom.json:root/.../1/1` |
| `composer-grid-rows` | `.transition-[grid-template-rows]` | `grid-template-rows` | `300ms` | `var(--ease-expo-out)` | `live_dom.json:root/.../2/1` |
| `seasonal-hat-opacity` | `button (seasonal hat)` | `opacity` | `300ms` | `ease` | `live_dom.json:root/.../1/0` |
| `sidebar-divider-bg` | `div.mx-2.h-px.shrink-0` | `background-color` | `150ms` | `ease` | `live_dom.json:root/.../0/0/0/4` |
| `focus-ring-shadow` | `button, input, select, textarea, a, [tabindex]` | `box-shadow` | `150ms` | `cubic-bezier(0.4, 0, 0.2, 1)` | `compiled_tailwind.css:14135-14137` |
| `transition-colors-default` | `.transition-colors` | `color, background-color, border-color, outline-color, fill, stroke` | `150ms` | `cubic-bezier(0.4, 0, 0.2, 1)` | `compiled_tailwind.css:144-145` |
| `transition-opacity-default` | `.transition-opacity` | `opacity` | `150ms` | `cubic-bezier(0.4, 0, 0.2, 1)` | `compiled_tailwind.css:144-145` |
| `animate-slide-in` | `.animate-slideIn` | `opacity, transform` | `150ms` | `var(--ease-expo-out)` | `compiled_tailwind.css:14155` |
| `m3-switch-track` | `.agy-m3-switch` | `background-color` | `200ms` | `cubic-bezier(0.4, 0, 0.2, 1)` | `live.css:647` |
| `m3-switch-thumb` | `.agy-m3-switch-thumb` | `transform, background-color` | `200ms` | `cubic-bezier(0.4, 0, 0.2, 1)` | `live.css:665` |
| `provider-switch-track` | `.agy-provider-switch-track` | `background-color` | `200ms` | `cubic-bezier(0.4, 0, 0.2, 1)` | `live.css:1707` |
| `provider-switch-knob` | `.agy-provider-switch-track::after` | `transform, background-color` | `200ms` | `cubic-bezier(0.4, 0, 0.2, 1)` | `live.css:1721` |
| `account-anchor-hover` | `[data-agy-account-anchor="1"]` | `background-color` | `140ms` | `ease` | `live.css:130` |
| `native-chevron-rotate` | `.agy-native-chevron` | `transform, opacity` | `150ms` | `ease` | `live.css:226` |
| `menu-item-hover` | `[role="menu"] [role="menuitem"]` | `background-color, color` | `100ms` | `ease` | `live.css:1537` |
| `model-row-hover` | `.agy-m3-account-item, .agy-mod-row` | `background-color` | `120ms` | `ease` | `live.css:303; live.css:1120` |
| `usage-bar-fill` | `.agy-usage-bar-fill` | `width` | `180ms` | `ease` | `live.css:1369` |
| `collab-typing-pill` | `.agy-collab-typing-pill` | `opacity, transform` | `220ms` | `ease` | `live.css:2004` |
| `color-swatch-pop` | `.agy-color-swatch-btn` | `transform, border-color` | `110ms` | `ease` | `live.css:3629` |
| `pdf-sidebar-slide` | `.pdf-sdk-root .pdf-sidebar` | `margin-left, margin-right, opacity` | `200ms` | `cubic-bezier(0.2, 0, 0, 1)` | `jetbox.css:3218` |
| `fx-bg-host-no-transition` | `#agy-fx-bg-host` | `none` | `0ms` | `none` | `live.css:2090` |
| `fx-bg-layer-no-transition` | `.agy-fx-bg-canvas, .agy-fx-bg-image, .agy-fx-bg-video, #agy-fx-bg-dim` | `none` | `0ms` | `none` | `live.css:2161` |
| `tabstrip-winbtn` | `.agy-tabstrip-winbtn` | `background, opacity` | `120ms` | `ease` | `live.css:4810` |
| `tabstrip-sidebar-btn` | `.agy-tabstrip-sidebar-btn` | `background, opacity` | `120ms` | `ease` | `live.css:5021` |
| `tabstrip-scroll-btn` | `.agy-tabstrip-scroll-btn` | `background, opacity` | `120ms` | `ease` | `live.css:5076` |
| `tab-group` | `.agy-tab-group` | `background` | `140ms` | `ease` | `live.css:5188` |
| `tab-group-pill` | `.agy-tab-group-pill` | `transform, filter` | `120ms` | `ease` | `live.css:5217` |
| `tab-item` | `.agy-tab` | `background, color, border-color, box-shadow` | `140ms` | `ease` | `live.css:5290` |
| `tab-drop-indicator` | `.agy-tab-drop-indicator` | `opacity` | `90ms` | `ease` | `live.css:5380` |
| `tab-status` | `.agy-tab-status` | `opacity` | `120ms` | `ease` | `live.css:5456` |
| `tab-age` | `.agy-tab-age` | `opacity` | `120ms` | `ease` | `live.css:5485` |
| `tab-close` | `.agy-tab-close` | `opacity, background` | `120ms` | `ease` | `live.css:5523` |
| `tabstrip-new` | `.agy-tabstrip-new` | `background, color` | `120ms` | `ease` | `live.css:5562` |
| `tabstrip-action` | `.agy-tabstrip-action` | `background, color, border-color` | `130ms` | `ease` | `live.css:5634` |
| `tabstrip-profile` | `.agy-tabstrip-profile` | `background` | `120ms` | `ease` | `live.css:5669` |
| `mods-search-focus-ring` | `.agy-mods-search-row` | `border-color, background-color, box-shadow` | `140ms` | `ease` | `live.css:812` |
| `opencode-filter-focus-ring` | `.agy-opencode-filter-input` | `border-color, background-color, box-shadow` | `120ms` | `ease` | `live.css:973` |
| `settings-search-focus-ring` | `[data-agy-role="settings-search"]:not(.agy-card)` | `border-color, background-color` | `140ms` | `ease` | `live.css:2675` |
| `snow-dismiss-btn` | `.csg-snow-dismiss-btn` | `opacity, background-color` | `150ms` | `ease` | `main.js:20767` |
| `send-button-shadow` | `body[data-agy-theme] .agy-send-button` | `box-shadow, background-color` | `150ms` | `cubic-bezier(0.22, 1, 0.36, 1) / ease` | `compiled_tailwind.css:15658` |
| `media-modal-zoom` | `.csg-media-modal-zoom` | `transform` | `150ms` | `cubic-bezier(0, 0, 0.2, 1)` | `parity/reverse/bundles/main.js:6256 (transition-transform duration-150 ease-out)` |
| `hub-window-zoom` | `html[data-csg-zoom-level]` | `none` | `0ms` | `none` | `parity/reverse/asar/dist/hubZoom.js:78 (hubContents.setZoomLevel instant)` |
| `qr-modal-backdrop-out` | `.csg-qr-backdrop[data-closing="1"]` | `opacity` | `150ms` | `cubic-bezier(0.16, 1, 0.3, 1)` | `live.css:3022 (--ease-expo-out)` |
| `qr-modal-dialog-out` | `.csg-qr-modal[data-closing="1"]` | `opacity, transform` | `180ms` | `cubic-bezier(0.16, 1, 0.3, 1)` | `live.css:3038 (--ease-expo-out)` |
| `qr-word-copy-btn` | `.csg-qr-word-chip, .csg-qr-copy-all` | `background-color, border-color, color` | `120ms` | `ease` | `live.css:1393,1669` |

## 7. Interaction States, Cursors & Scrollbars

| State | Selector | Properties | Cursor | Opacity | Transition | Capture Grounding |
| --- | --- | --- | --- | --- | --- | --- |
| `hover` | `.agy-button:hover, [role="menuitem"]:hover, .hover\:bg-secondary:hover` | `background-color: var(--secondary); color: var(--foreground)` | `pointer` | `1` | `transition-colors 150ms cubic-bezier(0.4, 0, 0.2, 1)` | computed_styles.json:idx=14 (678x cursor:pointer); live_dom.json (70x hover:bg-secondary, 34x hover:bg-sidebar-muted); live.css:1537 |
| `focus-visible` | `button:focus-visible, input:focus-visible, a:focus-visible, [tabindex]:focus-visible` | `outline: none; box-shadow: 0 0 0 1px var(--focus-ring-offset-color), 0 0 0 3px var(--focus-ring-color)` | `pointer` | `1` | `box-shadow 150ms cubic-bezier(0.4, 0, 0.2, 1)` | compiled_tailwind.css:14135-14149; custom_properties.json:--focus-ring-color |
| `active` | `.agy-button:active, .agy-add-type-card:active, .agy-color-swatch-btn:active` | `transform: scale(0.98); background-color: var(--secondary)` | `pointer` | `1` | `transform 110ms-120ms ease` | compiled_tailwind.css (36 active rules); live.css:3218; live.css:3629 |
| `selected` | `[aria-selected="true"], .is-selected, [data-selected="true"]` | `background-color: var(--secondary); color: var(--foreground)` | `pointer` | `1` | `background-color 120ms ease, border-color 120ms ease` | compiled_tailwind.css (41 selected rules); live.css:1403; live.css:1640 |
| `dragging` | `.cursor-col-resize (sidebar split handle idx=752-754)` | `width: 1px -> 7px on group-hover; opacity: 0 -> 0.5` | `col-resize` | `0` | `transition-all 150ms cubic-bezier(0.4, 0, 0.2, 1)` | computed_styles.json:idx=752,753,754 (3x cursor:col-resize, rect=252.5,0,8,983); compiled_tailwind.css (23 drag rules) |
| `loading` | `.rounded-full.bg-current (agentStateDot), .is-spinning, .agy-tab-status--working` | `opacity: 0.22..0.95 (4-dot stagger 0s/-1.05s/-0.35s/-0.7s)` | `pointer` | `0.7` | `agentStateDot 1.4s ease-in-out infinite` | computed_styles.json:idx=97-101,143-147; live_dom.json:inline; live.css:524,5460 |
| `disabled` | `button:disabled, .agy-send-button:disabled, .disabled\:opacity-50:disabled` | `opacity: 0.5; background-color: rgba(255,255,255,0.075)` | `not-allowed` | `0.5` | `transition-colors 150ms cubic-bezier(0.4, 0, 0.2, 1)` | computed_styles.json:idx=879-881 (3x cursor:not-allowed), idx=812,816 (opacity:0.5); live_dom.json (105x disabled:opacity-50) |
| `cursor-text` | `.cursor-text (composer editor idx=854)` | `cursor: text; overflow-x: hidden; overflow-y: auto; max-height: 300px` | `text` | `1` | `none` | computed_styles.json:idx=854 (rect=660,874,758,40) |
| `scrollbar-hidden` | `.overlay-scrollbars *:not([data-native-scrollbar]), .scrollbar-none` | `scrollbar-width: none; -ms-overflow-style: none; ::-webkit-scrollbar { display: none; width: 0; height: 0 }` | `auto` | `1` | `none` | compiled_tailwind.css:13911-13918; live_dom.json:scrollbar-none |
| `scrollbar-native` | `[data-native-scrollbar]` | `width: 8px; height: 8px; thumb: color-mix(in srgb, var(--foreground) 22%, transparent), hover 38%, radius 9999px` | `auto` | `1` | `none` | compiled_tailwind.css:13926-13955 |

## 8. Snow Ambient Layer & Optional Seasonal Santa Hat

- **Snow Engine**: Owned by Main Worker at `src/snow/csg_snow.c` (`csg_snow_pack_vertices()` -> `[x, y, radius, alpha]`).
- **Snow Ambient CSS Layer** (captured verbatim from `parity/css/stylesheets/live.css:2107-2150`):
  - `[data-testid="holiday-snow-overlay"]`: `contain: layout style !important; isolation: isolate !important; z-index: 2 !important; pointer-events: none !important;`
  - `[data-testid="holiday-snow-overlay"] > canvas`: `will-change: transform !important; transform: translateZ(0) !important; backface-visibility: hidden !important;`
  - `[data-testid="holiday-frost-overlay"]`: `contain: strict !important; isolation: isolate !important; z-index: 0 !important; pointer-events: none !important; will-change: transform !important; transform: translateZ(0) !important;`
  - Floating portals (`[role="tooltip"]`, `[role="dialog"]`, `[role="menu"]`, `[role="listbox"]`, etc.) pinned to `z-index: 2147482000 !important` above snow/frost.
- **Seasonal Santa Hat Toggle**:
  - Visual capture: `parity/screenshots/05_model_picker.png`.
  - Captured inline style (`parity/dom/live_dom.json`): `width: 70px; transform: translate(-34px, -42px); transform-origin: 62% 88%; filter: drop-shadow(rgba(0, 0, 0, 0.6) 0px 5px 7px); opacity: 1; pointer-events: auto; transition: opacity 300ms;`
  - **DESIGN**: Off by default (`display: none`), never hardcoded. Enabled only when opt-in seasonal toggle attribute `[data-csg-seasonal-hat="on"]` is set on `<html>` or composer root.
