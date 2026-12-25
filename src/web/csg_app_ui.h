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

typedef struct {
	csg_ide_t       *ide;
	csg_transport_t *transport;
	csg_vdom_t       vdom;
	char             draft_prompt[128];
	char             last_message[128];
	uint32_t         messages_sent;
	const char      *transport_label;
} csg_web_app_t;

void     csg_web_app_init(csg_web_app_t *app, csg_ide_t *ide, csg_transport_t *transport,
                          const char *transport_label);
uint32_t csg_web_app_render(csg_web_app_t *app);
uint32_t csg_web_app_tick(csg_web_app_t *app, uint64_t now_ms, float dt_sec);
uint32_t csg_web_app_dispatch_event(csg_web_app_t *app, uint16_t node_id,
                                    csg_dom_event_type_t type, const char *payload, size_t len);

#ifdef __cplusplus
}
#endif

#endif /* CSG_APP_UI_H */
