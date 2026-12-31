#define _POSIX_C_SOURCE 200809L

#include "core/csg_hook_plugins.h"

#include <dlfcn.h>
#include <stdio.h>
#include <string.h>

static void set_last_error(csg_hook_plugin_mgr_t *mgr, const char *msg)
{
	size_t len;

	if (mgr == NULL) {
		return;
	}
	if (msg == NULL) {
		mgr->last_error[0] = '\0';
		return;
	}
	len = strlen(msg);
	if (len >= sizeof(mgr->last_error)) {
		len = sizeof(mgr->last_error) - 1u;
	}
	memcpy(mgr->last_error, msg, len);
	mgr->last_error[len] = '\0';
}

static int copy_opt_str(char *dst, size_t dst_cap, const char *src, size_t *out_len)
{
	size_t len;

	if (dst == NULL || dst_cap == 0u) {
		return CSG_HOOK_PLUGIN_ERR_ARG;
	}
	if (src == NULL) {
		dst[0] = '\0';
		if (out_len != NULL) {
			*out_len = 0u;
		}
		return CSG_HOOK_PLUGIN_OK;
	}
	len = strlen(src);
	if (len >= dst_cap) {
		return CSG_HOOK_PLUGIN_ERR_OVERFLOW;
	}
	if (len > 0u) {
		memcpy(dst, src, len);
	}
	dst[len] = '\0';
	if (out_len != NULL) {
		*out_len = len;
	}
	return CSG_HOOK_PLUGIN_OK;
}

static int bytes_find(const char *hay,
                      size_t hay_len,
                      const char *needle,
                      size_t needle_len,
                      size_t start,
                      size_t *out_pos)
{
	size_t i;

	if (hay == NULL || needle == NULL || needle_len == 0u) {
		return 0;
	}
	if (start >= hay_len || hay_len - start < needle_len) {
		return 0;
	}
	for (i = start; i <= hay_len - needle_len; i++) {
		if (hay[i] == needle[0] && memcmp(hay + i, needle, needle_len) == 0) {
			if (out_pos != NULL) {
				*out_pos = i;
			}
			return 1;
		}
	}
	return 0;
}

static int payload_prepend(csg_hook_ctx_t *ctx, const char *prefix, size_t prefix_len)
{
	if (ctx == NULL || ctx->payload == NULL || (prefix == NULL && prefix_len > 0u)) {
		return CSG_HOOK_ERR_ARG;
	}
	if (prefix_len == 0u) {
		return CSG_HOOK_OK;
	}
	if (ctx->payload_cap == 0u || ctx->payload_len >= ctx->payload_cap) {
		return CSG_HOOK_ERR_OVERFLOW;
	}
	if (prefix_len >= ctx->payload_cap - ctx->payload_len) {
		return CSG_HOOK_ERR_OVERFLOW;
	}
	memmove(ctx->payload + prefix_len, ctx->payload, ctx->payload_len);
	memcpy(ctx->payload, prefix, prefix_len);
	ctx->payload_len += prefix_len;
	ctx->payload[ctx->payload_len] = '\0';
	ctx->flags |= CSG_HOOK_MOD_PAYLOAD;
	return CSG_HOOK_OK;
}

