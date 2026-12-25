#ifndef CSG_UIKIT_HMR_H
#define CSG_UIKIT_HMR_H

#include "web/csg_uikit.h"
#include "web/csg_vdom.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define CSG_UIKIT_HMR_SNAPSHOT_MAGIC   0x43534748u /* "CSGH" */
#define CSG_UIKIT_HMR_SNAPSHOT_VERSION 1u
#define CSG_UIKIT_HMR_SNAPSHOT_BYTES   32u
#define CSG_UIKIT_HMR_EVENT_PING       3101u /* CSG_SURF_ID_HMR range 3100..3199 */

typedef enum {
	CSG_UIKIT_HMR_REHYDRATE_OK = 0,
	CSG_UIKIT_HMR_REHYDRATE_FALLBACK = 1
} csg_uikit_hmr_rehydrate_status_t;

typedef struct {
	uint32_t generation;
	uint32_t ping_count;
	uint32_t chat_scroll_top;
	uint32_t open_menu_id;
	uint32_t model_index;
	uint32_t conversation_count;
	uint8_t  sidebar_open;
	uint8_t  aux_open;
	uint8_t  active_panel;
	uint8_t  surface_flags;
} csg_uikit_hmr_state_t;

typedef struct {
	csg_uikit_hmr_rehydrate_status_t status;
	uint32_t                         patch_len;
	const char                      *fallback_reason;
} csg_uikit_hmr_rehydrate_result_t;

const csg_uikit_surface_t *csg_uikit_hmr_surface(void);
uint32_t                   csg_uikit_hmr_surface_version(void);

void   csg_uikit_hmr_state_init(csg_uikit_hmr_state_t *state);
size_t csg_uikit_hmr_snapshot_encode(const csg_uikit_hmr_state_t *state,
                                     uint8_t *dst, size_t cap);
bool   csg_uikit_hmr_snapshot_decode(const uint8_t *src, size_t len,
                                     csg_uikit_hmr_state_t *out,
                                     const char **reason_out);

uint32_t csg_uikit_hmr_mount(csg_vdom_t *v, const csg_uikit_surface_t *surface,
                             const csg_uikit_hmr_state_t *state);

csg_uikit_hmr_rehydrate_result_t csg_uikit_hmr_rehydrate(
	csg_vdom_t *v,
	const csg_uikit_surface_t *surface,
	const uint8_t *snapshot,
	size_t snapshot_len,
	csg_uikit_hmr_state_t *state_out
);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_HMR_H */
