#ifndef CSG_THEME_H
#define CSG_THEME_H

#include <stdint.h>

/*
 * Parity theme tokens and layout metrics extracted from Antigravity 2.43.1
 * (parity/css/custom_properties.json, parity/css/stylesheets/live.css,
 * parity/dom/geometry.json).
 */

typedef enum csg_theme_id {
    CSG_THEME_DARCY_PINK = 0,
    CSG_THEME_STOCK_DARK = 1,
    CSG_THEME_STOCK_LIGHT = 2,
    CSG_THEME_SNOW = 3,
    CSG_THEME_COUNT = 4,
} csg_theme_id_t;

typedef struct csg_theme_tokens {
    const char *name;
    uint32_t bg_app;          /* 0xRRGGBBAA */
    uint32_t bg_sidebar;
    uint32_t bg_composer;
    uint32_t bg_card;
    uint32_t bg_hover;
    uint32_t border_subtle;
    uint32_t border_active;
    uint32_t text_primary;
    uint32_t text_secondary;
    uint32_t text_muted;
    uint32_t accent;
    uint32_t accent_soft;
    uint32_t snow_color;
    uint8_t  snow_default_on;
} csg_theme_tokens_t;

typedef struct csg_layout_metrics {
    float top_tabbar_h;
    float header_h;
    float sidebar_w;
    float overview_w;
    float composer_min_h;
    float composer_max_w;
    float composer_radius;
    float composer_bottom_margin;
    float step_rail_w;
} csg_layout_metrics_t;

const csg_theme_tokens_t *csg_theme_get(csg_theme_id_t id);
const csg_layout_metrics_t *csg_layout_metrics_default(void);

#endif /* CSG_THEME_H */
