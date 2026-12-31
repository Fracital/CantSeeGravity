#include "uikit/modelpop/csg_uikit_modelpop.h"

#include <ctype.h>
#include <stdio.h>
#include <string.h>

/*
 * Static const Model Picker, Execution Modes, Reasoning Effort & Custom API
 * Auto-Detect Popup surface descriptor.
 *
 * Every coordinate is taken directly from:
 *   - parity/dom/geometry.json (viewport 1829x983, geom[856..875])
 *   - parity/dom/controls.json (controls[80], controls[81])
 *   - parity/dom/menus/05_model_picker.json
 *   - parity/dom/menus/diffs/10_execution_mode_menu.json
 *   - web/ui/menus/captures/05_model_picker_submenu.json
 *
 * Zero heap allocation, zero idle timers, static const data only.
 */

/* Event IDs for the modelpop surface (600..649 namespace) */
enum {
	EV_MODEL_TRIGGER       = 600,
	EV_MODEL_REFRESH       = 601,
	EV_MODEL_GEMINI_NEON   = 602,
	EV_MODEL_ORCHESTRATOR  = 603,
	EV_MODEL_CLAUDE_SONNET = 604,
	EV_MODEL_GEMINI_HELIUM = 605,
	EV_MODEL_GEMINI_HYDRO  = 606,
	EV_MODEL_VIEW_USAGE    = 607,
	EV_MODEL_ADD_CUSTOM    = 608,
	EV_MODEL_EDIT_CUSTOM   = 609,
	EV_MODEL_REMOVE_CUSTOM = 610,
	EV_MODEL_DETECT_ALL    = 611,
	EV_MODEL_FILTER_INPUT  = 612,
	EV_EFFORT_INFO         = 613,
	EV_EFFORT_LOW          = 614,
	EV_EFFORT_MEDIUM       = 615,
	EV_EFFORT_HIGH         = 616,
	EV_EFFORT_MAX          = 617,
	EV_EXEC_TRIGGER        = 618,
	EV_EXEC_REQUEST_REVIEW = 619,
	EV_EXEC_AUTO           = 620,
	EV_EXEC_TURBO          = 621,
	EV_API_KEY_SUBMIT      = 622,
	EV_POPUP_CLOSE         = 623,
	EV_SETTINGS_SYNC       = 624,
	EV_MODEL_LOCK_TOGGLE   = 625
};

static bool contains_ci(const char *haystack, const char *needle) {
	if (!haystack || !needle || !needle[0]) {
		return false;
	}
	size_t nlen = strlen(needle);
	for (const char *p = haystack; *p != '\0'; ++p) {
		size_t i = 0;
		while (i < nlen && p[i] != '\0' &&
		       tolower((unsigned char)p[i]) == tolower((unsigned char)needle[i])) {
			++i;
		}
		if (i == nlen) {
			return true;
		}
	}
	return false;
}

/*
 * Model family icon table.
 * Every family carries a real inline SVG path extracted verbatim from
 * parity/reverse/bundles/main.js (never a text fallback, never an external img).
 * Shared box: 16px x 16px, 6px gap (matching web/ui/assets/css/append.css).
 */
