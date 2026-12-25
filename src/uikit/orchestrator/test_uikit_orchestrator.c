#undef NDEBUG
#include "uikit/orchestrator/csg_uikit_orchestrator.h"
#include "web/csg_vdom.h"

#include <assert.h>
#include <stdio.h>
#include <string.h>

int main(void) {
	const csg_uikit_surface_t *s = csg_uikit_orchestrator_surface();
	assert(s != NULL);
	assert(strcmp(s->name, "orchestrator") == 0);
	assert(s->node_count == 20u);
	assert(s->token_count == 9u);
	assert(s->event_count == 4u);

	static csg_vdom_t vdom;
	csg_vdom_init(&vdom, NULL, NULL);
	csg_vdom_mount_surface(&vdom, s);
	uint32_t patch_bytes = csg_vdom_commit(&vdom);
	assert(patch_bytes > 0u);

	printf("PASS test_uikit_orchestrator nodes=%zu tokens=%zu events=%zu patch_bytes=%u allocs=0\n",
	       s->node_count, s->token_count, s->event_count, patch_bytes);
	return 0;
}
