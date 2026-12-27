#ifndef CSG_UIKIT_AUTOMATIONS_H
#define CSG_UIKIT_AUTOMATIONS_H

#include "web/csg_uikit.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Static-const C11 descriptor for the Antigravity Automations & Scheduled Runs
 * surfaces (checklist ids automations-0001..automations-0037).
 *
 * Grounded in:
 *   - parity/dom/controls.json (index 0: Automations button 240x32 at 128,92)
 *   - parity/dom/geometry.json (geo[0] 1829x983, geo[10] sidebar 256x983,
 *     geo[20] automations-button 8,76,240,32, geo[781] main pane 257,40,1564,935)
 *   - parity/dom/live_dom.json (data-testid="automations-button")
 *   - parity/dom/menus/02_automations.json (route navigation, overlay count 0)
 *   - parity/screenshots/02_automations.png (empty state visual baseline)
 *   - parity/css/custom_properties.json & computed_styles.json
 *   - parity/reverse/bundles/main.js (L22877-22878, L23650-23890)
 *
 * Zero heap allocations, zero idle timers, static const data only.
 */

#define CSG_AUTO_VIEWPORT_W  1829.0f
#define CSG_AUTO_VIEWPORT_H  983.0f
#define CSG_AUTO_SIDEBAR_W   256.0f
#define CSG_AUTO_MAIN_X      257.0f
#define CSG_AUTO_MAIN_Y      40.0f
#define CSG_AUTO_MAIN_W      1564.0f
#define CSG_AUTO_MAIN_H      935.0f
#define CSG_AUTO_CONTENT_MAX 880.0f

/* Execution location kind (main.js mLe, automation-kind-toggle) */
typedef enum csg_automation_kind {
	CSG_AUTO_KIND_LOCAL = 0,
	CSG_AUTO_KIND_CLOUD = 1
} csg_automation_kind_t;

/* Trigger type (main.js nLe / oLe optionId) */
typedef enum csg_automation_trigger {
	CSG_AUTO_TRIG_CRON   = 0,
	CSG_AUTO_TRIG_EVENT  = 1,
	CSG_AUTO_TRIG_MANUAL = 2
} csg_automation_trigger_t;

/* Schedule recurrence mode (main.js zJe / C4) */
typedef enum csg_automation_repeat {
	CSG_AUTO_REPEAT_HOURLY   = 0,
	CSG_AUTO_REPEAT_HOURS    = 1,
	CSG_AUTO_REPEAT_DAILY    = 2,
	CSG_AUTO_REPEAT_WEEKDAYS = 3,
	CSG_AUTO_REPEAT_DAYS     = 4,
	CSG_AUTO_REPEAT_MONTHLY  = 5
} csg_automation_repeat_t;

/* List group bucket (main.js PKe / TKe) */
typedef enum csg_automation_group {
	CSG_AUTO_GROUP_SCHEDULED = 0,
	CSG_AUTO_GROUP_LIVE      = 1,
	CSG_AUTO_GROUP_PAUSED    = 2
} csg_automation_group_t;

/* Stock SidecarStatus enum (main.js SidecarStatus) */
typedef enum csg_automation_sidecar_status {
	CSG_AUTO_SIDECAR_UNSPECIFIED = 0,
	CSG_AUTO_SIDECAR_RUNNING     = 1,
	CSG_AUTO_SIDECAR_STOPPED     = 2,
	CSG_AUTO_SIDECAR_ERRORED     = 3,
	CSG_AUTO_SIDECAR_BACKOFF     = 4,
	CSG_AUTO_SIDECAR_STARTING    = 5
} csg_automation_sidecar_status_t;

/* Run history outcome (main.js nKe / gKe) */
typedef enum csg_automation_run_outcome {
	CSG_AUTO_RUN_OK          = 0,
	CSG_AUTO_RUN_RUNNING     = 1,
	CSG_AUTO_RUN_NEEDS_INPUT = 2,
	CSG_AUTO_RUN_FAILED      = 3,
	CSG_AUTO_RUN_UNKNOWN     = 4,
	CSG_AUTO_RUN_STARTING    = 5
} csg_automation_run_outcome_t;

