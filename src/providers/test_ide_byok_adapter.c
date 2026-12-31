#include "providers/csg_ide_byok_adapter.h"

#include <assert.h>
#include <stdio.h>
#include <string.h>

static void test_url_validation(void)
{
	assert(csg_byok_validate_base_url("https://api.openai.com", false) == CSG_BYOK_OK);
	assert(csg_byok_validate_base_url("https://api.openai.com/v1", false) == CSG_BYOK_OK);
	assert(csg_byok_validate_base_url("http://127.0.0.1:11434/v1", false) == CSG_BYOK_OK);
	assert(csg_byok_validate_base_url("http://localhost:8080", false) == CSG_BYOK_OK);
	assert(csg_byok_validate_base_url("http://[::1]:1234/v1", false) == CSG_BYOK_OK);

	assert(csg_byok_validate_base_url("http://remote.example.com/v1", false) == CSG_BYOK_ERR_INSECURE_URL);
	assert(csg_byok_validate_base_url("http://remote.example.com/v1", true) == CSG_BYOK_OK);
	assert(csg_byok_validate_base_url("https://user:pass@api.openai.com", false) == CSG_BYOK_ERR_BAD_URL);
	assert(csg_byok_validate_base_url("https://api.openai.com?key=abc", false) == CSG_BYOK_ERR_BAD_URL);
	assert(csg_byok_validate_base_url("ftp://api.openai.com", false) == CSG_BYOK_ERR_BAD_URL);
	assert(csg_byok_validate_base_url("https://api.openai.com\r\nEvil: 1", false) == CSG_BYOK_ERR_BAD_URL);
	assert(csg_byok_validate_base_url("", false) == CSG_BYOK_ERR_BAD_URL);
}

static void test_profile_crud_and_redaction(void)
{
	csg_byok_hub_t hub;
	csg_byok_hub_init(&hub);

	csg_byok_profile_spec_t s1 = {
		.profile_id = "vscode-openai",
		.display_name = "VS Code OpenAI",
		.client = CSG_IDE_CLIENT_VSCODE,
		.wire = CSG_BYOK_WIRE_OPENAI_COMPAT,
		.auth_kind = CSG_BYOK_AUTH_API_KEY,
		.base_url = "https://proxy.example.com/v1/",
		.credential = "sk-test-1234567890abcdef",
		.default_model = "gpt-4.1",
		.org_or_tenant = "org-abc",
		.expires_at_sec = 0,
		.priority = 10,
		.enabled = true,
		.is_default = true,
		.allow_insecure_http = false
	};
	assert(csg_byok_profile_upsert(&hub, &s1) == CSG_BYOK_OK);
	assert(csg_byok_profile_count(&hub) == 1u);

	const csg_byok_profile_t *p = csg_byok_profile_find(&hub, "vscode-openai");
	assert(p != NULL);
	assert(strcmp(p->base_url, "https://proxy.example.com/v1") == 0);

	char summary[512];
	assert(csg_byok_format_profile_summary(p, summary, sizeof(summary)) == CSG_BYOK_OK);
	assert(strstr(summary, "sk-test-1234567890abcdef") == NULL);
	assert(strstr(summary, "sk-...cdef") != NULL);

	/* Reject CRLF injection and empty credentials. */
	csg_byok_profile_spec_t bad = s1;
	bad.profile_id = "bad-empty";
	bad.credential = "";
	assert(csg_byok_profile_upsert(&hub, &bad) == CSG_BYOK_ERR_EMPTY_CRED);

	bad.profile_id = "bad-crlf";
	bad.credential = "sk-abc\r\nX-Evil: 1";
	assert(csg_byok_profile_upsert(&hub, &bad) == CSG_BYOK_ERR_HEADER_INJECT);

	assert(csg_byok_profile_set_enabled(&hub, "vscode-openai", false) == CSG_BYOK_OK);
	assert(csg_byok_profile_find(&hub, "vscode-openai")->enabled == false);

	assert(csg_byok_profile_remove(&hub, "vscode-openai") == CSG_BYOK_OK);
	assert(csg_byok_profile_count(&hub) == 0u);
	assert(csg_byok_profile_find(&hub, "vscode-openai") == NULL);

	csg_byok_hub_wipe(&hub);
}

