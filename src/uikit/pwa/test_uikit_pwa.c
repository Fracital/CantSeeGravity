#undef NDEBUG
#include "uikit/pwa/csg_uikit_pwa.h"

#include <assert.h>
#include <stdio.h>
#include <string.h>

int main(void) {
	const csg_uikit_surface_t *s = csg_uikit_pwa_surface();
	assert(s != NULL && strcmp(s->name, "pwa") == 0);
	assert(s->node_count == 4u && s->token_count == 2u && s->event_count == 1u);

	const csg_pwa_manifest_spec_t *m = csg_pwa_manifest_spec();
	assert(m != NULL);
	assert(strcmp(m->name, "Antigravity") == 0);
	assert(strcmp(m->short_name, "Antigravity") == 0);
	assert(strcmp(m->start_url, "/") == 0);
	assert(strcmp(m->display, "standalone") == 0);
	assert(strcmp(m->orientation, "any") == 0);
	assert(strcmp(m->theme_color, "#0c1f17") == 0);
	assert(strcmp(m->background_color, "#0c1f17") == 0);
	assert(m->icon_count == 4u);

	bool has_192 = false, has_512 = false, has_maskable = false;
	for (size_t i = 0; i < m->icon_count; i++) {
		if (m->icons[i].width == 192u && strcmp(m->icons[i].purpose, "any") == 0) has_192 = true;
		if (m->icons[i].width == 512u && strcmp(m->icons[i].purpose, "any") == 0) has_512 = true;
		if (strcmp(m->icons[i].purpose, "maskable") == 0) has_maskable = true;
	}
	assert(has_192 && has_512 && has_maskable);

	/* Insecure context must refuse SW registration */
	csg_pwa_state_t insecure;
	csg_pwa_state_init(&insecure, false, false);
	assert(!csg_pwa_can_register_sw(&insecure));
	assert(!csg_pwa_mark_sw_registered(&insecure));
	assert(!insecure.sw_registered);

	/* Secure context allows SW registration and install prompt lifecycle */
	csg_pwa_state_t st;
	csg_pwa_state_init(&st, true, false);
	assert(csg_pwa_can_register_sw(&st));
	assert(csg_pwa_mark_sw_registered(&st));
	assert(st.sw_registered);

	/* Clicking before beforeinstallprompt reports unavailable cleanly */
	assert(csg_pwa_trigger_install(&st, true) == CSG_PWA_OUTCOME_UNAVAILABLE);
	assert(st.prompt_invocations == 0u);

	/* Capturing beforeinstallprompt then clicking fires prompt and installs */
	csg_pwa_on_before_install_prompt(&st);
	assert(csg_pwa_trigger_install(&st, true) == CSG_PWA_OUTCOME_ACCEPTED);
	assert(st.prompt_invocations == 1u);
	assert(st.installed);
	assert(csg_pwa_trigger_install(&st, true) == CSG_PWA_OUTCOME_ALREADY_INSTALLED);

	/* Verify precache includes immutable WASM, manifest, and icons, and NEVER HTML navigations */
	assert(strcmp(csg_pwa_cache_name(), "csg-pwa-v4") == 0);
	size_t precache_n = 0;
	const char *const *urls = csg_pwa_precache_urls(&precache_n);
	assert(urls != NULL && precache_n == 10u);
	bool has_wasm = false, has_manifest = false, has_icon192 = false;
	for (size_t i = 0; i < precache_n; i++) {
		assert(strcmp(urls[i], "/") != 0);
		assert(strcmp(urls[i], "/index.html") != 0);
		assert(strstr(urls[i], ".html") == NULL);
		if (strcmp(urls[i], "/cantseegravity.wasm") == 0) has_wasm = true;
		if (strcmp(urls[i], "/manifest.webmanifest") == 0) has_manifest = true;
		if (strcmp(urls[i], "/pwa/icons/icon-192x192.png") == 0) has_icon192 = true;
	}
	assert(has_wasm && has_manifest && has_icon192);

	/* Verify compact 24x24 install button sits immediately left of window controls (x=1731) */
	csg_pwa_button_geom_t btn = csg_pwa_install_button_geom();
	assert(btn.x == 1689.0f && btn.y == 6.0f && btn.w == 24.0f && btn.h == 24.0f);
	assert(btn.x + btn.w < 1731.0f);
	assert(btn.event_id == 1718u);

	printf("PASS test_uikit_pwa cache=%s precache=%zu icons=%zu btn=(%.0f,%.0f,%.0fx%.0f)\n",
	       csg_pwa_cache_name(), precache_n, m->icon_count,
	       (double)btn.x, (double)btn.y, (double)btn.w, (double)btn.h);
	return 0;
}
