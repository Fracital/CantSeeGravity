#include "uikit/ports/chat-runtime/csg_chat_runtime_strings.h"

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
	size_t count = 0u;
	const csg_cr_i18n_entry_t *tbl = csg_cr_i18n_table(&count);
	CHECK(tbl != NULL && count == 48u);

	char buf[256];

	/* 1. Thinking / Thought for duration (main.js:17333-17336) */
	CHECK(csg_cr_fmt_thinking_live(0, buf, sizeof(buf)) > 0u);
	CHECK(strcmp(buf, "Thinking for 1s") == 0);
	CHECK(csg_cr_fmt_thinking_live(7, buf, sizeof(buf)) > 0u);
	CHECK(strcmp(buf, "Thinking for 7s") == 0);
	CHECK(csg_cr_fmt_thinking_live(-1, buf, sizeof(buf)) > 0u);
	CHECK(strcmp(buf, "Thinking") == 0);

	CHECK(csg_cr_fmt_thought_done(4, true, buf, sizeof(buf)) > 0u);
	CHECK(strcmp(buf, "Thought for 4s") == 0);
	CHECK(csg_cr_fmt_thought_done(0, false, buf, sizeof(buf)) > 0u);
	CHECK(strcmp(buf, "Thought Process") == 0);

	/* 2. Elapsed H/M/S formatter (main.js:17422 dtd) */
	CHECK(csg_cr_fmt_elapsed_hms(5000u, buf, sizeof(buf)) > 0u);
	CHECK(strcmp(buf, "5s") == 0);
	CHECK(csg_cr_fmt_elapsed_hms(125000u, buf, sizeof(buf)) > 0u);
	CHECK(strcmp(buf, "2m 5s") == 0);
	CHECK(csg_cr_fmt_elapsed_hms(3661000u, buf, sizeof(buf)) > 0u);
	CHECK(strcmp(buf, "1h 1m 1s") == 0);

	/* 3. Board read status line (singular, plural, custom source) */
	CHECK(csg_cr_fmt_read_board(3u, "board", buf, sizeof(buf)) > 0u);
	CHECK(strcmp(buf, "Read 3 messages from board") == 0);
	CHECK(csg_cr_fmt_read_board(1u, "board", buf, sizeof(buf)) > 0u);
	CHECK(strcmp(buf, "Read 1 message from board") == 0);
	CHECK(csg_cr_fmt_read_board(5u, "coordinator", buf, sizeof(buf)) > 0u);
	CHECK(strcmp(buf, "Read 5 messages from coordinator") == 0);

	/* 4. Tool summaries (main.js:17793-17802 hzd/jzd) */
	CHECK(csg_cr_fmt_tool_summary("runCommand", "Build C11", "make test", buf, sizeof(buf)) > 0u);
	CHECK(strcmp(buf, "Ran command: Build C11 (`make test`)") == 0);
	CHECK(csg_cr_fmt_tool_summary("viewFile", "chat_runtime.js", "1-50", buf, sizeof(buf)) > 0u);
	CHECK(strcmp(buf, "Viewed chat_runtime.js:1-50") == 0);
	CHECK(csg_cr_fmt_tool_summary("codeAction", "csg_vdom.c", NULL, buf, sizeof(buf)) > 0u);
	CHECK(strcmp(buf, "Edited csg_vdom.c") == 0);
	CHECK(csg_cr_fmt_tool_summary("invokeSubagent", "verifier", NULL, buf, sizeof(buf)) > 0u);
	CHECK(strcmp(buf, "Invoked subagent: verifier") == 0);
	CHECK(csg_cr_fmt_tool_summary("mcpTool", "holywisp", "ci_latest", buf, sizeof(buf)) > 0u);
	CHECK(strcmp(buf, "Used MCP tool: holywisp/ci_latest") == 0);
	CHECK(csg_cr_fmt_tool_summary("errorMessage", NULL, NULL, buf, sizeof(buf)) > 0u);
	CHECK(strcmp(buf, "Error: The agent has encountered an internal error.") == 0);

	/* 5. Direct i18n lookup + missing key fallback ("") */
	CHECK(strcmp(csg_cr_i18n_get("1733546387306644701", NULL, NULL, buf, sizeof(buf)),
	             "Ask anything, @ to mention, / for actions") == 0);
	CHECK(strcmp(csg_cr_i18n_get("5737950895296291755", NULL, NULL, buf, sizeof(buf)),
	             "Good response") == 0);
	CHECK(strcmp(csg_cr_i18n_get("8705735556621973123", NULL, NULL, buf, sizeof(buf)),
	             "Bad response") == 0);
	CHECK(strcmp(csg_cr_i18n_get("1646091546301905364", NULL, NULL, buf, sizeof(buf)),
	             "Interrupted") == 0);
	CHECK(strcmp(csg_cr_i18n_get("2997875595118291487", NULL, NULL, buf, sizeof(buf)),
	             "Canceled") == 0);
	CHECK(strcmp(csg_cr_i18n_get("1222031105569584800", NULL, NULL, buf, sizeof(buf)),
	             "Retry") == 0);
	CHECK(strcmp(csg_cr_i18n_get("9999999999999999999", NULL, NULL, buf, sizeof(buf)),
	             "") == 0);

	printf("PASS test_chat_runtime_strings keys=%zu board_3=\"Read 3 messages from board\" "
	       "thinking=\"Thinking for 7s\" thought=\"Thought for 4s\" fallback=\"\" allocs=0\n",
	       count);
	return 0;
}
