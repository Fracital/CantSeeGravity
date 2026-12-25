#ifndef CSG_SHELL_DESC_H
#define CSG_SHELL_DESC_H

#include "../../ui/csg_theme.h"

#include <stddef.h>
#include <stdint.h>

/*
 * Static-const Antigravity shell descriptor (src/uikit/shell/).
 * Zero heap allocations, zero idle timers.
 * Every geometry rect and CSS class traces to parity/dom/geometry.json
 * and parity/css/computed_styles.json (1829x983 live capture).
 */

typedef struct csg_shell_node {
    uint16_t id;
    uint16_t parent_id;
    const char *tag;
    const char *dom_id;
    const char *classes;
    const char *text;
    float x;
    float y;
    float w;
    float h;
    uint16_t event_id;
} csg_shell_node_t;

typedef struct csg_shell_token {
    const char *css_var;
    const char *value;
} csg_shell_token_t;

typedef struct csg_shell_event_binding {
    uint16_t event_id;
    const char *dom_event;
    const char *action_name;
} csg_shell_event_binding_t;

enum {
    CSG_EVT_NONE = 0,
    CSG_EVT_NEW_CONVERSATION = 1,
    CSG_EVT_OPEN_AUTOMATIONS = 2,
    CSG_EVT_OPEN_PLUGINS = 3,
    CSG_EVT_OPEN_SETTINGS = 4,
    CSG_EVT_OPEN_SEARCH = 5,
    CSG_EVT_OPEN_MODEL_PICKER = 6,
    CSG_EVT_OPEN_EXEC_MODE = 7,
    CSG_EVT_SUBMIT_PROMPT = 8,
    CSG_EVT_TOGGLE_SNOW = 9,
};

const csg_shell_node_t *csg_shell_nodes(size_t *out_count);
const csg_shell_token_t *csg_shell_tokens(csg_theme_id_t theme, size_t *out_count);
const csg_shell_event_binding_t *csg_shell_events(size_t *out_count);
const csg_shell_node_t *csg_shell_find_by_dom_id(const char *dom_id);

#endif /* CSG_SHELL_DESC_H */
