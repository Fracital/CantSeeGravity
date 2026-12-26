#ifndef CSG_UIKIT_MODS_H
#define CSG_UIKIT_MODS_H

#include "adapter/csg_tool_adapter.h"
#include "providers/csg_provider.h"
#include "web/csg_uikit.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Static-const Mod & Patch Separation (Stock vs KNOWN_MODS) and
 * Kali / Security Tooling (DESIGN) UIKit descriptors grounded in:
 *   - parity/reverse/asar/dist/customPatches.js (L58-L75 KNOWN_MODS,
 *     L97-L115 getPatchesGate, L132-L185 stock auth/model scrub,
 *     L1204-L1816 IPC handlers, L1817-L1903 attachMainPatches,
 *     L3018-L3048 prepareLanguageServerSpawn, L3116-L3446 live injection)
 *   - parity/reverse/asar/dist/{main,languageServer,utils}.js and
 *     remote/{hostStores,remoteManager}.js (stock hook call sites)
 *   - parity/reverse/bundles/main.js (L14542 jetski.seasonalTouches.enabled,
 *     L20711-L20767 holiday hat/frost/snow DOM anchors)
 *   - parity/dom/controls.json (idx 71 Holiday gift 70x54 at 656,818;
 *     idx 72 Hide holiday hat 20x20 at 1382,858)
 *   - parity/css/stylesheets/live.css (L2108 .holiday-snow-overlay,
 *     L2123 .holiday-frost-overlay, L4144-L9496 mod UI sections)
 *   - parity/css/custom_properties.json (dark-mode design tokens)
 *   - src/adapter/csg_tool_adapter.h & src/providers/csg_provider.h
 *     (real tool and provider names for Kali DESIGN surfaces)
 *   - src/web/csg_uikit.h (shared static-const ABI for csg_vdom_mount_surface)
 *
 * Zero heap allocation, zero idle timers, static const data only.
 */

#define CSG_MODS_VIEWPORT_W         1829.0f
#define CSG_MODS_VIEWPORT_H         983.0f
#define CSG_MODS_COUNT              15u
#define CSG_MODS_CHECKLIST_ROWS     39u
#define CSG_KALI_SURFACE_COUNT      4u
#define CSG_KALI_TOOL_ROUTE_COUNT   17u

/* Controls.json captured geometry for seasonal controls */
#define CSG_MODS_HOLIDAY_GIFT_X     656.0f
#define CSG_MODS_HOLIDAY_GIFT_Y     818.0f
#define CSG_MODS_HOLIDAY_GIFT_W     70.0f
#define CSG_MODS_HOLIDAY_GIFT_H     54.0f

#define CSG_MODS_HIDE_HAT_X         1382.0f
#define CSG_MODS_HIDE_HAT_Y         858.0f
#define CSG_MODS_HIDE_HAT_W         20.0f
#define CSG_MODS_HIDE_HAT_H         20.0f

/* Enumerates the 15 KNOWN_MODS in exact customPatches.js:L58-L74 order */
typedef enum csg_known_mod_id {
	CSG_MOD_ACCOUNT_SWITCHER = 0,
	CSG_MOD_NEON_MODEL_LOCK,
	CSG_MOD_DARCY_IDENTITY,
	CSG_MOD_CUSTOM_THEME,
	CSG_MOD_SNOW_EFFECT,
	CSG_MOD_ONBOARDING_BYPASS,
	CSG_MOD_INSTANT_SETTINGS,
	CSG_MOD_MULTI_MONITOR,
	CSG_MOD_BROWSER_TAB_BAR,
	CSG_MOD_TAB_AUTOCOMPLETE,
	CSG_MOD_PERSONA_MOD,
	CSG_MOD_MODEL_FALLBACK,
	CSG_MOD_ORCHESTRATOR_QUOTA_FALLBACK,
	CSG_MOD_TOKENMAXXING,
	CSG_MOD_VOICE_AGENT,
	CSG_MOD_COUNT
} csg_known_mod_id_t;

typedef enum csg_mod_layer_kind {
	CSG_MOD_LAYER_MAIN_AND_PROXY = 0,
	CSG_MOD_LAYER_RENDERER_LIVE  = 1,
	CSG_MOD_LAYER_WINDOW_MANAGER = 2,
	CSG_MOD_LAYER_STORAGE_SYNC   = 3,
	CSG_MOD_LAYER_CSS_AND_FX     = 4
} csg_mod_layer_kind_t;

