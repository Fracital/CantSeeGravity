#include "csg_family_icons.h"

#include <ctype.h>
#include <stdbool.h>
#include <string.h>

static const csg_family_icon_t k_family_icons[] = {
    {
        "gemini",
        "#4b8bf5",
        "0 0 24 24",
        14u,
        "<svg xmlns=\"http://www.w3.org/2000/svg\" data-icon=\"\" data-agy-model-logo=\"gemini\" aria-hidden=\"true\" width=\"14\" height=\"14\" viewBox=\"0 0 24 24\" fill=\"none\" class=\"shrink-0 select-none agy-gemini-logo\" style=\"display:inline-block;width:14px;height:14px;color:#4b8bf5;vertical-align:middle;\"><defs><linearGradient id=\"agy-gemini-g\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop offset=\"0%\" stop-color=\"#4285f4\"/><stop offset=\"35%\" stop-color=\"#4b8bf5\"/><stop offset=\"70%\" stop-color=\"#9b72cb\"/><stop offset=\"100%\" stop-color=\"#d96570\"/></linearGradient></defs><path d=\"M12 2c.7 5.2 4.8 9.3 10 10-5.2.7-9.3 4.8-10 10-.7-5.2-4.8-9.3-10-10 5.2-.7 9.3-4.8 10-10Z\" fill=\"url(#agy-gemini-g)\"/></svg>"
    },
    {
        "orchestrator",
        "#4b8bf5",
        "0 0 24 24",
        14u,
        "<svg xmlns=\"http://www.w3.org/2000/svg\" data-icon=\"\" data-agy-model-logo=\"orchestrator\" data-agy-orch-family-icon=\"1\" aria-hidden=\"true\" width=\"14\" height=\"14\" viewBox=\"0 0 24 24\" fill=\"none\" class=\"shrink-0 select-none agy-gemini-logo\" style=\"display:inline-block;width:14px;height:14px;color:#4b8bf5;vertical-align:middle;\"><defs><linearGradient id=\"agy-orch-g\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop offset=\"0%\" stop-color=\"#4285f4\"/><stop offset=\"35%\" stop-color=\"#4b8bf5\"/><stop offset=\"70%\" stop-color=\"#9b72cb\"/><stop offset=\"100%\" stop-color=\"#d96570\"/></linearGradient></defs><path d=\"M12 2c.7 5.2 4.8 9.3 10 10-5.2.7-9.3 4.8-10 10-.7-5.2-4.8-9.3-10-10 5.2-.7 9.3-4.8 10-10Z\" fill=\"url(#agy-orch-g)\"/></svg>"
    },
    {
        "claude",
        "#d97757",
        "0 0 24 24",
        14u,
        "<svg xmlns=\"http://www.w3.org/2000/svg\" data-icon=\"\" data-agy-model-logo=\"claude\" aria-hidden=\"true\" width=\"14\" height=\"14\" viewBox=\"0 0 24 24\" fill=\"#d97757\" class=\"shrink-0 select-none agy-claude-logo\" style=\"display:block;width:14px;height:14px;color:#d97757;\"><path d=\"M12 2l2.1 6.4L20.5 6l-4.2 5.2L22 14l-6.6 1.1L17 21.5l-5-4.3-5 4.3 1.6-6.4L2 14l5.7-2.8L3.5 6l6.4 2.4L12 2z\"/></svg>"
    },
    {
        "openai",
        "#10a37f",
        "0 0 24 24",
        14u,
        "<svg xmlns=\"http://www.w3.org/2000/svg\" data-icon=\"\" data-agy-model-logo=\"chatgpt\" aria-hidden=\"true\" width=\"14\" height=\"14\" viewBox=\"0 0 24 24\" fill=\"#10a37f\" class=\"shrink-0 select-none agy-openai-logo\" style=\"display:block;width:14px;height:14px;color:#10a37f;\"><path d=\"M22.282 9.821a5.985 5.985 0 0 0-.516-4.91 6.046 6.046 0 0 0-6.51-2.9A6.065 6.065 0 0 0 4.981 4.18a5.985 5.985 0 0 0-3.998 2.9 6.046 6.046 0 0 0 .743 7.097 5.98 5.98 0 0 0 .51 4.911 6.051 6.051 0 0 0 6.515 2.9A5.985 5.985 0 0 0 13.26 24a6.056 6.056 0 0 0 5.772-4.206 5.99 5.99 0 0 0 3.997-2.9 6.056 6.056 0 0 0-.747-7.073z\"/></svg>"
    },
    {
        "deepseek",
        "#4d6bfe",
        "0 0 24 24",
        14u,
        "<svg xmlns=\"http://www.w3.org/2000/svg\" data-icon=\"\" data-agy-model-logo=\"deepseek\" aria-hidden=\"true\" width=\"14\" height=\"14\" viewBox=\"0 0 24 24\" fill=\"#4d6bfe\" class=\"shrink-0 select-none agy-deepseek-logo\" style=\"display:block;width:14px;height:14px;color:#4d6bfe;\"><path d=\"M21.4 10.6c-.9-.2-1.8.1-2.5.7-.4.3-.8.3-1.1 0-1.2-1.1-2.9-1.9-5.1-2.2-.8-.1-1.3-.7-1.1-1.5.2-.6.7-1 1.3-1 .5 0 .9-.4.9-.9s-.4-.9-.9-.9c-1.5 0-2.8 1-3.1 2.5-.1.6-.7 1.1-1.3 1.1-3.1.2-5.7 2.2-6.6 5.2-.5 1.8-.3 3.7.7 5.2.9 1.4 2.4 2.4 4.2 2.7 1.2.2 2.5.3 3.8.3 4.3 0 8.1-2 10.2-5.5.4-.7.8-1.5 1-2.3.3-.9.7-1.5 1.3-2 .4-.3.4-1-.1-1.2-.5-.2-1-.2-1.6-.2z\"/></svg>"
    },
    {
        "grok",
        "#a1a1aa",
        "0 0 24 24",
        14u,
        "<svg xmlns=\"http://www.w3.org/2000/svg\" data-icon=\"\" data-agy-model-logo=\"grok\" aria-hidden=\"true\" width=\"14\" height=\"14\" viewBox=\"0 0 24 24\" fill=\"#a1a1aa\" fill-rule=\"evenodd\" class=\"shrink-0 select-none agy-grok-logo\" style=\"display:block;width:14px;height:14px;color:#a1a1aa;\"><path d=\"M9.27 15.29l7.978-5.897c.391-.29.95-.177 1.137.272.98 2.369.542 5.215-1.41 7.169-1.951 1.954-4.667 2.382-7.149 1.406l-2.711 1.257c3.889 2.661 8.611 2.003 11.562-.953 2.341-2.344 3.066-5.539 2.388-8.42l.006.007c-.983-4.232.242-5.924 2.75-9.383.06-.082.12-.164.179-.248l-3.301 3.305v-.01L9.267 15.292\"/></svg>"
    },
    {
        "mistral",
        "#ff8205",
        "0 0 24 24",
        14u,
        "<svg xmlns=\"http://www.w3.org/2000/svg\" data-icon=\"\" data-agy-model-logo=\"mistral\" aria-hidden=\"true\" width=\"14\" height=\"14\" viewBox=\"0 0 24 24\" fill=\"none\" class=\"shrink-0 select-none agy-mistral-logo\" style=\"display:block;width:14px;height:14px;color:#ff8205;\"><path d=\"M3.428 3.4h3.429v3.428H3.428V3.4zm13.714 0h3.43v3.428h-3.43V3.4z\" fill=\"#FFD800\"/><path d=\"M3.428 10.258h17.144v3.428H3.428v-3.428z\" fill=\"#FF8205\"/><path d=\"M0 17.114h10.286v3.429H0v-3.429zm13.714 0H24v3.429H13.714v-3.429z\" fill=\"#E10500\"/></svg>"
    }
};