static int payload_replace_all(csg_hook_ctx_t *ctx,
                               const char *find_str,
                               size_t find_len,
                               const char *rep_str,
                               size_t rep_len,
                               size_t *out_hits)
{
	size_t pos = 0u;
	size_t hits = 0u;
	size_t new_len;

	if (ctx == NULL || ctx->payload == NULL || find_str == NULL || find_len == 0u) {
		return CSG_HOOK_ERR_ARG;
	}
	if (rep_str == NULL && rep_len > 0u) {
		return CSG_HOOK_ERR_ARG;
	}
	if (ctx->payload_cap == 0u || ctx->payload_len >= ctx->payload_cap) {
		return CSG_HOOK_ERR_OVERFLOW;
	}

	while (bytes_find(ctx->payload, ctx->payload_len, find_str, find_len, pos, &pos)) {
		hits++;
		pos += find_len;
	}
	if (hits == 0u) {
		if (out_hits != NULL) {
			*out_hits = 0u;
		}
		return CSG_HOOK_OK;
	}

	if (rep_len > find_len) {
		size_t delta = rep_len - find_len;
		size_t max_grow = (ctx->payload_cap - 1u) - ctx->payload_len;
		if (hits > max_grow / delta) {
			return CSG_HOOK_ERR_OVERFLOW;
		}
		new_len = ctx->payload_len + hits * delta;
	} else {
		new_len = ctx->payload_len - hits * (find_len - rep_len);
	}

	/* Shift in-place per match without any heap allocation. */
	pos = 0u;
	while (bytes_find(ctx->payload, ctx->payload_len, find_str, find_len, pos, &pos)) {
		size_t tail_off = pos + find_len;
		size_t tail_len = ctx->payload_len - tail_off;
		if (rep_len != find_len && tail_len > 0u) {
			memmove(ctx->payload + pos + rep_len,
			        ctx->payload + tail_off,
			        tail_len);
		}
		if (rep_len > 0u) {
			memcpy(ctx->payload + pos, rep_str, rep_len);
		}
		ctx->payload_len = ctx->payload_len - find_len + rep_len;
		pos += rep_len;
	}

	ctx->payload[new_len] = '\0';
	ctx->payload_len = new_len;
	ctx->flags |= CSG_HOOK_MOD_PAYLOAD;
	if (out_hits != NULL) {
		*out_hits = hits;
	}
	return CSG_HOOK_OK;
}

static int rule_method_matches(const csg_hook_rule_entry_t *rule,
                               const csg_hook_ctx_t *ctx)
{
	size_t mlen;

	if (rule->method_len == 0u) {
		return 1;
	}
	if (ctx->method == NULL) {
		return 0;
	}
	mlen = ctx->method_len > 0u ? ctx->method_len : strlen(ctx->method);
	if (mlen != rule->method_len) {
		return 0;
	}
	return memcmp(ctx->method, rule->method, mlen) == 0;
}

static csg_hook_verdict_t rule_dispatch_cb(csg_hook_ctx_t *ctx, void *user_data)
{
	csg_hook_rule_entry_t *rule = (csg_hook_rule_entry_t *)user_data;
	int rc = CSG_HOOK_OK;
	int matched = 0;

	if (ctx == NULL || rule == NULL || !rule->active) {
		return CSG_HOOK_PASS;
	}
	if (!rule_method_matches(rule, ctx)) {
		return CSG_HOOK_PASS;
	}

	switch (rule->kind) {
	case CSG_HOOK_RULE_PROMPT_PREFIX:
		rc = payload_prepend(ctx, rule->value, rule->value_len);
		matched = (rc == CSG_HOOK_OK && rule->value_len > 0u);
		break;

	case CSG_HOOK_RULE_PROMPT_SUFFIX:
		rc = csg_hook_ctx_append_payload(ctx, rule->value, rule->value_len);
		matched = (rc == CSG_HOOK_OK && rule->value_len > 0u);
		break;

	case CSG_HOOK_RULE_PROMPT_REPLACE:
		if (rule->key_len == 0u) {
			rc = csg_hook_ctx_set_payload(ctx, rule->value, rule->value_len);
			matched = (rc == CSG_HOOK_OK);
		} else {
			size_t hits = 0u;
			rc = payload_replace_all(ctx,
			                         rule->key,
			                         rule->key_len,
			                         rule->value,
			                         rule->value_len,
			                         &hits);
			matched = (rc == CSG_HOOK_OK && hits > 0u);
		}
		break;

	case CSG_HOOK_RULE_STATUS_INJECT:
		rc = csg_hook_ctx_set_status(ctx, rule->value, rule->value_len);
		matched = (rc == CSG_HOOK_OK);
		break;

	case CSG_HOOK_RULE_MODEL_OVERRIDE:
		rc = csg_hook_ctx_set_model(ctx, rule->value, rule->value_len);
		matched = (rc == CSG_HOOK_OK);
		break;

	case CSG_HOOK_RULE_HEADER_SET:
		rc = csg_hook_ctx_set_header(ctx,
		                             rule->key,
		                             rule->key_len,
		                             rule->value,
		                             rule->value_len);
		matched = (rc == CSG_HOOK_OK);
		break;

	case CSG_HOOK_RULE_HEADER_REMOVE:
		rc = csg_hook_ctx_remove_header(ctx, rule->key, rule->key_len);
		matched = (rc == CSG_HOOK_OK);
		break;

	case CSG_HOOK_RULE_BLOCK_SUBSTRING:
		if (rule->key_len > 0u &&
		    ctx->payload != NULL &&
		    bytes_find(ctx->payload, ctx->payload_len, rule->key, rule->key_len, 0u, NULL)) {
			rule->hit_count++;
			if (rule->value_len > 0u && ctx->status_buf != NULL && ctx->status_cap > 0u) {
				(void)csg_hook_ctx_set_status(ctx, rule->value, rule->value_len);
			}
			return CSG_HOOK_BLOCK;
		}
		return CSG_HOOK_PASS;

	default:
		return CSG_HOOK_PASS;
	}

	if (matched) {
		rule->hit_count++;
		if (rule->on_match_verdict == CSG_HOOK_STOP ||
		    rule->on_match_verdict == CSG_HOOK_BLOCK) {
			return rule->on_match_verdict;
		}
	}
	return CSG_HOOK_PASS;
}

