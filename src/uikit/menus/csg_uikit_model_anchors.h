#ifndef CSG_UIKIT_MODEL_ANCHORS_H
#define CSG_UIKIT_MODEL_ANCHORS_H

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Static-const registry of all 36 model-selector-* UI anchors owned by
 * ui-menus in docs/checklist/feature_parity.json (ui-menus-0012..ui-menus-0047).
 * Grounded in parity/reverse/bundles/main.js and web/ui/menus/captures/05_model_picker*.json.
 * Zero heap allocations, zero idle timers, pure static const tables.
 */

typedef struct csg_model_anchor {
	const char *checklist_id;
	const char *testid;
	const char *tag;
	const char *role;
	const char *group;
	uint16_t    event_id;
} csg_model_anchor_t;

size_t                    csg_uikit_model_anchors_count(void);
const csg_model_anchor_t *csg_uikit_model_anchor_get(size_t index);
const csg_model_anchor_t *csg_uikit_model_anchor_find(const char *testid);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_MODEL_ANCHORS_H */