static const csg_model_family_icon_t k_family_icons[CSG_FAMILY_COUNT] = {
	[CSG_FAMILY_UNSPECIFIED] = {
		CSG_FAMILY_UNSPECIFIED, "unspecified", "Unspecified",
		NULL, CSG_MODEL_ICON_DESIGN, "0 -960 960 960",
		"M490-180v-60H790v60H490ZM224.62-340l-42.15-41.77L360.08-560L182.46-738.23L224.62-780l220,220l-220,220Z",
		"#87888f",
		"main.js Terminal2Icon @3120163; ModelProvider.UNSPECIFIED"
	},
	[CSG_FAMILY_ANTIGRAVITY] = {
		CSG_FAMILY_ANTIGRAVITY, "antigravity", "Darkmatter",
		"csg-icon-72", CSG_MODEL_ICON_PARITY, "0 0 400 400",
		"M11.5,335.8C13.9,298.9 89.8,279.4 155.6,278.8C173.7,274.8 180.7,282.1 177.8,298.3C175.4,302.8 178.5,306 189.4,308C209.6,311.7 229.6,315.6 225.8,332.3C226.4,356.2 171.4,366.8 115.2,365.5C51.4,366 9.4,356.1 11.5,335.8Z",
		"#909bf5",
		"web/ui/brand/svg/darkmatter-logo.svg; captured sprite csg-icon-72"
	},
	[CSG_FAMILY_GOOGLE] = {
		CSG_FAMILY_GOOGLE, "google", "Google Gemini",
		NULL, CSG_MODEL_ICON_DESIGN, "0 -960 960 960",
		"M480-100q-5.62,0-10.23-3.81t-6.62-9.81q-16.62-63.54-48.88-119.65T335.69-335.69T233.27-414.27T113.23-463.15q-5.62-2-9.42-6.62T100-480t3.81-10.23t9.42-6.62q63.92-16.62 120.04-48.88t102.42-78.58t78.58-102.42t48.88-120.04q2-5.62 6.42-9.42T480-860t10.12,3.81t6.12,9.42q17.23,63.92 49.5,120.04t78.58,102.42t102.42,78.58t120.04,48.88q5.62,2 9.42,6.62T860-480t-3.81,10.23t-9.42,6.62q-63.92,16.62-120.04,48.88T624.31-335.69T545.73-233.27T496.85-113.62q-2,6-6.62,9.81T480-100Z",
		CSG_MODELPOP_GEMINI_STOP_6,
		"Gemini palette #b668a4/#994b75/#caaa6f/#4cbd9f/#3990f9/#3884f4; ModelProvider.GOOGLE"
	},
	[CSG_FAMILY_ANTHROPIC] = {
		CSG_FAMILY_ANTHROPIC, "anthropic", "Anthropic Claude",
		NULL, CSG_MODEL_ICON_DESIGN, "0 -960 960 960",
		"M740-616.16L697.69-710l-93.84-42.31l93.84-42.31L740-888.46l42.31,93.84l93.84,42.31L782.31-710L740-616.16Zm0,544.61l-42.31-93.84l-93.84-42.31L697.69-250L740-343.84L782.31-250l93.84,42.31l-93.84,42.31L740-71.54ZM355.38-208.47L270.77-395.39L83.85-480l186.92-84.61l84.61-186.92L440-564.61L626.92-480L440-395.39L355.38-208.47Zm0-145.53l40-86l86-40l-86-40l-40-86l-40,86l-86,40l86,40l40,86Zm0-126Z",
		"#d97757",
		"main.js AutoAwesomeIcon @2952351; ModelProvider.ANTHROPIC"
	},
	[CSG_FAMILY_OPENAI] = {
		CSG_FAMILY_OPENAI, "openai", "OpenAI GPT",
		NULL, CSG_MODEL_ICON_DESIGN, "0 -960 960 960",
		"M162.12-82.12Q130-114.23 130-160t32.12-77.88T240-270q12.85,0 25.23,3.19t23.38,8.58l79.31-98.69Q343-384.08 333.54-417.69t-3.85-67.61L214.46-523.46q-15.08,24.23-39.73,38.85T120-470q-45.77,0-77.88-32.12T10-580t32.12-77.88T120-690t77.88,32.12T230-580q0,3.54-0.19,5.92t-0.19,4.77l114.85,39.92Q361-560 389.89-581.92t66.27-28.15V-732.85q-38.62-9.08-62.38-39.04T370-840q0-45.77 32.12-77.88T480-950t77.88,32.12T590-840q0,38.15-24.08,68.11t-62.08,39.04v122.77q37.38,6.23 66.08,28.15t45.61,52.54l114.85-39.92q-0.38-2.77-0.38-4.96t0-5.73q0-45.77 32.12-77.88T840-690t77.88,32.12T950-580t-32.12,77.88T840-470q-30.08,0-55.04-14.62t-39.42-38.85L630.31-485.31q5.62,34-3.85,67.31t-34.38,60.69l79.31,98.08q11-5 23.38-7.88T720-270q45.77,0 77.88,32.12T830-160T797.88-82.12T720-50T642.12-82.12T610-160q0-18.85 6.12-36.38t18.27-32.15L555.08-328Q521-307.69 479.88-307.69T404.31-328l-78.69,99.46q11.77,14.62 18.08,32.15T350-160q0,45.77-32.12,77.88T240-50T162.12-82.12Z",
		"#10a37f",
		"main.js HubIcon @3033984; ModelProvider.OPENAI"
	},
	[CSG_FAMILY_DEEPSEEK] = {
		CSG_FAMILY_DEEPSEEK, "deepseek", "DeepSeek",
		NULL, CSG_MODEL_ICON_DESIGN, "0 -960 960 960",
		"M200-140q-38.27,0-54.4-34.15t7.79-63.54L380-513.08V-760H332.31q-12.75,0-21.37-8.63t-8.62-21.38t8.62-21.37T332.31-820H627.69q12.75,0 21.37,8.63t8.62,21.38t-8.62,21.37T627.69-760H580v246.92L806.61-237.69q23.92,29.38 7.79,63.54T760-140H200Zm0-60H760L520-492V-760H440v268L200-200ZM480-480Z",
		"#4d6bfe",
		"main.js ScienceIcon @3096018; ModelProvider.DEEPSEEK"
	},
	[CSG_FAMILY_GLM] = {
		CSG_FAMILY_GLM, "glm", "GLM",
		NULL, CSG_MODEL_ICON_DESIGN, "0 -960 960 960",
		"M332.5-129.96q-69.35-29.96-120.96-81.58T129.96-332.5T100-480.31t29.96-147.5t81.58-120.65T332.5-830.04T480.31-860t147.5,29.96t120.65,81.58t81.58,120.65T860-480.31T830.04-332.5T748.46-211.54T627.81-129.96T480.31-100T332.5-129.96Z",
		"#3b82f6",
		"main.js LanguageIcon @3047102; ModelProvider.GLM"
	},
	[CSG_FAMILY_KIMI] = {
		CSG_FAMILY_KIMI, "kimi", "Kimi",
		NULL, CSG_MODEL_ICON_DESIGN, "0 -960 960 960",
		"M263-161.54l57.31-246.77L128.85-574.23l252.61-21.92L480-828.84l98.54,232.69l252.61,21.92L639.69-408.31L697-161.54L480-292.46L263-161.54Z",
		"#a855f7",
		"main.js StarFillIcon @3113402; ModelProvider.KIMI"
	},
	[CSG_FAMILY_XAI] = {
		CSG_FAMILY_XAI, "xai", "xAI Grok",
		NULL, CSG_MODEL_ICON_DESIGN, "0 -960 960 960",
		"M422-232L629-480H469l29-227L313-440H452L422-232ZM343.08-102.31l40-277.69h-185L527.69-855.77h49.23L537.31-540h220l-365,437.69H343.08ZM471-470Z",
		"#e5e7eb",
		"main.js BoltIcon @2954663; ModelProvider.XAI"
	},
	[CSG_FAMILY_MINIMAX] = {
		CSG_FAMILY_MINIMAX, "minimax", "MiniMax",
		NULL, CSG_MODEL_ICON_DESIGN, "0 -960 960 960",
		"M390-136.16q-47.92,0-82.42-33.19t-37.96-80.5q-55-8.38-91.54-50.31t-36.54-98.31q0-19.69 5.12-38.91T162-473.46q-12.15-17.62-18.23-38.11t-6.08-43.04q0-57.56 37.88-99.55T269.39-703q-0.38-1.54-0.38-3.08t0-3.46q1.85-48.31 36.96-81.69T390-824.61q27.54,0 49.08,10.77T480-783.38q19.15-19.69 40.62-30.46T570-824.61q48.38,0 83.27,33.27T690-710.15q0,1.92 0,3.46t-0.38,3.08q55.92,6.85 94.31,48.96t38.38,100.04q0,22.55-6.27,43.04t-18.42,38.11q10.23,16.85 15.54,36.07t5.31,38.93q0,57.38-36.85,99t-92.23,49.62q-3.46,47.31-37.46,80.5T570-136.16q-27.69,0-49.27-10.46T480-177.16q-19.77,20.08-41.23,30.54T390-136.16Z",
		"#f97316",
		"main.js NeurologyIcon @3068860; CSG_PROVIDER_MINIMAX_CODE"
	},
	[CSG_FAMILY_OPENCODE] = {
		CSG_FAMILY_OPENCODE, "opencode", "OpenCode",
		NULL, CSG_MODEL_ICON_DESIGN, "0 -960 960 960",
		"M240-294.23L54.23-480L240-665.77L282.15-624L138.77-480L282.15-336L240-294.23ZM411.46-160.69l-56.77-17.85L548.54-799.31l57.15,17.85L411.46-160.69ZM720-294.23L677.85-336L821.23-480L677.85-624L720-665.77L905.77-480L720-294.23Z",
		"#22c55e",
		"main.js CodeXmlIcon @2973491; CSG_PROVIDER_OPENCODE"
	},
	[CSG_FAMILY_FREEBUFF] = {
		CSG_FAMILY_FREEBUFF, "freebuff", "Freebuff",
		NULL, CSG_MODEL_ICON_DESIGN, "0 -960 960 960",
		"M216.77-535.15l88,37.23q16.31-32.62 34.77-63.04t40.69-59.89l-58.69-11.38q-3.08-0.77-5.96,0.19t-5.19,3.27l-93.62,93.62Zm135.85,74.92l113.62,113q44.69-18.69 92.69-51.69t91.15-76.15q67.31-67.31 104.11-146.65T790.61-785q-83.92-0.38-163.39,36.42T480.46-644.46q-43.15,43.15-76.15,91.35t-51.69,92.88Z",
		"#eab308",
		"main.js RocketLaunchIcon @3092577; CSG_PROVIDER_FREEBUFF"
	},
	[CSG_FAMILY_QWEN] = {
		CSG_FAMILY_QWEN, "qwen", "Qwen",
		NULL, CSG_MODEL_ICON_DESIGN, "0 -960 960 960",
		"M450-177.23V-462.77L200-607.54v278.62q0,3.08 1.54,5.77t4.62,4.62L450-177.23Zm60,0L753.85-318.54q3.08-1.92 4.62-4.62t1.54-5.77V-607.54L510-462.77v285.54ZM480-514.46L727-657.23L486.15-796.54q-3.08-1.92-6.15-1.92t-6.15,1.92L233-657.23L480-514.46Z",
		"#6366f1",
		"main.js DeployedCodeIcon @2984201; Custom API Qwen"
	},
	[CSG_FAMILY_MISTRAL] = {
		CSG_FAMILY_MISTRAL, "mistral", "Mistral",
		NULL, CSG_MODEL_ICON_DESIGN, "0 -960 960 960",
		"M260-180q-82.92,0-141.46-57.61T60-378.15q0-73.38 47-130.54t119.92-67.61Q246.15-666 317.12-723T480-780q108.54,0 184.27,75.73T740-520v20h12.31q63.23,4.92 105.46,50.85T900-340q0,66.92-46.54,113.46T740-180H260Z",
		"#f59e0b",
		"main.js CloudIcon @2971924; Custom API Mistral"
	},
	[CSG_FAMILY_LLAMA] = {
		CSG_FAMILY_LLAMA, "llama", "Meta Llama",
		NULL, CSG_MODEL_ICON_DESIGN, "0 -960 960 960",
		"M180-140V-320.85q0-29.84 21.24-51.03t51.07-21.19H707.69q29.83,0 51.07,21.24T780-320.77V-140H180ZM365.77-448.46q-77.09,0-131.43-54.34T180-634.23t54.34-131.43T365.77-820H594.23q77.09,0 131.43,54.34T780-634.23T725.66-502.8T594.23-448.46H365.77Z",
		"#0ea5e9",
		"main.js Robot2Icon @3091225; Custom API Meta Llama"
	},
	[CSG_FAMILY_PUTER] = {
		CSG_FAMILY_PUTER, "puter", "Puter",
		NULL, CSG_MODEL_ICON_DESIGN, "0 -960 960 960",
		"M260-180q-82.92,0-141.46-57.61T60-378.15q0-73.38 47-130.54t119.92-67.61Q246.15-666 317.12-723T480-780q108.54,0 184.27,75.73T740-520v20h12.31q63.23,4.92 105.46,50.85T900-340q0,66.92-46.54,113.46T740-180H260Z",
		"#38bdf8",
		"CloudIcon; Puter free-in-browser provider"
	}
};