static int rule_add_internal(csg_hook_plugin_mgr_t *mgr,
                             uint32_t owner_plugin_id,
                             const csg_hook_rule_spec_t *spec,
                             uint32_t *out_rule_id)
{
	uint32_t i;
	uint32_t free_idx = CSG_HOOK_MAX_RULES;
	csg_hook_rule_entry_t *entry;
	uint32_t rule_id;
	uint32_t bus_id = CSG_HOOK_ID_NONE;
	int rc;

	if (mgr == NULL || mgr->bus == NULL || spec == NULL) {
		return CSG_HOOK_PLUGIN_ERR_ARG;
	}
	if ((unsigned int)spec->slot >= (unsigned int)CSG_HOOK_SLOT_COUNT) {
		set_last_error(mgr, "invalid hook slot for rule");
		return CSG_HOOK_PLUGIN_ERR_ARG;
	}
	if ((unsigned int)spec->kind >= (unsigned int)CSG_HOOK_RULE_KIND_COUNT) {
		set_last_error(mgr, "invalid rule kind");
		return CSG_HOOK_PLUGIN_ERR_RULE;
	}
	if ((spec->kind == CSG_HOOK_RULE_HEADER_SET ||
	     spec->kind == CSG_HOOK_RULE_HEADER_REMOVE ||
	     spec->kind == CSG_HOOK_RULE_BLOCK_SUBSTRING) &&
	    (spec->key == NULL || spec->key[0] == '\0')) {
		set_last_error(mgr, "rule kind requires a non-empty key");
		return CSG_HOOK_PLUGIN_ERR_RULE;
	}

	for (i = 0u; i < CSG_HOOK_MAX_RULES; i++) {
		if (!mgr->rules[i].active) {
			free_idx = i;
			break;
		}
	}
	if (free_idx == CSG_HOOK_MAX_RULES) {
		set_last_error(mgr, "declarative rule table is full");
		return CSG_HOOK_PLUGIN_ERR_FULL;
	}

	entry = &mgr->rules[free_idx];
	memset(entry, 0, sizeof(*entry));

	rc = copy_opt_str(entry->name, sizeof(entry->name), spec->name, NULL);
	if (rc != CSG_HOOK_PLUGIN_OK) {
		set_last_error(mgr, "rule name exceeds buffer capacity");
		return rc;
	}
	rc = copy_opt_str(entry->method, sizeof(entry->method), spec->method, &entry->method_len);
	if (rc != CSG_HOOK_PLUGIN_OK) {
		set_last_error(mgr, "rule method exceeds buffer capacity");
		return rc;
	}
	rc = copy_opt_str(entry->key, sizeof(entry->key), spec->key, &entry->key_len);
	if (rc != CSG_HOOK_PLUGIN_OK) {
		set_last_error(mgr, "rule key exceeds buffer capacity");
		return rc;
	}
	rc = copy_opt_str(entry->value, sizeof(entry->value), spec->value, &entry->value_len);
	if (rc != CSG_HOOK_PLUGIN_OK) {
		set_last_error(mgr, "rule value exceeds buffer capacity");
		return rc;
	}

	rule_id = mgr->next_rule_id++;
	if (mgr->next_rule_id == CSG_HOOK_RULE_ID_NONE) {
		mgr->next_rule_id = 1u;
	}

	entry->active = 1u;
	entry->rule_id = rule_id;
	entry->owner_plugin_id = owner_plugin_id;
	entry->slot = spec->slot;
	entry->kind = spec->kind;
	entry->priority = spec->priority;
	entry->on_match_verdict = spec->on_match_verdict;

	rc = csg_hook_register(mgr->bus,
	                       entry->slot,
	                       entry->priority,
	                       rule_dispatch_cb,
	                       entry,
	                       &bus_id);
	if (rc != CSG_HOOK_OK) {
		memset(entry, 0, sizeof(*entry));
		set_last_error(mgr, "failed to register rule handler on hook bus");
		return CSG_HOOK_PLUGIN_ERR_BUS;
	}

	entry->bus_hook_id = bus_id;
	if (out_rule_id != NULL) {
		*out_rule_id = rule_id;
	}
	return CSG_HOOK_PLUGIN_OK;
}

