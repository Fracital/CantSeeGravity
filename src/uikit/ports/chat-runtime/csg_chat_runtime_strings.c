#include "uikit/ports/chat-runtime/csg_chat_runtime_strings.h"

#include <stdio.h>
#include <string.h>

/*
 * Exact Chrome i18n message entries from parity/assets/fetched/i18n/en.json
 * and parity/reverse/bundles/main.js. Pure ASCII, zero heap allocations.
 */
static const csg_cr_i18n_entry_t k_cr_i18n_table[] = {
	{ "5961430860466365337", "Thinking for $SECONDS$s", "$SECONDS$", NULL,
	  "parity/assets/fetched/i18n/en.json + main.js:17333 @8759124" },
	{ "184321626656491481",  "Thought for $SECONDS$s", "$SECONDS$", NULL,
	  "parity/assets/fetched/i18n/en.json + main.js:17335 @8759992" },
	{ "5986706563355331562", "Thought for $SECONDS$s", "$SECONDS$", NULL,
	  "parity/assets/fetched/i18n/en.json + main.js:20418 @10398001" },
	{ "5616474916237565935", "Thought Process", NULL, NULL,
	  "parity/assets/fetched/i18n/en.json + main.js:17335 @8760077" },
	{ "1715365591390494222", "Thinking", NULL, NULL,
	  "parity/assets/fetched/i18n/en.json + main.js:17333 @8759124" },
	{ "5084183440964019973", "Thinking", NULL, NULL,
	  "parity/assets/fetched/i18n/en.json + main.js:17420" },
	{ "4398576299636677171", "Thinking...", NULL, NULL,
	  "parity/assets/fetched/i18n/en.json" },
	{ "1510378428836716751", "Working", NULL, NULL,
	  "parity/assets/fetched/i18n/en.json + main.js:21863 @11185725" },
	{ "3060848682493156719", "Working", NULL, NULL,
	  "parity/assets/fetched/i18n/en.json + main.js:17415" },
	{ "351855083873881237",  "Working", NULL, NULL,
	  "parity/assets/fetched/i18n/en.json + main.js:17420" },
	{ "6285340128130746550", "Working", NULL, NULL,
	  "parity/assets/fetched/i18n/en.json + main.js:17425" },
	{ "3982753367758033611", "Compacting", NULL, NULL,
	  "parity/assets/fetched/i18n/en.json + main.js:17415" },
	{ "1804094464324927487", "Loading", NULL, NULL,
	  "parity/assets/fetched/i18n/en.json" },
	{ "1499488466043996713", "Exploring", NULL, NULL,
	  "parity/assets/fetched/i18n/en.json + main.js:17419" },
	{ "444463050104176356",  "Reading $FILE_NAME$", "$FILE_NAME$", NULL,
	  "parity/assets/fetched/i18n/en.json + main.js:17416" },
	{ "1362565822313768080", "Editing $FILE_NAME$", "$FILE_NAME$", NULL,
	  "parity/assets/fetched/i18n/en.json + main.js:17416" },
	{ "5344460547969375035", "Listing $DIR_NAME$", "$DIR_NAME$", NULL,
	  "parity/assets/fetched/i18n/en.json + main.js:17416" },
	{ "1630700442276731330", "Searching $QUERY$", "$QUERY$", NULL,
	  "parity/assets/fetched/i18n/en.json + main.js:17417" },
	{ "7653976957517352631", "Running command", NULL, NULL,
	  "parity/assets/fetched/i18n/en.json + main.js:17418" },
	{ "6642664479827920620", "Waiting for your approval", NULL, NULL,
	  "parity/assets/fetched/i18n/en.json + main.js:17425" },
	{ "1073504676314081741", "The agent is waiting for your input.", NULL, NULL,
	  "parity/assets/fetched/i18n/en.json" },
	{ "1669312866762993269", "Open the Swarm UI", NULL, NULL,
	  "parity/assets/fetched/i18n/en.json + main.js:17429" },
	{ "1706926987114829126", "Done", NULL, NULL,
	  "parity/assets/fetched/i18n/en.json + main.js:17420" },
	{ "876395495410708664",  "Done", NULL, NULL,
	  "parity/assets/fetched/i18n/en.json + main.js:17421" },
	{ "1286420360117702189", "Needs attention", NULL, NULL,
	  "parity/assets/fetched/i18n/en.json" },
	{ "2523340164201153457", "Stopped", NULL, NULL,
	  "parity/assets/fetched/i18n/en.json" },
	{ "1646091546301905364", "Interrupted", NULL, NULL,
	  "parity/assets/fetched/i18n/en.json + main.js:13576 @6788974" },
	{ "2997875595118291487", "Canceled", NULL, NULL,
	  "parity/assets/fetched/i18n/en.json + main.js:1636 @2047265" },
	{ "214778133676160632",  "Canceling", NULL, NULL,
	  "parity/assets/fetched/i18n/en.json" },
	{ "8311123240950789795", "Interrupted $TARGET$", "$TARGET$", NULL,
	  "parity/assets/fetched/i18n/en.json" },
	{ "8609837883471196822", "Canceled $TARGET$", "$TARGET$", NULL,
	  "parity/assets/fetched/i18n/en.json" },
	{ "2770633610190571954", "Rejected $TARGET$", "$TARGET$", NULL,
	  "parity/assets/fetched/i18n/en.json" },
	{ "1222031105569584800", "Retry", NULL, NULL,
	  "parity/assets/fetched/i18n/en.json" },
	{ "2996161147178450203", "Model unavailable, retrying", NULL, NULL,
	  "parity/assets/fetched/i18n/en.json" },
	{ "8550879414525448054", "Model unavailable, retrying in $SECONDS$s", "$SECONDS$", NULL,
	  "parity/assets/fetched/i18n/en.json" },
	{ "1019150642576292866", "Queue message", NULL, NULL,
	  "parity/assets/fetched/i18n/en.json" },
	{ "10128459085776862",   "Collapse queued messages", NULL, NULL,
	  "parity/assets/fetched/i18n/en.json" },
	{ "1570193596923998520", "Expand queued messages", NULL, NULL,
	  "parity/assets/fetched/i18n/en.json" },
	{ "176378254663262361",  "Copy", NULL, NULL,
	  "parity/assets/fetched/i18n/en.json + main.js:18821 @9541124" },
	{ "105735402892621864",  "Copied", NULL, NULL,
	  "parity/assets/fetched/i18n/en.json" },
	{ "1226809985144743836", "Copied to clipboard", NULL, NULL,
	  "parity/assets/fetched/i18n/en.json" },
	{ "1303304711883279162", "Copy as Markdown", NULL, NULL,
	  "parity/assets/fetched/i18n/en.json" },
	{ "5737950895296291755", "Good response", NULL, NULL,
	  "parity/assets/fetched/i18n/en.json + main.js:17824 @9014413" },
	{ "8705735556621973123", "Bad response", NULL, NULL,
	  "parity/assets/fetched/i18n/en.json + main.js:17825 @9014462" },
	{ "1733546387306644701", "Ask anything, @ to mention, / for actions", NULL, NULL,
	  "parity/assets/fetched/i18n/en.json + main.js:21053 @10753888" },
	{ "8880159908762581219", "Ask anything, @ to mention", NULL, NULL,
	  "parity/assets/fetched/i18n/en.json + main.js:21053" },
	{ "1063859537915599685", "Add a message...", NULL, NULL,
	  "parity/assets/fetched/i18n/en.json" },
	{ "7750169325626533962", "Failed", NULL, NULL,
	  "parity/assets/fetched/i18n/en.json" }
};