/*
 * Default free-in-browser Puter model fallback list matching
 * web/ui/modelpop/modelpop.js and web/ui/providers/puter_provider.js.
 */
static const csg_modelpop_puter_model_t k_puter_default_models[CSG_MODELPOP_PUTER_MODEL_COUNT] = {
	{
		"gpt-5-nano", "puter:gpt-5-nano", "GPT-5 Nano",
		"Puter", "Free", CSG_FAMILY_OPENAI, true
	},
	{
		"gpt-4o", "puter:gpt-4o", "GPT-4o",
		"Puter", "Free", CSG_FAMILY_OPENAI, true
	},
	{
		"claude-sonnet-4-5", "puter:claude-sonnet-4-5", "Claude Sonnet 4.5",
		"Puter", "Free", CSG_FAMILY_ANTHROPIC, true
	},
	{
		"gemini-2.5-flash", "puter:gemini-2.5-flash", "Gemini 2.5 Flash",
		"Puter", "Free", CSG_FAMILY_GOOGLE, true
	},
	{
		"deepseek-chat", "puter:deepseek-chat", "DeepSeek Chat",
		"Puter", "Free", CSG_FAMILY_DEEPSEEK, true
	}
};

/*
 * Built-in model rows from parity/dom/menus/05_model_picker.json,
 * web/ui/menus/captures/05_model_picker_submenu.json, and
 * agentic-patches/patches/antigravity/ (Gemini Carbon, Kali Catgirl/Neon/Helium).
 */
static const csg_modelpop_builtin_model_t k_builtin_models[9] = {
	{
		"gemini-neon", "Gemini Neon", "Medium", "New",
		CSG_FAMILY_GOOGLE, CSG_PROVIDER_ANTIGRAVITY, NULL,
		false, true, false,
		695.0f, 720.0f, 344.0f, 24.0f, 606u, EV_MODEL_GEMINI_NEON
	},
	{
		"gemini-carbon", "Gemini Carbon", "Medium", "New",
		CSG_FAMILY_GOOGLE, CSG_PROVIDER_AI_STUDIO, NULL,
		false, true, false,
		695.0f, 720.0f, 344.0f, 24.0f, 606u, EV_MODEL_GEMINI_NEON
	},
	{
		"orchestrator-gemini-neon-medium", "Orchestrator", "Gemini Neon Medium", "New",
		CSG_FAMILY_ANTIGRAVITY, CSG_PROVIDER_ANTIGRAVITY, "csg-icon-72",
		true, true, true,
		695.0f, 745.0f, 344.0f, 24.0f, 607u, EV_MODEL_ORCHESTRATOR
	},
	{
		"claude-sonnet-5-5", "Claude Sonnet 5.5", "Medium", NULL,
		CSG_FAMILY_ANTHROPIC, CSG_PROVIDER_CLAUDE_CODE, NULL,
		false, true, false,
		695.0f, 770.0f, 344.0f, 24.0f, 608u, EV_MODEL_CLAUDE_SONNET
	},
	{
		"gemini-helium", "Gemini Helium", "Medium", "New",
		CSG_FAMILY_GOOGLE, CSG_PROVIDER_ANTIGRAVITY, NULL,
		false, true, false,
		695.0f, 795.0f, 344.0f, 24.0f, 609u, EV_MODEL_GEMINI_HELIUM
	},
	{
		"gemini-hydrogen", "Gemini Hydrogen", "Medium", NULL,
		CSG_FAMILY_GOOGLE, CSG_PROVIDER_ANTIGRAVITY, NULL,
		false, true, false,
		695.0f, 820.0f, 344.0f, 24.0f, 610u, EV_MODEL_GEMINI_HYDRO
	},
	{
		"persona:kali-catgirl@minimax:MiniMax-M3.1-Flash", "Kali Catgirl", "MiniMax M3.1 Flash Medium", "New",
		CSG_FAMILY_MINIMAX, CSG_PROVIDER_MINIMAX_CODE, NULL,
		false, true, false,
		695.0f, 845.0f, 344.0f, 24.0f, 610u, EV_MODEL_GEMINI_HYDRO
	},
	{
		"persona:kali-neon@minimax:MiniMax-M4", "Kali Neon", "MiniMax M4 Medium", "New",
		CSG_FAMILY_MINIMAX, CSG_PROVIDER_MINIMAX_CODE, NULL,
		false, true, false,
		695.0f, 870.0f, 344.0f, 24.0f, 610u, EV_MODEL_GEMINI_HYDRO
	},
	{
		"persona:kali-helium@minimax:MiniMax-M3.1-Flash", "Kali Helium", "MiniMax M3.1 Flash Medium", "New",
		CSG_FAMILY_MINIMAX, CSG_PROVIDER_MINIMAX_CODE, NULL,
		false, true, false,
		695.0f, 895.0f, 344.0f, 24.0f, 610u, EV_MODEL_GEMINI_HYDRO
	}
};

/*
 * Captured execution mode rows from parity/dom/menus/diffs/10_execution_mode_menu.json.
 */
static const csg_modelpop_exec_mode_t k_exec_modes[CSG_EXEC_MODE_COUNT] = {
	[CSG_EXEC_MODE_REQUEST_REVIEW] = {
		CSG_EXEC_MODE_REQUEST_REVIEW, "request-review", "Request Review",
		"Run commands in sandbox; ask before sensitive operations.", NULL, false,
		985.0f, 764.0f, 396.0f, 47.0f, 622u, EV_EXEC_REQUEST_REVIEW
	},
	[CSG_EXEC_MODE_AUTO] = {
		CSG_EXEC_MODE_AUTO, "auto", "Auto",
		"Automatically decide if commands run.", NULL, false,
		985.0f, 811.0f, 396.0f, 47.0f, 623u, EV_EXEC_AUTO
	},
	[CSG_EXEC_MODE_TURBO] = {
		CSG_EXEC_MODE_TURBO, "turbo", "Turbo",
		"Run all commands without restrictions.", "From settings", true,
		985.0f, 858.0f, 396.0f, 47.0f, 624u, EV_EXEC_TURBO
	}
};

/*
 * Static const seed table reflecting the 17 imported custom models including
 * Kali Catgirl from agentic-patches DEFAULT_PERSONA_ORDER
 * (12 minimax-code, 1 opencode, 4 antigravity).
 * Live runtime replaces/merges this via csg_modelpop_sync_from_adapter().
 */