static bool contains_ci(const char *hay, const char *needle) {
    if (!hay || !needle || !needle[0]) return false;
    size_t nlen = strlen(needle);
    for (const char *p = hay; *p != '\0'; ++p) {
        size_t i = 0;
        while (i < nlen && p[i] != '\0' &&
               tolower((unsigned char)p[i]) == tolower((unsigned char)needle[i])) {
            i++;
        }
        if (i == nlen) return true;
    }
    return false;
}

const csg_family_icon_t *csg_family_icons_all(size_t *out_count) {
    if (out_count) {
        *out_count = sizeof(k_family_icons) / sizeof(k_family_icons[0]);
    }
    return k_family_icons;
}

const csg_family_icon_t *csg_family_icon_find(const char *family_id) {
    if (!family_id) return NULL;
    size_t n = sizeof(k_family_icons) / sizeof(k_family_icons[0]);
    for (size_t i = 0; i < n; ++i) {
        if (strcmp(k_family_icons[i].family_id, family_id) == 0) {
            return &k_family_icons[i];
        }
    }
    return NULL;
}

const csg_family_icon_t *csg_family_icon_for_model(const char *model_or_provider) {
    if (!model_or_provider || !model_or_provider[0]) {
        return &k_family_icons[0];
    }
    if (contains_ci(model_or_provider, "orchestrator")) return csg_family_icon_find("orchestrator");
    if (contains_ci(model_or_provider, "claude") || contains_ci(model_or_provider, "anthropic")) {
        return csg_family_icon_find("claude");
    }
    if (contains_ci(model_or_provider, "gpt") || contains_ci(model_or_provider, "openai") ||
        contains_ci(model_or_provider, "codex") || contains_ci(model_or_provider, "chatgpt")) {
        return csg_family_icon_find("openai");
    }
    if (contains_ci(model_or_provider, "deepseek")) return csg_family_icon_find("deepseek");
    if (contains_ci(model_or_provider, "grok") || contains_ci(model_or_provider, "xai")) {
        return csg_family_icon_find("grok");
    }
    if (contains_ci(model_or_provider, "mistral")) return csg_family_icon_find("mistral");
    return csg_family_icon_find("gemini");
}
