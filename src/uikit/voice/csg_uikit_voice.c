#include "csg_uikit_voice.h"

#include <string.h>

static void csg_voice_copy_str(char *dst, size_t dst_cap, const char *src) {
	size_t n = 0;
	if (!dst || dst_cap == 0) {
		return;
	}
	if (!src) {
		dst[0] = '\0';
		return;
	}
	while (n + 1 < dst_cap && src[n] != '\0') {
		dst[n] = src[n];
		n++;
	}
	dst[n] = '\0';
}

static bool csg_voice_is_space(unsigned char c) {
	return c == ' ' || c == '\t' || c == '\r' || c == '\n' || c == '\v' || c == '\f';
}

static bool csg_voice_is_punct(unsigned char c) {
	return c == '.' || c == ',' || c == '!' || c == '?' || c == ';' ||
	       c == ':' || c == '"' || c == '\'' || c == '(' || c == ')' ||
	       c == '[' || c == ']' || c == '{' || c == '}' || c == '-';
}

static char csg_voice_to_lower(unsigned char c) {
	if (c >= 'A' && c <= 'Z') {
		return (char)(c + ('a' - 'A'));
	}
	return (char)c;
}

static float csg_voice_clamp_f(float v, float lo, float hi, float fallback) {
	if (v != v) {
		return fallback;
	}
	if (v < lo) {
		return lo;
	}
	if (v > hi) {
		return hi;
	}
	return v;
}

static int32_t csg_voice_clamp_i(int32_t v, int32_t lo, int32_t hi) {
	if (v < lo) {
		return lo;
	}
	if (v > hi) {
		return hi;
	}
	return v;
}

static size_t csg_voice_count_words(const char *s) {
	size_t words = 0;
	bool in_word = false;
	if (!s) {
		return 0;
	}
	for (size_t i = 0; s[i] != '\0'; i++) {
		if (s[i] == ' ') {
			in_word = false;
		} else if (!in_word) {
			in_word = true;
			words++;
		}
	}
	return words;
}

/* Extract the first k space-separated words into dst (normalized). */
static size_t csg_voice_prefix_words(const char *norm, size_t k, char *dst, size_t dst_cap) {
	size_t words = 0;
	size_t i = 0;
	if (!norm || !dst || dst_cap == 0 || k == 0) {
		if (dst && dst_cap > 0) {
			dst[0] = '\0';
		}
		return 0;
	}
	while (norm[i] != '\0' && i + 1 < dst_cap) {
		if (norm[i] == ' ') {
			words++;
			if (words >= k) {
				break;
			}
		}
		dst[i] = norm[i];
		i++;
	}
	dst[i] = '\0';
	return i;
}

/* Extract the last k space-separated words into dst (normalized). */
static size_t csg_voice_suffix_words(const char *norm, size_t k, char *dst, size_t dst_cap) {
	size_t len = 0;
	size_t words = 0;
	size_t start = 0;
	size_t i = 0;
	if (!norm || !dst || dst_cap == 0 || k == 0) {
		if (dst && dst_cap > 0) {
			dst[0] = '\0';
		}
		return 0;
	}
	len = strlen(norm);
	if (len == 0) {
		dst[0] = '\0';
		return 0;
	}
	i = len;
	while (i > 0) {
		i--;
		if (norm[i] == ' ') {
			words++;
			if (words >= k) {
				start = i + 1;
				break;
			}
		}
	}
	csg_voice_copy_str(dst, dst_cap, norm + start);
	return start;
}

/* Map the first k raw words (matching normalized word count) to byte offset after them. */
static size_t csg_voice_raw_prefix_end(const char *raw, size_t word_count) {
	size_t i = 0;
	size_t seen = 0;
	bool in_word = false;
	if (!raw || word_count == 0) {
		return 0;
	}
	while (raw[i] != '\0') {
		unsigned char c = (unsigned char)raw[i];
		if (csg_voice_is_space(c) || csg_voice_is_punct(c)) {
			if (in_word) {
				in_word = false;
				if (seen >= word_count) {
					break;
				}
			}
		} else if (!in_word) {
			in_word = true;
			seen++;
		}
		i++;
	}
	while (raw[i] != '\0') {
		unsigned char c = (unsigned char)raw[i];
		if (csg_voice_is_space(c) || csg_voice_is_punct(c)) {
			i++;
		} else {
			break;
		}
	}
	return i;
}