static void test_routing_all_clients_and_wires(void)
{
	csg_byok_hub_t hub;
	csg_byok_hub_init(&hub);

	csg_byok_profile_spec_t cursor_oai = {
		.profile_id = "cursor-local",
		.client = CSG_IDE_CLIENT_CURSOR,
		.wire = CSG_BYOK_WIRE_OPENAI_COMPAT,
		.auth_kind = CSG_BYOK_AUTH_API_KEY,
		.base_url = "http://127.0.0.1:11434",
		.credential = "sk-cursor-local-key-0001",
		.default_model = "qwen2.5-coder:32b",
		.org_or_tenant = "org-cursor",
		.priority = 5,
		.enabled = true,
		.is_default = true
	};
	csg_byok_profile_spec_t claude_anth = {
		.profile_id = "claude-byok",
		.client = CSG_IDE_CLIENT_CLAUDE_CODE,
		.wire = CSG_BYOK_WIRE_ANTHROPIC,
		.auth_kind = CSG_BYOK_AUTH_API_KEY,
		.base_url = "https://api.anthropic.com",
		.credential = "sk-ant-test-key-0002",
		.default_model = "claude-sonnet-4-20250514",
		.priority = 5,
		.enabled = true,
		.is_default = true
	};
	csg_byok_profile_spec_t opencode_gem = {
		.profile_id = "opencode-gemini",
		.client = CSG_IDE_CLIENT_OPENCODE,
		.wire = CSG_BYOK_WIRE_GEMINI,
		.auth_kind = CSG_BYOK_AUTH_OAUTH_BEARER,
		.base_url = "https://generativelanguage.googleapis.com",
		.credential = "ya29.user-supplied-oauth-token",
		.default_model = "gemini-2.5-pro",
		.expires_at_sec = 2000,
		.priority = 1,
		.enabled = true,
		.is_default = true
	};
	csg_byok_profile_spec_t vscode_anth = {
		.profile_id = "vscode-claude-oauth",
		.client = CSG_IDE_CLIENT_VSCODE,
		.wire = CSG_BYOK_WIRE_ANTHROPIC,
		.auth_kind = CSG_BYOK_AUTH_OAUTH_BEARER,
		.base_url = "https://api.anthropic.com/v1",
		.credential = "oauth-vscode-token-9999",
		.default_model = "claude-sonnet-4-20250514",
		.expires_at_sec = 5000,
		.priority = 1,
		.enabled = true,
		.is_default = true
	};

	assert(csg_byok_profile_upsert(&hub, &cursor_oai) == CSG_BYOK_OK);
	assert(csg_byok_profile_upsert(&hub, &claude_anth) == CSG_BYOK_OK);
	assert(csg_byok_profile_upsert(&hub, &opencode_gem) == CSG_BYOK_OK);
	assert(csg_byok_profile_upsert(&hub, &vscode_anth) == CSG_BYOK_OK);

	/* Cursor -> OpenAI-compat local base URL. */
	csg_byok_built_request_t req;
	csg_byok_request_in_t in = {
		.client = CSG_IDE_CLIENT_CURSOR,
		.system_prompt = "Be concise.",
		.user_prompt = "Say \"hi\"\nnow",
		.is_stream = true
	};
	assert(csg_byok_build_request(&hub, &in, 1000, &req) == CSG_BYOK_OK);
	assert(strcmp(req.url, "http://127.0.0.1:11434/v1/chat/completions") == 0);
	assert(strcmp(csg_byok_header_find(&req, "Authorization"), "Bearer sk-cursor-local-key-0001") == 0);
	assert(strcmp(csg_byok_header_find(&req, "OpenAI-Organization"), "org-cursor") == 0);
	assert(strcmp(csg_byok_header_find(&req, "Accept"), "text/event-stream") == 0);
	assert(strstr(req.body, "\"stream\":true") != NULL);
	assert(strstr(req.body, "\\\"hi\\\"\\nnow") != NULL);

	/* Claude Code -> Anthropic /v1/messages with x-api-key. */
	memset(&in, 0, sizeof(in));
	in.client = CSG_IDE_CLIENT_CLAUDE_CODE;
	in.user_prompt = "ping";
	in.max_tokens = 256u;
	assert(csg_byok_build_request(&hub, &in, 1000, &req) == CSG_BYOK_OK);
	assert(strcmp(req.url, "https://api.anthropic.com/v1/messages") == 0);
	assert(strcmp(csg_byok_header_find(&req, "x-api-key"), "sk-ant-test-key-0002") == 0);
	assert(strcmp(csg_byok_header_find(&req, "anthropic-version"), CSG_BYOK_ANTHROPIC_VERSION) == 0);
	assert(strstr(req.body, "\"max_tokens\":256") != NULL);

	/* VS Code -> Anthropic /v1/messages (no duplicated /v1) with OAuth Bearer. */
	memset(&in, 0, sizeof(in));
	in.client = CSG_IDE_CLIENT_VSCODE;
	in.user_prompt = "hello";
	assert(csg_byok_build_request(&hub, &in, 1000, &req) == CSG_BYOK_OK);
	assert(strcmp(req.url, "https://api.anthropic.com/v1/messages") == 0);
	assert(strcmp(csg_byok_header_find(&req, "Authorization"), "Bearer oauth-vscode-token-9999") == 0);
	assert(csg_byok_header_find(&req, "x-api-key") == NULL);

	/* OpenCode -> Gemini streaming endpoint with OAuth Bearer. */
	memset(&in, 0, sizeof(in));
	in.client = CSG_IDE_CLIENT_OPENCODE;
	in.model_override = "gemini-2.5-flash";
	in.user_prompt = "check";
	in.is_stream = true;
	assert(csg_byok_build_request(&hub, &in, 1500, &req) == CSG_BYOK_OK);
	assert(strcmp(req.url, "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:streamGenerateContent?alt=sse") == 0);
	assert(strcmp(csg_byok_header_find(&req, "Authorization"), "Bearer ya29.user-supplied-oauth-token") == 0);
	assert(strstr(req.body, "\"contents\":[") != NULL);

	/* Expired OAuth token fails closed. */
	memset(&in, 0, sizeof(in));
	in.profile_id = "opencode-gemini";
	assert(csg_byok_build_request(&hub, &in, 2000, &req) == CSG_BYOK_ERR_EXPIRED);
	assert(hub.blocked_count == 1u);

	csg_byok_hub_wipe(&hub);
}

