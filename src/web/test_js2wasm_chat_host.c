#include "web/csg_js2wasm_chat_host.h"

#include <assert.h>
#include <stdio.h>
#include <string.h>

typedef struct {
	int                  call_count;
	char                 last_conv_id[CSG_J2W_CONV_ID_MAX];
	uint16_t             last_node_id;
	int32_t              last_cb_idx;
	csg_dom_event_type_t last_type;
	char                 last_payload[64];
} host_event_log_t;

static void on_host_event(void *user,
                          const char *conversation_id,
                          uint16_t node_id,
                          int32_t cb_idx,
                          csg_dom_event_type_t ev_type,
                          const char *payload,
                          size_t len) {
	host_event_log_t *log = (host_event_log_t *)user;
	log->call_count++;
	if (conversation_id) {
		size_t clen = strlen(conversation_id);
		if (clen >= sizeof(log->last_conv_id)) clen = sizeof(log->last_conv_id) - 1u;
		memcpy(log->last_conv_id, conversation_id, clen);
		log->last_conv_id[clen] = '\0';
	} else {
		log->last_conv_id[0] = '\0';
	}
	log->last_node_id = node_id;
	log->last_cb_idx  = cb_idx;
	log->last_type    = ev_type;
	size_t n = len < (sizeof(log->last_payload) - 1u) ? len : (sizeof(log->last_payload) - 1u);
	if (payload && n > 0u) memcpy(log->last_payload, payload, n);
	log->last_payload[n] = '\0';
}

static void build_chat_init_js(char *buf,
                               size_t cap,
                               const char *conv_id,
                               int round_idx) {
	snprintf(buf,
	         cap,
	         "if (typeof globalThis.__chatSecret !== \"undefined\") {\n"
	         "  throw new Error(\"cross-chat bleed: \" + globalThis.__chatSecret);\n"
	         "}\n"
	         "globalThis.__chatSecret = \"%s\";\n"
	         "globalThis.__chatRound = %d;\n"
	         "globalThis.__chatVisits = 1;\n"
	         "const root = document.getElementById(\"root\");\n"
	         "const banner = document.createElement(\"div\");\n"
	         "banner.setAttribute(\"id\", \"chat-banner\");\n"
	         "banner.setAttribute(\"data-conv\", \"%s\");\n"
	         "banner.textContent = \"chat:%s\";\n"
	         "root.appendChild(banner);\n"
	         "const btn = document.createElement(\"button\");\n"
	         "btn.setAttribute(\"id\", \"chat-send\");\n"
	         "btn.setAttribute(\"data-conv\", \"%s\");\n"
	         "btn.textContent = \"Send\";\n"
	         "btn.addEventListener(\"click\", function() { return %d; });\n"
	         "banner.appendChild(btn);\n"
	         "globalThis.__readState = function() {\n"
	         "  const r = document.getElementById(\"root\");\n"
	         "  const b = document.getElementById(\"chat-banner\");\n"
	         "  return globalThis.__chatSecret + \"|\" + globalThis.__chatRound + \"|\" +\n"
	         "         b.getAttribute(\"data-conv\") + \"|\" + b.textContent + \"|\" +\n"
	         "         r.getAttribute(\"data-conversation-id\");\n"
	         "};\n"
	         "globalThis.__bumpVisit = function() {\n"
	         "  globalThis.__chatVisits += 1;\n"
	         "  return globalThis.__chatSecret + \":\" + globalThis.__chatVisits;\n"
	         "};\n",
	         conv_id,
	         round_idx,
	         conv_id,
	         conv_id,
	         conv_id,
	         round_idx + 100);
}

#ifndef CSG_HAVE_JS2WASM_RUNNER
static void populate_vdom_without_runner(csg_j2w_bridge_t *bridge,
                                         const char *conv_id,
                                         int cb_idx) {
	int32_t root_id = csg_j2w_vdom_get_by_id(bridge, (const uint8_t *)"root", 4u);
	assert(root_id == (int32_t)CSG_J2W_ROOT_NODE_ID);

	int32_t banner = csg_j2w_vdom_create_el(bridge, (const uint8_t *)"div", 3u);
	assert(banner > 0);
	csg_j2w_vdom_set_attr(bridge, banner,
	                      (const uint8_t *)"id", 2u,
	                      (const uint8_t *)"chat-banner", 11u);
	csg_j2w_vdom_set_attr(bridge, banner,
	                      (const uint8_t *)"data-conv", 9u,
	                      (const uint8_t *)conv_id, strlen(conv_id));
	char text[128];
	snprintf(text, sizeof(text), "chat:%s", conv_id);
	csg_j2w_vdom_set_text(bridge, banner, (const uint8_t *)text, strlen(text));
	assert(csg_j2w_vdom_append_child(bridge, root_id, banner) == banner);

	int32_t btn = csg_j2w_vdom_create_el(bridge, (const uint8_t *)"button", 6u);
	assert(btn > 0);
	csg_j2w_vdom_set_attr(bridge, btn,
	                      (const uint8_t *)"id", 2u,
	                      (const uint8_t *)"chat-send", 9u);
	csg_j2w_vdom_set_attr(bridge, btn,
	                      (const uint8_t *)"data-conv", 9u,
	                      (const uint8_t *)conv_id, strlen(conv_id));
	csg_j2w_vdom_add_listener(bridge, btn, (const uint8_t *)"click", 5u, cb_idx);
	assert(csg_j2w_vdom_append_child(bridge, banner, btn) == btn);
	assert(csg_j2w_commit(bridge) > 0u);
}
#endif