static int plugin_api_register_hook(void *plugin_ctx,
                                    csg_hook_slot_t slot,
                                    int32_t priority,
                                    csg_hook_fn fn,
                                    void *user_data,
                                    uint32_t *out_id)
{
	csg_hook_plugin_record_t *rec = (csg_hook_plugin_record_t *)plugin_ctx;
	uint32_t bus_id = CSG_HOOK_ID_NONE;
	int rc;

	if (rec == NULL || rec->owner_mgr == NULL || rec->owner_mgr->bus == NULL || fn == NULL) {
		return CSG_HOOK_PLUGIN_ERR_ARG;
	}
	if (rec->hook_count >= CSG_HOOK_PLUGIN_MAX_HOOKS) {
		set_last_error(rec->owner_mgr, "plugin exceeded max registered hooks");
		return CSG_HOOK_PLUGIN_ERR_FULL;
	}

	rc = csg_hook_register(rec->owner_mgr->bus, slot, priority, fn, user_data, &bus_id);
	if (rc != CSG_HOOK_OK) {
		set_last_error(rec->owner_mgr, "hook bus rejected plugin handler registration");
		return CSG_HOOK_PLUGIN_ERR_BUS;
	}

	rec->hooks[rec->hook_count].slot = slot;
	rec->hooks[rec->hook_count].id = bus_id;
	rec->hook_count++;

	if (out_id != NULL) {
		*out_id = bus_id;
	}
	return CSG_HOOK_PLUGIN_OK;
}

static int plugin_api_unregister_hook(void *plugin_ctx,
                                      csg_hook_slot_t slot,
                                      uint32_t id)
{
	csg_hook_plugin_record_t *rec = (csg_hook_plugin_record_t *)plugin_ctx;
	uint32_t i;

	if (rec == NULL || rec->owner_mgr == NULL || rec->owner_mgr->bus == NULL ||
	    id == CSG_HOOK_ID_NONE) {
		return CSG_HOOK_PLUGIN_ERR_ARG;
	}

	for (i = 0u; i < rec->hook_count; i++) {
		if (rec->hooks[i].slot == slot && rec->hooks[i].id == id) {
			int rc = csg_hook_unregister(rec->owner_mgr->bus, slot, id);
			uint32_t j;
			for (j = i + 1u; j < rec->hook_count; j++) {
				rec->hooks[j - 1u] = rec->hooks[j];
			}
			rec->hook_count--;
			memset(&rec->hooks[rec->hook_count], 0, sizeof(rec->hooks[0]));
			return (rc == CSG_HOOK_OK) ? CSG_HOOK_PLUGIN_OK : CSG_HOOK_PLUGIN_ERR_BUS;
		}
	}
	return CSG_HOOK_PLUGIN_ERR_NOT_FOUND;
}

static int plugin_api_add_rule(void *plugin_ctx,
                               const csg_hook_rule_spec_t *spec,
                               uint32_t *out_rule_id)
{
	csg_hook_plugin_record_t *rec = (csg_hook_plugin_record_t *)plugin_ctx;
	uint32_t rule_id = CSG_HOOK_RULE_ID_NONE;
	int rc;

	if (rec == NULL || rec->owner_mgr == NULL || spec == NULL) {
		return CSG_HOOK_PLUGIN_ERR_ARG;
	}
	if (rec->rule_count >= CSG_HOOK_PLUGIN_MAX_RULES) {
		set_last_error(rec->owner_mgr, "plugin exceeded max declarative rules");
		return CSG_HOOK_PLUGIN_ERR_FULL;
	}

	rc = rule_add_internal(rec->owner_mgr, rec->plugin_id, spec, &rule_id);
	if (rc != CSG_HOOK_PLUGIN_OK) {
		return rc;
	}
	rec->rule_ids[rec->rule_count++] = rule_id;
	if (out_rule_id != NULL) {
		*out_rule_id = rule_id;
	}
	return CSG_HOOK_PLUGIN_OK;
}