typedef enum csg_mods_event_id {
	CSG_MODS_EV_MASTER_TOGGLE        = 800,
	CSG_MODS_EV_MOD_TOGGLE           = 801,
	CSG_MODS_EV_PRIORITY_UP          = 802,
	CSG_MODS_EV_PRIORITY_DOWN        = 803,
	CSG_MODS_EV_RESET_TO_STOCK       = 804,
	CSG_MODS_EV_FILTER_ALL           = 805,
	CSG_MODS_EV_FILTER_ENABLED       = 806,
	CSG_MODS_EV_FILTER_CONFLICTS     = 807,
	CSG_MODS_EV_SEASONAL_TOGGLE      = 810,
	CSG_MODS_EV_HOLIDAY_GIFT_CLICK   = 811,
	CSG_MODS_EV_HOLIDAY_HAT_HIDE     = 812,
	CSG_MODS_EV_HOLIDAY_CELEBRATE    = 813,
	CSG_MODS_EV_FROST_DISMISS        = 814,
	CSG_MODS_EV_TAB_MODS             = 820,
	CSG_MODS_EV_TAB_SEASONAL         = 821,
	CSG_MODS_EV_TAB_KALI             = 822,
	CSG_KALI_EV_ROUTE_TOOL           = 830,
	CSG_KALI_EV_VERIFY_SCOPE         = 831,
	CSG_KALI_EV_TOGGLE_DIFF          = 832,
	CSG_KALI_EV_SANDBOX_CHECK        = 833
} csg_mods_event_id_t;

typedef struct csg_known_mod_desc {
	csg_known_mod_id_t   id;
	const char          *mod_key;
	const char          *display_name;
	const char          *checklist_id;
	uint32_t             custom_patches_line;
	csg_mod_layer_kind_t layer;
	const char          *patch_target;
	const char          *stock_symbol_override;
	const char          *mod_behavior;
	const char          *enable_disable_semantics;
	uint8_t              default_priority; /* 1..15, lower applies first */
	uint32_t             conflict_mask;    /* Bitmask of (1u << csg_known_mod_id_t) */
	bool                 requires_restart;
	bool                 default_enabled;
} csg_known_mod_desc_t;

typedef struct csg_mod_anchor_desc {
	const char *checklist_id;
	const char *surface;
	const char *feature;
	bool        is_design;
	const char *artifact;
	const char *locator;
	const char *owner;
} csg_mod_anchor_desc_t;

typedef struct csg_kali_surface_desc {
	const char *checklist_id;
	const char *title;
	const char *artifact;
	const char *summary;
	bool        is_design;
} csg_kali_surface_desc_t;

typedef struct csg_kali_tool_route_desc {
	csg_generic_tool_id_t generic_tool;
	const char           *generic_name;
	csg_provider_id_t     default_provider;
	const char           *provider_slug;
	const char           *audit_category;
	bool                  requires_scope_gate;
	bool                  sandbox_isolated;
} csg_kali_tool_route_desc_t;

typedef struct csg_mods_state {
	bool     patches_disabled_env;
	bool     patches_enabled;
	uint32_t enabled_mask;
	uint8_t  priority_order[CSG_MODS_COUNT]; /* index -> mod id in override order */
	bool     seasonal_touches_enabled;       /* jetski.seasonalTouches.enabled */
	bool     holiday_hat_visible;
	bool     holiday_frost_dismissed;
	uint8_t  active_tab;                     /* 0=mods, 1=seasonal, 2=kali */
	uint8_t  filter_mode;                    /* 0=all, 1=enabled, 2=conflicts */
	uint32_t reset_to_stock_count;
	bool     kali_scope_verified;
	bool     kali_diff_open;
	bool     kali_sandbox_locked;
} csg_mods_state_t;

/* Static-const surfaces consumable by csg_vdom_mount_surface() */
const csg_uikit_surface_t *csg_uikit_mods_surface(void);
const csg_uikit_surface_t *csg_uikit_mods_kali_surface(void);

/* Static-const data tables */
const csg_known_mod_desc_t       *csg_uikit_mods_table(size_t *out_count);
const csg_known_mod_desc_t       *csg_uikit_mods_find(const char *mod_key);
const csg_mod_anchor_desc_t      *csg_uikit_mods_anchors(size_t *out_count);
const csg_kali_surface_desc_t    *csg_uikit_kali_surfaces(size_t *out_count);
const csg_kali_tool_route_desc_t *csg_uikit_mods_kali_routes(size_t *out_count);

/* Pure zero-alloc state machine */
void     csg_uikit_mods_state_init(csg_mods_state_t *st);
bool     csg_uikit_mods_is_stock_mode(const csg_mods_state_t *st);
bool     csg_uikit_mods_toggle(csg_mods_state_t *st, uint8_t mod_index);
bool     csg_uikit_mods_move_priority(csg_mods_state_t *st, uint8_t slot_index, int8_t delta);
uint32_t csg_uikit_mods_active_conflicts(const csg_mods_state_t *st, uint8_t mod_index);
void     csg_uikit_mods_reset_to_stock(csg_mods_state_t *st);
bool     csg_uikit_mods_handle_event(csg_mods_state_t *st, uint16_t event_id, const char *payload);

/* Pure zero-alloc scope gate check for kali-security-0002 (DESIGN) */
bool     csg_uikit_kali_scope_validate(const char *target_host, const char *authorized_scope);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_MODS_H */
