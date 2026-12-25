#ifndef CSG_SHORTCUT_RUNTIME_H
#define CSG_SHORTCUT_RUNTIME_H

#include "web/csg_uikit.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Drop-in C11 shortcut runtime for cantseegravity.
 *
 * Grounded 1:1 in:
 *   - parity/reverse/bundles/main.js (jra@2114629, sk@2119197, ygf@15030962,
 *     Jud@8835130, FastPick@10019484)
 *   - parity/assets/fetched/i18n/en.json
 *   - parity/reverse/asar/dist/menu.js
 *   - parity/reverse/asar/dist/keybindings.js
 *   - parity/reverse/asar/dist/computer/computerTray.js
 *   - parity/dom/live_dom.json
 *   - parity/reverse/js_analysis/routes.json
 *
 * Strict C11, zero heap allocation, zero idle timers, wasm32-wasi ready.
 */

#define CSG_SR_MOD_NONE  0x00u
#define CSG_SR_MOD_CTRL  0x01u
#define CSG_SR_MOD_ALT   0x02u
#define CSG_SR_MOD_SHIFT 0x04u
#define CSG_SR_MOD_META  0x08u

#define CSG_SR_FLAG_NONE           0x00u
#define CSG_SR_FLAG_DISABLE_IN_WEB 0x01u
#define CSG_SR_FLAG_IS_HOLD        0x02u
#define CSG_SR_FLAG_LOOSE_MATCH    0x04u
#define CSG_SR_FLAG_PALETTE_ONLY   0x08u

#define CSG_SR_SURFACE_ID   CSG_SURF_ID_SHORTCUT_RT /* 16 */
#define CSG_SR_EVENT_BASE   2700u
#define CSG_SR_EVENT_MAX    2899u
#define CSG_SR_MAX_BINDINGS 256u

typedef enum {
	CSG_SR_SCOPE_GLOBAL       = 0,
	CSG_SR_SCOPE_WINDOW       = 1,
	CSG_SR_SCOPE_EDITOR       = 2,
	CSG_SR_SCOPE_COMPOSER     = 3,
	CSG_SR_SCOPE_CONVERSATION = 4,
	CSG_SR_SCOPE_TERMINAL     = 5,
	CSG_SR_SCOPE_SETTINGS     = 6,
	CSG_SR_SCOPE_PALETTE      = 7
} csg_sr_scope_t;

typedef enum {
	CSG_SR_EV_KEYDOWN = 0,
	CSG_SR_EV_KEYUP   = 1,
	CSG_SR_EV_ACTION  = 2
} csg_sr_event_type_t;

typedef struct csg_sr_binding {
	uint16_t            id;
	uint16_t            event_id;
	const char         *action_id;
	const char         *label;
	csg_sr_scope_t      scope;
	const char         *dispatch_target;
	uint8_t             win_mods;
	const char         *win_key;
	const char         *win_code;
	const char         *win_combo;
	uint8_t             mac_mods;
	const char         *mac_key;
	const char         *mac_code;
	const char         *mac_combo;
	csg_sr_event_type_t event_type;
	uint8_t             flags;
} csg_sr_binding_t;

typedef struct csg_sr_key_event {
	uint8_t             mods;
	const char         *key;
	const char         *code;
	csg_sr_event_type_t event_type;
	csg_sr_scope_t      scope;
	bool                is_macos;
	bool                is_hold;
	bool                bind_web_disabled;
} csg_sr_key_event_t;

typedef void (*csg_sr_dispatch_fn)(const csg_sr_binding_t *binding, void *user_data);

typedef struct csg_sr_runtime {
	csg_sr_dispatch_fn on_dispatch;
	void              *user_data;
	bool               bind_web_disabled;
	uint32_t           total_dispatches;
	uint32_t           alloc_count;
	uint32_t           idle_timer_count;
	uint32_t           fired_per_index[CSG_SR_MAX_BINDINGS];
} csg_sr_runtime_t;

void                       csg_sr_init(csg_sr_runtime_t *rt, csg_sr_dispatch_fn cb, void *user_data);
const csg_uikit_surface_t *csg_shortcut_runtime_surface(void);
uint32_t                   csg_shortcut_runtime_surface_id(void);
const csg_sr_binding_t    *csg_sr_table(size_t *out_count);
const csg_sr_binding_t *csg_sr_get(size_t index);
const csg_sr_binding_t *csg_sr_find_action(const char *action_id);

/*
 * Match the highest-priority binding for an incoming key event.
 * Priority: exact scope > CSG_SR_SCOPE_WINDOW > CSG_SR_SCOPE_GLOBAL.
 * When bind_web_disabled is true, bindings marked CSG_SR_FLAG_DISABLE_IN_WEB
 * are included and dispatched identically to desktop Electron/PWA.
 */
const csg_sr_binding_t *csg_sr_match(const csg_sr_key_event_t *ev);

/*
 * Collect all matching bindings for an event (useful when multiple actions
 * share a chord across scopes or hold/tap variants).
 */
size_t                  csg_sr_match_all(const csg_sr_key_event_t *ev,
                                         const csg_sr_binding_t **out_matches,
                                         size_t max_matches);

/* Dispatch by key event, by exact table index, or by action_id. */
const csg_sr_binding_t *csg_sr_dispatch_event(csg_sr_runtime_t *rt,
                                              const csg_sr_key_event_t *ev);
const csg_sr_binding_t *csg_sr_dispatch_index(csg_sr_runtime_t *rt, size_t index);
const csg_sr_binding_t *csg_sr_dispatch_action(csg_sr_runtime_t *rt, const char *action_id);

uint32_t                csg_sr_fired_for_index(const csg_sr_runtime_t *rt, size_t index);
uint32_t                csg_sr_unique_rows_fired(const csg_sr_runtime_t *rt);

/* Static-state WASM reactor exports (zero heap allocation, zero idle timers). */
void                    csg_sr_wasm_init(void);
uint32_t                csg_sr_wasm_count(void);
int32_t                 csg_sr_wasm_match_index(uint32_t mods, uint32_t key_char,
                                                uint32_t is_macos, uint32_t scope,
                                                uint32_t event_type, uint32_t is_hold);
int32_t                 csg_sr_wasm_dispatch_index(uint32_t index);
uint32_t                csg_sr_wasm_fired_count(void);
uint32_t                csg_sr_wasm_unique_fired(void);
uint32_t                csg_sr_wasm_alloc_count(void);
uint32_t                csg_sr_wasm_idle_timers(void);

#ifdef __cplusplus
}
#endif

#endif /* CSG_SHORTCUT_RUNTIME_H */