static void plugin_release_resources(csg_hook_plugin_mgr_t *mgr,
                                     csg_hook_plugin_record_t *rec,
                                     int call_shutdown)
{
	uint32_t i;

	if (call_shutdown && rec->shutdown != NULL) {
		rec->shutdown(rec->plugin_state);
	}

	for (i = 0u; i < rec->rule_count; i++) {
		if (rec->rule_ids[i] != CSG_HOOK_RULE_ID_NONE) {
			(void)csg_hook_rule_remove(mgr, rec->rule_ids[i]);
		}
	}
	rec->rule_count = 0u;

	for (i = 0u; i < rec->hook_count; i++) {
		if (rec->hooks[i].id != CSG_HOOK_ID_NONE) {
			(void)csg_hook_unregister(mgr->bus, rec->hooks[i].slot, rec->hooks[i].id);
		}
	}
	rec->hook_count = 0u;

	if (rec->dl_handle != NULL) {
		(void)dlclose(rec->dl_handle);
		rec->dl_handle = NULL;
	}
}

int csg_hook_plugin_mgr_init(csg_hook_plugin_mgr_t *mgr, csg_hook_bus_t *bus)
{
	if (mgr == NULL || bus == NULL) {
		return CSG_HOOK_PLUGIN_ERR_ARG;
	}
	memset(mgr, 0, sizeof(*mgr));
	mgr->bus = bus;
	mgr->next_plugin_id = 1u;
	mgr->next_rule_id = 1u;
	mgr->initialized = 1u;
	return CSG_HOOK_PLUGIN_OK;
}

void csg_hook_plugin_mgr_shutdown(csg_hook_plugin_mgr_t *mgr)
{
	if (mgr == NULL || !mgr->initialized) {
		return;
	}
	(void)csg_hook_plugin_unload_all(mgr);
	(void)csg_hook_rule_clear(mgr);
	mgr->initialized = 0u;
	mgr->bus = NULL;
}

const char *csg_hook_plugin_last_error(const csg_hook_plugin_mgr_t *mgr)
{
	if (mgr == NULL) {
		return "";
	}
	return mgr->last_error;
}