static const csg_modelpop_seed_model_t k_default_detected_models[17] = {
	{
		"persona:kali-beta@minimax:MiniMax-M3.1-Flash",
		"Kali Beta (MiniMax M3.1 Flash)",
		"API_PROVIDER_GOOGLE_GEMINI",
		CSG_FAMILY_MINIMAX, CSG_PROVIDER_MINIMAX_CODE, NULL, true
	},
	{
		"persona:kali-catgirl@minimax:MiniMax-M3.1-Flash",
		"Kali Catgirl (MiniMax M3.1 Flash)",
		"API_PROVIDER_GOOGLE_GEMINI",
		CSG_FAMILY_MINIMAX, CSG_PROVIDER_MINIMAX_CODE, NULL, true
	},
	{
		"persona:kali-epsilon@minimax:MiniMax-M3.1-Flash",
		"Kali Epsilon (MiniMax M3.1 Flash)",
		"API_PROVIDER_GOOGLE_GEMINI",
		CSG_FAMILY_MINIMAX, CSG_PROVIDER_MINIMAX_CODE, NULL, true
	},
	{
		"persona:kali-gamma@minimax:MiniMax-M3.1-Flash",
		"Kali Gamma (MiniMax M3.1 Flash)",
		"API_PROVIDER_GOOGLE_GEMINI",
		CSG_FAMILY_MINIMAX, CSG_PROVIDER_MINIMAX_CODE, NULL, true
	},
	{
		"persona:kali-helium@minimax:MiniMax-M3.1-Flash",
		"Kali Helium (MiniMax M3.1 Flash)",
		"API_PROVIDER_GOOGLE_GEMINI",
		CSG_FAMILY_MINIMAX, CSG_PROVIDER_MINIMAX_CODE, NULL, true
	},
	{
		"persona:kali-neon@minimax:MiniMax-M4",
		"Kali Neon (MiniMax M4)",
		"API_PROVIDER_GOOGLE_GEMINI",
		CSG_FAMILY_MINIMAX, CSG_PROVIDER_MINIMAX_CODE, NULL, true
	},
	{
		"persona:raw@chatgpt:gpt-6-luna",
		"GPT-6 Luna",
		"API_PROVIDER_GOOGLE_GEMINI",
		CSG_FAMILY_OPENAI, CSG_PROVIDER_ANTIGRAVITY, NULL, true
	},
	{
		"persona:raw@chatgpt:gpt-6.1-terra",
		"GPT-6.1 Terra",
		"API_PROVIDER_GOOGLE_GEMINI",
		CSG_FAMILY_OPENAI, CSG_PROVIDER_ANTIGRAVITY, NULL, true
	},
	{
		"persona:raw@chatgpt:gpt-6.2-sol",
		"GPT-6.2 Sol",
		"API_PROVIDER_GOOGLE_GEMINI",
		CSG_FAMILY_OPENAI, CSG_PROVIDER_ANTIGRAVITY, NULL, true
	},
	{
		"persona:raw@chatgpt:gpt-6.3-astra",
		"GPT-6.3 Astra",
		"API_PROVIDER_GOOGLE_GEMINI",
		CSG_FAMILY_OPENAI, CSG_PROVIDER_ANTIGRAVITY, NULL, true
	},
	{
		"persona:raw@minimax:DeepSeek-Flash",
		"DeepSeek Flash",
		"API_PROVIDER_GOOGLE_GEMINI",
		CSG_FAMILY_DEEPSEEK, CSG_PROVIDER_MINIMAX_CODE, NULL, true
	},
	{
		"persona:raw@minimax:MiniMax-M2.5",
		"MiniMax M2.5",
		"API_PROVIDER_GOOGLE_GEMINI",
		CSG_FAMILY_MINIMAX, CSG_PROVIDER_MINIMAX_CODE, NULL, true
	},
	{
		"persona:raw@minimax:MiniMax-M2.7",
		"MiniMax M2.7",
		"API_PROVIDER_GOOGLE_GEMINI",
		CSG_FAMILY_MINIMAX, CSG_PROVIDER_MINIMAX_CODE, NULL, true
	},
	{
		"persona:raw@minimax:MiniMax-M3",
		"MiniMax M3",
		"API_PROVIDER_GOOGLE_GEMINI",
		CSG_FAMILY_MINIMAX, CSG_PROVIDER_MINIMAX_CODE, NULL, true
	},
	{
		"persona:raw@minimax:MiniMax-M3.1-Flash",
		"MiniMax M3.1 Flash",
		"API_PROVIDER_GOOGLE_GEMINI",
		CSG_FAMILY_MINIMAX, CSG_PROVIDER_MINIMAX_CODE, NULL, true
	},
	{
		"persona:raw@minimax:MiniMax-M4",
		"MiniMax M4",
		"API_PROVIDER_GOOGLE_GEMINI",
		CSG_FAMILY_MINIMAX, CSG_PROVIDER_MINIMAX_CODE, NULL, true
	},
	{
		"persona:raw@opencode:deepseek-v4.1-flash-free",
		"DeepSeek V4.1 Flash 1214 Free",
		"API_PROVIDER_GOOGLE_GEMINI",
		CSG_FAMILY_DEEPSEEK, CSG_PROVIDER_OPENCODE, NULL, true
	}
};

/*
 * Static const VDOM nodes for csg_vdom_mount_surface().
 * Exact rects from parity/dom/geometry.json, 05_model_picker.json,
 * 10_execution_mode_menu.json, and 05_model_picker_submenu.json.
 */
