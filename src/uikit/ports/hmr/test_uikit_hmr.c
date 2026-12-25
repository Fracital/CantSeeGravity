#include "csg_uikit_hmr.h"

#include <stdio.h>
#include <string.h>

#define CHECK(cond) do { \
	if (!(cond)) { \
		fprintf(stderr, "[FAIL] %s:%d: %s\n", __FILE__, __LINE__, #cond); \
		return 1; \
	} \
} while (0)

static uint32_t g_test_pings = 0u;

static void test_on_event(void *user, uint16_t node_id, uint16_t handler_id,
                          csg_dom_event_type_t type, const char *payload, size_t len) {
	(void)user;
	(void)node_id;
	(void)payload;
	(void)len;
	if (handler_id == CSG_UIKIT_HMR_EVENT_PING && type == CSG_EV_CLICK) {
		g_test_pings += 1u;
	}
}

int main(void) {
	csg_vdom_t vdom;
	csg_uikit_hmr_state_t st;
	csg_uikit_hmr_state_init(&st);
	st.chat_scroll_top = 420u;
	st.open_menu_id = 3u;
	st.model_index = 2u;
	st.conversation_count = 7u;
	st.sidebar_open = 1u;
	st.ping_count = 5u;

	csg_vdom_init(&vdom, test_on_event, NULL);
	uint32_t plen = csg_uikit_hmr_mount(&vdom, csg_uikit_hmr_surface(), &st);
	CHECK(plen > 0u);
	CHECK(vdom.alloc_count == 0u);
	CHECK(csg_vdom_front(&vdom)->count == 4u);

	/* Dispatch click event on node 902 (Ping HMR, event 3101 in CSG_SURF_ID_HMR) */
	bool dispatched = csg_vdom_dispatch_event(&vdom, 902u, CSG_EV_CLICK, "", 0u);
	CHECK(dispatched);
	CHECK(g_test_pings == 1u);

	/* Snapshot encode + valid rehydration into a fresh VDOM */
	uint8_t snap[CSG_UIKIT_HMR_SNAPSHOT_BYTES];
	size_t slen = csg_uikit_hmr_snapshot_encode(&st, snap, sizeof(snap));
	CHECK(slen == CSG_UIKIT_HMR_SNAPSHOT_BYTES);

	csg_vdom_t vdom2;
	csg_uikit_hmr_state_t st2;
	csg_vdom_init(&vdom2, test_on_event, NULL);
	csg_uikit_hmr_rehydrate_result_t res = csg_uikit_hmr_rehydrate(
		&vdom2, csg_uikit_hmr_surface(), snap, slen, &st2
	);
	CHECK(res.status == CSG_UIKIT_HMR_REHYDRATE_OK);
	CHECK(res.patch_len > 0u);
	CHECK(res.fallback_reason == NULL);
	CHECK(st2.generation == 1u);
	CHECK(st2.ping_count == 5u);
	CHECK(st2.chat_scroll_top == 420u);
	CHECK(st2.open_menu_id == 3u);
	CHECK(st2.model_index == 2u);
	CHECK(st2.conversation_count == 7u);
	CHECK(st2.sidebar_open == 1u);
	CHECK(vdom2.alloc_count == 0u);

	/* Corrupt version triggers explicit fallback reason (never silent half-state) */
	snap[7] = 99u;
	csg_uikit_hmr_rehydrate_result_t bad = csg_uikit_hmr_rehydrate(
		&vdom2, csg_uikit_hmr_surface(), snap, slen, &st2
	);
	CHECK(bad.status == CSG_UIKIT_HMR_REHYDRATE_FALLBACK);
	CHECK(bad.fallback_reason != NULL);
	CHECK(strstr(bad.fallback_reason, "version") != NULL);

	printf("[PASS] test_uikit_hmr (surface_id=%u nodes=%u patch=%uB allocs=%llu fallback='%s')\n",
	       (unsigned)CSG_SURF_ID_HMR,
	       (unsigned)csg_vdom_front(&vdom2)->count,
	       (unsigned)res.patch_len,
	       (unsigned long long)vdom2.alloc_count,
	       bad.fallback_reason);
	return 0;
}