static void test_rapid_20_switches_5_chats_x_4_rounds(void) {
	static const char *kConvs[5] = {
		"cantseegravity",
		"lil xan",
		"powerMouse",
		"vibeos",
		"kewl"
	};

	csg_j2w_host_t host;
	host_event_log_t log;
	memset(&log, 0, sizeof(log));

	const uint32_t max_warm = 2u;
	csg_j2w_host_init(&host,
	                  max_warm,
	                  CSG_J2W_HOST_DEFAULT_MAX_BYTES,
	                  on_host_event,
	                  &log);

	size_t peak_bytes = 0u;
	int expected_events = 0;

	for (int round = 0; round < 4; round++) {
		for (int i = 0; i < 5; i++) {
			const char *conv = kConvs[i];
			char script[1536];
			build_chat_init_js(script, sizeof(script), conv, round);

			assert(csg_j2w_host_switch_chat(&host, conv, script));
			assert(csg_j2w_host_warm_count(&host) <= max_warm);
			assert(csg_j2w_host_is_warm(&host, conv));
			assert(strcmp(csg_j2w_host_active_conv_id(&host), conv) == 0);
			assert(csg_j2w_host_last_patch_bytes(&host) > 0u);
#ifdef CSG_HAVE_JS2WASM_RUNNER
			assert(csg_j2w_host_active_node_count(&host) == 3u);
#else
			assert(csg_j2w_host_active_node_count(&host) >= 1u);
#endif

			csg_j2w_bridge_t *bridge = csg_j2w_host_active_bridge(&host);
			assert(bridge != NULL);

			/* Verify root node conversation attribute matches active chat. */
			char root_conv[CSG_J2W_CONV_ID_MAX];
			memset(root_conv, 0, sizeof(root_conv));
			int32_t rlen = csg_j2w_vdom_get_attr(
			    bridge,
			    (int32_t)CSG_J2W_ROOT_NODE_ID,
			    (const uint8_t *)"data-conversation-id",
			    20u,
			    (uint8_t *)root_conv,
			    sizeof(root_conv) - 1u);
			assert(rlen == (int32_t)strlen(conv));
			assert(strcmp(root_conv, conv) == 0);

#ifdef CSG_HAVE_JS2WASM_RUNNER
			char expected_state[256];
			snprintf(expected_state,
			         sizeof(expected_state),
			         "%s|%d|%s|chat:%s|%s",
			         conv,
			         round,
			         conv,
			         conv,
			         conv);

			char out_buf[256];
			size_t out_len = 0u;
			int32_t rc = csg_j2w_call_global(bridge,
			                                 "__readState",
			                                 "[]",
			                                 out_buf,
			                                 sizeof(out_buf),
			                                 &out_len);
			if (rc != 0) {
				char err_buf[256];
				csg_j2w_take_error(bridge, err_buf, sizeof(err_buf));
				fprintf(stderr, "round=%d conv=%s __readState failed rc=%d err=%s\n",
				        round, conv, rc, err_buf);
			}
			assert(rc == 0);
			assert(out_len > 0u);
			assert(strstr(out_buf, expected_state) != NULL);

			/* Verify no other conversation name leaked into active JS or VDOM state. */
			for (int other = 0; other < 5; other++) {
				if (other == i) continue;
				assert(strstr(out_buf, kConvs[other]) == NULL);
			}
#else
			populate_vdom_without_runner(bridge, conv, round * 10 + i + 1);
#endif

			/* Verify VDOM banner text and attribute match active conversation. */
			int32_t banner_id = csg_j2w_vdom_get_by_id(
			    bridge, (const uint8_t *)"chat-banner", 11u);
			assert(banner_id > (int32_t)CSG_J2W_ROOT_NODE_ID);
			char banner_conv[CSG_J2W_CONV_ID_MAX];
			memset(banner_conv, 0, sizeof(banner_conv));
			int32_t blen = csg_j2w_vdom_get_attr(
			    bridge,
			    banner_id,
			    (const uint8_t *)"data-conv",
			    9u,
			    (uint8_t *)banner_conv,
			    sizeof(banner_conv) - 1u);
			assert(blen == (int32_t)strlen(conv));
			assert(strcmp(banner_conv, conv) == 0);

			/* Dispatch click event through the host and verify conversation tagging. */
			int32_t btn_id = csg_j2w_vdom_get_by_id(
			    bridge, (const uint8_t *)"chat-send", 9u);
			assert(btn_id > (int32_t)CSG_J2W_ROOT_NODE_ID);
			assert(csg_j2w_host_dispatch(&host,
			                             (uint16_t)btn_id,
			                             CSG_J2W_EV_MASK_CLICK,
			                             conv,
			                             strlen(conv)));
			expected_events++;
			assert(log.call_count == expected_events);
			assert(strcmp(log.last_conv_id, conv) == 0);
			assert(log.last_node_id == (uint16_t)btn_id);
			assert(log.last_type == CSG_EV_CLICK);
			assert(strcmp(log.last_payload, conv) == 0);

			/* Verify LRU invariant: conversation from 2 steps ago must be evicted. */
			int step = round * 5 + i;
			if (step >= 2) {
				const char *evicted_conv = kConvs[(step - 2) % 5];
				assert(!csg_j2w_host_is_warm(&host, evicted_conv));
			}
			if (step >= 1) {
				const char *prev_conv = kConvs[(step - 1) % 5];
				assert(csg_j2w_host_is_warm(&host, prev_conv));
			}

			size_t active_bytes = csg_j2w_host_active_bytes(&host);
			assert(active_bytes > 0u);
			assert(active_bytes <= host.memory_ceiling_bytes);
			if (active_bytes > peak_bytes) peak_bytes = active_bytes;
		}
	}

	assert(host.switch_count == 20u);
	assert(host.cache_miss_count == 20u);
	assert(host.cache_hit_count == 0u);
	assert(host.evict_count == 18u);
	assert(csg_j2w_host_warm_count(&host) == max_warm);
	assert(peak_bytes > 0u);

	/* Evict idle session while keeping active conversation alive. */
	uint32_t evicted_idle = csg_j2w_host_evict_idle(&host);
	assert(evicted_idle == 1u);
	assert(csg_j2w_host_warm_count(&host) == 1u);
	assert(strcmp(csg_j2w_host_active_conv_id(&host), "kewl") == 0);

	/* Clean teardown must reclaim all slots and leave zero leaked bytes. */
	csg_j2w_host_shutdown(&host);
	assert(csg_j2w_host_warm_count(&host) == 0u);
	assert(csg_j2w_host_active_bytes(&host) == 0u);
	assert(csg_j2w_host_active_node_count(&host) == 0u);
	assert(csg_j2w_host_last_patch_bytes(&host) == 0u);
	assert(csg_j2w_host_active_bridge(&host) == NULL);
	assert(csg_j2w_host_active_conv_id(&host) == NULL);
	assert(host.slot_live_bytes == 0u);
	assert(host.slot_alloc_count == 20u);
	assert(host.slot_free_count == 20u);
}

