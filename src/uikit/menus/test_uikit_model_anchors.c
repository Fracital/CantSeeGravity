#include "uikit/menus/csg_uikit_model_anchors.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define CHECK(cond) do { \
	if (!(cond)) { \
		fprintf(stderr, "FAIL %s:%d: %s\n", __FILE__, __LINE__, #cond); \
		exit(1); \
	} \
} while (0)

int main(void) {
	size_t n = csg_uikit_model_anchors_count();
	CHECK(n == 36u);
	for (size_t i = 0; i < n; i++) {
		const csg_model_anchor_t *a = csg_uikit_model_anchor_get(i);
		CHECK(a != NULL);
		CHECK(a->checklist_id != NULL && strncmp(a->checklist_id, "ui-menus-00", 11) == 0);
		CHECK(a->testid != NULL && strncmp(a->testid, "model-selector-", 15) == 0);
		CHECK(csg_uikit_model_anchor_find(a->testid) == a);
	}
	CHECK(csg_uikit_model_anchor_find("model-selector-panel") != NULL);
	CHECK(csg_uikit_model_anchor_find("model-selector-view-usage") != NULL);
	CHECK(csg_uikit_model_anchor_find("model-selector-edit-custom-model") != NULL);
	CHECK(csg_uikit_model_anchor_find("nonexistent") == NULL);
	printf("test_uikit_model_anchors: PASS (anchors=%zu/36)\n", n);
	return 0;
}
