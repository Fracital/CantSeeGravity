#include "csg_geometry.h"

#include <string.h>

/*
 * Exact captured rects from parity/dom/geometry.json (viewport 1829x983) plus
 * browser tab strip and unified family-icon box metrics.
 */
static const csg_geo_rect_t k_geo_anchors[] = {
    { "viewport",          0u,      0.0f,    0.0f, 1829.0f, 983.0f },
    { "tab-strip",         0xFFFFu, 0.0f,    0.0f, 1829.0f,  34.0f },
    { "sidebar",           10u,     0.0f,    0.0f,  256.0f, 983.0f },
    { "sidebar-header",    11u,     0.0f,    0.0f,  256.0f,  40.0f },
    { "top-left-cluster",  894u,    0.0f,    0.0f,  159.6f,  40.0f },
    { "top-right-cluster", 909u, 1793.0f,    0.0f,   36.0f,  40.0f },
    { "main-sheet",        756u,  257.0f,    0.0f, 1572.0f, 983.0f },
    { "main-header",       761u,  257.0f,    0.0f, 1572.0f,  40.0f },
    { "home-canvas",       784u,  257.0f,   40.0f, 1564.0f, 935.0f },
    { "home-greeting",     788u,  835.1f,  312.5f,  407.9f, 168.0f },
    { "home-title",        791u,  835.1f,  448.5f,  407.9f,  32.0f },
    { "composer-dock",     795u,  257.0f,  833.0f, 1564.0f, 142.0f },
    { "composer-box",      799u,  655.0f,  833.0f,  768.0f, 118.0f },
    { "aux-side-panel",    888u, 1829.0f,    0.0f,  628.8f, 983.0f },
    { "sidebar-footer",    0xFFFFu, 8.0f,  943.0f,  240.0f,  32.0f },
    { "settings-dialog",   0xFFFFu, 403.0f, 98.0f, 1024.0f, 786.0f },
};

static const csg_geo_icon_metrics_t k_icon_metrics = {
    .icon_box_w      = 14.0f,
    .icon_box_h      = 14.0f,
    .baseline_offset = 0.0f,
    .label_gap       = 4.0f,
    .row_height      = 32.0f,
    .row_pad_x       = 10.0f,
    .chip_height     = 28.0f,
    .tab_strip_h     = 34.0f,
};

const csg_geo_rect_t *csg_geometry_anchors(size_t *out_count) {
    if (out_count) {
        *out_count = sizeof(k_geo_anchors) / sizeof(k_geo_anchors[0]);
    }
    return k_geo_anchors;
}

const csg_geo_rect_t *csg_geometry_find_anchor(const char *anchor_id) {
    if (!anchor_id) {
        return NULL;
    }
    size_t n = sizeof(k_geo_anchors) / sizeof(k_geo_anchors[0]);
    for (size_t i = 0; i < n; ++i) {
        if (strcmp(k_geo_anchors[i].anchor_id, anchor_id) == 0) {
            return &k_geo_anchors[i];
        }
    }
    return NULL;
}

const csg_geo_icon_metrics_t *csg_geometry_icon_metrics(void) {
    return &k_icon_metrics;
}
