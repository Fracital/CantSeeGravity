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

/* Render structured usage/quota JSON for the web UI and remote clients
 * (emits both live /api/usage quotas[] and legacy primary.models[] fields). */
size_t csg_usage_render_json(
    const csg_account_store_t *store,
    int64_t now_sec,
    char *out_buf,
    size_t out_cap
);

/* Parse a usage JSON payload (accepts both live /api/usage quotas[] and
 * legacy primary.models[] schemas) into the store's primary account.
 * Zero heap allocation. Atomic commit: mutates store only after full validation.
 * Returns >= 0 (number of quota entries parsed; 0 for valid empty array),
 * or < 0 on malformed/out-of-range input. */
int csg_usage_parse_json(
    const char *json,
    csg_account_store_t *store,
    int64_t now_sec
);

/* Render a 1:1 Antigravity View Usage HTML fragment using the exact CSS tokens. */
size_t csg_usage_render_html(
    const csg_account_store_t *store,
    int64_t now_sec,
    char *out_buf,
    size_t out_cap
);

#endif /* CSG_USAGE_UI_H */
