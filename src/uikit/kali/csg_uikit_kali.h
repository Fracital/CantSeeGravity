#ifndef CSG_UIKIT_KALI_H
#define CSG_UIKIT_KALI_H

#include "web/csg_uikit.h"
#include "net/csg_transport.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Static-const C11 descriptor, authorized target scope verification gate,
 * and CSG1 wire codec for the Kali / Security Tooling surface.
 *
 * Surface status: DESIGN (mods layer addition; not a stock Antigravity UI).
 * Checklist rows: kali-security-0001..kali-security-0004 (all DESIGN).
 *
 * Grounded in:
 *   - src/adapter/csg_tool_adapter.h & src/adapter/csg_tool_adapter.c
 *       (real canonical tools CSG_TOOL_* and provider native tool routing)
 *   - src/providers/csg_provider.h & src/providers/csg_provider_table.c
 *       (real 7 providers: antigravity, gemini-cli, ai-studio, claude-code,
 *        minimax-code, opencode, freebuff)
 *   - src/providers/csg_harness.h & src/providers/csg_harness.c
 *       (real csg_harness_env_t defaults: Linux/linux/x64/amd64, v22.14.0,
 *        2.1.333, 0.74.1, 2.42.0)
 *   - src/net/csg_transport.h (CSG1 reliable ordered transport framing)
 *   - src/ide/csg_ide.h (CSG_PANEL_TERMINAL, CSG_PANEL_REVIEW, idle budget)
 *   - parity/css/custom_properties.json (exact dark theme color & border tokens)
 *   - parity/assets/fonts.json ("Google Sans", "Google Sans Code")
 *
 * Zero heap allocations, zero idle timers, static const descriptor data only.
 */

#define CSG_KALI_SURFACE_W          1814.0f
#define CSG_KALI_SURFACE_H          1156.44f
#define CSG_KALI_HEADER_H             44.0f
#define CSG_KALI_GATE_BAR_H          140.27f
#define CSG_KALI_LEFT_COL_W          440.0f
#define CSG_KALI_RIGHT_COL_W        1326.0f

/* Node IDs (1..41) for the Kali / Security Tooling surface tree (all DESIGN) */
enum {
	CSG_KALI_NODE_ROOT               = 1,  /* #kali-security-surface */
	CSG_KALI_NODE_HEADER             = 2,  /* top bar with DESIGN badge */
	CSG_KALI_NODE_TITLE              = 3,  /* surface title */
	CSG_KALI_NODE_DESIGN_BADGE       = 4,  /* explicit [DESIGN] mod indicator */
	CSG_KALI_NODE_TRANSPORT_PILL     = 5,  /* CSG1 transport state pill */
	CSG_KALI_NODE_GATE_SECTION       = 6,  /* kali-security-0002: scope gate */
	CSG_KALI_NODE_GATE_TITLE         = 7,  /* scope gate heading */
	CSG_KALI_NODE_GATE_TARGET_INPUT  = 8,  /* target host/IP/CIDR input */
	CSG_KALI_NODE_GATE_SCOPE_INPUT   = 9,  /* authorized scope allowlist input */
	CSG_KALI_NODE_GATE_AUTH_REF      = 10, /* engagement authorization ref */
	CSG_KALI_NODE_GATE_STATE_BADGE   = 11, /* UNVERIFIED / VERIFIED / BLOCKED */
	CSG_KALI_NODE_GATE_VERIFY_BTN    = 12, /* verify scope action button */
	CSG_KALI_NODE_GATE_RESET_BTN     = 13, /* reset scope action button */
	CSG_KALI_NODE_GATE_DETAIL        = 14, /* fail-closed scope gate detail */
	CSG_KALI_NODE_WORKSPACE_GRID     = 15, /* two-column main body */
	CSG_KALI_NODE_LEFT_COL           = 16, /* routing + sandbox column */
	CSG_KALI_NODE_ROUTING_CARD       = 17, /* kali-security-0001: tool routing */
	CSG_KALI_NODE_ROUTING_TITLE      = 18, /* routing card heading */
	CSG_KALI_NODE_PROVIDER_SELECT    = 19, /* provider dropdown (7 real) */
	CSG_KALI_NODE_TOOL_SELECT        = 20, /* canonical tool selector */
	CSG_KALI_NODE_COMMAND_INPUT      = 21, /* audit command / params input */
	CSG_KALI_NODE_NATIVE_TOOL_PILL   = 22, /* translated native tool pill */
	CSG_KALI_NODE_NATIVE_PREVIEW     = 23, /* translated native call preview */
	CSG_KALI_NODE_RUN_AUDIT_BTN      = 24, /* gated run button (fail-closed) */
	CSG_KALI_NODE_SANDBOX_CARD       = 25, /* kali-security-0004: harness sandbox */
	CSG_KALI_NODE_SANDBOX_TITLE      = 26, /* sandbox card heading */
	CSG_KALI_NODE_HARNESS_META       = 27, /* real csg_harness_env_t summary */
	CSG_KALI_NODE_SANDBOX_POLICY     = 28, /* egress/RO/timeout toggles container */
	CSG_KALI_NODE_OPT_RO             = 29, /* read-only workspace checkbox */
	CSG_KALI_NODE_OPT_EGRESS         = 30, /* egress allowlist checkbox */
	CSG_KALI_NODE_OPT_UUID           = 31, /* deterministic session UUID checkbox */
	CSG_KALI_NODE_RIGHT_COL          = 32, /* output + diff viewer column */
	CSG_KALI_NODE_OUTPUT_CARD        = 33, /* kali-security-0003: tool output */
	CSG_KALI_NODE_OUTPUT_HEADER      = 34, /* output header bar */
	CSG_KALI_NODE_EXIT_BADGE         = 35, /* exit code pill */
	CSG_KALI_NODE_COPY_OUTPUT_BTN    = 36, /* copy output button */
	CSG_KALI_NODE_CLEAR_OUTPUT_BTN   = 37, /* clear output button */
	CSG_KALI_NODE_OUTPUT_PRE         = 38, /* monospace output viewport */
	CSG_KALI_NODE_DIFF_CARD          = 39, /* kali-security-0003: diff viewer */
	CSG_KALI_NODE_DIFF_FILE_PILL     = 40, /* diff target file pill */
	CSG_KALI_NODE_DIFF_BODY          = 41  /* unified diff lines */
};

