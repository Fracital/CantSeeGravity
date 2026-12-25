#ifndef CSG_GEOMETRY_H
#define CSG_GEOMETRY_H

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Single shared geometry source for CantSeeGravity at the captured 1829x983
 * Antigravity viewport (parity/dom/geometry.json).
 *
 * Every UIKit surface (@ui-header, @ui-sidebar, @ui-composer, @ui-modelpop,
 * @ui-agents, @ui-accounts, @ui-shell, @ui-chrome) reads its anchor rects and
 * unified family-icon box metrics from this table so there is exactly one
 * number per anchor and zero per-surface rounding drift.
 *
 * Static const data only: zero heap allocation, zero idle timers.
 */

#define CSG_GEO_VIEWPORT_W 1829.0f
#define CSG_GEO_VIEWPORT_H 983.0f

typedef struct csg_geo_rect {
    const char *anchor_id;
    uint16_t    capture_idx; /* Index in parity/dom/geometry.json (0xFFFF if chrome overlay) */
    float       x;
    float       y;
    float       w;
    float       h;
} csg_geo_rect_t;

typedef struct csg_geo_icon_metrics {
    float icon_box_w;      /* Unified family icon width (px) */
    float icon_box_h;      /* Unified family icon height (px) */
    float baseline_offset; /* Vertical baseline offset (px) */
    float label_gap;       /* Horizontal gap between icon and label (px) */
    float row_height;      /* Uniform picker/agent/provider row height (px) */
    float row_pad_x;       /* Uniform horizontal row padding (px) */
    float chip_height;     /* Uniform composer chip height (px) */
    float tab_strip_h;     /* Top browser tab strip height (px) */
} csg_geo_icon_metrics_t;

const csg_geo_rect_t         *csg_geometry_anchors(size_t *out_count);
const csg_geo_rect_t         *csg_geometry_find_anchor(const char *anchor_id);
const csg_geo_icon_metrics_t *csg_geometry_icon_metrics(void);

#ifdef __cplusplus
}
#endif

#endif /* CSG_GEOMETRY_H */
