#include "uikit/firejail/csg_uikit_firejail.h"

#include <string.h>

/* Event mask bit positions matching csg_dom_event_type_t in src/web/csg_vdom.h */
#define FJ_EV_MASK_CLICK  (1u << 1)
#define FJ_EV_MASK_SUBMIT (1u << 3)

#define FJ_CARD_CLS "csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border"
#define FJ_ROW_CLS  "csg-settings-row py-2.5 px-3.5 w-full bg-transparent flex justify-between gap-4 items-center"
#define FJ_SW_ROW   "csg-settings-row py-2.5 px-3.5 w-full bg-transparent flex justify-between gap-4 items-center csg-fj-row csg-fj-switch-row"
#define FJ_SW_CLS   "csg-switch relative inline-flex items-center rounded-full shrink-0 h-6 w-11 cursor-pointer"
#define FJ_FIELD_CLS "csg-fj-field-row"
#define FJ_INPUT_CLS "csg-settings-input w-full rounded-md border border-border bg-background px-2.5 py-1.5 text-sm text-foreground"
#define FJ_PILL_CLS  "csg-select-pill agy-button agy-button-sm inline-flex items-center justify-center rounded-full px-3 text-xs font-medium csg-fj-pill"
#define FJ_MODE_CLS  "csg-fj-mode-btn agy-button agy-button-sm inline-flex items-center justify-center rounded-full px-2.5 text-xs font-medium"

/*
 * Verbatim Material Symbols weight-300 icons copied byte-for-byte from
 * src/uikit/icons/csg_verbatim_icons.c (computer M85.39, shield_auto,
 * shield_lock, shield_turbo). Zero hand-drawn fallback SVGs.
 */
static const csg_firejail_icon_desc_t k_firejail_icons[CSG_FIREJAIL_ICON_COUNT] = {
	{
		"computer",
		"0 -960 960 960",
		"M85.39-150.77q-12.77,0-21.38-8.62t-8.62-21.38T64-202.15t21.38-8.62H874.61q12.77,0 21.38,8.62t8.62,21.38T896-159.39t-21.38,8.62H85.39Zm86.92-100q-30.31,0-51.31-21t-21-51.31V-738.46q0-30.31 21-51.31t51.31-21H787.69q30.31,0 51.31,21t21,51.31v415.38q0,30.31-21,51.31t-51.31,21H172.31Zm0-60H787.69q4.62,0 8.46-3.85t3.85-8.46V-738.46q0-4.62-3.85-8.46t-8.46-3.85H172.31q-4.62,0-8.46,3.85T160-738.46v415.38q0,4.62 3.85,8.46t8.46,3.85Zm-12.31,0q0,0 0-3.85t0-8.46V-738.46q0-4.62 0-8.46t0-3.85t0,3.85t0,8.46v415.38q0,4.62 0,8.46t0,3.85Z",
		14u,
		14u
	},
	{
		"shield_auto",
		"0 -960 960 960",
		"M480-100.77Q350.23-136.16 265.12-253.54T180-516V-746.15L480-858.46L780-746.15V-516q0,145.08-85.11,262.46T480-100.77ZM480-164q104-33 172-132t68-220V-705L480-794.62L240-705v189q0,121 68,220T480-164Zm0-315.62Z",
		16u,
		16u
	},
	{
		"shield_lock",
		"0 -960 960 960",
		"M252.31-100q-29.92,0-51.11-21.19T180-172.31V-547.69q0-29.92 21.19-51.11T252.31-620H300v-80q0-74.92 52.54-127.46T480-880t127.46,52.54T660-700v80h47.69q29.92,0 51.11,21.19T780-547.69v375.38q0,29.92-21.19,51.11T707.69-100H252.31Zm0-60H707.69q5.39,0 8.85-3.46t3.46-8.85V-547.69q0-5.39-3.46-8.85T707.69-560H252.31q-5.39,0-8.85,3.46T240-547.69v375.38q0,5.39 3.46,8.85t8.85,3.46ZM529.58-310.42Q550-330.85 550-360t-20.42-49.58T480-430t-49.58,20.42T410-360t20.42,49.58T480-290t49.58-20.42ZM360-620H600v-80q0-50-35-85t-85-35t-85,35t-35,85v80ZM240-160q0,0 0-3.46t0-8.85V-547.69q0-5.39 0-8.85t0-3.46t0,3.46t0,8.85v375.38q0,5.39 0,8.85t0,3.46Z",
		18u,
		18u
	},
	{
		"shield_turbo",
		"0 -960 960 960",
		"M502.92-344.77q9.38-9.38 9.38-22.92t-9.38-22.92T480-400t-22.92,9.38t-9.38,22.92t9.38,22.92T480-335.39t22.92-9.38ZM450-471.54h60V-664.61H450v193.08Zm30,370.77Q350.23-136.16 265.12-253.54T180-516V-746.15L480-858.46L780-746.15V-516q0,145.08-85.11,262.46T480-100.77ZM480-164q104-33 172-132t68-220V-705L480-794.62L240-705v189q0,121 68,220T480-164Zm0-315.62Z",
		14u,
		14u
	}
};

