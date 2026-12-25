#include "uikit/ports/shortcut-runtime/csg_shortcut_runtime.h"

#include <stdio.h>
#include <string.h>

typedef struct test_ctx {
	uint32_t cb_calls;
	const char *last_action;
	const char *last_target;
} test_ctx_t;

static void on_test_dispatch(const csg_sr_binding_t *b, void *user_data) {
	test_ctx_t *ctx = (test_ctx_t *)user_data;
	ctx->cb_calls++;
	ctx->last_action = b->action_id;
	ctx->last_target = b->dispatch_target;
}

int main(void) {
	csg_sr_runtime_t rt;
	test_ctx_t ctx;
	size_t count = 0u;
	const csg_sr_binding_t *table = csg_sr_table(&count);
	size_t i;
	uint32_t win_fired = 0u;
	uint32_t mac_fired = 0u;
	uint32_t action_fired = 0u;
	uint32_t web_disabled_fired = 0u;
	uint32_t missing = 0u;
	uint32_t wrong_key = 0u;
	uint32_t wrong_target = 0u;

	memset(&ctx, 0, sizeof(ctx));
	csg_sr_init(&rt, on_test_dispatch, &ctx);

	if (!table || count == 0u) {
		fprintf(stderr, "FAIL: empty shortcut table\n");
		return 1;
	}

	/* Verify reserved surface ID 16 (CSG_SURF_ID_SHORTCUT_RT) and event range 2700..2899 */
	{
		const csg_uikit_surface_t *surf = csg_shortcut_runtime_surface();
		if (!surf || csg_shortcut_runtime_surface_id() != 16u || surf->event_count != count) {
			fprintf(stderr, "FAIL: surface descriptor mismatch\n");
			return 1;
		}
		for (i = 0u; i < count; i++) {
			if (table[i].event_id < CSG_SR_EVENT_BASE || table[i].event_id > CSG_SR_EVENT_MAX ||
			    surf->events[i].event_id != table[i].event_id) {
				fprintf(stderr, "FAIL: event_id out of range at %u\n", (unsigned)i);
				return 1;
			}
		}
	}

	/* Verify critical regression fixes */
	{
		csg_sr_key_event_t ev;
		const csg_sr_binding_t *hit;

		/* Ctrl+Shift+N must dispatch openNewWindow -> ipc:menu:new-window */
		ev.mods = CSG_SR_MOD_CTRL | CSG_SR_MOD_SHIFT;
		ev.key = "n";
		ev.code = "KeyN";
		ev.event_type = CSG_SR_EV_KEYDOWN;
		ev.scope = CSG_SR_SCOPE_WINDOW;
		ev.is_macos = false;
		ev.is_hold = false;
		ev.bind_web_disabled = true;
		hit = csg_sr_match(&ev);
		if (!hit || strcmp(hit->dispatch_target, "ipc:menu:new-window") != 0) {
			fprintf(stderr, "FAIL: Ctrl+Shift+N wrong target\n");
			return 1;
		}

		/* Ctrl+N must dispatch openNewConversation */
		ev.mods = CSG_SR_MOD_CTRL;
		ev.key = "n";
		ev.code = "KeyN";
		ev.scope = CSG_SR_SCOPE_GLOBAL;
		hit = csg_sr_match(&ev);
		if (!hit || strcmp(hit->action_id, "openNewConversation") != 0) {
			fprintf(stderr, "FAIL: Ctrl+N wrong action\n");
			return 1;
		}

		/* Ctrl+L in editor must match mentionSelection */
		ev.mods = CSG_SR_MOD_CTRL;
		ev.key = "l";
		ev.code = "KeyL";
		ev.scope = CSG_SR_SCOPE_EDITOR;
		hit = csg_sr_match(&ev);
		if (!hit || strcmp(hit->action_id, "mentionSelection") != 0) {
			fprintf(stderr, "FAIL: Ctrl+L in editor wrong action\n");
			return 1;
		}

		/* Ctrl+Shift+O / Shift+Cmd+O must NOT match anything (Wave 9 #1024) */
		ev.mods = CSG_SR_MOD_CTRL | CSG_SR_MOD_SHIFT;
		ev.key = "o";
		ev.code = "KeyO";
		ev.scope = CSG_SR_SCOPE_GLOBAL;
		ev.is_macos = false;
		hit = csg_sr_match(&ev);
		if (hit != NULL) {
			fprintf(stderr, "FAIL: Ctrl+Shift+O must be unbound, matched %s\n", hit->action_id);
			return 1;
		}
		ev.mods = CSG_SR_MOD_META | CSG_SR_MOD_SHIFT;
		ev.is_macos = true;
		hit = csg_sr_match(&ev);
		if (hit != NULL) {
			fprintf(stderr, "FAIL: Shift+Cmd+O must be unbound, matched %s\n", hit->action_id);
			return 1;
		}

		/* Ctrl+Shift+Digit5 in terminal must match createSplitTerminal */
		ev.is_macos = false;
		ev.mods = CSG_SR_MOD_CTRL | CSG_SR_MOD_SHIFT;
		ev.key = "%";
		ev.code = "Digit5";
		ev.scope = CSG_SR_SCOPE_TERMINAL;
		hit = csg_sr_match(&ev);
		if (!hit || strcmp(hit->action_id, "createSplitTerminal") != 0) {
			fprintf(stderr, "FAIL: Ctrl+Shift+Digit5 wrong action\n");
			return 1;
		}
	}

	/* Fire EVERY SINGLE row in the reference table */
	for (i = 0u; i < count; i++) {
		const csg_sr_binding_t *row = &table[i];
		const csg_sr_binding_t *matches[16];
		size_t mcount;
		size_t j;
		bool found_win = false;
		bool found_mac = false;

		if (!row->action_id || row->action_id[0] == '\0' ||
		    !row->label || row->label[0] == '\0' ||
		    !row->dispatch_target || row->dispatch_target[0] == '\0') {
			missing++;
			continue;
		}

		if ((row->flags & CSG_SR_FLAG_PALETTE_ONLY) != 0u) {
			const csg_sr_binding_t *fired = csg_sr_dispatch_action(&rt, row->action_id);
			if (!fired) {
				missing++;
			} else if (strcmp(fired->dispatch_target, row->dispatch_target) != 0) {
				wrong_target++;
			} else {
				action_fired++;
				if ((row->flags & CSG_SR_FLAG_DISABLE_IN_WEB) != 0u) {
					web_disabled_fired++;
				}
			}
			continue;
		}

		/* Win/Linux match + fire */
		{
			csg_sr_key_event_t ev;
			ev.mods = row->win_mods;
			ev.key = row->win_key;
			ev.code = row->win_code;
			ev.event_type = row->event_type;
			ev.scope = row->scope;
			ev.is_macos = false;
			ev.is_hold = (row->flags & CSG_SR_FLAG_IS_HOLD) != 0u;
			ev.bind_web_disabled = true;

			mcount = csg_sr_match_all(&ev, matches, 16u);
			for (j = 0u; j < mcount && j < 16u; j++) {
				if (matches[j]->id == row->id) {
					found_win = true;
					break;
				}
			}
		}

		/* macOS match + fire */
		{
			csg_sr_key_event_t ev;
			ev.mods = row->mac_mods;
			ev.key = row->mac_key;
			ev.code = row->mac_code;
			ev.event_type = row->event_type;
			ev.scope = row->scope;
			ev.is_macos = true;
			ev.is_hold = (row->flags & CSG_SR_FLAG_IS_HOLD) != 0u;
			ev.bind_web_disabled = true;

			mcount = csg_sr_match_all(&ev, matches, 16u);
			for (j = 0u; j < mcount && j < 16u; j++) {
				if (matches[j]->id == row->id) {
					found_mac = true;
					break;
				}
			}
		}

		if (!found_win || !found_mac) {
			wrong_key++;
			fprintf(stderr, "FAIL: row %u (%s) win=%d mac=%d\n",
			        (unsigned)row->id, row->action_id, (int)found_win, (int)found_mac);
			continue;
		}

		{
			const csg_sr_binding_t *fired = csg_sr_dispatch_index(&rt, i);
			if (!fired) {
				missing++;
			} else if (strcmp(fired->dispatch_target, row->dispatch_target) != 0) {
				wrong_target++;
			} else {
				win_fired++;
				mac_fired++;
				if ((row->flags & CSG_SR_FLAG_DISABLE_IN_WEB) != 0u) {
					web_disabled_fired++;
				}
			}
		}
	}

	/* Also verify WASM static API */
	csg_sr_wasm_init();
	if (csg_sr_wasm_count() != (uint32_t)count) {
		fprintf(stderr, "FAIL: wasm count mismatch\n");
		return 1;
	}
	for (i = 0u; i < count; i++) {
		if (csg_sr_wasm_dispatch_index((uint32_t)i) != (int32_t)table[i].id) {
			fprintf(stderr, "FAIL: wasm dispatch index %u\n", (unsigned)i);
			return 1;
		}
	}
	if (csg_sr_wasm_unique_fired() != (uint32_t)count ||
	    csg_sr_wasm_alloc_count() != 0u ||
	    csg_sr_wasm_idle_timers() != 0u) {
		fprintf(stderr, "FAIL: wasm invariant check failed\n");
		return 1;
	}

	if (missing != 0u || wrong_key != 0u || wrong_target != 0u ||
	    csg_sr_unique_rows_fired(&rt) != (uint32_t)count ||
	    rt.alloc_count != 0u || rt.idle_timer_count != 0u) {
		fprintf(stderr,
		        "FAIL csg_shortcut_runtime rows_fired=%u/%u missing=%u wrong_key=%u wrong_target=%u allocs=%u idle_timers=%u\n",
		        (unsigned)csg_sr_unique_rows_fired(&rt), (unsigned)count,
		        (unsigned)missing, (unsigned)wrong_key, (unsigned)wrong_target,
		        (unsigned)rt.alloc_count, (unsigned)rt.idle_timer_count);
		return 1;
	}

	printf("PASS csg_shortcut_runtime total=%u bound_keys=%u palette_only=%u web_disabled=%u "
	       "win_fired=%u mac_fired=%u action_fired=%u rows_fired=%u/%u "
	       "missing=%u wrong_key=%u wrong_target=%u allocs=%u idle_timers=%u\n",
	       (unsigned)count, (unsigned)win_fired, (unsigned)action_fired,
	       (unsigned)web_disabled_fired, (unsigned)win_fired, (unsigned)mac_fired,
	       (unsigned)action_fired, (unsigned)csg_sr_unique_rows_fired(&rt), (unsigned)count,
	       (unsigned)missing, (unsigned)wrong_key, (unsigned)wrong_target,
	       (unsigned)rt.alloc_count, (unsigned)rt.idle_timer_count);
	return 0;
}