static void test_hook_bus_integration(void)
{
	static csg_hook_bus_t bus;
	csg_hook_bus_init(&bus);

	csg_byok_hub_t hub;
	csg_byok_hub_init(&hub);

	csg_byok_profile_spec_t spec = {
		.profile_id = "vscode-gem-key",
		.client = CSG_IDE_CLIENT_VSCODE,
		.wire = CSG_BYOK_WIRE_GEMINI,
		.auth_kind = CSG_BYOK_AUTH_API_KEY,
		.base_url = "https://generativelanguage.googleapis.com",
		.credential = "AIzaUserSuppliedKey123456",
		.default_model = "gemini-2.5-flash",
		.expires_at_sec = 0,
		.priority = 1,
		.enabled = true,
		.is_default = true
	};
	assert(csg_byok_profile_upsert(&hub, &spec) == CSG_BYOK_OK);

	csg_byok_hook_binding_t binding = {
		.hub = &hub,
		.now_sec = 1000
	};
	assert(csg_byok_register_hooks(&binding, &bus, 10) == CSG_HOOK_OK);

	/* 1. Non-BYOK request passes untouched. */
	csg_hook_header_t hdrs[16];
	char model[128] = {0};
	char status[256] = {0};
	memset(hdrs, 0, sizeof(hdrs));
	csg_hook_ctx_t ctx = {
		.headers = hdrs,
		.header_count = 0u,
		.header_cap = 16u,
		.model_buf = model,
		.model_cap = sizeof(model),
		.status_buf = status,
		.status_cap = sizeof(status)
	};
	assert(csg_hook_dispatch(&bus, CSG_HOOK_WIRE_HEADERS, &ctx) == CSG_HOOK_PASS);
	assert(ctx.header_count == 0u);

	/* 2. VS Code client header triggers Gemini BYOK injection + default model. */
	assert(csg_hook_ctx_set_header(&ctx, "x-csg-ide-client", 16u, "vscode", 6u) == CSG_HOOK_OK);
	assert(csg_hook_dispatch(&bus, CSG_HOOK_WIRE_HEADERS, &ctx) == CSG_HOOK_PASS);
	const csg_hook_header_t *gkey = csg_hook_ctx_get_header(&ctx, "x-goog-api-key", 14u);
	assert(gkey != NULL);
	assert(strcmp(gkey->value, "AIzaUserSuppliedKey123456") == 0);
	assert(strcmp(model, "gemini-2.5-flash") == 0);

	/* 3. RPC_OUT hook writes redacted route status only. */
	assert(csg_hook_dispatch(&bus, CSG_HOOK_RPC_OUT, &ctx) == CSG_HOOK_PASS);
	assert(strcmp(status, "byok:vscode:gemini:vscode-gem-key") == 0);
	assert(strstr(status, "AIza") == NULL);

	/* 4. Unknown explicit profile fails closed with CSG_HOOK_BLOCK. */
	memset(hdrs, 0, sizeof(hdrs));
	ctx.header_count = 0u;
	ctx.flags = 0u;
	status[0] = '\0';
	ctx.status_len = 0u;
	assert(csg_hook_ctx_set_header(&ctx, "x-csg-byok-profile", 18u, "missing-profile", 15u) == CSG_HOOK_OK);
	assert(csg_hook_dispatch(&bus, CSG_HOOK_WIRE_HEADERS, &ctx) == CSG_HOOK_BLOCK);
	assert((ctx.flags & CSG_HOOK_MOD_BLOCKED) != 0u);
	assert(strcmp(status, "byok:blocked") == 0);

	assert(csg_byok_unregister_hooks(&binding, &bus) == CSG_HOOK_OK);
	csg_byok_hub_wipe(&hub);
}

int main(void)
{
	test_url_validation();
	test_profile_crud_and_redaction();
	test_routing_all_clients_and_wires();
	test_hook_bus_integration();
	printf("test_ide_byok_adapter: PASS\n");
	return 0;
}
