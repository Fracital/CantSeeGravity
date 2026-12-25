#ifndef CSG_APP_UI_H
#define CSG_APP_UI_H

#include "csg_vdom.h"
#include "../ide/csg_ide.h"
#include "../net/csg_transport.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define CSG_HMR_MAGIC   0x43484D52u /* "CHMR" */
#define CSG_HMR_VERSION 1u

typedef enum {
	CSG_HMR_SURF_ALL      = 0,
	CSG_HMR_SURF_SHELL    = 1,
	CSG_HMR_SURF_HEADER   = 2,
	CSG_HMR_SURF_SIDEBAR  = 3,
	CSG_HMR_SURF_COMPOSER = 4,
	CSG_HMR_SURF_CHAT     = 5,
	CSG_HMR_SURF_MENUS    = 6,
	CSG_HMR_SURF_SETTINGS = 7,
	CSG_HMR_SURF_ACCOUNTS = 8,
	CSG_HMR_SURF_AGENTS   = 9
} csg_hmr_surface_id_t;

typedef struct {
	uint32_t magic;
	uint32_t version;
	uint32_t active_panel;
	uint32_t theme;
	uint8_t  sidebar_open;
	uint8_t  overview_open;
	uint16_t reserved;
	uint32_t open_menu_mask;
	int32_t  chat_scroll_px;
	uint32_t messages_sent;
	char     active_model[96];
	char     active_workspace[64];
	char     draft_prompt[128];
	char     last_message[128];
} csg_hmr_state_t;

typedef struct {
	csg_ide_t       *ide;
	csg_transport_t *transport;
	csg_vdom_t       vdom;
	char             draft_prompt[128];
	char             last_message[128];
	uint32_t         messages_sent;
	uint32_t         open_menu_mask;
	int32_t          chat_scroll_px;
	uint32_t         hmr_generation;
	const char      *transport_label;
} csg_web_app_t;

void     csg_web_app_init(csg_web_app_t *app, csg_ide_t *ide, csg_transport_t *transport,
                          const char *transport_label);
uint32_t csg_web_app_render(csg_web_app_t *app);
uint32_t csg_web_app_tick(csg_web_app_t *app, uint64_t now_ms, float dt_sec);
uint32_t csg_web_app_dispatch_event(csg_web_app_t *app, uint16_t node_id,
                                    csg_dom_event_type_t type, const char *payload, size_t len);

/* Zero-alloc HMR snapshot, rehydration, and surface remount seam. */
size_t   csg_web_app_hmr_snapshot(const csg_web_app_t *app, uint8_t *out_buf, size_t cap);
bool     csg_web_app_hmr_rehydrate(csg_web_app_t *app, const uint8_t *buf, size_t len);
uint32_t csg_web_app_hmr_remount_surface(csg_web_app_t *app, uint16_t surface_id);

#ifdef __cplusplus
}
#endif

#endif /* CSG_APP_UI_H */