static const csg_firejail_mode_desc_t k_firejail_modes[CSG_FIREJAIL_MODE_COUNT] = {
	{ CSG_FJ_UI_MODE_HOST,            "host",            "Host",            "computer",     CSG_FJ_EV_MODE_HOST },
	{ CSG_FJ_UI_MODE_REMOTE,          "remote",          "Remote SSH",      "computer",     CSG_FJ_EV_MODE_REMOTE },
	{ CSG_FJ_UI_MODE_FIREJAIL_HOST,   "firejail-host",   "Firejail Host",   "shield_lock",  CSG_FJ_EV_MODE_FJ_HOST },
	{ CSG_FJ_UI_MODE_FIREJAIL_REMOTE, "firejail-remote", "Firejail Remote", "shield_auto",  CSG_FJ_EV_MODE_FJ_REMOTE }
};

static const csg_firejail_switch_desc_t k_firejail_switches[CSG_FIREJAIL_SWITCH_COUNT] = {
	{
		"netNone",
		"Block Network Access",
		"Passes --net=none to isolate this sandbox from host and internet sockets.",
		"firejail-field-netNone",
		true,
		CSG_FJ_EV_TOGGLE_NETNONE
	},
	{
		"noroot",
		"Restrict Root Privileges",
		"Passes --noroot to remove user namespace root mapping inside the sandbox.",
		"firejail-field-noroot",
		true,
		CSG_FJ_EV_TOGGLE_NOROOT
	},
	{
		"capsDropAll",
		"Drop All Capabilities",
		"Passes --caps.drop=all to strip Linux kernel capabilities from processes.",
		"firejail-field-capsDropAll",
		true,
		CSG_FJ_EV_TOGGLE_CAPSDROP
	},
	{
		"seccomp",
		"Enable Seccomp Filter",
		"Passes --seccomp to restrict allowed system calls inside the sandbox.",
		"firejail-field-seccomp",
		true,
		CSG_FJ_EV_TOGGLE_SECCOMP
	},
	{
		"proxychainsEnabled",
		"Route Through Proxychains",
		"Prefixes commands with proxychains4 using the proxy list below.",
		"firejail-field-proxychainsEnabled",
		false,
		CSG_FJ_EV_TOGGLE_PROXY
	}
};

static const csg_firejail_preview_action_desc_t k_firejail_preview_actions[CSG_FIREJAIL_PREVIEW_ACTION_COUNT] = {
	{ "run",      CSG_FJ_EV_PREVIEW_RUN },
	{ "join",     CSG_FJ_EV_PREVIEW_JOIN },
	{ "shutdown", CSG_FJ_EV_PREVIEW_SHUTDOWN }
};

/*
 * Static 4-card VDOM node descriptor (102 nodes, strictly under CSG_VDOM_MAX_NODES=128).
 */