/* Event handler IDs (7101..7112 reserved for kali surface) */
enum {
	CSG_KALI_EV_TARGET_INPUT       = 7101,
	CSG_KALI_EV_SCOPE_INPUT        = 7102,
	CSG_KALI_EV_AUTH_REF_INPUT     = 7103,
	CSG_KALI_EV_VERIFY_SCOPE       = 7104,
	CSG_KALI_EV_RESET_SCOPE        = 7105,
	CSG_KALI_EV_SELECT_PROVIDER    = 7106,
	CSG_KALI_EV_SELECT_TOOL        = 7107,
	CSG_KALI_EV_COMMAND_INPUT      = 7108,
	CSG_KALI_EV_RUN_AUDIT          = 7109,
	CSG_KALI_EV_TOGGLE_SANDBOX     = 7110,
	CSG_KALI_EV_COPY_OUTPUT        = 7111,
	CSG_KALI_EV_CLEAR_OUTPUT       = 7112
};

/* Event bitmasks matching 1 << csg_dom_event_type_t in src/web/csg_vdom.h */
#define CSG_KALI_EVMASK_CLICK   (1u << 1)
#define CSG_KALI_EVMASK_INPUT   (1u << 2)
#define CSG_KALI_EVMASK_SUBMIT  (1u << 3)
#define CSG_KALI_EVMASK_KEYDOWN (1u << 4)

/*
 * Authorized target scope verification state (kali-security-0002, DESIGN).
 * Fail-closed: only CSG_KALI_GATE_VERIFIED_IN_SCOPE permits scan execution.
 */
typedef enum {
	CSG_KALI_GATE_UNVERIFIED           = 0,
	CSG_KALI_GATE_VERIFIED_IN_SCOPE    = 1,
	CSG_KALI_GATE_BLOCKED_OUT_OF_SCOPE = 2,
	CSG_KALI_GATE_INVALID_INPUT        = 3
} csg_kali_gate_state_t;

/*
 * Canonical provider IDs matching csg_provider_id_t in src/providers/csg_provider.h
 * (avoiding dual-include of csg_provider.h with csg_proto.h's csg_header_t).
 */
enum {
	CSG_KALI_PROV_ANTIGRAVITY  = 0,
	CSG_KALI_PROV_GEMINI_CLI   = 1,
	CSG_KALI_PROV_AI_STUDIO    = 2,
	CSG_KALI_PROV_CLAUDE_CODE  = 3,
	CSG_KALI_PROV_MINIMAX_CODE = 4,
	CSG_KALI_PROV_OPENCODE     = 5,
	CSG_KALI_PROV_FREEBUFF     = 6,
	CSG_KALI_PROV_COUNT        = 7
};

/*
 * Canonical tool IDs matching csg_generic_tool_id_t in src/adapter/csg_tool_adapter.h.
 */
enum {
	CSG_KALI_TOOL_READ_FILE   = 0,
	CSG_KALI_TOOL_WRITE_FILE  = 1,
	CSG_KALI_TOOL_EDIT_FILE   = 2,
	CSG_KALI_TOOL_RUN_COMMAND = 3,
	CSG_KALI_TOOL_GREP_SEARCH = 4
};