static void test_warm_hit_and_strict_lru_eviction(void) {
	csg_j2w_host_t host;
	csg_j2w_host_init(&host, 2u, CSG_J2W_HOST_DEFAULT_MAX_BYTES, NULL, NULL);

	char js_a[1536];
	char js_b[1536];
	char js_c[1536];
	build_chat_init_js(js_a, sizeof(js_a), "cantseegravity", 1);
	build_chat_init_js(js_b, sizeof(js_b), "lil xan", 1);
	build_chat_init_js(js_c, sizeof(js_c), "powerMouse", 1);

	/* Cold mount A and B: both are warm, A is LRU, B is MRU. */
	assert(csg_j2w_host_switch_chat(&host, "cantseegravity", js_a));
	assert(csg_j2w_host_switch_chat(&host, "lil xan", js_b));
	assert(csg_j2w_host_warm_count(&host) == 2u);
	assert(host.cache_miss_count == 2u);
	assert(host.cache_hit_count == 0u);

	/* Warm hit on A promotes A to MRU and demotes B to LRU. */
	assert(csg_j2w_host_switch_chat(&host, "cantseegravity", js_a));
	assert(csg_j2w_host_warm_count(&host) == 2u);
	assert(host.cache_hit_count == 1u);
	assert(host.evict_count == 0u);

#ifdef CSG_HAVE_JS2WASM_RUNNER
	/* Warm session must retain its JS heap state without re-evaluating initial_js. */
	char out_buf[128];
	size_t out_len = 0u;
	assert(csg_j2w_call_global(csg_j2w_host_active_bridge(&host),
	                           "__bumpVisit",
	                           "[]",
	                           out_buf,
	                           sizeof(out_buf),
	                           &out_len) == 0);
	assert(strstr(out_buf, "cantseegravity:2") != NULL);
#endif

	/* Cold mount C must evict B (LRU), keeping A (MRU) warm. */
	assert(csg_j2w_host_switch_chat(&host, "powerMouse", js_c));
	assert(csg_j2w_host_warm_count(&host) == 2u);
	assert(host.evict_count == 1u);
	assert(!csg_j2w_host_is_warm(&host, "lil xan"));
	assert(csg_j2w_host_is_warm(&host, "cantseegravity"));
	assert(csg_j2w_host_is_warm(&host, "powerMouse"));

	csg_j2w_host_shutdown(&host);
	assert(csg_j2w_host_warm_count(&host) == 0u);
	assert(csg_j2w_host_active_bytes(&host) == 0u);
	assert(host.slot_live_bytes == 0u);
	assert(host.slot_alloc_count == host.slot_free_count);
}