static size_t cr_str_replace(const char *tmpl, const char *ph, const char *val,
                             char *out, size_t out_cap) {
	if (!out || out_cap == 0u) return 0u;
	if (!tmpl) {
		out[0] = '\0';
		return 0u;
	}
	if (!ph || !val) {
		size_t n = strlen(tmpl);
		if (n >= out_cap) n = out_cap - 1u;
		memcpy(out, tmpl, n);
		out[n] = '\0';
		return n;
	}
	const char *pos = strstr(tmpl, ph);
	if (!pos) {
		size_t n = strlen(tmpl);
		if (n >= out_cap) n = out_cap - 1u;
		memcpy(out, tmpl, n);
		out[n] = '\0';
		return n;
	}
	size_t pre = (size_t)(pos - tmpl);
	size_t vlen = strlen(val);
	const char *tail = pos + strlen(ph);
	size_t tlen = strlen(tail);
	size_t w = 0u;
	if (pre > 0u) {
		size_t c = pre < out_cap - 1u ? pre : out_cap - 1u;
		memcpy(out + w, tmpl, c);
		w += c;
	}
	if (vlen > 0u && w + 1u < out_cap) {
		size_t c = vlen < (out_cap - 1u - w) ? vlen : (out_cap - 1u - w);
		memcpy(out + w, val, c);
		w += c;
	}
	if (tlen > 0u && w + 1u < out_cap) {
		size_t c = tlen < (out_cap - 1u - w) ? tlen : (out_cap - 1u - w);
		memcpy(out + w, tail, c);
		w += c;
	}
	out[w] = '\0';
	return w;
}