/* Map the last k raw words to the trimmed byte length before them. */
static size_t csg_voice_raw_suffix_start(const char *raw, size_t word_count) {
	size_t len = 0;
	size_t i = 0;
	size_t seen = 0;
	bool in_word = false;
	if (!raw || word_count == 0) {
		return 0;
	}
	len = strlen(raw);
	i = len;
	while (i > 0) {
		unsigned char c = (unsigned char)raw[i - 1];
		if (csg_voice_is_space(c) || csg_voice_is_punct(c)) {
			in_word = false;
		} else if (!in_word) {
			in_word = true;
			seen++;
			if (seen >= word_count) {
				while (i > 0) {
					unsigned char p = (unsigned char)raw[i - 1];
					if (csg_voice_is_space(p) || csg_voice_is_punct(p)) {
						break;
					}
					i--;
				}
				while (i > 0) {
					unsigned char p = (unsigned char)raw[i - 1];
					if (csg_voice_is_space(p) || csg_voice_is_punct(p)) {
						i--;
					} else {
						break;
					}
				}
				return i;
			}
		}
		i--;
	}
	return 0;
}

void csg_voice_config_init_default(csg_voice_config_t *cfg) {
	if (!cfg) {
		return;
	}
	memset(cfg, 0, sizeof(*cfg));
	cfg->enabled = true;
	cfg->wake_enabled = true;
	cfg->wake_action = CSG_VOICE_ACTION_SEND;
	csg_voice_copy_str(cfg->wake_phrase, sizeof(cfg->wake_phrase), CSG_VOICE_DEFAULT_WAKE_PHRASE);
	csg_voice_copy_str(cfg->wake_phrases[0], sizeof(cfg->wake_phrases[0]), CSG_VOICE_DEFAULT_WAKE_PHRASE);
	cfg->wake_phrase_count = 1;
	csg_voice_copy_str(cfg->stop_phrase, sizeof(cfg->stop_phrase), CSG_VOICE_DEFAULT_STOP_PHRASE);
	cfg->voice_alias_count = 0;
	cfg->wake_sensitivity = CSG_VOICE_DEFAULT_SENSITIVITY;
	cfg->emotion_enabled = true;
	cfg->tts_enabled = true;
	cfg->auto_speak = false;
	csg_voice_copy_str(cfg->tts_voice, sizeof(cfg->tts_voice), CSG_VOICE_DEFAULT_TTS_VOICE);
	cfg->tts_speed = CSG_VOICE_DEFAULT_TTS_SPEED;
	cfg->mic_gain = CSG_VOICE_DEFAULT_MIC_GAIN;
	cfg->chime_volume = CSG_VOICE_DEFAULT_CHIME_VOLUME;
	cfg->master_muted = false;
	cfg->asr_engine = CSG_VOICE_ASR_AUTO;
	csg_voice_copy_str(cfg->compute_url, sizeof(cfg->compute_url), CSG_VOICE_DEFAULT_COMPUTE_URL);
	cfg->companion_port = CSG_VOICE_DEFAULT_COMPANION_PORT;
	cfg->input_device_id[0] = '\0';
	cfg->output_device_id[0] = '\0';
}

void csg_voice_config_sanitize(csg_voice_config_t *cfg) {
	if (!cfg) {
		return;
	}
	if (cfg->wake_action != CSG_VOICE_ACTION_DRAFT) {
		cfg->wake_action = CSG_VOICE_ACTION_SEND;
	}
	if (cfg->asr_engine != CSG_VOICE_ASR_NEMOTRON && cfg->asr_engine != CSG_VOICE_ASR_BROWSER) {
		cfg->asr_engine = CSG_VOICE_ASR_AUTO;
	}
	cfg->wake_phrase[sizeof(cfg->wake_phrase) - 1] = '\0';
	if (cfg->wake_phrase[0] == '\0') {
		csg_voice_copy_str(cfg->wake_phrase, sizeof(cfg->wake_phrase), CSG_VOICE_DEFAULT_WAKE_PHRASE);
	}
	if (cfg->wake_phrase_count > CSG_VOICE_MAX_WAKE_PHRASES) {
		cfg->wake_phrase_count = CSG_VOICE_MAX_WAKE_PHRASES;
	}
	if (cfg->wake_phrase_count == 0) {
		csg_voice_copy_str(cfg->wake_phrases[0], sizeof(cfg->wake_phrases[0]), cfg->wake_phrase);
		cfg->wake_phrase_count = 1;
	}
	cfg->stop_phrase[sizeof(cfg->stop_phrase) - 1] = '\0';
	if (cfg->stop_phrase[0] == '\0') {
		csg_voice_copy_str(cfg->stop_phrase, sizeof(cfg->stop_phrase), CSG_VOICE_DEFAULT_STOP_PHRASE);
	}
	if (cfg->voice_alias_count > CSG_VOICE_MAX_ALIASES) {
		cfg->voice_alias_count = CSG_VOICE_MAX_ALIASES;
	}
	cfg->wake_sensitivity = csg_voice_clamp_f(cfg->wake_sensitivity, 0.1f, 1.0f, CSG_VOICE_DEFAULT_SENSITIVITY);
	cfg->tts_voice[sizeof(cfg->tts_voice) - 1] = '\0';
	if (cfg->tts_voice[0] == '\0') {
		csg_voice_copy_str(cfg->tts_voice, sizeof(cfg->tts_voice), CSG_VOICE_DEFAULT_TTS_VOICE);
	}
	cfg->tts_speed = csg_voice_clamp_f(cfg->tts_speed, 0.5f, 2.0f, CSG_VOICE_DEFAULT_TTS_SPEED);
	cfg->mic_gain = csg_voice_clamp_i(cfg->mic_gain, 0, 200);
	cfg->chime_volume = csg_voice_clamp_i(cfg->chime_volume, 0, 100);
	cfg->compute_url[sizeof(cfg->compute_url) - 1] = '\0';
	if (cfg->compute_url[0] == '\0') {
		csg_voice_copy_str(cfg->compute_url, sizeof(cfg->compute_url), CSG_VOICE_DEFAULT_COMPUTE_URL);
	}
	if (cfg->companion_port == 0) {
		cfg->companion_port = CSG_VOICE_DEFAULT_COMPANION_PORT;
	}
	cfg->input_device_id[sizeof(cfg->input_device_id) - 1] = '\0';
	cfg->output_device_id[sizeof(cfg->output_device_id) - 1] = '\0';
}