static const csg_uikit_node_t k_firejail_nodes[] = {
	{ CSG_FJ_NODE_PANEL,             0u,                            "div",      "firejail-manager-panel",          "flex flex-col gap-4 text-foreground w-full min-w-0",                                         NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },

	/* Card 1: Execution Mode */
	{ CSG_FJ_NODE_MODE_SECTION,      CSG_FJ_NODE_PANEL,             "section",  "firejail-mode-section",           "flex flex-col min-w-0",                                                                      NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_MODE_HEAD,         CSG_FJ_NODE_MODE_SECTION,      "div",      "firejail-mode-head",              "csg-fj-section-head",                                                                        NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_MODE_TITLE_ROW,    CSG_FJ_NODE_MODE_HEAD,         "div",      "firejail-mode-title-row",         "flex items-center gap-2 flex-wrap min-w-0",                                                  NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_MODE_TITLE,        CSG_FJ_NODE_MODE_TITLE_ROW,    "h3",       "firejail-mode-title",             "csg-fj-section-title",                                                                       "Execution Mode",                                                                 0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_MODE_SOURCE_PILL,  CSG_FJ_NODE_MODE_TITLE_ROW,    "span",     "firejail-source-pill",            "csg-settings-status-pill",                                                                   "Offline local store",                                                            0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_MODE_ACTIONS,      CSG_FJ_NODE_MODE_HEAD,         "div",      "firejail-mode-actions",           "flex items-center gap-1.5 flex-wrap",                                                        NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_REFRESH_BTN,       CSG_FJ_NODE_MODE_ACTIONS,      "button",   "firejail-refresh-btn",            FJ_PILL_CLS,                                                                                  "Refresh",                                                                        0.0f, 0.0f, 0.0f, 0.0f, CSG_FJ_EV_REFRESH,         FJ_EV_MASK_CLICK },
	{ CSG_FJ_NODE_IMPORT_BTN,        CSG_FJ_NODE_MODE_ACTIONS,      "button",   "firejail-import-btn",             FJ_PILL_CLS,                                                                                  "Import",                                                                         0.0f, 0.0f, 0.0f, 0.0f, CSG_FJ_EV_OPEN_IMPORT,     FJ_EV_MASK_CLICK },
	{ CSG_FJ_NODE_EXPORT_BTN,        CSG_FJ_NODE_MODE_ACTIONS,      "button",   "firejail-export-btn",             FJ_PILL_CLS,                                                                                  "Export",                                                                         0.0f, 0.0f, 0.0f, 0.0f, CSG_FJ_EV_OPEN_EXPORT,     FJ_EV_MASK_CLICK },
	{ CSG_FJ_NODE_MODE_CARD,         CSG_FJ_NODE_MODE_SECTION,      "div",      "firejail-mode-card",              FJ_CARD_CLS,                                                                                  NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_ACTIVE_ROW,        CSG_FJ_NODE_MODE_CARD,         "div",      "firejail-active-row",             FJ_ROW_CLS " csg-fj-row",                                                                     NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_ACTIVE_INFO,       CSG_FJ_NODE_ACTIVE_ROW,        "div",      "firejail-active-info",            "flex flex-col gap-0.5 min-w-0",                                                              NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_ACTIVE_TITLE,      CSG_FJ_NODE_ACTIVE_INFO,       "span",     "firejail-active-title",           "text-sm font-medium text-foreground",                                                        "Active Target",                                                                  0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_ACTIVE_DESC,       CSG_FJ_NODE_ACTIVE_INFO,       "span",     "firejail-active-desc",            "text-xs text-muted-foreground",                                                              "This Computer (running directly without a sandbox)",                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_ACTIVE_BADGE,      CSG_FJ_NODE_ACTIVE_ROW,        "span",     "firejail-active-badge",           "csg-settings-status-pill shrink-0",                                                          "Local",                                                                          0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_LAYER_ROW,         CSG_FJ_NODE_MODE_CARD,         "div",      "firejail-layer-row",              FJ_ROW_CLS " csg-fj-row",                                                                     NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_LAYER_INFO,        CSG_FJ_NODE_LAYER_ROW,         "div",      "firejail-layer-info",             "flex flex-col gap-0.5 min-w-0",                                                              NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_LAYER_TITLE,       CSG_FJ_NODE_LAYER_INFO,        "span",     "firejail-layer-title",            "text-sm font-medium text-foreground",                                                        "Target Layer",                                                                   0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_LAYER_DESC,        CSG_FJ_NODE_LAYER_INFO,        "span",     "firejail-layer-desc",             "text-xs text-muted-foreground",                                                              "Choose host, SSH remote, or sandboxed execution.",                               0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_MODE_GROUP,        CSG_FJ_NODE_LAYER_ROW,         "div",      "firejail-mode-group",             "csg-fj-mode-group",                                                                          NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_MODE_HOST,         CSG_FJ_NODE_MODE_GROUP,        "button",   "firejail-mode-host",              FJ_MODE_CLS,                                                                                  "Host",                                                                           0.0f, 0.0f, 0.0f, 0.0f, CSG_FJ_EV_MODE_HOST,       FJ_EV_MASK_CLICK },
	{ CSG_FJ_NODE_MODE_REMOTE,       CSG_FJ_NODE_MODE_GROUP,        "button",   "firejail-mode-remote",            FJ_MODE_CLS,                                                                                  "Remote SSH",                                                                     0.0f, 0.0f, 0.0f, 0.0f, CSG_FJ_EV_MODE_REMOTE,     FJ_EV_MASK_CLICK },
	{ CSG_FJ_NODE_MODE_FJ_HOST,      CSG_FJ_NODE_MODE_GROUP,        "button",   "firejail-mode-firejail-host",     FJ_MODE_CLS,                                                                                  "Firejail Host",                                                                  0.0f, 0.0f, 0.0f, 0.0f, CSG_FJ_EV_MODE_FJ_HOST,    FJ_EV_MASK_CLICK },
	{ CSG_FJ_NODE_MODE_FJ_REMOTE,    CSG_FJ_NODE_MODE_GROUP,        "button",   "firejail-mode-firejail-remote",   FJ_MODE_CLS,                                                                                  "Firejail Remote",                                                                0.0f, 0.0f, 0.0f, 0.0f, CSG_FJ_EV_MODE_FJ_REMOTE,  FJ_EV_MASK_CLICK },

	/* Card 2: Sandboxes */
	{ CSG_FJ_NODE_LIST_SECTION,      CSG_FJ_NODE_PANEL,             "section",  "firejail-list-section",           "flex flex-col min-w-0",                                                                      NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_LIST_HEAD,         CSG_FJ_NODE_LIST_SECTION,      "div",      "firejail-list-head",              "csg-fj-section-head",                                                                        NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_LIST_TITLE_ROW,    CSG_FJ_NODE_LIST_HEAD,         "div",      "firejail-list-title-row",         "flex items-center gap-2",                                                                    NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_LIST_TITLE,        CSG_FJ_NODE_LIST_TITLE_ROW,    "h3",       "firejail-list-title",             "csg-fj-section-title",                                                                       "Sandboxes",                                                                      0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_LIST_COUNT_PILL,   CSG_FJ_NODE_LIST_TITLE_ROW,    "span",     "firejail-list-count",             "csg-settings-status-pill",                                                                   "0",                                                                              0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_NEW_BTN,           CSG_FJ_NODE_LIST_HEAD,         "button",   "firejail-new-btn",                FJ_PILL_CLS,                                                                                  "+ New Sandbox",                                                                  0.0f, 0.0f, 0.0f, 0.0f, CSG_FJ_EV_NEW_SANDBOX,     FJ_EV_MASK_CLICK },
	{ CSG_FJ_NODE_LIST_CARD,         CSG_FJ_NODE_LIST_SECTION,      "div",      "firejail-list-card",              FJ_CARD_CLS,                                                                                  NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_LIST_EMPTY_ROW,    CSG_FJ_NODE_LIST_CARD,         "div",      "firejail-list-empty-row",         FJ_ROW_CLS " csg-fj-row",                                                                     NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_LIST_EMPTY_TEXT,   CSG_FJ_NODE_LIST_EMPTY_ROW,    "div",      "firejail-list-empty-text",        "text-xs text-muted-foreground",                                                              "No sandboxes configured yet. Fill in Sandbox Configuration below or import jails.json.", 0.0f, 0.0f, 0.0f, 0.0f, 0u,                0u },

	/* Card 3: Sandbox Configuration */
	{ CSG_FJ_NODE_CFG_SECTION,       CSG_FJ_NODE_PANEL,             "section",  "firejail-config-section",         "flex flex-col min-w-0",                                                                      NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_CFG_HEAD,          CSG_FJ_NODE_CFG_SECTION,       "div",      "firejail-config-head",            "csg-fj-section-head",                                                                        NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_CFG_TITLE,         CSG_FJ_NODE_CFG_HEAD,          "h3",       "firejail-config-title",           "csg-fj-section-title",                                                                       "Sandbox Configuration",                                                          0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_CFG_STATUS,        CSG_FJ_NODE_CFG_HEAD,          "span",     "firejail-config-status",          "text-xs text-muted-foreground",                                                              "New Sandbox Profile",                                                            0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_CFG_FORM,          CSG_FJ_NODE_CFG_SECTION,       "form",     "firejail-config-form",            FJ_CARD_CLS,                                                                                  NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, CSG_FJ_EV_SAVE_PROFILE,    FJ_EV_MASK_SUBMIT },
	{ CSG_FJ_NODE_NAME_ROW,          CSG_FJ_NODE_CFG_FORM,          "div",      "firejail-name-row",               FJ_FIELD_CLS,                                                                                 NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_NAME_LABEL,        CSG_FJ_NODE_NAME_ROW,          "label",    "firejail-name-label",             "text-sm font-medium text-foreground",                                                        "Sandbox Name",                                                                   0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_NAME_INPUT,        CSG_FJ_NODE_NAME_ROW,          "input",    "firejail-field-name",             FJ_INPUT_CLS,                                                                                 NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_PRIVDIR_ROW,       CSG_FJ_NODE_CFG_FORM,          "div",      "firejail-privateDir-row",         FJ_FIELD_CLS,                                                                                 NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_PRIVDIR_LABEL,     CSG_FJ_NODE_PRIVDIR_ROW,       "label",    "firejail-privateDir-label",       "text-sm font-medium text-foreground",                                                        "Private Directory",                                                              0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_PRIVDIR_INPUT,     CSG_FJ_NODE_PRIVDIR_ROW,       "input",    "firejail-field-privateDir",       FJ_INPUT_CLS,                                                                                 NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_PROFILE_ROW,       CSG_FJ_NODE_CFG_FORM,          "div",      "firejail-profile-row",            FJ_FIELD_CLS,                                                                                 NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_PROFILE_LABEL,     CSG_FJ_NODE_PROFILE_ROW,       "label",    "firejail-profile-label",          "text-sm font-medium text-foreground",                                                        "Profile Path",                                                                   0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_PROFILE_HINT,      CSG_FJ_NODE_PROFILE_ROW,       "span",     "firejail-profile-hint",           "text-xs text-muted-foreground",                                                              "Leave blank to pass --noprofile.",                                               0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_PROFILE_INPUT,     CSG_FJ_NODE_PROFILE_ROW,       "input",    "firejail-field-profile",          FJ_INPUT_CLS,                                                                                 NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },

	/* 5 role="switch" boolean flag rows */
	{ CSG_FJ_NODE_SW_NETNONE_ROW,    CSG_FJ_NODE_CFG_FORM,          "div",      "firejail-switch-netNone-row",     FJ_SW_ROW,                                                                                    NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_SW_NETNONE_INFO,   CSG_FJ_NODE_SW_NETNONE_ROW,    "div",      "firejail-switch-netNone-info",    "flex flex-col gap-0.5 min-w-0",                                                              NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_SW_NETNONE_TITLE,  CSG_FJ_NODE_SW_NETNONE_INFO,   "span",     "firejail-switch-netNone-title",   "text-sm font-medium text-foreground",                                                        "Block Network Access",                                                           0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_SW_NETNONE_DESC,   CSG_FJ_NODE_SW_NETNONE_INFO,   "span",     "firejail-switch-netNone-desc",    "text-xs text-muted-foreground",                                                              "Passes --net=none to isolate this sandbox from host and internet sockets.",      0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_SW_NETNONE_BTN,    CSG_FJ_NODE_SW_NETNONE_ROW,    "button",   "firejail-field-netNone",          FJ_SW_CLS,                                                                                    NULL,                                                                             0.0f, 0.0f, 44.0f, 24.0f, CSG_FJ_EV_TOGGLE_NETNONE, FJ_EV_MASK_CLICK },

	{ CSG_FJ_NODE_SW_NOROOT_ROW,     CSG_FJ_NODE_CFG_FORM,          "div",      "firejail-switch-noroot-row",      FJ_SW_ROW,                                                                                    NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_SW_NOROOT_INFO,    CSG_FJ_NODE_SW_NOROOT_ROW,     "div",      "firejail-switch-noroot-info",     "flex flex-col gap-0.5 min-w-0",                                                              NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_SW_NOROOT_TITLE,   CSG_FJ_NODE_SW_NOROOT_INFO,    "span",     "firejail-switch-noroot-title",    "text-sm font-medium text-foreground",                                                        "Restrict Root Privileges",                                                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_SW_NOROOT_DESC,    CSG_FJ_NODE_SW_NOROOT_INFO,    "span",     "firejail-switch-noroot-desc",     "text-xs text-muted-foreground",                                                              "Passes --noroot to remove user namespace root mapping inside the sandbox.",      0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_SW_NOROOT_BTN,     CSG_FJ_NODE_SW_NOROOT_ROW,     "button",   "firejail-field-noroot",           FJ_SW_CLS,                                                                                    NULL,                                                                             0.0f, 0.0f, 44.0f, 24.0f, CSG_FJ_EV_TOGGLE_NOROOT,  FJ_EV_MASK_CLICK },

	{ CSG_FJ_NODE_SW_CAPSDROP_ROW,   CSG_FJ_NODE_CFG_FORM,          "div",      "firejail-switch-capsDropAll-row", FJ_SW_ROW,                                                                                    NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_SW_CAPSDROP_INFO,  CSG_FJ_NODE_SW_CAPSDROP_ROW,   "div",      "firejail-switch-capsDropAll-info","flex flex-col gap-0.5 min-w-0",                                                              NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_SW_CAPSDROP_TITLE, CSG_FJ_NODE_SW_CAPSDROP_INFO,  "span",     "firejail-switch-capsDropAll-t",   "text-sm font-medium text-foreground",                                                        "Drop All Capabilities",                                                          0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_SW_CAPSDROP_DESC,  CSG_FJ_NODE_SW_CAPSDROP_INFO,  "span",     "firejail-switch-capsDropAll-d",   "text-xs text-muted-foreground",                                                              "Passes --caps.drop=all to strip Linux kernel capabilities from processes.",      0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_SW_CAPSDROP_BTN,   CSG_FJ_NODE_SW_CAPSDROP_ROW,   "button",   "firejail-field-capsDropAll",      FJ_SW_CLS,                                                                                    NULL,                                                                             0.0f, 0.0f, 44.0f, 24.0f, CSG_FJ_EV_TOGGLE_CAPSDROP, FJ_EV_MASK_CLICK },

	{ CSG_FJ_NODE_SW_SECCOMP_ROW,    CSG_FJ_NODE_CFG_FORM,          "div",      "firejail-switch-seccomp-row",     FJ_SW_ROW,                                                                                    NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_SW_SECCOMP_INFO,   CSG_FJ_NODE_SW_SECCOMP_ROW,    "div",      "firejail-switch-seccomp-info",    "flex flex-col gap-0.5 min-w-0",                                                              NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_SW_SECCOMP_TITLE,  CSG_FJ_NODE_SW_SECCOMP_INFO,   "span",     "firejail-switch-seccomp-title",   "text-sm font-medium text-foreground",                                                        "Enable Seccomp Filter",                                                          0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_SW_SECCOMP_DESC,   CSG_FJ_NODE_SW_SECCOMP_INFO,   "span",     "firejail-switch-seccomp-desc",    "text-xs text-muted-foreground",                                                              "Passes --seccomp to restrict allowed system calls inside the sandbox.",          0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_SW_SECCOMP_BTN,    CSG_FJ_NODE_SW_SECCOMP_ROW,    "button",   "firejail-field-seccomp",          FJ_SW_CLS,                                                                                    NULL,                                                                             0.0f, 0.0f, 44.0f, 24.0f, CSG_FJ_EV_TOGGLE_SECCOMP, FJ_EV_MASK_CLICK },

	{ CSG_FJ_NODE_SW_PROXY_ROW,      CSG_FJ_NODE_CFG_FORM,          "div",      "firejail-switch-proxy-row",       FJ_SW_ROW,                                                                                    NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_SW_PROXY_INFO,     CSG_FJ_NODE_SW_PROXY_ROW,      "div",      "firejail-switch-proxy-info",      "flex flex-col gap-0.5 min-w-0",                                                              NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_SW_PROXY_TITLE,    CSG_FJ_NODE_SW_PROXY_INFO,     "span",     "firejail-switch-proxy-title",     "text-sm font-medium text-foreground",                                                        "Route Through Proxychains",                                                      0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_SW_PROXY_DESC,     CSG_FJ_NODE_SW_PROXY_INFO,     "span",     "firejail-switch-proxy-desc",      "text-xs text-muted-foreground",                                                              "Prefixes commands with proxychains4 using the proxy list below.",                0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_SW_PROXY_BTN,      CSG_FJ_NODE_SW_PROXY_ROW,      "button",   "firejail-field-proxychainsEnabled", FJ_SW_CLS,                                                                                  NULL,                                                                             0.0f, 0.0f, 44.0f, 24.0f, CSG_FJ_EV_TOGGLE_PROXY,   FJ_EV_MASK_CLICK },

	/* Proxychains list + Remote SSH target + Form actions */
	{ CSG_FJ_NODE_PROXY_TEXT_ROW,    CSG_FJ_NODE_CFG_FORM,          "div",      "firejail-proxychains-row",        FJ_FIELD_CLS,                                                                                 NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_PROXY_TEXT_LABEL,  CSG_FJ_NODE_PROXY_TEXT_ROW,    "label",    "firejail-proxychains-label",      "text-sm font-medium text-foreground",                                                        "Proxy List",                                                                     0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_PROXY_TEXT_HINT,   CSG_FJ_NODE_PROXY_TEXT_ROW,    "span",     "firejail-proxychains-hint",       "text-xs text-muted-foreground",                                                              "One entry per line: socks5 127.0.0.1 9050 or http host port.",                   0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_PROXY_TEXTAREA,    CSG_FJ_NODE_PROXY_TEXT_ROW,    "textarea", "firejail-field-proxychains",      "csg-settings-textarea",                                                                      NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_REMOTE_ROW,        CSG_FJ_NODE_CFG_FORM,          "div",      "firejail-remote-row",             FJ_FIELD_CLS,                                                                                 NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_REMOTE_TITLE,      CSG_FJ_NODE_REMOTE_ROW,        "span",     "firejail-remote-title",           "text-sm font-medium text-foreground",                                                        "Remote SSH Target",                                                              0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_REMOTE_HINT,       CSG_FJ_NODE_REMOTE_ROW,        "span",     "firejail-remote-hint",            "text-xs text-muted-foreground",                                                              "Optional. Set these to run the sandbox over SSH (firejail-remote).",             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_REMOTE_GRID,       CSG_FJ_NODE_REMOTE_ROW,        "div",      "firejail-remote-grid",            "csg-fj-remote-grid",                                                                         NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_REMOTE_HOST_INPUT, CSG_FJ_NODE_REMOTE_GRID,       "input",    "firejail-field-remoteHost",       FJ_INPUT_CLS,                                                                                 NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_REMOTE_USER_INPUT, CSG_FJ_NODE_REMOTE_GRID,       "input",    "firejail-field-remoteUser",       FJ_INPUT_CLS,                                                                                 NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_REMOTE_PORT_INPUT, CSG_FJ_NODE_REMOTE_GRID,       "input",    "firejail-field-remotePort",       FJ_INPUT_CLS,                                                                                 NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_FORM_ACTIONS_ROW,  CSG_FJ_NODE_CFG_FORM,          "div",      "firejail-form-actions-row",       FJ_ROW_CLS " csg-fj-row",                                                                     NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_SAVE_BTN,          CSG_FJ_NODE_FORM_ACTIONS_ROW,  "button",   "firejail-save-btn",               FJ_PILL_CLS " bg-primary text-primary-foreground",                                            "Save Profile",                                                                   0.0f, 0.0f, 0.0f, 0.0f, CSG_FJ_EV_SAVE_PROFILE,    FJ_EV_MASK_CLICK },
	{ CSG_FJ_NODE_STOP_FORM_BTN,     CSG_FJ_NODE_FORM_ACTIONS_ROW,  "button",   "firejail-stop-btn",               FJ_PILL_CLS " bg-transparent",                                                                "Stop Sandbox",                                                                   0.0f, 0.0f, 0.0f, 0.0f, CSG_FJ_EV_STOP_SANDBOX,    FJ_EV_MASK_CLICK },
	{ CSG_FJ_NODE_DELETE_BTN,        CSG_FJ_NODE_FORM_ACTIONS_ROW,  "button",   "firejail-delete-btn",             FJ_PILL_CLS " bg-transparent",                                                                "Delete",                                                                         0.0f, 0.0f, 0.0f, 0.0f, CSG_FJ_EV_DELETE_PROFILE,  FJ_EV_MASK_CLICK },

	/* Card 4: Command Preview */
	{ CSG_FJ_NODE_PREV_SECTION,      CSG_FJ_NODE_PANEL,             "section",  "firejail-preview-section",        "flex flex-col min-w-0",                                                                      NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_PREV_HEAD,         CSG_FJ_NODE_PREV_SECTION,      "div",      "firejail-preview-head",           "csg-fj-section-head",                                                                        NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_PREV_TITLE,        CSG_FJ_NODE_PREV_HEAD,         "h3",       "firejail-preview-title",          "csg-fj-section-title",                                                                       "Command Preview",                                                                0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_PREV_ACTION_GROUP, CSG_FJ_NODE_PREV_HEAD,         "div",      "firejail-preview-action-group",   "inline-flex items-center gap-1",                                                             NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_PREV_ACT_RUN,      CSG_FJ_NODE_PREV_ACTION_GROUP, "button",   "firejail-preview-act-run",        FJ_PILL_CLS,                                                                                  "run",                                                                            0.0f, 0.0f, 0.0f, 0.0f, CSG_FJ_EV_PREVIEW_RUN,     FJ_EV_MASK_CLICK },
	{ CSG_FJ_NODE_PREV_ACT_JOIN,     CSG_FJ_NODE_PREV_ACTION_GROUP, "button",   "firejail-preview-act-join",       FJ_PILL_CLS,                                                                                  "join",                                                                           0.0f, 0.0f, 0.0f, 0.0f, CSG_FJ_EV_PREVIEW_JOIN,    FJ_EV_MASK_CLICK },
	{ CSG_FJ_NODE_PREV_ACT_SHUTDOWN, CSG_FJ_NODE_PREV_ACTION_GROUP, "button",   "firejail-preview-act-shutdown",   FJ_PILL_CLS,                                                                                  "shutdown",                                                                       0.0f, 0.0f, 0.0f, 0.0f, CSG_FJ_EV_PREVIEW_SHUTDOWN, FJ_EV_MASK_CLICK },
	{ CSG_FJ_NODE_PREV_CARD,         CSG_FJ_NODE_PREV_SECTION,      "div",      "firejail-preview-card",           FJ_CARD_CLS,                                                                                  NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_PREV_CMD_ROW,      CSG_FJ_NODE_PREV_CARD,         "div",      "firejail-preview-cmd-row",        FJ_ROW_CLS " csg-fj-row",                                                                     NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_PREV_CMD_INPUT,    CSG_FJ_NODE_PREV_CMD_ROW,      "input",    "firejail-preview-cmd-input",      FJ_INPUT_CLS " font-mono",                                                                    NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_PREV_COPY_BTN,     CSG_FJ_NODE_PREV_CMD_ROW,      "button",   "firejail-copy-preview-btn",       FJ_PILL_CLS,                                                                                  "Copy",                                                                           0.0f, 0.0f, 0.0f, 0.0f, CSG_FJ_EV_COPY_PREVIEW,    FJ_EV_MASK_CLICK },
	{ CSG_FJ_NODE_PREV_BODY_ROW,     CSG_FJ_NODE_PREV_CARD,         "div",      "firejail-preview-body-row",       FJ_FIELD_CLS,                                                                                 NULL,                                                                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u },
	{ CSG_FJ_NODE_PREV_PRE,          CSG_FJ_NODE_PREV_BODY_ROW,     "pre",      "firejail-command-preview",        "font-mono text-xs text-foreground",                                                          "Enter a jail name to preview the Firejail command.",                             0.0f, 0.0f, 0.0f, 0.0f, 0u,                        0u }
};