static const csg_uikit_node_t k_modelpop_nodes[] = {
	/* 600: Root modelpop overlay layer (viewport 1829x983) */
	{
		600u, 0u, "div", "csg-modelpop-root",
		"csg-modelpop-root", NULL,
		0.0f, 0.0f, 1829.0f, 983.0f, 0u, 0u
	},
	/* 601: Model selector trigger button (geom[865], controls[80]) */
	{
		601u, 600u, "button", "csg-model-selector-trigger",
		"flex cursor-pointer items-center h-7 gap-1 rounded-full pl-2 pr-1 text-sm text-secondary-foreground",
		"Orchestrator Gemini Neon Medium",
		690.0f, 916.0f, 227.7f, 28.0f, EV_MODEL_TRIGGER,
		(uint8_t)(CSG_MODELPOP_EV_CLICK | CSG_MODELPOP_EV_OPEN)
	},
	/* 602: Model picker overlay surface (05_model_picker.json: 690,716,354,196; submenu capture: 690,690,354,222) */
	{
		602u, 600u, "div", "csg-model-selector-panel",
		"agy-overlay surface-glass bg-card text-foreground rounded-[10px] border border-border shadow-md",
		NULL,
		690.0f, 690.0f, 354.0f, 222.0f, 0u, CSG_MODELPOP_EV_KEYDOWN
	},
	/* 603: Model picker header row (model-selector-header) */
	{
		603u, 602u, "div", "csg-model-selector-header",
		"flex items-center justify-between gap-2 text-sm px-2 pb-1 text-muted-foreground font-medium",
		"Model",
		695.0f, 695.0f, 344.0f, 24.0f, 0u, 0u
	},
	/* 604: Header refresh button (model-selector-header-refresh) */
	{
		604u, 603u, "button", "csg-model-selector-refresh",
		"agy-button agy-button-icon-sm h-5 w-5 shrink-0 flex items-center justify-center rounded-md",
		"Refresh plan and quota",
		1011.0f, 695.0f, 20.0f, 20.0f, EV_MODEL_REFRESH, CSG_MODELPOP_EV_CLICK
	},
	/* 605: Scroll container (model-selector-scroll-container) */
	{
		605u, 602u, "div", "csg-model-selector-scroll",
		"flex min-h-0 flex-grow flex-col overflow-y-auto scrollbar-none gap-px pb-1 pt-0",
		NULL,
		695.0f, 720.0f, 344.0f, 124.0f, 0u, 0u
	},
	/* 606..610: 5 captured model rows */
	{
		606u, 605u, "div", "csg-model-row-gemini-neon",
		"agy-overlay-item flex items-center rounded-md py-1 gap-1.5 text-secondary-foreground justify-between",
		"Gemini Neon Medium New",
		695.0f, 720.0f, 344.0f, 24.0f, EV_MODEL_GEMINI_NEON,
		(uint8_t)(CSG_MODELPOP_EV_CLICK | CSG_MODELPOP_EV_HOVER)
	},
	{
		607u, 605u, "div", "csg-model-row-orchestrator",
		"agy-overlay-item flex items-center rounded-md py-1 gap-1.5 text-foreground justify-between",
		"Orchestrator Gemini Neon Medium New",
		695.0f, 745.0f, 344.0f, 24.0f, EV_MODEL_ORCHESTRATOR,
		(uint8_t)(CSG_MODELPOP_EV_CLICK | CSG_MODELPOP_EV_HOVER)
	},
	{
		608u, 605u, "div", "csg-model-row-claude-sonnet",
		"agy-overlay-item flex items-center rounded-md py-1 gap-1.5 text-secondary-foreground justify-between",
		"Claude Sonnet 5.5 Medium",
		695.0f, 770.0f, 344.0f, 24.0f, EV_MODEL_CLAUDE_SONNET,
		(uint8_t)(CSG_MODELPOP_EV_CLICK | CSG_MODELPOP_EV_HOVER)
	},
	{
		609u, 605u, "div", "csg-model-row-gemini-helium",
		"agy-overlay-item flex items-center rounded-md py-1 gap-1.5 text-secondary-foreground justify-between",
		"Gemini Helium Medium New",
		695.0f, 795.0f, 344.0f, 24.0f, EV_MODEL_GEMINI_HELIUM,
		(uint8_t)(CSG_MODELPOP_EV_CLICK | CSG_MODELPOP_EV_HOVER)
	},
	{
		610u, 605u, "div", "csg-model-row-gemini-hydrogen",
		"agy-overlay-item flex items-center rounded-md py-1 gap-1.5 text-secondary-foreground justify-between",
		"Gemini Hydrogen Medium",
		695.0f, 820.0f, 344.0f, 24.0f, EV_MODEL_GEMINI_HYDRO,
		(uint8_t)(CSG_MODELPOP_EV_CLICK | CSG_MODELPOP_EV_HOVER)
	},
	/* 611: Footer separator */
	{
		611u, 602u, "div", "csg-model-selector-sep",
		"h-px bg-border my-1 -mx-1", NULL,
		691.0f, 852.0f, 352.0f, 1.0f, 0u, 0u
	},
	/* 612: View Usage footer row (model-selector-view-usage) */
	{
		612u, 602u, "div", "csg-model-selector-view-usage",
		"agy-overlay-item flex items-center rounded-md py-1 gap-1.5 text-secondary-foreground justify-between",
		"View Usage",
		695.0f, 857.0f, 344.0f, 24.0f, EV_MODEL_VIEW_USAGE,
		(uint8_t)(CSG_MODELPOP_EV_CLICK | CSG_MODELPOP_EV_HOVER)
	},
	/* 613: Add/Manage Custom API Models trigger row (model-selector-add-custom-model) */
	{
		613u, 602u, "button", "csg-model-selector-add-custom",
		"agy-overlay-item flex items-center rounded-md py-1 gap-1.5 text-secondary-foreground justify-between",
		"Manage Custom API Models",
		695.0f, 883.0f, 344.0f, 24.0f, EV_MODEL_ADD_CUSTOM, CSG_MODELPOP_EV_CLICK
	},
	/* 614..619: Reasoning Effort submenu (side=right, align=start) */
	{
		614u, 600u, "div", "csg-effort-submenu",
		"agy-overlay surface-glass bg-card text-foreground rounded-[10px] border border-border shadow-md min-w-40 max-w-60 p-1",
		NULL,
		1048.0f, 720.0f, 176.0f, 124.0f, 0u, CSG_MODELPOP_EV_KEYDOWN
	},
	{
		615u, 614u, "div", "csg-effort-header",
		"flex select-none items-center justify-between gap-1.5 px-2 py-1 text-sm font-medium text-muted-foreground",
		"Reasoning Effort",
		1052.0f, 724.0f, 168.0f, 24.0f, EV_EFFORT_INFO, CSG_MODELPOP_EV_CLICK
	},
	{
		616u, 614u, "div", "csg-effort-low",
		"agy-overlay-item flex items-center rounded-md py-1 px-2 text-sm",
		"Low",
		1052.0f, 749.0f, 168.0f, 22.0f, EV_EFFORT_LOW, CSG_MODELPOP_EV_CLICK
	},
	{
		617u, 614u, "div", "csg-effort-medium",
		"agy-overlay-item flex items-center rounded-md py-1 px-2 text-sm",
		"Medium",
		1052.0f, 772.0f, 168.0f, 22.0f, EV_EFFORT_MEDIUM, CSG_MODELPOP_EV_CLICK
	},
	{
		618u, 614u, "div", "csg-effort-high",
		"agy-overlay-item flex items-center rounded-md py-1 px-2 text-sm",
		"High",
		1052.0f, 795.0f, 168.0f, 22.0f, EV_EFFORT_HIGH, CSG_MODELPOP_EV_CLICK
	},
	{
		619u, 614u, "div", "csg-effort-max",
		"agy-overlay-item flex items-center rounded-md py-1 px-2 text-sm",
		"Max",
		1052.0f, 818.0f, 168.0f, 22.0f, EV_EFFORT_MAX, CSG_MODELPOP_EV_CLICK
	},
	/* 620..624: Execution mode trigger & Local Permissions menu (10_execution_mode_menu.json) */
	{
		620u, 600u, "button", "csg-exec-mode-trigger",
		"flex cursor-pointer items-center h-7 gap-1 rounded-full pl-2 pr-1 text-sm text-secondary-foreground",
		"Turbo",
		1307.3f, 916.0f, 78.7f, 28.0f, EV_EXEC_TRIGGER,
		(uint8_t)(CSG_MODELPOP_EV_CLICK | CSG_MODELPOP_EV_OPEN)
	},
	{
		621u, 600u, "div", "csg-exec-mode-menu",
		"agy-overlay surface-glass bg-card text-foreground rounded-[10px] border border-border shadow-md p-1",
		"Local Permissions",
		980.0f, 737.0f, 406.0f, 173.0f, 0u, CSG_MODELPOP_EV_KEYDOWN
	},
	{
		622u, 621u, "div", "csg-exec-request-review",
		"agy-overlay-item flex flex-col rounded-md px-2 py-1.5",
		"Request Review",
		985.0f, 764.0f, 396.0f, 47.0f, EV_EXEC_REQUEST_REVIEW, CSG_MODELPOP_EV_CLICK
	},
	{
		623u, 621u, "div", "csg-exec-auto",
		"agy-overlay-item flex flex-col rounded-md px-2 py-1.5",
		"Auto",
		985.0f, 811.0f, 396.0f, 47.0f, EV_EXEC_AUTO, CSG_MODELPOP_EV_CLICK
	},
	{
		624u, 621u, "div", "csg-exec-turbo",
		"agy-overlay-item flex flex-col rounded-md px-2 py-1.5",
		"Turbo",
		985.0f, 858.0f, 396.0f, 47.0f, EV_EXEC_TURBO, CSG_MODELPOP_EV_CLICK
	},
	/* 625..632: VSCode-style Custom API Auto-Detect Add/Remove Popup */
	{
		625u, 600u, "div", "csg-custom-model-popup",
		"agy-overlay surface-glass bg-card text-foreground rounded-[12px] border border-border shadow-md",
		"Custom API Models",
		595.0f, 246.0f, 640.0f, 480.0f, 0u, CSG_MODELPOP_EV_KEYDOWN
	},
	{
		626u, 625u, "input", "csg-custom-model-filter",
		"agy-opencode-filter-input",
		"Filter detected models by name, family, or provider",
		611.0f, 302.0f, 608.0f, 32.0f, EV_MODEL_FILTER_INPUT, CSG_MODELPOP_EV_INPUT
	},
	{
		627u, 625u, "div", "csg-custom-model-checklist",
		"agy-opencode-checklist",
		NULL,
		611.0f, 346.0f, 608.0f, 260.0f, 0u, 0u
	},
	{
		628u, 625u, "button", "csg-custom-model-detect",
		"agy-opencode-action-btn bg-secondary text-foreground",
		"Auto-Detect Models",
		611.0f, 620.0f, 148.0f, 28.0f, EV_MODEL_DETECT_ALL, CSG_MODELPOP_EV_CLICK
	},
	{
		629u, 625u, "button", "csg-custom-model-add",
		"agy-opencode-action-btn bg-primary text-primary-foreground",
		"Add Selected",
		960.0f, 620.0f, 118.0f, 28.0f, EV_MODEL_ADD_CUSTOM, CSG_MODELPOP_EV_CLICK
	},
	{
		630u, 625u, "button", "csg-custom-model-remove",
		"agy-opencode-action-btn bg-secondary text-secondary-foreground",
		"Remove Selected",
		1086.0f, 620.0f, 133.0f, 28.0f, EV_MODEL_REMOVE_CUSTOM, CSG_MODELPOP_EV_CLICK
	},
	{
		631u, 625u, "form", "csg-api-keys-form",
		"flex items-center gap-2 rounded-lg border border-border bg-muted px-2 py-1",
		"Custom API Endpoint & Key",
		611.0f, 662.0f, 608.0f, 44.0f, EV_API_KEY_SUBMIT, CSG_MODELPOP_EV_SUBMIT
	},
	{
		632u, 625u, "button", "csg-custom-model-close",
		"agy-button agy-button-icon-sm",
		"Close",
		1199.0f, 260.0f, 24.0f, 24.0f, EV_POPUP_CLOSE, CSG_MODELPOP_EV_CLICK
	},
	/* 633..655: Canonical stock data-testid anchors matching web/ui/modelpop/ 1:1 */
	{ 633u, 600u, "button", "model-selector-trigger-label", "csg-modelpop-trigger", NULL, 690.0f, 916.0f, 227.7f, 28.0f, 0u, 0u },
	{ 634u, 600u, "div", "model-selector-panel", "agy-overlay surface-glass", NULL, 690.0f, 690.0f, 354.0f, 222.0f, 0u, 0u },
	{ 635u, 602u, "div", "model-selector-header", "csg-model-picker-header", NULL, 695.0f, 695.0f, 344.0f, 24.0f, 0u, 0u },
	{ 636u, 603u, "button", "model-selector-header-refresh", "csg-model-picker-icon-btn", NULL, 1011.0f, 695.0f, 20.0f, 20.0f, 0u, 0u },
	{ 637u, 602u, "div", "model-selector-scroll-container", "csg-model-picker-scroll", NULL, 695.0f, 720.0f, 344.0f, 124.0f, 0u, 0u },
	{ 638u, 605u, "button", "model-selector-effort-group-row", "agy-overlay-item", NULL, 695.0f, 720.0f, 344.0f, 24.0f, 0u, 0u },
	{ 639u, 605u, "button", "model-selector-orchestrator", "agy-overlay-item", NULL, 695.0f, 745.0f, 344.0f, 24.0f, 0u, 0u },
	{ 640u, 605u, "span", "model-selector-icon", "csg-family-icon agy-model-logo", NULL, 703.0f, 725.0f, 14.0f, 14.0f, 0u, 0u },
	{ 641u, 605u, "span", "model-selector-row-label", "csg-model-row-label", NULL, 723.0f, 723.0f, 77.77f, 18.0f, 0u, 0u },
	{ 642u, 605u, "button", "model-selector-custom-item", "agy-overlay-item", NULL, 695.0f, 854.0f, 344.0f, 24.0f, 0u, 0u },
	{ 643u, 602u, "button", "model-selector-view-usage", "agy-overlay-item", NULL, 695.0f, 857.0f, 344.0f, 24.0f, 0u, 0u },
	{ 644u, 602u, "button", "model-selector-add-custom-model", "agy-overlay-item", NULL, 695.0f, 883.0f, 344.0f, 24.0f, 0u, 0u },
	{ 645u, 600u, "div", "model-selector-effort-group", "agy-overlay surface-glass", NULL, 1048.0f, 720.0f, 176.0f, 124.0f, 0u, 0u },
	{ 646u, 614u, "div", "model-selector-effort-header", "csg-model-picker-header", NULL, 1052.0f, 724.0f, 168.0f, 24.0f, 0u, 0u },
	{ 647u, 615u, "span", "model-selector-effort-info", "csg-effort-info", NULL, 1199.0f, 726.0f, 13.0f, 20.0f, 0u, 0u },
	{ 648u, 614u, "button", "model-selector-effort-option", "agy-overlay-item", NULL, 1052.0f, 749.0f, 168.0f, 22.0f, 0u, 0u },
	{ 649u, 600u, "div", "execution-mode-menu", "agy-overlay surface-glass", NULL, 980.0f, 737.0f, 406.0f, 173.0f, 0u, 0u },
	{ 650u, 625u, "div", "custom-api-model-popup", "agy-overlay surface-glass", NULL, 595.0f, 246.0f, 640.0f, 480.0f, 0u, 0u },
	{ 651u, 625u, "div", "provider-resource-list", "csg-provider-pills", NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	{ 652u, 625u, "input", "provider-resource-filter", "agy-opencode-filter-input", NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	{ 653u, 625u, "form", "api-keys-form", "csg-api-key-form", NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	{ 654u, 625u, "span", "api-keys-status-badge", "agy-opencode-free-status", NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	{ 655u, 625u, "span", "model-selector-api-key-note", "csg-api-key-note", NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	{ 656u, 625u, "div", "model-selector-empty", "csg-model-empty", NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	/* 657..666: Remaining Wave 8 PARITY anchors (models-modes-0003, 0005..0011, 0014..0015) */
	{ 657u, 625u, "section", "api-keys-section", "csg-api-keys-section", NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	{ 658u, 600u, "button", "context-usage-indicator", "csg-context-usage-indicator", NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	{ 659u, 600u, "div", "context-usage-popover", "agy-overlay surface-glass", NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	{ 660u, 659u, "div", "context-usage-panel", "csg-context-usage-panel", NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	{ 661u, 602u, "div", "model-quota-panel", "csg-model-quota-panel", NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	{ 662u, 661u, "span", "model-quota-refreshing", "csg-model-quota-refreshing", NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	{ 663u, 605u, "span", "model-warning-icon", "csg-model-warning-icon", NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	{ 664u, 661u, "div", "models-quota-section", "csg-models-quota-section", NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	{ 665u, 664u, "circle", "quota-progress-circle", "csg-quota-progress-circle", NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	{ 666u, 614u, "div", "thinking-collapsible-content", "csg-thinking-collapsible-content", NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u }
};

/*
 * Exact Stock Dark CSS tokens from parity/css/custom_properties.json and
 * parity/css/stylesheets/live.css.
 */
static const csg_uikit_token_t k_modelpop_tokens[] = {
	{ "--card",                 "#131317" },
	{ "--foreground",           "#ffffff" },
	{ "--secondary",            "rgb(255 255 255 / 0.075)" },
	{ "--secondary-foreground", "#bcbdc6" },
	{ "--muted",                "rgb(255 255 255 / 0.042)" },
	{ "--muted-foreground",     "#87888f" },
	{ "--border",               "rgb(255 255 255 / 0.06)" },
	{ "--primary",              "#2f71e3" },
	{ "--primary-foreground",   "#ffffff" },
	{ "--warning",              "#f3c949" },
	{ "--error",                "#de5555" },
	{ "--radius-sm",            "4px" },
	{ "--radius-md",            "6px" },
	{ "--overlay-radius",       "12px" },
	{ "--overlay-backdrop",     "none" },
	{ "--overlay-shadow",       "rgba(255, 255, 255, 0.086) 0px 1px 0px 0px inset, rgba(0, 0, 0, 0.376) 0px 20px 44px -12px, rgba(0, 0, 0, 0.275) 0px 3px 10px -2px" }
};

static const csg_uikit_event_binding_t k_modelpop_events[] = {
	{ EV_MODEL_TRIGGER,       "click",   "modelpop.picker.toggle" },
	{ EV_MODEL_REFRESH,       "click",   "modelpop.quota.refresh" },
	{ EV_MODEL_GEMINI_NEON,   "click",   "modelpop.select.gemini-neon" },
	{ EV_MODEL_ORCHESTRATOR,  "click",   "modelpop.select.orchestrator" },
	{ EV_MODEL_CLAUDE_SONNET, "click",   "modelpop.select.claude-sonnet-5-5" },
	{ EV_MODEL_GEMINI_HELIUM, "click",   "modelpop.select.gemini-helium" },
	{ EV_MODEL_GEMINI_HYDRO,  "click",   "modelpop.select.gemini-hydrogen" },
	{ EV_MODEL_VIEW_USAGE,    "click",   "modelpop.usage.open" },
	{ EV_MODEL_ADD_CUSTOM,    "click",   "modelpop.custom.add" },
	{ EV_MODEL_EDIT_CUSTOM,   "click",   "modelpop.custom.edit" },
	{ EV_MODEL_REMOVE_CUSTOM, "click",   "modelpop.custom.remove" },
	{ EV_MODEL_DETECT_ALL,    "click",   "modelpop.custom.detect_all" },
	{ EV_MODEL_FILTER_INPUT,  "input",   "modelpop.custom.filter" },
	{ EV_EFFORT_INFO,         "click",   "modelpop.effort.info" },
	{ EV_EFFORT_LOW,          "click",   "modelpop.effort.low" },
	{ EV_EFFORT_MEDIUM,       "click",   "modelpop.effort.medium" },
	{ EV_EFFORT_HIGH,         "click",   "modelpop.effort.high" },
	{ EV_EFFORT_MAX,          "click",   "modelpop.effort.max" },
	{ EV_EXEC_TRIGGER,        "click",   "modelpop.exec.toggle" },
	{ EV_EXEC_REQUEST_REVIEW, "click",   "modelpop.exec.request_review" },
	{ EV_EXEC_AUTO,           "click",   "modelpop.exec.auto" },
	{ EV_EXEC_TURBO,          "click",   "modelpop.exec.turbo" },
	{ EV_API_KEY_SUBMIT,      "submit",  "modelpop.apikey.save" },
	{ EV_POPUP_CLOSE,         "click",   "modelpop.popup.close" },
	{ EV_SETTINGS_SYNC,       "csg:settings:models-sync", "modelpop.settings.sync" },
	{ EV_MODEL_LOCK_TOGGLE,   "click",   "modelpop.lock.toggle" }
};

static const csg_uikit_surface_t k_modelpop_surface = {
	"modelpop",
	k_modelpop_nodes,
	sizeof(k_modelpop_nodes) / sizeof(k_modelpop_nodes[0]),
	k_modelpop_tokens,
	sizeof(k_modelpop_tokens) / sizeof(k_modelpop_tokens[0]),
	k_modelpop_events,
	sizeof(k_modelpop_events) / sizeof(k_modelpop_events[0])
};

static const csg_uikit_modelpop_desc_t k_modelpop_desc = {
	CSG_UIKIT_MODELPOP_ABI_VERSION,
	1829.0f,
	983.0f,
	&k_modelpop_surface,
	k_family_icons,
	sizeof(k_family_icons) / sizeof(k_family_icons[0]),
	k_builtin_models,
	sizeof(k_builtin_models) / sizeof(k_builtin_models[0]),
	k_exec_modes,
	sizeof(k_exec_modes) / sizeof(k_exec_modes[0]),
	k_default_detected_models,
	sizeof(k_default_detected_models) / sizeof(k_default_detected_models[0])
};

const csg_uikit_surface_t *csg_uikit_modelpop_surface(void) {
	return &k_modelpop_surface;
}

const csg_uikit_modelpop_desc_t *csg_uikit_modelpop_descriptor(void) {
	return &k_modelpop_desc;
}

const csg_modelpop_puter_model_t *csg_modelpop_puter_defaults(size_t *out_count) {
	if (out_count) {
		*out_count = sizeof(k_puter_default_models) / sizeof(k_puter_default_models[0]);
	}
	return k_puter_default_models;
}

const csg_model_family_icon_t *csg_modelpop_family_get(csg_model_family_id_t id) {
	if ((int)id < 0 || id >= CSG_FAMILY_COUNT) {
		return &k_family_icons[CSG_FAMILY_UNSPECIFIED];
	}
	return &k_family_icons[id];
}

csg_model_family_id_t csg_modelpop_classify_family(
	const char       *model_name,
	const char       *display_name,
	csg_provider_id_t provider_id
) {
	const char *m = model_name ? model_name : "";
	const char *d = display_name ? display_name : "";

	if (contains_ci(m, "puter:") || contains_ci(m, "puter/")) {
		const char *inner = strchr(m, ':');
		if (!inner) {
			inner = strchr(m, '/');
		}
		if (inner && inner[1]) {
			csg_model_family_id_t inner_fam =
				csg_modelpop_classify_family(inner + 1, d, CSG_PROVIDER_COUNT);
			return inner_fam == CSG_FAMILY_UNSPECIFIED ? CSG_FAMILY_PUTER : inner_fam;
		}
		return CSG_FAMILY_PUTER;
	}
	if (contains_ci(m, "deepseek") || contains_ci(d, "deepseek")) {
		return CSG_FAMILY_DEEPSEEK;
	}
	if (contains_ci(m, "minimax") || contains_ci(d, "minimax")) {
		return CSG_FAMILY_MINIMAX;
	}
	if (contains_ci(m, "claude") || contains_ci(d, "claude") ||
	    contains_ci(m, "anthropic") || contains_ci(d, "anthropic")) {
		return CSG_FAMILY_ANTHROPIC;
	}
	if (contains_ci(m, "gemini") || contains_ci(d, "gemini")) {
		return CSG_FAMILY_GOOGLE;
	}
	if (contains_ci(m, "gpt") || contains_ci(d, "gpt") ||
	    contains_ci(m, "chatgpt") || contains_ci(m, "openai") ||
	    contains_ci(m, "o1-") || contains_ci(m, "o3-")) {
		return CSG_FAMILY_OPENAI;
	}
	if (contains_ci(m, "kimi") || contains_ci(d, "kimi") || contains_ci(m, "moonshot")) {
		return CSG_FAMILY_KIMI;
	}
	if (contains_ci(m, "glm") || contains_ci(d, "glm") || contains_ci(m, "zhipu")) {
		return CSG_FAMILY_GLM;
	}
	if (contains_ci(m, "grok") || contains_ci(d, "grok") || contains_ci(m, "xai")) {
		return CSG_FAMILY_XAI;
	}
	if (contains_ci(m, "qwen") || contains_ci(d, "qwen")) {
		return CSG_FAMILY_QWEN;
	}
	if (contains_ci(m, "mistral") || contains_ci(d, "mistral") || contains_ci(m, "codestral")) {
		return CSG_FAMILY_MISTRAL;
	}
	if (contains_ci(m, "llama") || contains_ci(d, "llama")) {
		return CSG_FAMILY_LLAMA;
	}
	if (contains_ci(m, "orchestrator") || contains_ci(d, "orchestrator") ||
	    contains_ci(m, "antigravity")) {
		return CSG_FAMILY_ANTIGRAVITY;
	}

	switch (provider_id) {
	case CSG_PROVIDER_ANTIGRAVITY:  return CSG_FAMILY_ANTIGRAVITY;
	case CSG_PROVIDER_GEMINI_CLI:
	case CSG_PROVIDER_AI_STUDIO:    return CSG_FAMILY_GOOGLE;
	case CSG_PROVIDER_CLAUDE_CODE:  return CSG_FAMILY_ANTHROPIC;
	case CSG_PROVIDER_MINIMAX_CODE: return CSG_FAMILY_MINIMAX;
	case CSG_PROVIDER_OPENCODE:     return CSG_FAMILY_OPENCODE;
	case CSG_PROVIDER_FREEBUFF:     return CSG_FAMILY_FREEBUFF;
	default:                        return CSG_FAMILY_UNSPECIFIED;
	}
}

const char *csg_modelpop_effort_label(csg_reasoning_effort_t effort) {
	switch (effort) {
	case CSG_EFFORT_LOW:    return "Low";
	case CSG_EFFORT_MEDIUM: return "Medium";
	case CSG_EFFORT_HIGH:   return "High";
	case CSG_EFFORT_MAX:    return "Max";
	default:                return "Medium";
	}
}

const csg_modelpop_exec_mode_t *csg_modelpop_exec_mode_get(csg_exec_mode_id_t mode) {
	if ((int)mode < 0 || mode >= CSG_EXEC_MODE_COUNT) {
		return &k_exec_modes[CSG_EXEC_MODE_TURBO];
	}
	return &k_exec_modes[mode];
}

void csg_modelpop_state_init(csg_modelpop_state_t *state) {
	if (!state) {
		return;
	}
	memset(state, 0, sizeof(*state));
	snprintf(state->selected_model_id, sizeof(state->selected_model_id),
	         "%s", "orchestrator-gemini-neon-medium");
	state->effort = CSG_EFFORT_MEDIUM;
	state->exec_mode = CSG_EXEC_MODE_TURBO;
	state->picker_open = false;
	state->exec_menu_open = false;
	state->custom_popup_open = false;
	state->sync_generation = 0u;
}

size_t csg_modelpop_sync_from_adapter(
	csg_modelpop_state_t              *state,
	const csg_custom_model_registry_t *reg
) {
	if (!state || !reg) {
		return 0u;
	}
	for (size_t i = 0; i < reg->count; ++i) {
		const csg_custom_model_entry_t *src = &reg->entries[i];
		if (!src->model_name[0]) {
			continue;
		}
		csg_modelpop_detected_model_t *existing = NULL;
		for (size_t j = 0; j < state->detected_count; ++j) {
			if (strcmp(state->detected[j].model_name, src->model_name) == 0) {
				existing = &state->detected[j];
				break;
			}
		}
		bool keep_enabled = existing ? existing->enabled : true;
		if (!existing) {
			if (state->detected_count >= CSG_MODELPOP_MAX_DETECTED) {
				break;
			}
			existing = &state->detected[state->detected_count++];
			memset(existing, 0, sizeof(*existing));
		}
		snprintf(existing->model_name, sizeof(existing->model_name), "%s", src->model_name);
		snprintf(existing->display_name, sizeof(existing->display_name), "%s",
		         src->display_name[0] ? src->display_name : src->model_name);
		snprintf(existing->api_provider, sizeof(existing->api_provider), "%s", src->api_provider);
		existing->provider_id = src->provider_id;
		existing->family_id = csg_modelpop_classify_family(
			existing->model_name,
			existing->display_name,
			existing->provider_id
		);
		const csg_model_family_icon_t *ficon = csg_modelpop_family_get(existing->family_id);
		existing->icon_id = ficon ? ficon->sprite_icon_id : NULL;
		existing->enabled = keep_enabled;
		existing->max_tokens = src->max_tokens;
		existing->max_output_tokens = src->max_output_tokens;
		existing->supports_images = src->supports_images;
		existing->supports_tool_calls = src->supports_tool_calls;
		existing->supports_thinking = src->supports_thinking;
	}
	state->sync_generation += 1u;
	return state->detected_count;
}

bool csg_modelpop_add_model(csg_modelpop_state_t *state, const char *model_name) {
	if (!state || !model_name || !model_name[0]) {
		return false;
	}
	for (size_t i = 0; i < state->detected_count; ++i) {
		if (strcmp(state->detected[i].model_name, model_name) == 0) {
			state->detected[i].enabled = true;
			state->sync_generation += 1u;
			return true;
		}
	}
	return false;
}

bool csg_modelpop_remove_model(csg_modelpop_state_t *state, const char *model_name) {
	if (!state || !model_name || !model_name[0]) {
		return false;
	}
	for (size_t i = 0; i < state->detected_count; ++i) {
		if (strcmp(state->detected[i].model_name, model_name) == 0) {
			state->detected[i].enabled = false;
			if (strcmp(state->selected_model_id, model_name) == 0) {
				snprintf(state->selected_model_id, sizeof(state->selected_model_id),
				         "%s", "orchestrator-gemini-neon-medium");
			}
			state->sync_generation += 1u;
			return true;
		}
	}
	return false;
}

const csg_modelpop_detected_model_t *csg_modelpop_find_detected(
	const csg_modelpop_state_t *state,
	const char                 *model_name
) {
	if (!state || !model_name || !model_name[0]) {
		return NULL;
	}
	for (size_t i = 0; i < state->detected_count; ++i) {
		if (strcmp(state->detected[i].model_name, model_name) == 0) {
			return &state->detected[i];
		}
	}
	return NULL;
}

size_t csg_modelpop_list_by_provider(
	const csg_modelpop_state_t           *state,
	csg_provider_id_t                     provider_id,
	const csg_modelpop_detected_model_t **out_items,
	size_t                                max_items
) {
	if (!state || !out_items || max_items == 0u) {
		return 0u;
	}
	size_t n = 0u;
	for (size_t i = 0; i < state->detected_count && n < max_items; ++i) {
		if (state->detected[i].provider_id == provider_id) {
			out_items[n++] = &state->detected[i];
		}
	}
	return n;
}

size_t csg_modelpop_count_enabled(const csg_modelpop_state_t *state) {
	if (!state) {
		return 0u;
	}
	size_t n = 0u;
	for (size_t i = 0; i < state->detected_count; ++i) {
		if (state->detected[i].enabled) {
			n += 1u;
		}
	}
	return n;
}

bool csg_modelpop_select_model(csg_modelpop_state_t *state, const char *model_id) {
	if (!state || !model_id || !model_id[0]) {
		return false;
	}
	for (size_t i = 0; i < sizeof(k_builtin_models) / sizeof(k_builtin_models[0]); ++i) {
		if (strcmp(k_builtin_models[i].id, model_id) == 0) {
			snprintf(state->selected_model_id, sizeof(state->selected_model_id), "%s", model_id);
			return true;
		}
	}
	if (strncmp(model_id, "orchestrator:", 13) == 0 && model_id[13] != '\0') {
		snprintf(state->selected_model_id, sizeof(state->selected_model_id), "%s", model_id);
		return true;
	}
	if (strncmp(model_id, "persona:kali-", 13) == 0 && strchr(model_id + 13, '@') != NULL) {
		snprintf(state->selected_model_id, sizeof(state->selected_model_id), "%s", model_id);
		return true;
	}
	if (strcmp(model_id, "raw@aistudio:gemini-4-carbon") == 0 ||
	    strcmp(model_id, "gemini-4-carbon") == 0) {
		snprintf(state->selected_model_id, sizeof(state->selected_model_id), "%s", model_id);
		return true;
	}
	const csg_modelpop_detected_model_t *det = csg_modelpop_find_detected(state, model_id);
	if (det && det->enabled) {
		snprintf(state->selected_model_id, sizeof(state->selected_model_id), "%s", model_id);
		return true;
	}
	for (size_t i = 0; i < sizeof(k_puter_default_models) / sizeof(k_puter_default_models[0]); ++i) {
		if (strcmp(k_puter_default_models[i].model_name, model_id) == 0 ||
		    strcmp(k_puter_default_models[i].id, model_id) == 0) {
			snprintf(state->selected_model_id, sizeof(state->selected_model_id),
			         "%s", k_puter_default_models[i].model_name);
			return true;
		}
	}
	return false;
}

void csg_modelpop_set_effort(csg_modelpop_state_t *state, csg_reasoning_effort_t effort) {
	if (!state || (int)effort < 0 || effort >= CSG_EFFORT_COUNT) {
		return;
	}
	state->effort = effort;
}

void csg_modelpop_set_exec_mode(csg_modelpop_state_t *state, csg_exec_mode_id_t mode) {
	if (!state || (int)mode < 0 || mode >= CSG_EXEC_MODE_COUNT) {
		return;
	}
	state->exec_mode = mode;
}