const char *csg_voice_state_name(csg_voice_state_t state) {
	switch (state) {
	case CSG_VOICE_STATE_IDLE:
		return "idle";
	case CSG_VOICE_STATE_LISTENING_WAKE:
		return "listening_wake";
	case CSG_VOICE_STATE_CAPTURING_COMMAND:
		return "capturing_command";
	case CSG_VOICE_STATE_PROCESSING:
		return "processing";
	case CSG_VOICE_STATE_SPEAKING:
		return "speaking";
	case CSG_VOICE_STATE_ERROR:
		return "error";
	default:
		return "idle";
	}
}

const char *csg_voice_action_name(csg_voice_action_t action) {
	return action == CSG_VOICE_ACTION_DRAFT ? "draft" : "send";
}

const char *csg_voice_asr_engine_name(csg_voice_asr_engine_t engine) {
	switch (engine) {
	case CSG_VOICE_ASR_NEMOTRON:
		return "nemotron";
	case CSG_VOICE_ASR_BROWSER:
		return "browser";
	case CSG_VOICE_ASR_AUTO:
	default:
		return "auto";
	}
}

const char *csg_voice_alias_action_name(csg_voice_alias_action_t action) {
	switch (action) {
	case CSG_VOICE_ALIAS_SEND:
		return "send";
	case CSG_VOICE_ALIAS_DRAFT:
		return "draft";
	case CSG_VOICE_ALIAS_STOP_AGENT:
		return "stop_agent";
	case CSG_VOICE_ALIAS_SUMMARIZE_CHAT:
		return "summarize_chat";
	case CSG_VOICE_ALIAS_CANCEL:
		return "cancel";
	case CSG_VOICE_ALIAS_PROMPT:
	default:
		return "prompt";
	}
}

csg_voice_state_t csg_voice_state_transition(csg_voice_state_t current, csg_voice_event_t event) {
	switch (event) {
	case CSG_VOICE_EVENT_ERROR:
		return CSG_VOICE_STATE_ERROR;
	case CSG_VOICE_EVENT_STOP_LISTENING:
		return CSG_VOICE_STATE_IDLE;
	case CSG_VOICE_EVENT_START_LISTENING:
		return CSG_VOICE_STATE_LISTENING_WAKE;
	case CSG_VOICE_EVENT_WAKE_DETECTED:
		if (current == CSG_VOICE_STATE_IDLE ||
		    current == CSG_VOICE_STATE_LISTENING_WAKE ||
		    current == CSG_VOICE_STATE_SPEAKING) {
			return CSG_VOICE_STATE_CAPTURING_COMMAND;
		}
		return current;
	case CSG_VOICE_EVENT_STOP_PHRASE:
	case CSG_VOICE_EVENT_SILENCE_TIMEOUT:
		if (current == CSG_VOICE_STATE_CAPTURING_COMMAND) {
			return CSG_VOICE_STATE_PROCESSING;
		}
		return current;
	case CSG_VOICE_EVENT_CANCEL:
		if (current == CSG_VOICE_STATE_CAPTURING_COMMAND ||
		    current == CSG_VOICE_STATE_PROCESSING) {
			return CSG_VOICE_STATE_LISTENING_WAKE;
		}
		return CSG_VOICE_STATE_IDLE;
	case CSG_VOICE_EVENT_COMMIT_DONE:
		if (current == CSG_VOICE_STATE_PROCESSING ||
		    current == CSG_VOICE_STATE_CAPTURING_COMMAND) {
			return CSG_VOICE_STATE_LISTENING_WAKE;
		}
		return current;
	case CSG_VOICE_EVENT_TTS_START:
		return CSG_VOICE_STATE_SPEAKING;
	case CSG_VOICE_EVENT_TTS_END:
		return current == CSG_VOICE_STATE_SPEAKING ? CSG_VOICE_STATE_LISTENING_WAKE : current;
	case CSG_VOICE_EVENT_NONE:
	default:
		return current;
	}
}