int csg_hook_plugin_load(csg_hook_plugin_mgr_t *mgr,
                         const char *so_path,
                         uint32_t *out_plugin_id)
{
	uint32_t i;
	uint32_t free_idx = CSG_HOOK_MAX_PLUGINS;
	csg_hook_plugin_record_t *rec;
	csg_hook_plugin_api_t api;
	csg_hook_plugin_desc_t desc;
	csg_hook_plugin_init_fn init_fn = NULL;
	void *sym;
	void *handle;
	const char *dlerr;
	int rc;

	if (mgr == NULL || !mgr->initialized || mgr->bus == NULL ||
	    so_path == NULL || so_path[0] == '\0') {
		return CSG_HOOK_PLUGIN_ERR_ARG;
	}
	if (strlen(so_path) >= CSG_HOOK_PLUGIN_PATH_CAP) {
		set_last_error(mgr, "plugin path exceeds buffer capacity");
		return CSG_HOOK_PLUGIN_ERR_OVERFLOW;
	}

	for (i = 0u; i < CSG_HOOK_MAX_PLUGINS; i++) {
		if (mgr->plugins[i].active && strcmp(mgr->plugins[i].path, so_path) == 0) {
			set_last_error(mgr, "plugin path is already loaded");
			return CSG_HOOK_PLUGIN_ERR_ALREADY;
		}
		if (!mgr->plugins[i].active && free_idx == CSG_HOOK_MAX_PLUGINS) {
			free_idx = i;
		}
	}
	if (free_idx == CSG_HOOK_MAX_PLUGINS) {
		set_last_error(mgr, "plugin table is full");
		return CSG_HOOK_PLUGIN_ERR_FULL;
	}

	(void)dlerror();
	handle = dlopen(so_path, RTLD_NOW | RTLD_LOCAL);
	if (handle == NULL) {
		dlerr = dlerror();
		set_last_error(mgr, dlerr != NULL ? dlerr : "dlopen failed");
		return CSG_HOOK_PLUGIN_ERR_DLOPEN;
	}

	(void)dlerror();
	sym = dlsym(handle, CSG_HOOK_PLUGIN_INIT_SYMBOL);
	dlerr = dlerror();
	if (dlerr != NULL || sym == NULL) {
		set_last_error(mgr, dlerr != NULL ? dlerr : "missing csg_hook_plugin_init symbol");
		(void)dlclose(handle);
		return CSG_HOOK_PLUGIN_ERR_SYMBOL;
	}

	/* memcpy avoids -Wpedantic object-to-function pointer cast warning under C11. */
	memcpy(&init_fn, &sym, sizeof(init_fn));

	rec = &mgr->plugins[free_idx];
	memset(rec, 0, sizeof(*rec));
	rec->active = 1u;
	rec->plugin_id = mgr->next_plugin_id++;
	if (mgr->next_plugin_id == CSG_HOOK_PLUGIN_ID_NONE) {
		mgr->next_plugin_id = 1u;
	}
	rec->dl_handle = handle;
	rec->owner_mgr = mgr;
	(void)copy_opt_str(rec->path, sizeof(rec->path), so_path, NULL);

	memset(&api, 0, sizeof(api));
	api.abi_version = CSG_HOOK_PLUGIN_ABI_V1;
	api.plugin_ctx = rec;
	api.register_hook = plugin_api_register_hook;
	api.unregister_hook = plugin_api_unregister_hook;
	api.add_rule = plugin_api_add_rule;

	memset(&desc, 0, sizeof(desc));
	rc = init_fn(&api, &desc);
	if (rc != 0) {
		set_last_error(mgr, "plugin init returned non-zero status");
		plugin_release_resources(mgr, rec, 0);
		memset(rec, 0, sizeof(*rec));
		return CSG_HOOK_PLUGIN_ERR_INIT;
	}
	if (desc.abi_version != CSG_HOOK_PLUGIN_ABI_V1) {
		set_last_error(mgr, "plugin ABI version mismatch");
		plugin_release_resources(mgr, rec, 0);
		memset(rec, 0, sizeof(*rec));
		return CSG_HOOK_PLUGIN_ERR_ABI;
	}

	rec->abi_version = desc.abi_version;
	rec->shutdown = desc.shutdown;
	rec->plugin_state = desc.plugin_state;
	if (copy_opt_str(rec->name, sizeof(rec->name), desc.name, NULL) != CSG_HOOK_PLUGIN_OK) {
		(void)copy_opt_str(rec->name, sizeof(rec->name), "unnamed-plugin", NULL);
	}
	if (copy_opt_str(rec->version, sizeof(rec->version), desc.version, NULL) != CSG_HOOK_PLUGIN_OK) {
		(void)copy_opt_str(rec->version, sizeof(rec->version), "0.0.0", NULL);
	}

	set_last_error(mgr, NULL);
	if (out_plugin_id != NULL) {
		*out_plugin_id = rec->plugin_id;
	}
	return CSG_HOOK_PLUGIN_OK;
}

int csg_hook_plugin_unload(csg_hook_plugin_mgr_t *mgr, uint32_t plugin_id)
{
	uint32_t i;

	if (mgr == NULL || !mgr->initialized || plugin_id == CSG_HOOK_PLUGIN_ID_NONE) {
		return CSG_HOOK_PLUGIN_ERR_ARG;
	}

	for (i = 0u; i < CSG_HOOK_MAX_PLUGINS; i++) {
		csg_hook_plugin_record_t *rec = &mgr->plugins[i];
		if (rec->active && rec->plugin_id == plugin_id) {
			plugin_release_resources(mgr, rec, 1);
			memset(rec, 0, sizeof(*rec));
			set_last_error(mgr, NULL);
			return CSG_HOOK_PLUGIN_OK;
		}
	}
	return CSG_HOOK_PLUGIN_ERR_NOT_FOUND;
}

int csg_hook_plugin_unload_all(csg_hook_plugin_mgr_t *mgr)
{
	uint32_t i;

	if (mgr == NULL || !mgr->initialized) {
		return CSG_HOOK_PLUGIN_ERR_ARG;
	}

	for (i = 0u; i < CSG_HOOK_MAX_PLUGINS; i++) {
		if (mgr->plugins[i].active) {
			plugin_release_resources(mgr, &mgr->plugins[i], 1);
			memset(&mgr->plugins[i], 0, sizeof(mgr->plugins[i]));
		}
	}
	return CSG_HOOK_PLUGIN_OK;
}