static const csg_uikit_token_t k_firejail_tokens[] = {
	{ "--background",       "#070708" },
	{ "--card",             "#141418" },
	{ "--foreground",       "#ffffff" },
	{ "--muted-foreground", "#87888f" },
	{ "--border",           "rgba(255,255,255,0.08)" },
	{ "--primary",          "#2F71E3" },
	{ "--success",          "#7aae66" },
	{ "--error",            "#de5555" }
};

static const csg_uikit_event_binding_t k_firejail_events[] = {
	{ CSG_FJ_EV_REFRESH,          "click",  "firejail.refresh" },
	{ CSG_FJ_EV_OPEN_IMPORT,      "click",  "firejail.open_import" },
	{ CSG_FJ_EV_OPEN_EXPORT,      "click",  "firejail.open_export" },
	{ CSG_FJ_EV_MODE_HOST,        "click",  "firejail.mode_host" },
	{ CSG_FJ_EV_MODE_REMOTE,      "click",  "firejail.mode_remote" },
	{ CSG_FJ_EV_MODE_FJ_HOST,     "click",  "firejail.mode_firejail_host" },
	{ CSG_FJ_EV_MODE_FJ_REMOTE,   "click",  "firejail.mode_firejail_remote" },
	{ CSG_FJ_EV_NEW_SANDBOX,      "click",  "firejail.new_sandbox" },
	{ CSG_FJ_EV_TOGGLE_NETNONE,   "click",  "firejail.toggle_netNone" },
	{ CSG_FJ_EV_TOGGLE_NOROOT,    "click",  "firejail.toggle_noroot" },
	{ CSG_FJ_EV_TOGGLE_CAPSDROP,  "click",  "firejail.toggle_capsDropAll" },
	{ CSG_FJ_EV_TOGGLE_SECCOMP,   "click",  "firejail.toggle_seccomp" },
	{ CSG_FJ_EV_TOGGLE_PROXY,     "click",  "firejail.toggle_proxychainsEnabled" },
	{ CSG_FJ_EV_SAVE_PROFILE,     "submit", "firejail.save_profile" },
	{ CSG_FJ_EV_STOP_SANDBOX,     "click",  "firejail.stop_sandbox" },
	{ CSG_FJ_EV_DELETE_PROFILE,   "click",  "firejail.delete_profile" },
	{ CSG_FJ_EV_PREVIEW_RUN,      "click",  "firejail.preview_run" },
	{ CSG_FJ_EV_PREVIEW_JOIN,     "click",  "firejail.preview_join" },
	{ CSG_FJ_EV_PREVIEW_SHUTDOWN, "click",  "firejail.preview_shutdown" },
	{ CSG_FJ_EV_COPY_PREVIEW,     "click",  "firejail.copy_preview" }
};

