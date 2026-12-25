#include "uikit/menus/csg_uikit_model_anchors.h"

#include <string.h>

static const csg_model_anchor_t k_model_anchors[] = {
	{ "ui-menus-0012", "model-selector-add-custom-model",   "div",    "menuitem",     "custom",       1357u },
	{ "ui-menus-0013", "model-selector-api-key-note",       "div",    "note",         "custom",       0u    },
	{ "ui-menus-0014", "model-selector-custom-item",        "div",    "menuitem",     "custom",       1358u },
	{ "ui-menus-0015", "model-selector-edit-custom-model",  "button", "button",       "custom",       1359u },
	{ "ui-menus-0016", "model-selector-effort-group",       "div",    "group",        "effort",       0u    },
	{ "ui-menus-0017", "model-selector-effort-group-row",   "div",    "menuitem",     "effort",       1351u },
	{ "ui-menus-0018", "model-selector-effort-header",      "div",    "presentation", "effort",       0u    },
	{ "ui-menus-0019", "model-selector-effort-info",        "span",   "note",         "effort",       0u    },
	{ "ui-menus-0020", "model-selector-effort-option",      "div",    "menuitemradio","effort",       1351u },
	{ "ui-menus-0021", "model-selector-empty",              "div",    "status",       "state",        0u    },
	{ "ui-menus-0022", "model-selector-header",             "div",    "presentation", "header",       0u    },
	{ "ui-menus-0023", "model-selector-header-refresh",     "button", "button",       "header",       1350u },
	{ "ui-menus-0024", "model-selector-icon",               "span",   "img",          "row",          0u    },
	{ "ui-menus-0025", "model-selector-item",               "div",    "menuitem",     "row",          1351u },
	{ "ui-menus-0026", "model-selector-loading",            "div",    "status",       "state",        0u    },
	{ "ui-menus-0027", "model-selector-manage-api-key",     "button", "button",       "custom",       1359u },
	{ "ui-menus-0028", "model-selector-mode-back",          "button", "button",       "mode",         1350u },
	{ "ui-menus-0029", "model-selector-mode-pill",          "span",   "status",       "mode",         0u    },
	{ "ui-menus-0030", "model-selector-mode-row",           "div",    "menuitem",     "mode",         1352u },
	{ "ui-menus-0031", "model-selector-new-dot",            "span",   "presentation", "row",          0u    },
	{ "ui-menus-0032", "model-selector-orchestrator",       "div",    "menuitem",     "orchestrator", 1352u },
	{ "ui-menus-0033", "model-selector-orchestrator-model", "span",   "presentation", "orchestrator", 0u    },
	{ "ui-menus-0034", "model-selector-panel",              "div",    "menu",         "panel",        1206u },
	{ "ui-menus-0035", "model-selector-picker-effort-box",  "div",    "group",        "effort",       0u    },
	{ "ui-menus-0036", "model-selector-picker-quota",       "span",   "status",       "footer",       0u    },
	{ "ui-menus-0037", "model-selector-picker-row",         "div",    "menuitem",     "row",          1351u },
	{ "ui-menus-0038", "model-selector-plan-locked-group",  "div",    "group",        "plan",         0u    },
	{ "ui-menus-0039", "model-selector-plan-locked-header", "div",    "presentation", "plan",         0u    },
	{ "ui-menus-0040", "model-selector-plan-locked-item",   "div",    "menuitem",     "plan",         0u    },
	{ "ui-menus-0041", "model-selector-refresh",            "button", "button",       "state",        1350u },
	{ "ui-menus-0042", "model-selector-row-label",          "span",   "presentation", "row",          0u    },
	{ "ui-menus-0043", "model-selector-row-label-text",     "span",   "presentation", "row",          0u    },
	{ "ui-menus-0044", "model-selector-scroll-container",   "div",    "group",        "panel",        0u    },
	{ "ui-menus-0045", "model-selector-scroll-fade",        "div",    "presentation", "panel",        0u    },
	{ "ui-menus-0046", "model-selector-trigger-label",      "span",   "presentation", "trigger",      1206u },
	{ "ui-menus-0047", "model-selector-view-usage",         "div",    "menuitem",     "footer",       1356u }
};

size_t csg_uikit_model_anchors_count(void) {
	return sizeof(k_model_anchors) / sizeof(k_model_anchors[0]);
}

const csg_model_anchor_t *csg_uikit_model_anchor_get(size_t index) {
	if (index >= csg_uikit_model_anchors_count()) return NULL;
	return &k_model_anchors[index];
}

const csg_model_anchor_t *csg_uikit_model_anchor_find(const char *testid) {
	if (!testid) return NULL;
	for (size_t i = 0; i < csg_uikit_model_anchors_count(); i++) {
		if (strcmp(k_model_anchors[i].testid, testid) == 0) {
			return &k_model_anchors[i];
		}
	}
	return NULL;
}