size_t csg_voice_normalize_phrase(const char *src, char *dst, size_t dst_cap) {
	size_t out = 0;
	bool need_space = false;
	if (!dst || dst_cap == 0) {
		return 0;
	}
	if (!src) {
		dst[0] = '\0';
		return 0;
	}
	for (size_t i = 0; src[i] != '\0'; i++) {
		unsigned char c = (unsigned char)src[i];
		if (csg_voice_is_space(c) || csg_voice_is_punct(c)) {
			if (out > 0) {
				need_space = true;
			}
			continue;
		}
		if (need_space) {
			if (out + 1 >= dst_cap) {
				break;
			}
			dst[out++] = ' ';
			need_space = false;
		}
		if (out + 1 >= dst_cap) {
			break;
		}
		dst[out++] = csg_voice_to_lower(c);
	}
	dst[out] = '\0';
	return out;
}

size_t csg_voice_edit_distance(const char *a, const char *b) {
	enum { MAX_DP = 128 };
	size_t len_a = a ? strlen(a) : 0;
	size_t len_b = b ? strlen(b) : 0;
	size_t prev[MAX_DP + 1];
	size_t curr[MAX_DP + 1];

	if (len_a > MAX_DP) {
		len_a = MAX_DP;
	}
	if (len_b > MAX_DP) {
		len_b = MAX_DP;
	}
	if (len_a == 0) {
		return len_b;
	}
	if (len_b == 0) {
		return len_a;
	}
	for (size_t j = 0; j <= len_b; j++) {
		prev[j] = j;
	}
	for (size_t i = 1; i <= len_a; i++) {
		curr[0] = i;
		for (size_t j = 1; j <= len_b; j++) {
			size_t cost = (a[i - 1] == b[j - 1]) ? 0U : 1U;
			size_t del = prev[j] + 1U;
			size_t ins = curr[j - 1] + 1U;
			size_t sub = prev[j - 1] + cost;
			size_t m = del < ins ? del : ins;
			curr[j] = sub < m ? sub : m;
		}
		for (size_t j = 0; j <= len_b; j++) {
			prev[j] = curr[j];
		}
	}
	return prev[len_b];
}

float csg_voice_similarity(const char *a, const char *b) {
	size_t len_a = a ? strlen(a) : 0;
	size_t len_b = b ? strlen(b) : 0;
	size_t max_len = len_a > len_b ? len_a : len_b;
	size_t dist = 0;
	if (max_len == 0) {
		return 1.0f;
	}
	dist = csg_voice_edit_distance(a, b);
	return 1.0f - ((float)dist / (float)max_len);
}

float csg_voice_sensitivity_threshold(float sensitivity) {
	float s = csg_voice_clamp_f(sensitivity, 0.1f, 1.0f, CSG_VOICE_DEFAULT_SENSITIVITY);
	/* 0.1 -> 0.92, 0.6 -> 0.73, 1.0 -> 0.58 */
	return 0.9577778f - (0.3777778f * s);
}

