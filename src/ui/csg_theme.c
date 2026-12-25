#include "csg_theme.h"

static const csg_theme_tokens_t k_themes[] = {
    [CSG_THEME_DARCY_PINK] = {
        .name           = "darcy-pink",
        .bg_app         = 0xC93678FFu,
        .bg_sidebar     = 0xBC2F6FFFu,
        .bg_composer    = 0xB82D6BFFu,
        .bg_card        = 0xB22B67FFu,
        .bg_hover       = 0xD84587FFu,
        .border_subtle  = 0xF08AB866u,
        .border_active  = 0xFFB3D5CCu,
        .text_primary   = 0xFFF5FAFFu,
        .text_secondary = 0xFAD7E7FFu,
        .text_muted     = 0xF2B5D1CCu,
        .accent         = 0xFF6BB5FFu,
        .accent_soft    = 0xFF6BB544u,
        .snow_color     = 0xFFFFFFE6u,
        .snow_default_on = 1u,
    },
    [CSG_THEME_STOCK_DARK] = {
        .name           = "stock-dark",
        .bg_app         = 0x070708FFu, /* parity/css/custom_properties.json --background: #070708 */
        .bg_sidebar     = 0x111114FFu, /* parity/css/custom_properties.json --sidebar: #111114 */
        .bg_composer    = 0x0D0D11FFu, /* parity/dom/geometry.json idx=817 rgb(13,13,17) */
        .bg_card        = 0x131317FFu, /* parity/css/custom_properties.json --card: #131317 */
        .bg_hover       = 0xFFFFFF17u, /* parity/css/custom_properties.json --sidebar-secondary: rgb(255 255 255 / 0.09) */
        .border_subtle  = 0xFFFFFF0Fu, /* parity/css/custom_properties.json --border: rgb(255 255 255 / 0.06) */
        .border_active  = 0xFFFFFF14u, /* parity/css/custom_properties.json --card-border: rgb(255 255 255 / 0.08) */
        .text_primary   = 0xFFFFFFFFu, /* parity/css/custom_properties.json --foreground: #FFFFFF */
        .text_secondary = 0xBCBDC6FFu, /* parity/css/custom_properties.json --secondary-foreground: #BCBDC6 */
        .text_muted     = 0x87888FFFu, /* parity/css/custom_properties.json --muted-foreground: #87888F */
        .accent         = 0x2F71E3FFu, /* parity/css/custom_properties.json --primary: #2F71E3 */
        .accent_soft    = 0x2F71E333u,
        .snow_color     = 0xFFFFFFE6u,
        .snow_default_on = 0u,
    },
    [CSG_THEME_STOCK_LIGHT] = {
        .name           = "stock-light",
        .bg_app         = 0xFFFFFFFFu,
        .bg_sidebar     = 0xF7F7F8FFu,
        .bg_composer    = 0xFFFFFFFFu,
        .bg_card        = 0xF4F4F5FFu,
        .bg_hover       = 0xE4E4E7FFu,
        .border_subtle  = 0x0000001Au,
        .border_active  = 0x00000033u,
        .text_primary   = 0x18181BFFu,
        .text_secondary = 0x3F3F46FFu,
        .text_muted     = 0x71717AFFu,
        .accent         = 0x2563EBFFu,
        .accent_soft    = 0x2563EB22u,
        .snow_color     = 0xDBEAFEE6u,
        .snow_default_on = 0u,
    },
    [CSG_THEME_SNOW] = {
        .name           = "snow",
        .bg_app         = 0x0E1726FFu,
        .bg_sidebar     = 0x132035FFu,
        .bg_composer    = 0x192A44FFu,
        .bg_card        = 0x15243BFFu,
        .bg_hover       = 0x223859FFu,
        .border_subtle  = 0xCBE7FF33u,
        .border_active  = 0xE0F2FE66u,
        .text_primary   = 0xF0F9FFFFu,
        .text_secondary = 0xBAE6FDFFu,
        .text_muted     = 0x7DD3FCBBu,
        .accent         = 0x38BDF8FFu,
        .accent_soft    = 0x38BDF833u,
        .snow_color     = 0xF8FAFCF2u,
        .snow_default_on = 1u,
    },
};

/* Measured from parity/dom/geometry.json (1829x983):
 * idx=11 sidebar header (0,0,256x40), idx=761 top bar (257,0,1572x40),
 * idx=817 .surface-composer (655,833,768x118, radius 21px, bottom margin 32px).
 */
static const csg_layout_metrics_t k_default_layout = {
    .top_tabbar_h           = 40.0f,
    .header_h               = 40.0f,
    .sidebar_w              = 256.0f,
    .overview_w             = 360.0f,
    .composer_min_h         = 118.0f,
    .composer_max_w         = 768.0f,
    .composer_radius        = 21.0f,
    .composer_bottom_margin = 32.0f,
    .step_rail_w            = 24.0f,
};

const csg_theme_tokens_t *csg_theme_get(csg_theme_id_t id) {
    if ((int)id < 0 || id >= CSG_THEME_COUNT) {
        return &k_themes[CSG_THEME_DARCY_PINK];
    }
    return &k_themes[id];
}

const csg_layout_metrics_t *csg_layout_metrics_default(void) {
    return &k_default_layout;
}
