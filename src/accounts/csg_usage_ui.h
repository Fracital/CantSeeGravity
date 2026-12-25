#ifndef CSG_USAGE_UI_H
#define CSG_USAGE_UI_H

#include "csg_accounts.h"

#include <stddef.h>
#include <stdint.h>

/*
 * 1:1 Antigravity View Usage and Model Quota UI renderer.
 * Matches parity/screenshots/05_model_picker.png, parity/dom/menus/05_model_picker.json,
 * and parity/css/custom_properties.json dark-mode palette tokens.
 */

/* Render structured usage/quota JSON for the web UI and remote clients. */
size_t csg_usage_render_json(
    const csg_account_store_t *store,
    int64_t now_sec,
    char *out_buf,
    size_t out_cap
);

/* Render a 1:1 Antigravity View Usage HTML fragment using the exact CSS tokens. */
size_t csg_usage_render_html(
    const csg_account_store_t *store,
    int64_t now_sec,
    char *out_buf,
    size_t out_cap
);

#endif /* CSG_USAGE_UI_H */