/* Node IDs (1..77) within CSG_VDOM_MAX_NODES (128) */
enum {
	CSG_AUTO_NODE_ROOT                  = 1,
	/* Sidebar navigation entry (CAPTURED: geo[10], geo[20], main.js L22877-22878) */
	CSG_AUTO_NODE_SIDEBAR               = 2,
	CSG_AUTO_NODE_NAV_BUTTON            = 3,  /* data-testid="automations-button" */
	CSG_AUTO_NODE_STATUS_DOT            = 4,  /* data-testid="automations-status-dot" */
	/* Main Automations view (CAPTURED: geo[781], 02_automations.png, main.js pLe) */
	CSG_AUTO_NODE_VIEW                  = 5,  /* data-testid="sidecars-view" */
	CSG_AUTO_NODE_HEADER                = 6,
	CSG_AUTO_NODE_TITLE                 = 7,  /* "Automations" */
	CSG_AUTO_NODE_BTN_CREATE_PROMPT     = 8,  /* data-testid="sidecar-create-with-prompt" */
	CSG_AUTO_NODE_BTN_NEW               = 9,  /* data-testid="sidecar-new-button" */
	CSG_AUTO_NODE_SEARCH                = 10, /* data-testid="sidecars-search-input" */
	CSG_AUTO_NODE_EMPTY_STATE           = 11, /* data-testid="sidecar-list-empty" */
	/* Automation list & row controls (CAPTURED markup: main.js SKe/UKe/WKe) */
	CSG_AUTO_NODE_LIST                  = 12, /* data-testid="sidecar-list" */
	CSG_AUTO_NODE_GROUP_SCHEDULED       = 13, /* data-testid="automation-group" */
	CSG_AUTO_NODE_ROW                   = 14, /* data-testid="sidecar-row" */
	CSG_AUTO_NODE_ROW_NAME              = 15, /* data-testid="automation-name" */
	CSG_AUTO_NODE_ROW_UNTRUSTED         = 16, /* data-testid="automation-untrusted-warning" */
	CSG_AUTO_NODE_ROW_ERROR             = 17, /* data-testid="automation-error" */
	CSG_AUTO_NODE_ROW_NEXT_RUN          = 18, /* data-testid="automation-next-run" */
	CSG_AUTO_NODE_ROW_LAST_RUN          = 19, /* data-testid="automation-last-run" */
	CSG_AUTO_NODE_ROW_LAST_RUN_STARTING = 20, /* data-testid="automation-last-run-starting" */
	CSG_AUTO_NODE_ROW_LAST_RUN_ERROR    = 21, /* data-testid="automation-last-run-error" */
	CSG_AUTO_NODE_ROW_RUN_NOW           = 22, /* data-testid="automation-run-now" */
	CSG_AUTO_NODE_ROW_RESTART           = 23, /* data-testid="automation-restart" */
	CSG_AUTO_NODE_ROW_TOGGLE            = 24, /* data-testid="sidecar-enable-toggle" */
	/* Per-automation detail pane (CAPTURED markup: main.js NKe/hKe/jKe/kKe/lKe/mKe) */
	CSG_AUTO_NODE_DETAIL_PAGE           = 25, /* data-testid="automation-detail-page" */
	CSG_AUTO_NODE_DETAIL_ERROR          = 26, /* data-testid="automation-detail-error" */
	CSG_AUTO_NODE_SETTINGS              = 27, /* data-testid="automation-settings" */
	CSG_AUTO_NODE_SETTINGS_EDIT         = 28, /* data-testid="automation-settings-edit" */
	CSG_AUTO_NODE_MODEL_UNAVAILABLE     = 29, /* data-testid="automation-model-unavailable" */
	CSG_AUTO_NODE_SCHEDULE_EDITOR       = 30, /* data-testid="automation-schedule-editor" */
	CSG_AUTO_NODE_SETTINGS_SAVE         = 31, /* data-testid="automation-settings-save" */
	CSG_AUTO_NODE_SETTINGS_CANCEL       = 32, /* data-testid="automation-settings-cancel" */
	/* Instructions / Command / Raw Args sections */
	CSG_AUTO_NODE_INSTRUCTIONS          = 33, /* data-testid="automation-instructions" */
	CSG_AUTO_NODE_INSTRUCTIONS_EDIT     = 34, /* data-testid="automation-instructions-edit" */
	CSG_AUTO_NODE_INSTRUCTIONS_READS    = 35, /* data-testid="automation-instructions-reads" */
	CSG_AUTO_NODE_INSTRUCTIONS_TEXT     = 36, /* data-testid="automation-instructions-text" */
	CSG_AUTO_NODE_INSTRUCTIONS_MD       = 37, /* data-testid="automation-instructions-markdown" */
	CSG_AUTO_NODE_COMMAND               = 38, /* data-testid="automation-command" */
	CSG_AUTO_NODE_COMMAND_TEXT          = 39, /* data-testid="automation-command-text" */
	CSG_AUTO_NODE_RAW_ARGS              = 40, /* data-testid="automation-raw-args" */
	CSG_AUTO_NODE_RAW_ARGS_TEXT         = 41, /* data-testid="automation-raw-args-text" */
	/* Run history section */
	CSG_AUTO_NODE_RUNS                  = 42, /* data-testid="automation-runs" */
	CSG_AUTO_NODE_RUNS_ALL              = 43, /* data-testid="automation-runs-all" */
	CSG_AUTO_NODE_RUN_ITEM              = 44, /* data-testid="automation-run" */
	CSG_AUTO_NODE_RUN_STATUS            = 45, /* data-testid="automation-status" */
	/* Create / Edit flow (CAPTURED markup: main.js oLe) */
	CSG_AUTO_NODE_CREATE_MODAL          = 46, /* data-testid="new-sidecar-modal" */
	CSG_AUTO_NODE_KIND_TOGGLE           = 47, /* data-testid="automation-kind-toggle" */
	CSG_AUTO_NODE_CREATE_SUBMIT         = 48, /* data-testid="new-sidecar-submit" */
	/* Supporting stock sub-controls mirrored 1:1 with web/ui/automations */
	CSG_AUTO_NODE_SIDEBAR_NAV_ITEMS     = 49, /* data-testid="sidebar-navigation-items" */
	CSG_AUTO_NODE_NEW_CONVO_BTN         = 50, /* data-testid="new-conversation-button" */
	CSG_AUTO_NODE_CLOUD_ROW             = 51, /* data-testid="cloud-trigger-row" */
	CSG_AUTO_NODE_CLOUD_TOGGLE          = 52, /* data-testid="cloud-trigger-enable-toggle" */
	CSG_AUTO_NODE_SCHED_REPEAT          = 53, /* data-testid="schedule-repeat" */
	CSG_AUTO_NODE_SCHED_TIME            = 54, /* data-testid="schedule-time" */
	CSG_AUTO_NODE_SCHED_TIMEZONE        = 55, /* data-testid="schedule-timezone" */
	CSG_AUTO_NODE_SCHED_CUSTOM          = 56, /* data-testid="schedule-custom" */
	CSG_AUTO_NODE_SCHED_EVERY_HOURS     = 57, /* data-testid="schedule-every-hours" */
	CSG_AUTO_NODE_SCHED_CUSTOM_UNIT     = 58, /* data-testid="schedule-custom-unit" */
	CSG_AUTO_NODE_SCHED_DOM             = 59, /* data-testid="schedule-day-of-month" */
	CSG_AUTO_NODE_SIDECAR_DETAIL        = 60, /* data-testid="sidecar-detail" */
	CSG_AUTO_NODE_DETAIL_CLOSE          = 61, /* data-testid="sidecar-detail-close" */
	CSG_AUTO_NODE_DETAIL_TOGGLE         = 62, /* data-testid="sidecar-detail-enable-toggle" */
	CSG_AUTO_NODE_DETAIL_RUN_NOW        = 63, /* data-testid="sidecar-detail-run-now" */
	CSG_AUTO_NODE_SCHEDULE_VALUE        = 64, /* data-testid="automation-schedule-value" */
	CSG_AUTO_NODE_MODEL_VALUE           = 65, /* data-testid="automation-model-value" */
	CSG_AUTO_NODE_SCHED_EDITOR_PANEL    = 66, /* data-testid="schedule-editor-panel" */
	CSG_AUTO_NODE_SCHED_EDITOR_MODEL    = 67, /* data-testid="schedule-editor-model" */
	CSG_AUTO_NODE_SCHED_EDITOR_CONV     = 68, /* data-testid="schedule-editor-conversation-mode" */
	CSG_AUTO_NODE_SCHED_EDITOR_PROMPT   = 69, /* data-testid="schedule-editor-prompt" */
	CSG_AUTO_NODE_SCHED_EDITOR_SAVE     = 70, /* data-testid="schedule-editor-save" */
	CSG_AUTO_NODE_SCHED_EDITOR_RESET    = 71, /* data-testid="schedule-editor-reset" */
	CSG_AUTO_NODE_NEW_NAME              = 72, /* data-testid="new-sidecar-name" */
	CSG_AUTO_NODE_NEW_TITLE_REQ         = 73, /* data-testid="new-sidecar-title-required" */
	CSG_AUTO_NODE_NEW_TRIG_SCHED        = 74, /* data-testid="new-sidecar-trigger-scheduled" */
	CSG_AUTO_NODE_NEW_TRIG_EVENT        = 75, /* data-testid="new-sidecar-trigger-event" */
	CSG_AUTO_NODE_NEW_INSTR_REQ         = 76, /* data-testid="new-sidecar-instructions-required" */
	CSG_AUTO_NODE_NEW_PROMPT            = 77, /* data-testid="new-sidecar-prompt" */
	/* Wave 136 offline OAuth callout + remote chat setup card */
	CSG_AUTO_NODE_OAUTH_CALLOUT         = 78, /* data-testid="remote-automation-oauth-consent-callout" */
	CSG_AUTO_NODE_OAUTH_AUTHORIZE       = 79, /* data-testid="remote-automation-authorize-credentials" */
	CSG_AUTO_NODE_REMOTE_CHAT_CARD      = 80, /* data-testid="remote-automation-chat-card" */
	CSG_AUTO_NODE_REMOTE_CHAT_SETUP     = 81  /* data-testid="remote-automation-chat-setup" */
};