/*
 * Static-const routing entry mirroring src/adapter/csg_tool_adapter.c and
 * src/providers/csg_provider_table.c for audit command dispatch.
 */
typedef struct csg_kali_tool_route {
	uint8_t     provider_id;
	const char *provider_slug;
	const char *provider_display;
	uint8_t     generic_tool;
	const char *generic_name;
	const char *native_name;
	const char *required_params;
	const char *artifact_source;
} csg_kali_tool_route_t;

/*
 * Static-const sandbox profile combining real src/providers/csg_harness.h
 * environment defaults with DESIGN isolation limits (kali-security-0004).
 */
typedef struct csg_kali_sandbox_profile {
	const char *os_stainless;
	const char *os_node;
	const char *arch_node;
	const char *arch_go;
	const char *node_version;
	const char *claude_version;
	const char *gemini_version;
	const char *agy_version;
	bool        readonly_workspace;
	bool        egress_allowlist_only;
	bool        deterministic_session_id;
	uint32_t    timeout_ms;
	uint32_t    memory_budget_mb;
} csg_kali_sandbox_profile_t;

/*
 * CSG1 wire payload framing for Kali scope verification and audit routing
 * over CSG_CHAN_RELIABLE_ORDERED (src/net/csg_transport.h).
 *
 * Binary layout (big-endian, 8-byte header + payload):
 *   [0..1] uint16_t magic   = 0x4B4C ("KL")
 *   [2]    uint8_t  op      = csg_kali_wire_op_t
 *   [3]    uint8_t  gate    = csg_kali_gate_state_t
 *   [4..5] uint16_t scan_id = logical audit scan session ID
 *   [6..7] uint16_t len     = payload byte length
 */
#define CSG_KALI_WIRE_MAGIC      0x4B4Cu
#define CSG_KALI_WIRE_HEADER_LEN 8u
#define CSG_KALI_WIRE_MAX_DATA   1024u

typedef enum {
	CSG_KALI_OP_SCOPE_CHECK_REQ  = 0x01,
	CSG_KALI_OP_SCOPE_CHECK_RESP = 0x02,
	CSG_KALI_OP_AUDIT_DISPATCH   = 0x03,
	CSG_KALI_OP_AUDIT_OUTPUT     = 0x04,
	CSG_KALI_OP_AUDIT_DIFF       = 0x05,
	CSG_KALI_OP_AUDIT_EXIT       = 0x06
} csg_kali_wire_op_t;

typedef struct {
	uint8_t  op;
	uint8_t  gate;
	uint16_t scan_id;
	uint16_t data_len;
	uint8_t  data[CSG_KALI_WIRE_MAX_DATA];
} csg_kali_wire_msg_t;

/* Descriptor accessors (zero heap allocation, static const) */
const csg_uikit_surface_t        *csg_uikit_kali_surface(void);
const csg_uikit_node_t           *csg_uikit_kali_find_node(uint16_t id);
const char                       *csg_uikit_kali_find_token(const char *css_var);
const csg_uikit_event_binding_t  *csg_uikit_kali_find_event(uint16_t event_id);
const csg_kali_tool_route_t      *csg_uikit_kali_routes(size_t *out_count);
const csg_kali_sandbox_profile_t *csg_uikit_kali_sandbox_defaults(void);

/*
 * Fail-closed authorized target scope verifier (kali-security-0002, DESIGN).
 * Supports comma/whitespace separated allowlist entries:
 *   - exact host or IPv4 (e.g. "10.10.0.5", "staging.example.test")
 *   - wildcard subdomain (e.g. "*.staging.example.test")
 *   - IPv4 CIDR block (e.g. "10.10.0.0/24", "192.168.56.0/24")
 * Returns CSG_KALI_GATE_VERIFIED_IN_SCOPE only when target matches an entry
 * and auth_ref is non-empty.
 */
csg_kali_gate_state_t csg_kali_verify_scope(
	const char *target,
	const char *authorized_scope,
	const char *auth_ref
);

const char *csg_kali_gate_state_name(csg_kali_gate_state_t state);

/* CSG1 wire codec + transport helpers (zero heap allocation) */
size_t    csg_kali_wire_encode(uint8_t *out, size_t cap, const csg_kali_wire_msg_t *msg);
bool      csg_kali_wire_decode(const uint8_t *in, size_t len, csg_kali_wire_msg_t *out);
csg_err_t csg_kali_transport_send(csg_transport_t *t, const csg_kali_wire_msg_t *msg);
bool      csg_kali_transport_recv(csg_transport_t *t, csg_kali_wire_msg_t *out);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_KALI_H */
