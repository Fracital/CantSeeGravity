#ifndef CSG_FAMILY_ICONS_H
#define CSG_FAMILY_ICONS_H

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Shared static-const inline SVG family icon registry for models and the
 * orchestrator, extracted from Antigravity's captured bundle/live runtime.
 * Every icon uses the unified 14x14 box from csg_geometry_icon_metrics().
 * Zero heap allocation, zero idle timers.
 */

typedef struct csg_family_icon {
    const char *family_id;
    const char *color_hex;
    const char *view_box;
    uint16_t    box_px;
    const char *inline_svg;
} csg_family_icon_t;

const csg_family_icon_t *csg_family_icons_all(size_t *out_count);
const csg_family_icon_t *csg_family_icon_find(const char *family_id);
const csg_family_icon_t *csg_family_icon_for_model(const char *model_or_provider);

#ifdef __cplusplus
}
#endif

#endif /* CSG_FAMILY_ICONS_H */