/* Event handler IDs (8001..8022 reserved for automations surface) */
enum {
	CSG_AUTO_EV_OPEN_VIEW           = 8001,
	CSG_AUTO_EV_CREATE_WITH_PROMPT  = 8002,
	CSG_AUTO_EV_OPEN_NEW_FLOW       = 8003,
	CSG_AUTO_EV_SEARCH_INPUT        = 8004,
	CSG_AUTO_EV_OPEN_DETAIL         = 8005,
	CSG_AUTO_EV_TOGGLE_ENABLED      = 8006,
	CSG_AUTO_EV_RUN_NOW             = 8007,
	CSG_AUTO_EV_RESTART             = 8008,
	CSG_AUTO_EV_SETTINGS_EDIT       = 8009,
	CSG_AUTO_EV_SETTINGS_SAVE       = 8010,
	CSG_AUTO_EV_SETTINGS_CANCEL     = 8011,
	CSG_AUTO_EV_SCHEDULE_CHANGE     = 8012,
	CSG_AUTO_EV_INSTRUCTIONS_EDIT   = 8013,
	CSG_AUTO_EV_INSTRUCTIONS_SAVE   = 8014,
	CSG_AUTO_EV_INSTRUCTIONS_RESET  = 8015,
	CSG_AUTO_EV_OPEN_RUN            = 8016,
	CSG_AUTO_EV_SHOW_ALL_RUNS       = 8017,
	CSG_AUTO_EV_KIND_CHANGE         = 8018,
	CSG_AUTO_EV_TRIGGER_SELECT      = 8019,
	CSG_AUTO_EV_CREATE_SUBMIT       = 8020,
	CSG_AUTO_EV_DELETE_AUTOMATION   = 8021,
	CSG_AUTO_EV_CLOSE_DETAIL        = 8022
};

const csg_uikit_surface_t       *csg_uikit_automations_surface(void);
const csg_uikit_node_t          *csg_uikit_automations_find_node(uint16_t id);
const char                      *csg_uikit_automations_find_token(const char *css_var);
const csg_uikit_event_binding_t *csg_uikit_automations_find_event(uint16_t event_id);

const char *csg_automation_kind_name(csg_automation_kind_t kind);
const char *csg_automation_trigger_name(csg_automation_trigger_t trigger);
const char *csg_automation_repeat_name(csg_automation_repeat_t repeat);
const char *csg_automation_group_name(csg_automation_group_t group);
const char *csg_automation_sidecar_status_name(csg_automation_sidecar_status_t status);
const char *csg_automation_run_outcome_name(csg_automation_run_outcome_t outcome);

/* Format a 5-field cron expression into caller-supplied buffer (zero heap). */
bool csg_automation_format_cron(csg_automation_repeat_t repeat,
                                uint8_t hour,
                                uint8_t minute,
                                uint8_t every_hours,
                                uint8_t day_of_week,
                                uint8_t day_of_month,
                                const char *time_zone,
                                char *out_buf,
                                size_t out_cap);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_AUTOMATIONS_H */
