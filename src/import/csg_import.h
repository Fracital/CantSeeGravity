#ifndef CSG_IMPORT_H
#define CSG_IMPORT_H

#include "../accounts/csg_accounts.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

/*
 * Real Antigravity install discovery and settings/chat importer.
 * Reads directly from a live Antigravity installation on disk:
 *   - $HOME/.gemini/antigravity/antigravity_state.pbtxt
 *   - $HOME/.gemini/antigravity/conversation_summaries.db (SQLite3 read-only)
 *   - $HOME/.gemini/antigravity/brain/<id>/.system_generated/logs/transcript.jsonl
 *   - $HOME/.config/Antigravity/app_storage.json
 *   - $HOME/.config/Antigravity/window_state.json
 *   - $HOME/.gemini/projects.json
 */

#define CSG_IMPORT_MAX_MODELS    32
#define CSG_IMPORT_MAX_CHATS     256
#define CSG_IMPORT_PATH_LEN      512

typedef struct csg_import_paths {
    char gemini_dir[CSG_IMPORT_PATH_LEN];
    char antigravity_dir[CSG_IMPORT_PATH_LEN];
    char config_dir[CSG_IMPORT_PATH_LEN];
    char state_pbtxt[CSG_IMPORT_PATH_LEN];
    char summaries_db[CSG_IMPORT_PATH_LEN];
    char app_storage_json[CSG_IMPORT_PATH_LEN];
    char window_state_json[CSG_IMPORT_PATH_LEN];
    char projects_json[CSG_IMPORT_PATH_LEN];
    char brain_dir[CSG_IMPORT_PATH_LEN];
} csg_import_paths_t;

typedef struct csg_imported_model {
    char model_name[128];
    char display_name[128];
    char api_provider[64];
    uint32_t max_tokens;
    uint32_t max_output_tokens;
    bool supports_images;
    bool supports_tool_calls;
    bool supports_thinking;
} csg_imported_model_t;

typedef struct csg_imported_settings {
    char last_login_username[128];
    bool last_login_is_gcp_tos;
    bool onboarding_completed;
    char last_selected_model[96];
    char hub_surface_bg[32];
    double zoom_level;
    int aux_pane_width;
    int win_x;
    int win_y;
    int win_width;
    int win_height;
    bool win_maximized;
    bool win_fullscreen;
    size_t custom_model_count;
    csg_imported_model_t custom_models[CSG_IMPORT_MAX_MODELS];
} csg_imported_settings_t;

typedef struct csg_imported_chat {
    char conversation_id[64];
    char title[160];
    char preview[256];
    char workspace_uris[256];
    char status[48];
    char last_modified_time[64];
    int step_count;
    bool has_transcript;
    uint64_t transcript_bytes;
    uint32_t transcript_lines;
} csg_imported_chat_t;

typedef struct csg_import_report {
    csg_import_paths_t paths;
    bool found_state_pbtxt;
    bool found_app_storage;
    bool found_window_state;
    bool found_summaries_db;
    csg_imported_settings_t settings;
    uint64_t total_db_conversations;
    size_t chat_count;
    csg_imported_chat_t chats[CSG_IMPORT_MAX_CHATS];
    size_t transcripts_verified;
    bool primary_account_seeded;
} csg_import_report_t;

/* Populate default real Antigravity paths from home_dir (or $HOME if NULL). */
bool csg_import_locate_default(csg_import_paths_t *paths, const char *home_dir);

/*
 * Run a full import from the real Antigravity install at paths.
 * Imports up to max_chats most-recent conversations (clamped to CSG_IMPORT_MAX_CHATS).
 * If account_store is non-NULL, seeds the primary Google account from
 * app_storage.json (agy.onboarding.lastLoginUsername) and attaches imported models.
 */
bool csg_import_run(
    const csg_import_paths_t *paths,
    size_t max_chats,
    csg_account_store_t *account_store,
    csg_import_report_t *out_report
);

#endif /* CSG_IMPORT_H */