bool csg_voice_match_wake(
	const csg_voice_config_t *cfg,
	const char *text,
	size_t *out_remainder_offset,
	float *out_score
) {
	char norm[CSG_VOICE_MAX_NORM_LEN];
	char phrase_norm[CSG_VOICE_MAX_PHRASE_LEN];
	char cand[CSG_VOICE_MAX_NORM_LEN];
	float threshold = 0.0f;
	float best_score = 0.0f;
	size_t best_words = 0;
	size_t count = 0;
	size_t text_words = 0;

	if (out_remainder_offset) {
		*out_remainder_offset = 0;
	}
	if (out_score) {
		*out_score = 0.0f;
	}
	if (!cfg || !text) {
		return false;
	}
	if (csg_voice_normalize_phrase(text, norm, sizeof(norm)) == 0) {
		return false;
	}
	text_words = csg_voice_count_words(norm);
	threshold = csg_voice_sensitivity_threshold(cfg->wake_sensitivity);
	count = cfg->wake_phrase_count > 0 ? cfg->wake_phrase_count : 1;
	if (count > CSG_VOICE_MAX_WAKE_PHRASES) {
		count = CSG_VOICE_MAX_WAKE_PHRASES;
	}

	for (size_t idx = 0; idx < count; idx++) {
		const char *raw_p = (cfg->wake_phrase_count > 0) ? cfg->wake_phrases[idx] : cfg->wake_phrase;
		size_t p_words = 0;
		if (csg_voice_normalize_phrase(raw_p, phrase_norm, sizeof(phrase_norm)) == 0) {
			continue;
		}
		p_words = csg_voice_count_words(phrase_norm);
		for (size_t w = (p_words > 1 ? p_words - 1 : 1); w <= p_words + 1 && w <= text_words; w++) {
			float score = 0.0f;
			csg_voice_prefix_words(norm, w, cand, sizeof(cand));
			score = csg_voice_similarity(cand, phrase_norm);
			if (score >= threshold && score > best_score) {
				best_score = score;
				best_words = w;
			}
		}
	}

	if (best_words == 0) {
		return false;
	}
	if (out_score) {
		*out_score = best_score;
	}
	if (out_remainder_offset) {
		*out_remainder_offset = csg_voice_raw_prefix_end(text, best_words);
	}
	return true;
}

bool csg_voice_match_stop(
	const csg_voice_config_t *cfg,
	const char *text,
	size_t *out_trim_len,
	float *out_score
) {
	char norm[CSG_VOICE_MAX_NORM_LEN];
	char stop_norm[CSG_VOICE_MAX_PHRASE_LEN];
	char cand[CSG_VOICE_MAX_NORM_LEN];
	float threshold = 0.0f;
	float best_score = 0.0f;
	size_t best_words = 0;
	size_t stop_words = 0;
	size_t text_words = 0;

	if (out_trim_len) {
		*out_trim_len = 0;
	}
	if (out_score) {
		*out_score = 0.0f;
	}
	if (!cfg || !text) {
		return false;
	}
	if (csg_voice_normalize_phrase(text, norm, sizeof(norm)) == 0) {
		return false;
	}
	if (csg_voice_normalize_phrase(cfg->stop_phrase, stop_norm, sizeof(stop_norm)) == 0) {
		csg_voice_copy_str(stop_norm, sizeof(stop_norm), CSG_VOICE_DEFAULT_STOP_PHRASE);
	}
	text_words = csg_voice_count_words(norm);
	stop_words = csg_voice_count_words(stop_norm);
	threshold = csg_voice_sensitivity_threshold(cfg->wake_sensitivity);

	for (size_t w = (stop_words > 1 ? stop_words - 1 : 1); w <= stop_words + 1 && w <= text_words; w++) {
		float score = 0.0f;
		csg_voice_suffix_words(norm, w, cand, sizeof(cand));
		score = csg_voice_similarity(cand, stop_norm);
		if (score >= threshold && score > best_score) {
			best_score = score;
			best_words = w;
		}
	}

	if (best_words == 0) {
		return false;
	}
	if (out_score) {
		*out_score = best_score;
	}
	if (out_trim_len) {
		*out_trim_len = csg_voice_raw_suffix_start(text, best_words);
	}
	return true;
}

bool csg_voice_is_stop_agent_cmd(const char *text) {
	static const char *const EXACT[] = {
		"stop",
		"stop agent",
		"stop the agent",
		"stop run",
		"stop the run",
		"stop task",
		"stop the task",
		"stop response",
		"stop the response",
		"stop generation",
		"stop it",
		"stop that",
		"cancel",
		"cancel agent",
		"cancel the agent",
		"cancel run",
		"cancel task",
		"cancel it",
		"abort",
		"abort agent",
		"abort the agent",
		"abort run",
		"abort task",
		"abort it",
		"halt",
		"halt agent",
		"halt the agent",
		"halt run",
		"halt task"
	};
	char norm[CSG_VOICE_MAX_NORM_LEN];
	if (!text) {
		return false;
	}
	if (csg_voice_normalize_phrase(text, norm, sizeof(norm)) == 0) {
		return false;
	}
	for (size_t i = 0; i < sizeof(EXACT) / sizeof(EXACT[0]); i++) {
		if (strcmp(norm, EXACT[i]) == 0) {
			return true;
		}
	}
	return false;
}