static const csg_uikit_surface_t k_firejail_surface = {
	"firejail",
	k_firejail_nodes,
	sizeof(k_firejail_nodes) / sizeof(k_firejail_nodes[0]),
	k_firejail_tokens,
	sizeof(k_firejail_tokens) / sizeof(k_firejail_tokens[0]),
	k_firejail_events,
	sizeof(k_firejail_events) / sizeof(k_firejail_events[0])
};

static bool fj_str_is_blank(const char *s) {
	if (!s) return true;
	while (*s == ' ' || *s == '\t' || *s == '\r' || *s == '\n') ++s;
	return *s == '\0';
}

static void fj_buf_reset(char *dst, size_t cap, size_t *pos) {
	*pos = 0u;
	if (dst && cap > 0u) dst[0] = '\0';
}

static bool fj_buf_append(char *dst, size_t cap, size_t *pos, const char *src) {
	size_t n;
	if (!dst || cap == 0u || !src) return false;
	n = strlen(src);
	if (*pos + n >= cap) {
		size_t avail = (*pos < cap) ? (cap - 1u - *pos) : 0u;
		if (avail > 0u) {
			memcpy(dst + *pos, src, avail);
			*pos += avail;
		}
		dst[*pos] = '\0';
		return false;
	}
	memcpy(dst + *pos, src, n);
	*pos += n;
	dst[*pos] = '\0';
	return true;
}