const csg_cr_i18n_entry_t *csg_cr_i18n_table(size_t *out_count) {
	if (out_count) *out_count = sizeof(k_cr_i18n_table) / sizeof(k_cr_i18n_table[0]);
	return k_cr_i18n_table;
}

/* Chrome i18n.getMessage semantics: returns "" when key is missing */
const char *csg_cr_i18n_get(const char *key, const char *sub1, const char *sub2,
                            char *out, size_t out_cap) {
	if (!out || out_cap == 0u) return "";
	out[0] = '\0';
	if (!key) return out;
	size_t n = sizeof(k_cr_i18n_table) / sizeof(k_cr_i18n_table[0]);
	for (size_t i = 0u; i < n; i++) {
		if (strcmp(k_cr_i18n_table[i].key, key) == 0) {
			char tmp[256];
			cr_str_replace(k_cr_i18n_table[i].message, k_cr_i18n_table[i].placeholder_1,
			               sub1, tmp, sizeof(tmp));
			cr_str_replace(tmp, k_cr_i18n_table[i].placeholder_2, sub2, out, out_cap);
			return out;
		}
	}
	return out;
}

/* Exact fqd logic from parity/reverse/bundles/main.js:17333 @8759124 */
size_t csg_cr_fmt_thinking_live(int32_t elapsed_sec, char *out, size_t out_cap) {
	if (!out || out_cap == 0u) return 0u;
	if (elapsed_sec >= 0) {
		char num[24];
		int32_t clamped = elapsed_sec < 1 ? 1 : elapsed_sec;
		snprintf(num, sizeof(num), "%d", (int)clamped);
		csg_cr_i18n_get("5961430860466365337", num, NULL, out, out_cap);
		return strlen(out);
	}
	csg_cr_i18n_get("1715365591390494222", NULL, NULL, out, out_cap);
	return strlen(out);
}

/* Exact gqd logic from parity/reverse/bundles/main.js:17335 @8759992 */
size_t csg_cr_fmt_thought_done(int32_t duration_sec, bool has_duration, char *out, size_t out_cap) {
	if (!out || out_cap == 0u) return 0u;
	if (has_duration) {
		char num[24];
		int32_t clamped = duration_sec < 1 ? 1 : duration_sec;
		snprintf(num, sizeof(num), "%d", (int)clamped);
		csg_cr_i18n_get("184321626656491481", num, NULL, out, out_cap);
		return strlen(out);
	}
	csg_cr_i18n_get("5616474916237565935", NULL, NULL, out, out_cap);
	return strlen(out);
}

/* Exact dtd logic from parity/reverse/bundles/main.js:17422 */
size_t csg_cr_fmt_elapsed_hms(uint64_t elapsed_ms, char *out, size_t out_cap) {
	if (!out || out_cap == 0u) return 0u;
	uint64_t total = elapsed_ms / 1000u;
	uint64_t h = total / 3600u;
	uint64_t m = (total % 3600u) / 60u;
	uint64_t s = total % 60u;
	int n = 0;
	if (h > 0u) {
		n = snprintf(out, out_cap, "%lluh %llum %llus",
		             (unsigned long long)h, (unsigned long long)m, (unsigned long long)s);
	} else if (m > 0u) {
		n = snprintf(out, out_cap, "%llum %llus",
		             (unsigned long long)m, (unsigned long long)s);
	} else {
		n = snprintf(out, out_cap, "%llus", (unsigned long long)s);
	}
	return n > 0 ? (size_t)n : 0u;
}