static void test_memory_ceiling_evicts_idle_session(void) {
	csg_j2w_host_t host;
	csg_j2w_host_init(&host, 2u, CSG_J2W_HOST_DEFAULT_MAX_BYTES, NULL, NULL);

	char js_vibe[1536];
	char js_kewl[1536];
	build_chat_init_js(js_vibe, sizeof(js_vibe), "vibeos", 2);
	build_chat_init_js(js_kewl, sizeof(js_kewl), "kewl", 2);

	assert(csg_j2w_host_switch_chat(&host, "vibeos", js_vibe));
	size_t one_session_bytes = csg_j2w_host_active_bytes(&host);
	assert(one_session_bytes > 0u);

	/* Lower memory ceiling so only 1 session fits, then mount a second chat. */
	host.memory_ceiling_bytes = one_session_bytes + 4096u;
	assert(csg_j2w_host_switch_chat(&host, "kewl", js_kewl));
	assert(csg_j2w_host_warm_count(&host) == 1u);
	assert(host.budget_evict_count >= 1u);
	assert(csg_j2w_host_active_bytes(&host) <= host.memory_ceiling_bytes);
	assert(strcmp(csg_j2w_host_active_conv_id(&host), "kewl") == 0);
	assert(!csg_j2w_host_is_warm(&host, "vibeos"));

	csg_j2w_host_shutdown(&host);
	assert(csg_j2w_host_warm_count(&host) == 0u);
	assert(csg_j2w_host_active_bytes(&host) == 0u);
	assert(host.slot_live_bytes == 0u);
	assert(host.slot_alloc_count == host.slot_free_count);
}