static const char *fj_skip_ws(const char *s) {
	if (!s) return "";
	while (*s == ' ' || *s == '\t' || *s == '\r' || *s == '\n') ++s;
	return s;
}

const csg_uikit_surface_t *csg_uikit_firejail_surface(void) {
	return &k_firejail_surface;
}

const csg_firejail_mode_desc_t *csg_uikit_firejail_modes(size_t *out_count) {
	if (out_count) *out_count = CSG_FIREJAIL_MODE_COUNT;
	return k_firejail_modes;
}

const csg_firejail_switch_desc_t *csg_uikit_firejail_switches(size_t *out_count) {
	if (out_count) *out_count = CSG_FIREJAIL_SWITCH_COUNT;
	return k_firejail_switches;
}

const csg_firejail_icon_desc_t *csg_uikit_firejail_icons(size_t *out_count) {
	if (out_count) *out_count = CSG_FIREJAIL_ICON_COUNT;
	return k_firejail_icons;
}

const csg_firejail_icon_desc_t *csg_uikit_firejail_find_icon(const char *name) {
	size_t i;
	if (!name || !name[0]) return NULL;
	for (i = 0u; i < CSG_FIREJAIL_ICON_COUNT; ++i) {
		if (strcmp(k_firejail_icons[i].name, name) == 0) {
			return &k_firejail_icons[i];
		}
	}
	return NULL;
}