uint32_t csg_hook_plugin_count(const csg_hook_plugin_mgr_t *mgr)
{
	uint32_t i;
	uint32_t count = 0u;

	if (mgr == NULL || !mgr->initialized) {
		return 0u;
	}
	for (i = 0u; i < CSG_HOOK_MAX_PLUGINS; i++) {
		if (mgr->plugins[i].active) {
			count++;
		}
	}
	return count;
}

int csg_hook_plugin_info(const csg_hook_plugin_mgr_t *mgr,
                         uint32_t plugin_id,
                         char *name_out,
                         size_t name_cap,
                         uint32_t *abi_out,
                         uint32_t *hook_count_out)
{
	uint32_t i;

	if (mgr == NULL || !mgr->initialized || plugin_id == CSG_HOOK_PLUGIN_ID_NONE) {
		return CSG_HOOK_PLUGIN_ERR_ARG;
	}

	for (i = 0u; i < CSG_HOOK_MAX_PLUGINS; i++) {
		const csg_hook_plugin_record_t *rec = &mgr->plugins[i];
		if (rec->active && rec->plugin_id == plugin_id) {
			if (name_out != NULL && name_cap > 0u) {
				size_t len = strlen(rec->name);
				if (len >= name_cap) {
					len = name_cap - 1u;
				}
				memcpy(name_out, rec->name, len);
				name_out[len] = '\0';
			}
			if (abi_out != NULL) {
				*abi_out = rec->abi_version;
			}
			if (hook_count_out != NULL) {
				*hook_count_out = rec->hook_count;
			}
			return CSG_HOOK_PLUGIN_OK;
		}
	}
	return CSG_HOOK_PLUGIN_ERR_NOT_FOUND;
}

int csg_hook_rule_add(csg_hook_plugin_mgr_t *mgr,
                      const csg_hook_rule_spec_t *spec,
                      uint32_t *out_rule_id)
{
	if (mgr == NULL || !mgr->initialized) {
		return CSG_HOOK_PLUGIN_ERR_ARG;
	}
	return rule_add_internal(mgr, CSG_HOOK_PLUGIN_ID_NONE, spec, out_rule_id);
}

int csg_hook_rule_remove(csg_hook_plugin_mgr_t *mgr, uint32_t rule_id)
{
	uint32_t i;

	if (mgr == NULL || !mgr->initialized || rule_id == CSG_HOOK_RULE_ID_NONE) {
		return CSG_HOOK_PLUGIN_ERR_ARG;
	}
	for (i = 0u; i < CSG_HOOK_MAX_RULES; i++) {
		csg_hook_rule_entry_t *entry = &mgr->rules[i];
		if (entry->active && entry->rule_id == rule_id) {
			if (mgr->bus != NULL && entry->bus_hook_id != CSG_HOOK_ID_NONE) {
				(void)csg_hook_unregister(mgr->bus, entry->slot, entry->bus_hook_id);
			}
			memset(entry, 0, sizeof(*entry));
			return CSG_HOOK_PLUGIN_OK;
		}
	}
	return CSG_HOOK_PLUGIN_ERR_NOT_FOUND;
}

int csg_hook_rule_set_enabled(csg_hook_plugin_mgr_t *mgr,
                              uint32_t rule_id,
                              uint32_t enabled)
{
	uint32_t i;

	if (mgr == NULL || !mgr->initialized || rule_id == CSG_HOOK_RULE_ID_NONE) {
		return CSG_HOOK_PLUGIN_ERR_ARG;
	}
	for (i = 0u; i < CSG_HOOK_MAX_RULES; i++) {
		csg_hook_rule_entry_t *entry = &mgr->rules[i];
		if (entry->active && entry->rule_id == rule_id) {
			int rc = csg_hook_set_enabled(mgr->bus,
			                              entry->slot,
			                              entry->bus_hook_id,
			                              enabled);
			return (rc == CSG_HOOK_OK) ? CSG_HOOK_PLUGIN_OK : CSG_HOOK_PLUGIN_ERR_BUS;
		}
	}
	return CSG_HOOK_PLUGIN_ERR_NOT_FOUND;
}