static void test_node_count_patch_bytes_and_host_eval(void) {
	csg_j2w_host_t host;
	csg_j2w_host_init(&host, 2u, CSG_J2W_HOST_DEFAULT_MAX_BYTES, NULL, NULL);

	/* Empty host reports zero nodes, zero patch bytes, zero ops, zero evals, and rejects eval. */
	assert(csg_j2w_host_active_node_count(&host) == 0u);
	assert(csg_j2w_host_last_patch_bytes(&host) == 0u);
	assert(csg_j2w_host_last_ops_count(&host) == 0u);
	assert(csg_j2w_host_eval_count(&host) == 0u);
	size_t patch_bytes = 99u;
	assert(!csg_j2w_host_eval(&host, "1 + 1;", &patch_bytes));
	assert(patch_bytes == 0u);
	assert(csg_j2w_host_eval_count(&host) == 0u);

	char js_init[1536];
	build_chat_init_js(js_init, sizeof(js_init), "cantseegravity", 7);
	assert(csg_j2w_host_switch_chat(&host, "cantseegravity", js_init));

	size_t mount_patch_bytes = csg_j2w_host_last_patch_bytes(&host);
	assert(mount_patch_bytes > 0u);
	assert(csg_j2w_host_last_ops_count(&host) > 0u);

#ifdef CSG_HAVE_JS2WASM_RUNNER
	/* Root + chat-banner + chat-send = 3 nodes. */
	assert(csg_j2w_host_active_node_count(&host) == 3u);
	assert(csg_j2w_host_eval_count(&host) == 1u);

	/* Evaluate JS that appends a new VDOM node and updates text. */
	const char *append_js =
	    "const root = document.getElementById(\"root\");\n"
	    "const note = document.createElement(\"p\");\n"
	    "note.setAttribute(\"id\", \"eval-note\");\n"
	    "note.textContent = \"wave149\";\n"
	    "root.appendChild(note);\n";
	size_t eval_patch_bytes = 0u;
	assert(csg_j2w_host_eval(&host, append_js, &eval_patch_bytes));
	assert(eval_patch_bytes > 0u);
	assert(csg_j2w_host_last_patch_bytes(&host) == eval_patch_bytes);
	assert(csg_j2w_host_last_ops_count(&host) > 0u);
	assert(csg_j2w_host_eval_count(&host) == 2u);
	assert(csg_j2w_host_active_node_count(&host) == 4u);

	csg_j2w_bridge_t *bridge = csg_j2w_host_active_bridge(&host);
	assert(bridge != NULL);
	int32_t note_id = csg_j2w_vdom_get_by_id(bridge, (const uint8_t *)"eval-note", 9u);
	assert(note_id > (int32_t)CSG_J2W_ROOT_NODE_ID);

	/* No-op JS eval succeeds with 0 new patch bytes, 0 ops, and unchanged node_count. */
	size_t noop_patch_bytes = 99u;
	assert(csg_j2w_host_eval(&host, "globalThis.__noopVal = 42;", &noop_patch_bytes));
	assert(noop_patch_bytes == 0u);
	assert(csg_j2w_host_last_patch_bytes(&host) == 0u);
	assert(csg_j2w_host_last_ops_count(&host) == 0u);
	assert(csg_j2w_host_eval_count(&host) == 3u);
	assert(csg_j2w_host_active_node_count(&host) == 4u);

	/* Throwing JS fails cleanly without corrupting active session or incrementing eval_count. */
	size_t err_patch_bytes = 99u;
	assert(!csg_j2w_host_eval(&host, "throw new Error(\"boom\");", &err_patch_bytes));
	assert(err_patch_bytes == 0u);
	assert(csg_j2w_host_eval_count(&host) == 3u);
	assert(csg_j2w_host_active_node_count(&host) == 4u);
#else
	assert(csg_j2w_host_active_node_count(&host) == 1u);
	assert(csg_j2w_host_eval_count(&host) == 0u);
	size_t eval_patch_bytes = 99u;
	assert(!csg_j2w_host_eval(&host, "1 + 1;", &eval_patch_bytes));
	assert(eval_patch_bytes == 0u);
#endif

	/* Invalid inputs fail cleanly. */
	assert(!csg_j2w_host_eval(&host, NULL, &patch_bytes));
	assert(!csg_j2w_host_eval(&host, "", &patch_bytes));

	csg_j2w_host_shutdown(&host);
	assert(csg_j2w_host_active_node_count(&host) == 0u);
	assert(csg_j2w_host_last_patch_bytes(&host) == 0u);
	assert(csg_j2w_host_last_ops_count(&host) == 0u);
	assert(host.slot_live_bytes == 0u);
	assert(host.slot_alloc_count == host.slot_free_count);
}

