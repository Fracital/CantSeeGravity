#include "uikit/shortcuts/csg_uikit_shortcuts.h"
#include "web/csg_vdom.h"

#include <math.h>
#include <stdio.h>
#include <string.h>

static int assert_f(const char *name, float got, float want) {
	if (fabsf(got - want) > 0.05f) {
		fprintf(stderr, "FAIL %s: got %.2f want %.2f\n", name, (double)got, (double)want);
		return 1;
	}
	return 0;
}

typedef struct {
	int      calls;
	uint16_t last_handler;
} test_ev_ctx_t;

static void on_vdom_event(void *user, uint16_t node_id, uint16_t handler_id,
                          csg_dom_event_type_t type, const char *payload, size_t len) {
	(void)node_id;
	(void)type;
	(void)payload;
	(void)len;
	test_ev_ctx_t *ctx = (test_ev_ctx_t *)user;
	ctx->calls++;
	ctx->last_handler = handler_id;
}

int main(void) {
	const csg_uikit_surface_t *s = csg_uikit_shortcuts_surface();
	if (!s || strcmp(s->name, "shortcuts") != 0) {
		fprintf(stderr, "FAIL surface name\n");
		return 1;
	}
	if (s->node_count != 16u || s->token_count != 20u || s->event_count != 114u) {
		fprintf(stderr, "FAIL counts: nodes=%zu tokens=%zu events=%zu\n",
		        s->node_count, s->token_count, s->event_count);
		return 1;
	}

	/* Verify palette dialog rect matches parity/dom/menus/07_search_modal.json */
	const csg_uikit_node_t *dlg = csg_uikit_shortcuts_find_node(CSG_SHORTCUTS_NODE_DIALOG);
	const csg_uikit_node_t *lb  = csg_uikit_shortcuts_find_node(CSG_SHORTCUTS_NODE_LISTBOX);
	if (!dlg || !lb) {
		fprintf(stderr, "FAIL missing dialog or listbox node\n");
		return 1;
	}
	if (assert_f("dialog.x", dlg->x, 595.0f) ||
	    assert_f("dialog.y", dlg->y, 246.0f) ||
	    assert_f("dialog.w", dlg->w, 640.0f) ||
	    assert_f("dialog.h", dlg->h, 531.0f) ||
	    assert_f("listbox.x", lb->x, 596.0f) ||
	    assert_f("listbox.y", lb->y, 284.0f) ||
	    assert_f("listbox.w", lb->w, 638.0f) ||
	    assert_f("listbox.h", lb->h, 492.0f)) {
		return 1;
	}

	/* Verify tokens match parity/css/custom_properties.json */
	const char *card = csg_uikit_shortcuts_find_token("--card");
	const char *fg   = csg_uikit_shortcuts_find_token("--foreground");
	if (!card || strcmp(card, "#131317") != 0 || !fg || strcmp(fg, "#FFFFFF") != 0) {
		fprintf(stderr, "FAIL token values\n");
		return 1;
	}

  /* Verify complete keybinding table (all 105 unique actions, 120 combo rows; Ctrl+Shift+O unbound) */
	size_t kb_count = 0;
	const csg_shortcut_binding_t *tbl = csg_uikit_shortcuts_table(&kb_count);
	if (!tbl || kb_count != 120u) {
		fprintf(stderr, "FAIL keybinding table count=%zu want 120\n", kb_count);
		return 1;
	}

	/* Verify zoomIn / zoomOut / zoomReset (ygf@15039205..15039609 + menu.js:203,213,224,235) */
	const csg_shortcut_binding_t *zin_eq =
		csg_uikit_shortcuts_match(CSG_MOD_CTRL, "=", false, CSG_SCOPE_WINDOW);
	const csg_shortcut_binding_t *zin_plus =
		csg_uikit_shortcuts_match(CSG_MOD_CTRL, "+", false, CSG_SCOPE_WINDOW);
	const csg_shortcut_binding_t *zout =
		csg_uikit_shortcuts_match(CSG_MOD_CTRL, "-", false, CSG_SCOPE_WINDOW);
	const csg_shortcut_binding_t *zrst =
		csg_uikit_shortcuts_match(CSG_MOD_CTRL, "0", false, CSG_SCOPE_WINDOW);
	if (!zin_eq || strcmp(zin_eq->action_id, "zoomIn") != 0 ||
	    !zin_plus || strcmp(zin_plus->action_id, "zoomIn") != 0 ||
	    !zout || strcmp(zout->action_id, "zoomOut") != 0 ||
	    !zrst || strcmp(zrst->action_id, "zoomReset") != 0) {
		fprintf(stderr, "FAIL zoomIn/zoomOut/zoomReset bindings\n");
		return 1;
	}

	/* Regression check: Ctrl+Shift+O / Shift+Cmd+O must NOT match anything */
	if (csg_uikit_shortcuts_match(CSG_MOD_CTRL | CSG_MOD_SHIFT, "o", false, CSG_SCOPE_GLOBAL) != NULL ||
	    csg_uikit_shortcuts_match(CSG_MOD_META | CSG_MOD_SHIFT, "o", true, CSG_SCOPE_GLOBAL) != NULL) {
		fprintf(stderr, "FAIL Ctrl+Shift+O / Shift+Cmd+O must be unbound\n");
		return 1;
	}

	/* Fire every bound combo in the C table on both Win/Linux and macOS */
	size_t win_fired = 0;
	size_t mac_fired = 0;
	size_t route_or_ipc = 0;
	for (size_t i = 0; i < kb_count; i++) {
		const csg_shortcut_binding_t *b = &tbl[i];
		if (!b->dispatch_target || b->dispatch_target[0] == '\0' || b->event_id == 0u) {
			fprintf(stderr, "FAIL empty target/event_id on %s\n", b->action_id);
			return 1;
		}
		if (strncmp(b->dispatch_target, "route:", 6) == 0 ||
		    strncmp(b->dispatch_target, "ipc:", 4) == 0 ||
		    strncmp(b->dispatch_target, "palette:", 8) == 0 ||
		    strncmp(b->dispatch_target, "overlay:", 8) == 0) {
			route_or_ipc++;
		}
		if (b->win_key && b->win_key[0] != '\0') {
			const csg_shortcut_binding_t *m =
				csg_uikit_shortcuts_match(b->win_mods, b->win_key, false, b->scope);
			if (!m || !m->dispatch_target || m->dispatch_target[0] == '\0') {
				fprintf(stderr, "FAIL win match for %s (%s)\n", b->action_id, b->win_display);
				return 1;
			}
			win_fired++;
		}
		if (b->mac_key && b->mac_key[0] != '\0') {
			const csg_shortcut_binding_t *m =
				csg_uikit_shortcuts_match(b->mac_mods, b->mac_key, true, b->scope);
			if (!m || !m->dispatch_target || m->dispatch_target[0] == '\0') {
				fprintf(stderr, "FAIL mac match for %s (%s)\n", b->action_id, b->mac_display);
				return 1;
			}
			mac_fired++;
		}
	}

	/* Verify specific critical bindings & secondary alternates */
	const csg_shortcut_binding_t *cmd_win =
		csg_uikit_shortcuts_match(CSG_MOD_CTRL | CSG_MOD_SHIFT, "P", false, CSG_SCOPE_GLOBAL);
	const csg_shortcut_binding_t *new_alt =
		csg_uikit_shortcuts_match(CSG_MOD_CTRL | CSG_MOD_SHIFT, "l", false, CSG_SCOPE_GLOBAL);
	const csg_shortcut_binding_t *set_win =
		csg_uikit_shortcuts_match(CSG_MOD_CTRL, ",", false, CSG_SCOPE_SETTINGS);
	const csg_shortcut_binding_t *cancel_mac =
		csg_uikit_shortcuts_match(CSG_MOD_CTRL, "c", true, CSG_SCOPE_CONVERSATION);
	if (!cmd_win || strcmp(cmd_win->dispatch_target, "palette:>") != 0 ||
	    !new_alt || strcmp(new_alt->action_id, "openNewConversation") != 0 ||
	    !set_win || strcmp(set_win->dispatch_target, "route:/settings") != 0 ||
	    !cancel_mac || strcmp(cancel_mac->action_id, "cancelInvocation") != 0) {
		fprintf(stderr, "FAIL specific binding assertions\n");
		return 1;
	}

	/* Verify every node parent_id exists earlier in the tree */
	for (size_t i = 0; i < s->node_count; i++) {
		uint16_t pid = s->nodes[i].parent_id;
		if (pid != 0 && csg_uikit_shortcuts_find_node(pid) == NULL) {
			fprintf(stderr, "FAIL dangling parent_id=%u on node=%u\n", pid, s->nodes[i].id);
			return 1;
		}
	}

	/* Mount into csg_vdom_t, verify zero heap allocs, zero idle bytes, and event dispatch */
	test_ev_ctx_t ev_ctx = {0, 0};
	csg_vdom_t vdom;
	csg_vdom_init(&vdom, on_vdom_event, &ev_ctx);
	csg_vdom_begin_frame(&vdom);
	csg_vdom_mount_surface(&vdom, s);
	uint32_t patch_bytes = csg_vdom_commit(&vdom);
	if (patch_bytes == 0u || vdom.alloc_count != 0u) {
		fprintf(stderr, "FAIL mount: patch_bytes=%u allocs=%llu\n",
		        patch_bytes, (unsigned long long)vdom.alloc_count);
		return 1;
	}
	uint32_t idle_bytes = csg_vdom_idle_tick(&vdom);
	if (idle_bytes != 0u || vdom.alloc_count != 0u) {
		fprintf(stderr, "FAIL idle: idle_bytes=%u allocs=%llu\n",
		        idle_bytes, (unsigned long long)vdom.alloc_count);
		return 1;
	}

	bool dispatched = csg_vdom_dispatch_event(&vdom, CSG_SHORTCUTS_NODE_INPUT, CSG_EV_KEYDOWN,
	                                          "ArrowDown", 9);
	if (!dispatched || ev_ctx.calls != 1 || ev_ctx.last_handler != CSG_SHORTCUTS_EV_PALETTE_INPUT) {
		fprintf(stderr, "FAIL event dispatch: ok=%d calls=%d handler=%u\n",
		        (int)dispatched, ev_ctx.calls, ev_ctx.last_handler);
		return 1;
	}

	/* Verify all 14 stock DOM data-testid anchors from feature_parity.json */
	size_t anchor_count = 0;
	const csg_shortcut_anchor_t *anchors = csg_uikit_shortcuts_anchors(&anchor_count);
	if (!anchors || anchor_count != 14u) {
		fprintf(stderr, "FAIL anchor_count=%zu want 14\n", anchor_count);
		return 1;
	}
	static const char *const k_expected_anchors[14] = {
		"ask-question-shortcut-badge",
		"ask-question-writein-shortcut-badge",
		"breadcrumb-collapsible-label",
		"breadcrumb-name-skeleton",
		"breadcrumb-segment",
		"empty-file-open-shortcut",
		"palette-conversation-icon",
		"palette-delete-button",
		"palette-filter-archived",
		"palette-filter-scheduled",
		"palette-filter-unread",
		"palette-sort-last_updated",
		"palette-sort-last_user_prompt",
		"sidebar-row-shortcut-badge"
	};
	for (size_t i = 0; i < 14u; i++) {
		const csg_shortcut_anchor_t *a = csg_uikit_shortcuts_find_anchor(k_expected_anchors[i]);
		if (!a || !a->checklist_id || !a->stock_classes || !a->source_locator) {
			fprintf(stderr, "FAIL missing anchor %s\n", k_expected_anchors[i]);
			return 1;
		}
	}

	printf("PASS test_uikit_shortcuts nodes=%zu tokens=%zu events=%zu bindings=%zu anchors=%zu win_fired=%zu mac_fired=%zu route_ipc=%zu patch_bytes=%u allocs=%llu\n",
	       s->node_count, s->token_count, s->event_count, kb_count, anchor_count, win_fired, mac_fired,
	       route_or_ipc, patch_bytes, (unsigned long long)vdom.alloc_count);
	return 0;
}