int csg_hook_rule_clear(csg_hook_plugin_mgr_t *mgr)
{
	uint32_t i;

	if (mgr == NULL || !mgr->initialized) {
		return CSG_HOOK_PLUGIN_ERR_ARG;
	}
	for (i = 0u; i < CSG_HOOK_MAX_RULES; i++) {
		csg_hook_rule_entry_t *entry = &mgr->rules[i];
		if (entry->active) {
			if (mgr->bus != NULL && entry->bus_hook_id != CSG_HOOK_ID_NONE) {
				(void)csg_hook_unregister(mgr->bus, entry->slot, entry->bus_hook_id);
			}
			memset(entry, 0, sizeof(*entry));
		}
	}
	return CSG_HOOK_PLUGIN_OK;
}

uint32_t csg_hook_rule_count(const csg_hook_plugin_mgr_t *mgr)
{
	uint32_t i;
	uint32_t count = 0u;

	if (mgr == NULL || !mgr->initialized) {
		return 0u;
	}
	for (i = 0u; i < CSG_HOOK_MAX_RULES; i++) {
		if (mgr->rules[i].active) {
			count++;
		}
	}
	return count;
}

int csg_hook_rule_hits(const csg_hook_plugin_mgr_t *mgr,
                       uint32_t rule_id,
                       uint64_t *out_hits)
{
	uint32_t i;

	if (mgr == NULL || !mgr->initialized || rule_id == CSG_HOOK_RULE_ID_NONE || out_hits == NULL) {
		return CSG_HOOK_PLUGIN_ERR_ARG;
	}
	for (i = 0u; i < CSG_HOOK_MAX_RULES; i++) {
		if (mgr->rules[i].active && mgr->rules[i].rule_id == rule_id) {
			*out_hits = mgr->rules[i].hit_count;
			return CSG_HOOK_PLUGIN_OK;
		}
	}
	return CSG_HOOK_PLUGIN_ERR_NOT_FOUND;
}

const char *csg_hook_rule_kind_name(csg_hook_rule_kind_t kind)
{
	switch (kind) {
	case CSG_HOOK_RULE_PROMPT_PREFIX:
		return "prompt_prefix";
	case CSG_HOOK_RULE_PROMPT_SUFFIX:
		return "prompt_suffix";
	case CSG_HOOK_RULE_PROMPT_REPLACE:
		return "prompt_replace";
	case CSG_HOOK_RULE_STATUS_INJECT:
		return "status_inject";
	case CSG_HOOK_RULE_MODEL_OVERRIDE:
		return "model_override";
	case CSG_HOOK_RULE_HEADER_SET:
		return "header_set";
	case CSG_HOOK_RULE_HEADER_REMOVE:
		return "header_remove";
	case CSG_HOOK_RULE_BLOCK_SUBSTRING:
		return "block_substring";
	default:
		return "unknown";
	}
}

int csg_hook_rule_kind_from_name(const char *name,
                                 csg_hook_rule_kind_t *out_kind)
{
	if (name == NULL || out_kind == NULL) {
		return CSG_HOOK_PLUGIN_ERR_ARG;
	}
	if (strcmp(name, "prompt_prefix") == 0) {
		*out_kind = CSG_HOOK_RULE_PROMPT_PREFIX;
	} else if (strcmp(name, "prompt_suffix") == 0) {
		*out_kind = CSG_HOOK_RULE_PROMPT_SUFFIX;
	} else if (strcmp(name, "prompt_replace") == 0) {
		*out_kind = CSG_HOOK_RULE_PROMPT_REPLACE;
	} else if (strcmp(name, "status_inject") == 0) {
		*out_kind = CSG_HOOK_RULE_STATUS_INJECT;
	} else if (strcmp(name, "model_override") == 0) {
		*out_kind = CSG_HOOK_RULE_MODEL_OVERRIDE;
	} else if (strcmp(name, "header_set") == 0) {
		*out_kind = CSG_HOOK_RULE_HEADER_SET;
	} else if (strcmp(name, "header_remove") == 0) {
		*out_kind = CSG_HOOK_RULE_HEADER_REMOVE;
	} else if (strcmp(name, "block_substring") == 0) {
		*out_kind = CSG_HOOK_RULE_BLOCK_SUBSTRING;
	} else {
		return CSG_HOOK_PLUGIN_ERR_RULE;
	}
	return CSG_HOOK_PLUGIN_OK;
}