static void test_10_chat_lru_vdom_mutation_stress(void) {
	static const char *kStressConvs[10] = {
		"chat-stress-00",
		"chat-stress-01",
		"chat-stress-02",
		"chat-stress-03",
		"chat-stress-04",
		"chat-stress-05",
		"chat-stress-06",
		"chat-stress-07",
		"chat-stress-08",
		"chat-stress-09"
	};

	csg_j2w_host_t host;
	host_event_log_t log;
	memset(&log, 0, sizeof(log));

	const uint32_t max_warm = 2u;
	csg_j2w_host_init(&host,
	                  max_warm,
	                  CSG_J2W_HOST_DEFAULT_MAX_BYTES,
	                  on_host_event,
	                  &log);

	size_t peak_bytes = 0u;
	int expected_events = 0;

	for (int i = 0; i < 10; i++) {
		const char *conv = kStressConvs[i];
		uint64_t eval_before = csg_j2w_host_eval_count(&host);

		/* Initial script exercises vdom_create_el, vdom_set_attr, vdom_set_text, vdom_append_child. */
		char init_js[1024];
		snprintf(init_js,
		         sizeof(init_js),
		         "const root = document.getElementById(\"root\");\n"
		         "const card = document.createElement(\"section\");\n"
		         "card.setAttribute(\"id\", \"stress-card\");\n"
		         "card.setAttribute(\"data-chat\", \"%s\");\n"
		         "card.textContent = \"stress:%s\";\n"
		         "root.appendChild(card);\n",
		         conv,
		         conv);

		assert(csg_j2w_host_switch_chat(&host, conv, init_js));
		assert(csg_j2w_host_warm_count(&host) <= max_warm);
		assert(csg_j2w_host_is_warm(&host, conv));
		assert(strcmp(csg_j2w_host_active_conv_id(&host), conv) == 0);
		assert(csg_j2w_host_last_patch_bytes(&host) > 0u);
		assert(csg_j2w_host_last_ops_count(&host) > 0u);

		csg_j2w_bridge_t *bridge = csg_j2w_host_active_bridge(&host);
		assert(bridge != NULL);

#ifdef CSG_HAVE_JS2WASM_RUNNER
		assert(csg_j2w_host_active_node_count(&host) > 1u);
		assert(csg_j2w_host_eval_count(&host) == eval_before + 1u);

		/* Follow-up mutation script exercises vdom_create_el, vdom_set_attr,
		 * vdom_set_text, vdom_append_child, and vdom_add_listener. */
		char mut_js[1024];
		snprintf(mut_js,
		         sizeof(mut_js),
		         "const card = document.getElementById(\"stress-card\");\n"
		         "const action = document.createElement(\"button\");\n"
		         "action.setAttribute(\"id\", \"stress-action\");\n"
		         "action.setAttribute(\"data-idx\", \"%d\");\n"
		         "action.textContent = \"Run %d\";\n"
		         "action.addEventListener(\"click\", function() { return %d; });\n"
		         "card.appendChild(action);\n",
		         i,
		         i,
		         200 + i);

		size_t mut_patch_bytes = 0u;
		assert(csg_j2w_host_eval(&host, mut_js, &mut_patch_bytes));
		assert(mut_patch_bytes > 0u);
		assert(csg_j2w_host_last_patch_bytes(&host) == mut_patch_bytes);
		assert(csg_j2w_host_last_ops_count(&host) > 0u);
		assert(csg_j2w_host_eval_count(&host) == eval_before + 2u);
		assert(csg_j2w_host_active_node_count(&host) >= 3u);
#else
		(void)eval_before;
		populate_vdom_without_runner(bridge, conv, 200 + i);
		assert(csg_j2w_host_active_node_count(&host) > 1u);
#endif

		const char *btn_dom_id =
#ifdef CSG_HAVE_JS2WASM_RUNNER
		    "stress-action";
#else
		    "chat-send";
#endif
		int32_t btn_id = csg_j2w_vdom_get_by_id(
		    bridge, (const uint8_t *)btn_dom_id, strlen(btn_dom_id));
		assert(btn_id > (int32_t)CSG_J2W_ROOT_NODE_ID);
		assert(csg_j2w_host_dispatch(&host,
		                             (uint16_t)btn_id,
		                             CSG_J2W_EV_MASK_CLICK,
		                             conv,
		                             strlen(conv)));
		expected_events++;
		assert(log.call_count == expected_events);
		assert(strcmp(log.last_conv_id, conv) == 0);
		assert(log.last_node_id == (uint16_t)btn_id);

		if (i >= 2) {
			assert(!csg_j2w_host_is_warm(&host, kStressConvs[i - 2]));
		}
		if (i >= 1) {
			assert(csg_j2w_host_is_warm(&host, kStressConvs[i - 1]));
		}

		size_t active_bytes = csg_j2w_host_active_bytes(&host);
		assert(active_bytes > 0u);
		assert(active_bytes <= host.memory_ceiling_bytes);
		if (active_bytes > peak_bytes) peak_bytes = active_bytes;
	}

	assert(host.switch_count == 10u);
	assert(host.evict_count == 8u);
	assert(csg_j2w_host_warm_count(&host) == max_warm);
	assert(peak_bytes > 0u);
	assert(peak_bytes <= host.memory_ceiling_bytes);
#ifdef CSG_HAVE_JS2WASM_RUNNER
	assert(csg_j2w_host_eval_count(&host) == 20u);
#endif

	csg_j2w_host_shutdown(&host);
	assert(csg_j2w_host_warm_count(&host) == 0u);
	assert(csg_j2w_host_active_bytes(&host) == 0u);
	assert(csg_j2w_host_active_node_count(&host) == 0u);
	assert(csg_j2w_host_last_patch_bytes(&host) == 0u);
	assert(csg_j2w_host_last_ops_count(&host) == 0u);
	assert(host.slot_live_bytes == 0u);
	assert(host.slot_alloc_count == 10u);
	assert(host.slot_free_count == 10u);
}

static int hex_nibble_value(char c) {
	if (c >= '0' && c <= '9') return c - '0';
	if (c >= 'a' && c <= 'f') return 10 + (c - 'a');
	return -1;
}

