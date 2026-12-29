#ifndef CSG_VERBATIM_ICONS_H
#define CSG_VERBATIM_ICONS_H

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Canonical verbatim Antigravity Material Symbols weight-300 icon registry.
 * Extracted from parity/dom/live_rip HTML files, parity/assets/svg_icons.json,
 * and web/ui/menus/captures/10_execution_mode_menu.json.
 * Zero heap allocation, static const storage only.
 */

typedef enum csg_verbatim_icon_id {
  CSG_ICON_ADD,
  CSG_ICON_ARCHIVE,
  CSG_ICON_ARROW_DOWN,
  CSG_ICON_ARROW_UP,
  CSG_ICON_AUTOMATIONS,
  CSG_ICON_BAR_CHART,
  CSG_ICON_CALL_SPLIT,
  CSG_ICON_CHECK,
  CSG_ICON_CHEVRON_DOWN,
  CSG_ICON_CHEVRON_DOWN_16,
  CSG_ICON_CHEVRON_RIGHT,
  CSG_ICON_CHEVRON_RIGHT_14,
  CSG_ICON_CLOSE,
  CSG_ICON_CLOUD,
  CSG_ICON_COMPUTER,
  CSG_ICON_COPY,
  CSG_ICON_ERROR,
  CSG_ICON_FILES,
  CSG_ICON_FOLDER,
  CSG_ICON_FORK,
  CSG_ICON_GLOBE,
  CSG_ICON_HISTORY_RESTORE,
  CSG_ICON_INFO,
  CSG_ICON_MARK_UNREAD,
  CSG_ICON_MIC,
  CSG_ICON_MORE_HORIZ,
  CSG_ICON_MORE_VERT,
  CSG_ICON_OPEN_NEW_TAB,
  CSG_ICON_OVERVIEW,
  CSG_ICON_PAPERCLIP,
  CSG_ICON_PLUGINS,
  CSG_ICON_PLUGINS_PUZZLE,
  CSG_ICON_REFRESH,
  CSG_ICON_RENAME,
  CSG_ICON_REPLY,
  CSG_ICON_REVIEW,
  CSG_ICON_SEARCH,
  CSG_ICON_SEND,
  CSG_ICON_SETTINGS,
  CSG_ICON_SHIELD_AUTO,
  CSG_ICON_SHIELD_LOCK,
  CSG_ICON_SHIELD_TURBO,
  CSG_ICON_SIDE_PANEL_RIGHT,
  CSG_ICON_SIDEBAR_TOGGLE,
  CSG_ICON_SLIDERS,
  CSG_ICON_SPARKLE,
  CSG_ICON_SPINNER,
  CSG_ICON_SPLIT,
  CSG_ICON_STOP_CIRCLE,
  CSG_ICON_THUMBS_DOWN,
  CSG_ICON_THUMBS_UP,
  CSG_ICON_TRASH,
  CSG_ICON_UNPIN,
  CSG_ICON_VOICE_LIVE,
  CSG_ICON_WARNING,
  CSG_ICON_COUNT
} csg_verbatim_icon_id_t;

typedef struct csg_verbatim_icon_entry {
  csg_verbatim_icon_id_t id;
  const char *name;
  const char *view_box;
  const char *path_d;
  uint16_t width;
  uint16_t height;
} csg_verbatim_icon_entry_t;

const csg_verbatim_icon_entry_t *csg_verbatim_icon_get(csg_verbatim_icon_id_t id);
const csg_verbatim_icon_entry_t *csg_verbatim_icon_find(const char *name);
size_t csg_verbatim_icon_count(void);
const char *csg_verbatim_gemini_logo_svg(void);
const char *csg_verbatim_aistudio_logo_svg(void);
const char *csg_verbatim_profile_chevron_svg(void);

#ifdef __cplusplus
}
#endif

#endif /* CSG_VERBATIM_ICONS_H */