/*
 * Board read tool summary line (native_swarm NewReadBoardTool + main.js:17428).
 * Singular: "Read 1 message from <source>"
 * Plural:   "Read <N> messages from <source>" (default source="board")
 */
size_t csg_cr_fmt_read_board(uint32_t count, const char *source, char *out, size_t out_cap) {
	if (!out || out_cap == 0u) return 0u;
	const char *src = (source && source[0] != '\0') ? source : "board";
	int n = snprintf(out, out_cap, "Read %u %s from %s",
	                 (unsigned)count, count == 1u ? "message" : "messages", src);
	return n > 0 ? (size_t)n : 0u;
}

/* Exact hzd/jzd tool summary templates from parity/reverse/bundles/main.js:17793-17802 */
size_t csg_cr_fmt_tool_summary(const char *kind, const char *arg1, const char *arg2,
                               char *out, size_t out_cap) {
	if (!out || out_cap == 0u) return 0u;
	out[0] = '\0';
	if (!kind) return 0u;
	int n = 0;
	if (strcmp(kind, "grepSearch") == 0) {
		n = (arg1 && arg1[0]) ? snprintf(out, out_cap, "Searched for \"%s\"", arg1)
		                      : snprintf(out, out_cap, "Searched files");
	} else if (strcmp(kind, "find") == 0) {
		n = (arg1 && arg1[0]) ? snprintf(out, out_cap, "Searched for files: %s", arg1)
		                      : snprintf(out, out_cap, "Searched for files");
	} else if (strcmp(kind, "listDirectory") == 0) {
		n = snprintf(out, out_cap, "Listed directory %s", (arg1 && arg1[0]) ? arg1 : "<unknown>");
	} else if (strcmp(kind, "viewFile") == 0) {
		n = (arg2 && arg2[0]) ? snprintf(out, out_cap, "Viewed %s:%s", arg1 ? arg1 : "", arg2)
		                      : snprintf(out, out_cap, "Viewed %s", arg1 ? arg1 : "");
	} else if (strcmp(kind, "runCommand") == 0) {
		if (arg1 && arg1[0] && arg2 && arg2[0]) {
			n = snprintf(out, out_cap, "Ran command: %s (`%s`)", arg1, arg2);
		} else if (arg2 && arg2[0]) {
			n = snprintf(out, out_cap, "Ran command: `%s`", arg2);
		} else {
			n = snprintf(out, out_cap, "Ran command");
		}
	} else if (strcmp(kind, "createFile") == 0) {
		n = snprintf(out, out_cap, "Created %s", arg1 ? arg1 : "");
	} else if (strcmp(kind, "deleteFile") == 0) {
		n = snprintf(out, out_cap, "Deleted %s", arg1 ? arg1 : "");
	} else if (strcmp(kind, "codeAction") == 0) {
		n = snprintf(out, out_cap, "Edited %s", arg1 ? arg1 : "");
	} else if (strcmp(kind, "invokeSubagent") == 0) {
		n = (arg1 && arg1[0]) ? snprintf(out, out_cap, "Invoked subagent: %s", arg1)
		                      : snprintf(out, out_cap, "Invoked subagent");
	} else if (strcmp(kind, "searchWeb") == 0) {
		n = (arg1 && arg1[0]) ? snprintf(out, out_cap, "Searched web: \"%s\"", arg1)
		                      : snprintf(out, out_cap, "Searched web");
	} else if (strcmp(kind, "mcpTool") == 0) {
		if (arg1 && arg1[0] && arg2 && arg2[0]) {
			n = snprintf(out, out_cap, "Used MCP tool: %s/%s", arg1, arg2);
		} else if (arg1 && arg1[0]) {
			n = snprintf(out, out_cap, "Used MCP tool: %s", arg1);
		} else {
			n = snprintf(out, out_cap, "Used MCP tool");
		}
	} else if (strcmp(kind, "errorMessage") == 0) {
		const char *msg = (arg1 && arg1[0]) ? arg1 : "The agent has encountered an internal error.";
		n = snprintf(out, out_cap, "Error: %s", msg);
	} else {
		n = snprintf(out, out_cap, "%s", kind);
	}
	return n > 0 ? (size_t)n : 0u;
}
