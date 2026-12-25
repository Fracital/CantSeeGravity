#ifndef CSG_UIKIT_PWA_H
#define CSG_UIKIT_PWA_H

#include "web/csg_uikit.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

typedef enum csg_pwa_node_id {
	CSG_PWA_NODE_ROOT           = 1800,
	CSG_PWA_NODE_INSTALL_BTN    = 1801,
	CSG_PWA_NODE_INSTALL_GLYPH  = 1802,
	CSG_PWA_NODE_INSTALL_TESTID = 1803
} csg_pwa_node_id_t;

typedef enum csg_pwa_event_id {
	CSG_PWA_EV_INSTALL = 1718
} csg_pwa_event_id_t;

typedef enum csg_pwa_outcome {
	CSG_PWA_OUTCOME_NONE = 0,
	CSG_PWA_OUTCOME_ACCEPTED = 1,
	CSG_PWA_OUTCOME_DISMISSED = 2,
	CSG_PWA_OUTCOME_UNAVAILABLE = 3,
	CSG_PWA_OUTCOME_ALREADY_INSTALLED = 4
} csg_pwa_outcome_t;

typedef struct csg_pwa_icon_spec {
	const char *src;
	uint16_t width;
	uint16_t height;
	const char *mime_type;
	const char *purpose;
} csg_pwa_icon_spec_t;

typedef struct csg_pwa_manifest_spec {
	const char *name;
	const char *short_name;
	const char *start_url;
	const char *scope;
	const char *display;
	const char *orientation;
	const char *theme_color;
	const char *background_color;
	const csg_pwa_icon_spec_t *icons;
	size_t icon_count;
} csg_pwa_manifest_spec_t;

typedef struct csg_pwa_button_geom {
	float x;
	float y;
	float w;
	float h;
	float border_radius;
	uint16_t event_id;
	const char *element_id;
	const char *test_id;
} csg_pwa_button_geom_t;

typedef struct csg_pwa_state {
	bool secure_context;
	bool sw_registered;
	bool has_deferred_prompt;
	bool installed;
	uint32_t prompt_invocations;
	csg_pwa_outcome_t last_outcome;
} csg_pwa_state_t;

void csg_pwa_state_init(csg_pwa_state_t *st, bool is_secure_context, bool is_standalone);
bool csg_pwa_can_register_sw(const csg_pwa_state_t *st);
bool csg_pwa_mark_sw_registered(csg_pwa_state_t *st);
void csg_pwa_on_before_install_prompt(csg_pwa_state_t *st);
csg_pwa_outcome_t csg_pwa_trigger_install(csg_pwa_state_t *st, bool user_accepted);
void csg_pwa_on_app_installed(csg_pwa_state_t *st);

const csg_uikit_surface_t *csg_uikit_pwa_surface(void);
const csg_pwa_manifest_spec_t *csg_pwa_manifest_spec(void);
const char *csg_pwa_cache_name(void);
const char *const *csg_pwa_precache_urls(size_t *out_count);
csg_pwa_button_geom_t csg_pwa_install_button_geom(void);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_PWA_H */
