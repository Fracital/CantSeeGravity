#ifndef CSG_UIKIT_VOICE_H
#define CSG_UIKIT_VOICE_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Static-memory C11 config/state contract for the Nemotron Voice Agent.
 * Zero heap allocation (no malloc/calloc/realloc/free).
 */

#define CSG_VOICE_MAX_PHRASE_LEN      64
#define CSG_VOICE_MAX_WAKE_PHRASES    8
#define CSG_VOICE_MAX_ALIASES         16
#define CSG_VOICE_MAX_ALIAS_VALUE_LEN 160
#define CSG_VOICE_MAX_VOICE_NAME_LEN  48
#define CSG_VOICE_MAX_URL_LEN         192
#define CSG_VOICE_MAX_DEVICE_ID_LEN   96
#define CSG_VOICE_MAX_NORM_LEN        512

#define CSG_VOICE_DEFAULT_WAKE_PHRASE    "hey agent"
#define CSG_VOICE_DEFAULT_STOP_PHRASE    "green apple"
#define CSG_VOICE_DEFAULT_TTS_VOICE      "af_heart"
#define CSG_VOICE_DEFAULT_COMPUTE_URL    "http://127.0.0.1:18765"
#define CSG_VOICE_DEFAULT_COMPANION_PORT 18764U
#define CSG_VOICE_DEFAULT_SENSITIVITY    0.6f
#define CSG_VOICE_DEFAULT_TTS_SPEED      1.0f
#define CSG_VOICE_DEFAULT_MIC_GAIN       100
#define CSG_VOICE_DEFAULT_CHIME_VOLUME   70

typedef enum csg_voice_state {
	CSG_VOICE_STATE_IDLE = 0,
	CSG_VOICE_STATE_LISTENING_WAKE = 1,
	CSG_VOICE_STATE_CAPTURING_COMMAND = 2,
	CSG_VOICE_STATE_PROCESSING = 3,
	CSG_VOICE_STATE_SPEAKING = 4,
	CSG_VOICE_STATE_ERROR = 5
} csg_voice_state_t;

typedef enum csg_voice_action {
	CSG_VOICE_ACTION_SEND = 0,
	CSG_VOICE_ACTION_DRAFT = 1
} csg_voice_action_t;

typedef enum csg_voice_asr_engine {
	CSG_VOICE_ASR_AUTO = 0,
	CSG_VOICE_ASR_NEMOTRON = 1,
	CSG_VOICE_ASR_BROWSER = 2
} csg_voice_asr_engine_t;

typedef enum csg_voice_alias_action {
	CSG_VOICE_ALIAS_PROMPT = 0,
	CSG_VOICE_ALIAS_SEND = 1,
	CSG_VOICE_ALIAS_DRAFT = 2,
	CSG_VOICE_ALIAS_STOP_AGENT = 3,
	CSG_VOICE_ALIAS_SUMMARIZE_CHAT = 4,
	CSG_VOICE_ALIAS_CANCEL = 5
} csg_voice_alias_action_t;

typedef enum csg_voice_event {
	CSG_VOICE_EVENT_NONE = 0,
	CSG_VOICE_EVENT_START_LISTENING = 1,
	CSG_VOICE_EVENT_STOP_LISTENING = 2,
	CSG_VOICE_EVENT_WAKE_DETECTED = 3,
	CSG_VOICE_EVENT_STOP_PHRASE = 4,
	CSG_VOICE_EVENT_SILENCE_TIMEOUT = 5,
	CSG_VOICE_EVENT_CANCEL = 6,
	CSG_VOICE_EVENT_COMMIT_DONE = 7,
	CSG_VOICE_EVENT_TTS_START = 8,
	CSG_VOICE_EVENT_TTS_END = 9,
	CSG_VOICE_EVENT_ERROR = 10
} csg_voice_event_t;

typedef struct csg_voice_alias {
	char phrase[CSG_VOICE_MAX_PHRASE_LEN];
	csg_voice_alias_action_t action;
	char value[CSG_VOICE_MAX_ALIAS_VALUE_LEN];
} csg_voice_alias_t;

typedef struct csg_voice_config {
	bool enabled;
	bool wake_enabled;
	csg_voice_action_t wake_action;
	char wake_phrase[CSG_VOICE_MAX_PHRASE_LEN];
	char wake_phrases[CSG_VOICE_MAX_WAKE_PHRASES][CSG_VOICE_MAX_PHRASE_LEN];
	size_t wake_phrase_count;
	char stop_phrase[CSG_VOICE_MAX_PHRASE_LEN];
	csg_voice_alias_t voice_aliases[CSG_VOICE_MAX_ALIASES];
	size_t voice_alias_count;
	float wake_sensitivity;
	bool emotion_enabled;
	bool tts_enabled;
	bool auto_speak;
	char tts_voice[CSG_VOICE_MAX_VOICE_NAME_LEN];
	float tts_speed;
	int32_t mic_gain;
	int32_t chime_volume;
	bool master_muted;
	csg_voice_asr_engine_t asr_engine;
	char compute_url[CSG_VOICE_MAX_URL_LEN];
	uint16_t companion_port;
	char input_device_id[CSG_VOICE_MAX_DEVICE_ID_LEN];
	char output_device_id[CSG_VOICE_MAX_DEVICE_ID_LEN];
} csg_voice_config_t;

void csg_voice_config_init_default(csg_voice_config_t *cfg);
void csg_voice_config_sanitize(csg_voice_config_t *cfg);

const char *csg_voice_state_name(csg_voice_state_t state);
const char *csg_voice_action_name(csg_voice_action_t action);
const char *csg_voice_asr_engine_name(csg_voice_asr_engine_t engine);
const char *csg_voice_alias_action_name(csg_voice_alias_action_t action);

csg_voice_state_t csg_voice_state_transition(csg_voice_state_t current, csg_voice_event_t event);

size_t csg_voice_normalize_phrase(const char *src, char *dst, size_t dst_cap);
size_t csg_voice_edit_distance(const char *a, const char *b);
float csg_voice_similarity(const char *a, const char *b);
float csg_voice_sensitivity_threshold(float sensitivity);

bool csg_voice_match_wake(
	const csg_voice_config_t *cfg,
	const char *text,
	size_t *out_remainder_offset,
	float *out_score
);

bool csg_voice_match_stop(
	const csg_voice_config_t *cfg,
	const char *text,
	size_t *out_trim_len,
	float *out_score
);

bool csg_voice_is_stop_agent_cmd(const char *text);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_VOICE_H */