static void test_patch_hex_and_snapshot_nodes_json(void) {
	csg_j2w_host_t host;
	csg_j2w_host_init(&host, 2u, CSG_J2W_HOST_DEFAULT_MAX_BYTES, NULL, NULL);

	char hex_buf[CSG_VDOM_PATCH_CAP * 2u + 1u];
	char json_buf[4096];

	/* Invalid arguments and empty host checks. */
	assert(csg_j2w_host_last_patch_hex(NULL, hex_buf, sizeof(hex_buf)) == 0u);
	assert(csg_j2w_host_last_patch_hex(&host, NULL, sizeof(hex_buf)) == 0u);
	assert(csg_j2w_host_last_patch_hex(&host, hex_buf, 0u) == 0u);
	assert(csg_j2w_host_last_patch_hex(&host, hex_buf, 2u) == 0u);
	assert(csg_j2w_host_last_patch_hex(&host, hex_buf, sizeof(hex_buf)) == 0u);
	assert(hex_buf[0] == '\0');

	assert(csg_j2w_host_snapshot_nodes_json(NULL, json_buf, sizeof(json_buf)) == 0u);
	assert(csg_j2w_host_snapshot_nodes_json(&host, NULL, sizeof(json_buf)) == 0u);
	assert(csg_j2w_host_snapshot_nodes_json(&host, json_buf, 0u) == 0u);
	assert(csg_j2w_host_snapshot_nodes_json(&host, json_buf, 2u) == 0u);
	assert(csg_j2w_host_snapshot_nodes_json(&host, json_buf, sizeof(json_buf)) == 2u);
	assert(strcmp(json_buf, "[]") == 0);

	/* Mount chat and apply real vdom_create_el + vdom_set_text + vdom_append_child mutations. */
	assert(csg_j2w_host_switch_chat(&host, "wave153-patch-api", NULL));

#ifdef CSG_HAVE_JS2WASM_RUNNER
	const char *mut_js =
	    "const root = document.getElementById(\"root\");\n"
	    "const card = document.createElement(\"article\");\n"
	    "card.textContent = \"hello wave153\";\n"
	    "root.appendChild(card);\n"
	    "const badge = document.createElement(\"span\");\n"
	    "badge.textContent = \"patch-ok\";\n"
	    "card.appendChild(badge);\n";
	size_t eval_patch_bytes = 0u;
	assert(csg_j2w_host_eval(&host, mut_js, &eval_patch_bytes));
	assert(eval_patch_bytes > 0u);
#else
	csg_j2w_bridge_t *bridge_mut = csg_j2w_host_active_bridge(&host);
	assert(bridge_mut != NULL);
	int32_t root_id = csg_j2w_vdom_get_by_id(bridge_mut, (const uint8_t *)"root", 4u);
	assert(root_id == (int32_t)CSG_J2W_ROOT_NODE_ID);
	int32_t card_id = csg_j2w_vdom_create_el(bridge_mut, (const uint8_t *)"article", 7u);
	assert(card_id > root_id);
	csg_j2w_vdom_set_text(bridge_mut, card_id, (const uint8_t *)"hello wave153", 13u);
	assert(csg_j2w_vdom_append_child(bridge_mut, root_id, card_id) == card_id);
	int32_t badge_id = csg_j2w_vdom_create_el(bridge_mut, (const uint8_t *)"span", 4u);
	assert(badge_id > card_id);
	csg_j2w_vdom_set_text(bridge_mut, badge_id, (const uint8_t *)"patch-ok", 8u);
	assert(csg_j2w_vdom_append_child(bridge_mut, card_id, badge_id) == badge_id);
	uint32_t committed = csg_j2w_commit(bridge_mut);
	assert(committed > 0u);
	host.last_patch_bytes = (size_t)committed;
	host.last_ops_count = bridge_mut->vdom.patch_op_count;
#endif

	size_t patch_bytes = csg_j2w_host_last_patch_bytes(&host);
	assert(patch_bytes > 0u);

	/* Serialize full committed patch frame as lowercase hex and verify exact byte match. */
	size_t hex_len = csg_j2w_host_last_patch_hex(&host, hex_buf, sizeof(hex_buf));
	assert(hex_len == patch_bytes * 2u);
	assert(strlen(hex_buf) == hex_len);

	csg_j2w_bridge_t *bridge = csg_j2w_host_active_bridge(&host);
	assert(bridge != NULL);
	for (size_t i = 0u; i < patch_bytes; i++) {
		int hi = hex_nibble_value(hex_buf[i * 2u]);
		int lo = hex_nibble_value(hex_buf[i * 2u + 1u]);
		assert(hi >= 0 && lo >= 0);
		uint8_t decoded = (uint8_t)((hi << 4) | lo);
		assert(decoded == bridge->vdom.patch_buf[i]);
	}

	/* Bounded truncation of hex output stays on whole-byte boundary. */
	char trunc_hex[7];
	size_t trunc_hex_len = csg_j2w_host_last_patch_hex(&host, trunc_hex, sizeof(trunc_hex));
	assert(trunc_hex_len == 6u);
	assert(strncmp(trunc_hex, hex_buf, 6u) == 0);
	assert(trunc_hex[6] == '\0');

	/* Snapshot live VDOM nodes as bounded JSON array. */
	size_t json_len = csg_j2w_host_snapshot_nodes_json(&host, json_buf, sizeof(json_buf));
	assert(json_len > 2u);
	assert(strlen(json_buf) == json_len);
	assert(json_buf[0] == '[');
	assert(json_buf[json_len - 1u] == ']');
	assert(strstr(json_buf, "{\"id\":1,\"parent_id\":0,\"tag\":\"div\",\"text_len\":0}") != NULL);
	assert(strstr(json_buf, "\"parent_id\":1,\"tag\":\"article\",\"text_len\":13}") != NULL);
	assert(strstr(json_buf, "\"tag\":\"span\",\"text_len\":8}") != NULL);

	/* Safe truncation keeps valid closed JSON array without partial objects. */
	char trunc_json[64];
	size_t trunc_json_len = csg_j2w_host_snapshot_nodes_json(&host, trunc_json, sizeof(trunc_json));
	assert(trunc_json_len > 2u && trunc_json_len < sizeof(trunc_json));
	assert(trunc_json[0] == '[');
	assert(trunc_json[trunc_json_len - 1u] == ']');
	assert(strstr(trunc_json, "{\"id\":1,\"parent_id\":0,\"tag\":\"div\",\"text_len\":0}") != NULL);
	assert(strstr(trunc_json, "\"tag\":\"span\"") == NULL);
	int open_braces = 0;
	int close_braces = 0;
	for (size_t i = 0u; i < trunc_json_len; i++) {
		if (trunc_json[i] == '{') open_braces++;
		if (trunc_json[i] == '}') close_braces++;
	}
	assert(open_braces == close_braces && open_braces >= 1);

	/* Tiny buffer that fits no nodes still emits valid empty JSON array. */
	char tiny_json[12];
	size_t tiny_len = csg_j2w_host_snapshot_nodes_json(&host, tiny_json, sizeof(tiny_json));
	assert(tiny_len == 2u);
	assert(strcmp(tiny_json, "[]") == 0);

#ifdef CSG_HAVE_JS2WASM_RUNNER
	/* No-op eval clears last patch hex while live VDOM snapshot stays intact. */
	size_t noop_bytes = 99u;
	assert(csg_j2w_host_eval(&host, "globalThis.__w153Noop = 1;", &noop_bytes));
	assert(noop_bytes == 0u);
	assert(csg_j2w_host_last_patch_hex(&host, hex_buf, sizeof(hex_buf)) == 0u);
	assert(hex_buf[0] == '\0');
	assert(csg_j2w_host_snapshot_nodes_json(&host, json_buf, sizeof(json_buf)) == json_len);
#endif

	csg_j2w_host_shutdown(&host);
	assert(csg_j2w_host_last_patch_hex(&host, hex_buf, sizeof(hex_buf)) == 0u);
	assert(csg_j2w_host_snapshot_nodes_json(&host, json_buf, sizeof(json_buf)) == 2u);
	assert(strcmp(json_buf, "[]") == 0);
	assert(host.slot_live_bytes == 0u);
	assert(host.slot_alloc_count == host.slot_free_count);
}

int main(void) {
	test_rapid_20_switches_5_chats_x_4_rounds();
	test_warm_hit_and_strict_lru_eviction();
	test_memory_ceiling_evicts_idle_session();
	test_node_count_patch_bytes_and_host_eval();
	test_10_chat_lru_vdom_mutation_stress();
	test_patch_hex_and_snapshot_nodes_json();
#ifdef CSG_HAVE_JS2WASM_RUNNER
	printf("csg_test_js2wasm_chat_host: PASS (live libjs2wasm_runner.a, 5 chats x 4 rounds + 10-chat VDOM stress + patch hex/snapshot JSON, LRU + budget + zero leaks)\n");
#else
	printf("csg_test_js2wasm_chat_host: PASS (bridge-only mode, 5 chats x 4 rounds + 10-chat VDOM stress + patch hex/snapshot JSON, LRU + budget + zero leaks)\n");
#endif
	return 0;
}