const csg_firejail_preview_action_desc_t *csg_uikit_firejail_preview_actions(size_t *out_count) {
	if (out_count) *out_count = CSG_FIREJAIL_PREVIEW_ACTION_COUNT;
	return k_firejail_preview_actions;
}

bool csg_uikit_firejail_format_target_label(
	csg_firejail_target_mode_t mode,
	const char                *jail,
	const char                *remote_host,
	char                      *out_label,
	size_t                     label_cap,
	char                      *out_authority,
	size_t                     authority_cap
) {
	const char *j = fj_skip_ws(jail);
	const char *h = fj_skip_ws(remote_host);
	bool has_jail = !fj_str_is_blank(j);
	bool has_host = !fj_str_is_blank(h);
	bool ok = true;
	size_t lp = 0u;
	size_t ap = 0u;

	if (!out_label || label_cap == 0u || !out_authority || authority_cap == 0u) {
		return false;
	}
	fj_buf_reset(out_label, label_cap, &lp);
	fj_buf_reset(out_authority, authority_cap, &ap);

	if (mode == CSG_FJ_UI_MODE_REMOTE) {
		if (has_host) {
			ok = fj_buf_append(out_label, label_cap, &lp, "SSH: ") && ok;
			ok = fj_buf_append(out_label, label_cap, &lp, h) && ok;
			ok = fj_buf_append(out_authority, authority_cap, &ap, "ssh-remote+") && ok;
			ok = fj_buf_append(out_authority, authority_cap, &ap, h) && ok;
		} else {
			ok = fj_buf_append(out_label, label_cap, &lp, "Remote SSH") && ok;
		}
		return ok;
	}

	if (mode == CSG_FJ_UI_MODE_FIREJAIL_HOST) {
		if (has_jail) {
			ok = fj_buf_append(out_label, label_cap, &lp, "JAIL: ") && ok;
			ok = fj_buf_append(out_label, label_cap, &lp, j) && ok;
			ok = fj_buf_append(out_authority, authority_cap, &ap, "firejail-host+") && ok;
			ok = fj_buf_append(out_authority, authority_cap, &ap, j) && ok;
		} else {
			ok = fj_buf_append(out_label, label_cap, &lp, "JAIL: none") && ok;
			ok = fj_buf_append(out_authority, authority_cap, &ap, "firejail-host") && ok;
		}
		return ok;
	}

	if (mode == CSG_FJ_UI_MODE_FIREJAIL_REMOTE) {
		if (has_jail) {
			ok = fj_buf_append(out_label, label_cap, &lp, "JAIL: ") && ok;
			ok = fj_buf_append(out_label, label_cap, &lp, j) && ok;
			if (has_host) {
				ok = fj_buf_append(out_label, label_cap, &lp, " (") && ok;
				ok = fj_buf_append(out_label, label_cap, &lp, h) && ok;
				ok = fj_buf_append(out_label, label_cap, &lp, ")") && ok;
			}
		} else if (has_host) {
			ok = fj_buf_append(out_label, label_cap, &lp, "SSH: ") && ok;
			ok = fj_buf_append(out_label, label_cap, &lp, h) && ok;
		} else {
			ok = fj_buf_append(out_label, label_cap, &lp, "JAIL: none") && ok;
		}
		ok = fj_buf_append(out_authority, authority_cap, &ap, "firejail-remote") && ok;
		if (has_jail && has_host) {
			ok = fj_buf_append(out_authority, authority_cap, &ap, "+") && ok;
			ok = fj_buf_append(out_authority, authority_cap, &ap, j) && ok;
			ok = fj_buf_append(out_authority, authority_cap, &ap, "@") && ok;
			ok = fj_buf_append(out_authority, authority_cap, &ap, h) && ok;
		} else if (has_jail) {
			ok = fj_buf_append(out_authority, authority_cap, &ap, "+") && ok;
			ok = fj_buf_append(out_authority, authority_cap, &ap, j) && ok;
		} else if (has_host) {
			ok = fj_buf_append(out_authority, authority_cap, &ap, "+") && ok;
			ok = fj_buf_append(out_authority, authority_cap, &ap, h) && ok;
		}
		return ok;
	}

	ok = fj_buf_append(out_label, label_cap, &lp, "This Computer") && ok;
	return ok;
}
