/*
 * csg_bash_lex.c - Pure C11 lexer for CantSeeGravity shell engine.
 * Handles single/double/ANSI-C $'...' quotes, backslash escapes, nested
 * $(...), $((...)), ${...}, backticks, # comments, operators, fd-prefixed
 * redirections, and heredocs (<< and <<-).
 */
#include "csg_bash.h"

#include <stdlib.h>
#include <string.h>

typedef struct csg_heredoc_pending {
    size_t tok_index;
    char *delim;
    bool quoted;
    bool strip_tabs;
} csg_heredoc_pending_t;

typedef struct csg_lex_state {
    const char *src;
    size_t len;
    size_t pos;
    size_t line;
    csg_tok_vec_t *out;
    csg_heredoc_pending_t *hd;
    size_t hd_len;
    size_t hd_cap;
    char *err;
} csg_lex_state_t;

static void lex_set_err(csg_lex_state_t *ls, const char *msg) {
    if (!ls->err) {
        ls->err = csg_str_dup(msg);
    }
}

static bool lex_is_op_start(char c) {
    return c == '|' || c == '&' || c == ';' || c == '(' || c == ')' ||
           c == '<' || c == '>' || c == '\n';
}

static bool lex_is_ws(char c) {
    return c == ' ' || c == '\t' || c == '\r';
}

static bool lex_is_digit(char c) {
    return c >= '0' && c <= '9';
}

static int lex_push_tok(csg_lex_state_t *ls, csg_tok_type_t type,
                        char *text, int io_fd) {
    csg_tok_vec_t *tv = ls->out;
    if (tv->len == tv->cap) {
        size_t ncap = tv->cap ? tv->cap * 2 : 32;
        csg_tok_t *nitems = (csg_tok_t *)realloc(tv->items,
                                                 ncap * sizeof(csg_tok_t));
        if (!nitems) {
            free(text);
            lex_set_err(ls, "lexer: out of memory");
            return -1;
        }
        tv->items = nitems;
        tv->cap = ncap;
    }
    csg_tok_t *t = &tv->items[tv->len++];
    t->type = type;
    t->text = text;
    t->io_fd = io_fd;
    t->heredoc_body = NULL;
    t->heredoc_quoted = false;
    t->line = ls->line;
    return 0;
}

static char *lex_strip_delim_quotes(const char *raw, bool *quoted_out) {
    size_t n = strlen(raw);
    csg_sbuf_t b;
    csg_sbuf_init(&b, 65536);
    bool quoted = false;
    for (size_t i = 0; i < n; i++) {
        char c = raw[i];
        if (c == '\'' || c == '"') {
            char q = c;
            quoted = true;
            i++;
            while (i < n && raw[i] != q) {
                if (q == '"' && raw[i] == '\\' && i + 1 < n) {
                    char nx = raw[i + 1];
                    if (nx == '"' || nx == '\\' || nx == '$' || nx == '`') {
                        csg_sbuf_append_char(&b, nx);
                        i += 2;
                        continue;
                    }
                }
                csg_sbuf_append_char(&b, raw[i++]);
            }
        } else if (c == '\\' && i + 1 < n) {
            quoted = true;
            csg_sbuf_append_char(&b, raw[++i]);
        } else {
            csg_sbuf_append_char(&b, c);
        }
    }
    *quoted_out = quoted;
    return csg_sbuf_take(&b, NULL);
}

static int lex_queue_heredoc(csg_lex_state_t *ls, size_t tok_index,
                             bool strip_tabs) {
    while (ls->pos < ls->len && lex_is_ws(ls->src[ls->pos])) {
        ls->pos++;
    }
    csg_sbuf_t dw;
    csg_sbuf_init(&dw, 4096);
    while (ls->pos < ls->len) {
        char c = ls->src[ls->pos];
        if (lex_is_ws(c) || lex_is_op_start(c)) break;
        if (c == '\'' || c == '"') {
            char q = c;
            csg_sbuf_append_char(&dw, c);
            ls->pos++;
            while (ls->pos < ls->len && ls->src[ls->pos] != q) {
                if (q == '"' && ls->src[ls->pos] == '\\' && ls->pos + 1 < ls->len) {
                    csg_sbuf_append_char(&dw, ls->src[ls->pos++]);
                }
                csg_sbuf_append_char(&dw, ls->src[ls->pos++]);
            }
            if (ls->pos < ls->len) {
                csg_sbuf_append_char(&dw, ls->src[ls->pos++]);
            }
        } else if (c == '\\' && ls->pos + 1 < ls->len) {
            csg_sbuf_append_char(&dw, ls->src[ls->pos++]);
            csg_sbuf_append_char(&dw, ls->src[ls->pos++]);
        } else {
            csg_sbuf_append_char(&dw, ls->src[ls->pos++]);
        }
    }
    char *raw_delim = csg_sbuf_take(&dw, NULL);
    if (!raw_delim || raw_delim[0] == '\0') {
        free(raw_delim);
        lex_set_err(ls, "syntax error: missing here-document delimiter");
        return -1;
    }
    bool quoted = false;
    char *delim = lex_strip_delim_quotes(raw_delim, &quoted);
    free(raw_delim);

    /* Push placeholder delimiter word token so parser sees a target. */
    char *dup = csg_str_dup(delim ? delim : "");
    if (lex_push_tok(ls, CSG_TOK_WORD, dup, -1) != 0) {
        free(delim);
        return -1;
    }

    if (ls->hd_len == ls->hd_cap) {
        size_t ncap = ls->hd_cap ? ls->hd_cap * 2 : 4;
        csg_heredoc_pending_t *nh = (csg_heredoc_pending_t *)realloc(
            ls->hd, ncap * sizeof(csg_heredoc_pending_t));
        if (!nh) {
            free(delim);
            lex_set_err(ls, "lexer: out of memory");
            return -1;
        }
        ls->hd = nh;
        ls->hd_cap = ncap;
    }
    csg_heredoc_pending_t *h = &ls->hd[ls->hd_len++];
    h->tok_index = tok_index;
    h->delim = delim;
    h->quoted = quoted;
    h->strip_tabs = strip_tabs;
    return 0;
}

static int lex_consume_heredocs(csg_lex_state_t *ls) {
    for (size_t hi = 0; hi < ls->hd_len; hi++) {
        csg_heredoc_pending_t *h = &ls->hd[hi];
        csg_sbuf_t body;
        csg_sbuf_init(&body, 1024 * 1024);
        size_t dlen = strlen(h->delim);
        while (ls->pos < ls->len) {
            size_t line_start = ls->pos;
            while (ls->pos < ls->len && ls->src[ls->pos] != '\n') {
                ls->pos++;
            }
            size_t line_end = ls->pos;
            if (ls->pos < ls->len && ls->src[ls->pos] == '\n') {
                ls->pos++;
                ls->line++;
            }
            size_t cmp_start = line_start;
            if (h->strip_tabs) {
                while (cmp_start < line_end && ls->src[cmp_start] == '\t') {
                    cmp_start++;
                }
            }
            size_t cmp_len = line_end - cmp_start;
            /* Ignore trailing CR if present. */
            if (cmp_len > 0 && ls->src[line_end - 1] == '\r') {
                cmp_len--;
            }
            if (cmp_len == dlen &&
                memcmp(ls->src + cmp_start, h->delim, dlen) == 0) {
                break;
            }
            csg_sbuf_append(&body, ls->src + cmp_start, line_end - cmp_start);
            csg_sbuf_append_char(&body, '\n');
        }
        if (h->tok_index < ls->out->len) {
            ls->out->items[h->tok_index].heredoc_body =
                csg_sbuf_take(&body, NULL);
            ls->out->items[h->tok_index].heredoc_quoted = h->quoted;
        } else {
            csg_sbuf_free(&body);
        }
        free(h->delim);
    }
    ls->hd_len = 0;
    return 0;
}

static int lex_scan_dollar(csg_lex_state_t *ls, csg_sbuf_t *w, int depth);

static int lex_scan_single_quote(csg_lex_state_t *ls, csg_sbuf_t *w) {
    csg_sbuf_append_char(w, ls->src[ls->pos++]); /* opening ' */
    while (ls->pos < ls->len && ls->src[ls->pos] != '\'') {
        if (ls->src[ls->pos] == '\n') ls->line++;
        csg_sbuf_append_char(w, ls->src[ls->pos++]);
    }
    if (ls->pos >= ls->len) {
        lex_set_err(ls, "syntax error: unterminated single quote");
        return -1;
    }
    csg_sbuf_append_char(w, ls->src[ls->pos++]); /* closing ' */
    return 0;
}

static int lex_scan_ansi_c_quote(csg_lex_state_t *ls, csg_sbuf_t *w) {
    /* consumes $' ... ' keeping markers for evaluator */
    csg_sbuf_append_char(w, ls->src[ls->pos++]); /* $ */
    csg_sbuf_append_char(w, ls->src[ls->pos++]); /* ' */
    while (ls->pos < ls->len && ls->src[ls->pos] != '\'') {
        if (ls->src[ls->pos] == '\\' && ls->pos + 1 < ls->len) {
            csg_sbuf_append_char(w, ls->src[ls->pos++]);
            if (ls->src[ls->pos] == '\n') ls->line++;
            csg_sbuf_append_char(w, ls->src[ls->pos++]);
            continue;
        }
        if (ls->src[ls->pos] == '\n') ls->line++;
        csg_sbuf_append_char(w, ls->src[ls->pos++]);
    }
    if (ls->pos >= ls->len) {
        lex_set_err(ls, "syntax error: unterminated ANSI-C quote");
        return -1;
    }
    csg_sbuf_append_char(w, ls->src[ls->pos++]); /* closing ' */
    return 0;
}

static int lex_scan_backtick(csg_lex_state_t *ls, csg_sbuf_t *w) {
    csg_sbuf_append_char(w, ls->src[ls->pos++]); /* opening ` */
    while (ls->pos < ls->len && ls->src[ls->pos] != '`') {
        if (ls->src[ls->pos] == '\\' && ls->pos + 1 < ls->len) {
            csg_sbuf_append_char(w, ls->src[ls->pos++]);
            if (ls->src[ls->pos] == '\n') ls->line++;
            csg_sbuf_append_char(w, ls->src[ls->pos++]);
            continue;
        }
        if (ls->src[ls->pos] == '\n') ls->line++;
        csg_sbuf_append_char(w, ls->src[ls->pos++]);
    }
    if (ls->pos >= ls->len) {
        lex_set_err(ls, "syntax error: unterminated backtick substitution");
        return -1;
    }
    csg_sbuf_append_char(w, ls->src[ls->pos++]); /* closing ` */
    return 0;
}

static int lex_scan_double_quote(csg_lex_state_t *ls, csg_sbuf_t *w, int depth) {
    if (depth > 32) {
        lex_set_err(ls, "syntax error: nesting too deep");
        return -1;
    }
    csg_sbuf_append_char(w, ls->src[ls->pos++]); /* opening " */
    while (ls->pos < ls->len && ls->src[ls->pos] != '"') {
        char c = ls->src[ls->pos];
        if (c == '\\' && ls->pos + 1 < ls->len) {
            if (ls->src[ls->pos + 1] == '\n') {
                ls->pos += 2;
                ls->line++;
                continue;
            }
            csg_sbuf_append_char(w, ls->src[ls->pos++]);
            csg_sbuf_append_char(w, ls->src[ls->pos++]);
            continue;
        }
        if (c == '$') {
            if (lex_scan_dollar(ls, w, depth + 1) != 0) return -1;
            continue;
        }
        if (c == '`') {
            if (lex_scan_backtick(ls, w) != 0) return -1;
            continue;
        }
        if (c == '\n') ls->line++;
        csg_sbuf_append_char(w, ls->src[ls->pos++]);
    }
    if (ls->pos >= ls->len) {
        lex_set_err(ls, "syntax error: unterminated double quote");
        return -1;
    }
    csg_sbuf_append_char(w, ls->src[ls->pos++]); /* closing " */
    return 0;
}

static int lex_scan_balanced(csg_lex_state_t *ls, csg_sbuf_t *w,
                             char open_ch, char close_ch, int depth) {
    int level = 1;
    while (ls->pos < ls->len && level > 0) {
        char c = ls->src[ls->pos];
        if (c == '\\' && ls->pos + 1 < ls->len) {
            csg_sbuf_append_char(w, ls->src[ls->pos++]);
            if (ls->src[ls->pos] == '\n') ls->line++;
            csg_sbuf_append_char(w, ls->src[ls->pos++]);
            continue;
        }
        if (c == '\'') {
            if (lex_scan_single_quote(ls, w) != 0) return -1;
            continue;
        }
        if (c == '"') {
            if (lex_scan_double_quote(ls, w, depth + 1) != 0) return -1;
            continue;
        }
        if (c == '`') {
            if (lex_scan_backtick(ls, w) != 0) return -1;
            continue;
        }
        if (c == '$') {
            if (lex_scan_dollar(ls, w, depth + 1) != 0) return -1;
            continue;
        }
        if (c == open_ch) level++;
        else if (c == close_ch) level--;
        if (c == '\n') ls->line++;
        csg_sbuf_append_char(w, ls->src[ls->pos++]);
    }
    if (level != 0) {
        lex_set_err(ls, "syntax error: unmatched delimiter in expansion");
        return -1;
    }
    return 0;
}

static int lex_scan_dollar(csg_lex_state_t *ls, csg_sbuf_t *w, int depth) {
    if (depth > 32) {
        lex_set_err(ls, "syntax error: expansion nesting too deep");
        return -1;
    }
    if (ls->pos + 1 < ls->len && ls->src[ls->pos + 1] == '\'') {
        return lex_scan_ansi_c_quote(ls, w);
    }
    csg_sbuf_append_char(w, ls->src[ls->pos++]); /* $ */
    if (ls->pos >= ls->len) return 0;

    char next = ls->src[ls->pos];
    if (next == '{') {
        csg_sbuf_append_char(w, ls->src[ls->pos++]);
        return lex_scan_balanced(ls, w, '{', '}', depth + 1);
    }
    if (next == '(') {
        if (ls->pos + 1 < ls->len && ls->src[ls->pos + 1] == '(') {
            csg_sbuf_append_char(w, ls->src[ls->pos++]);
            csg_sbuf_append_char(w, ls->src[ls->pos++]);
            int paren = 2;
            while (ls->pos < ls->len && paren > 0) {
                char c = ls->src[ls->pos];
                if (c == '(') paren++;
                else if (c == ')') paren--;
                else if (c == '\'') {
                    if (lex_scan_single_quote(ls, w) != 0) return -1;
                    continue;
                } else if (c == '"') {
                    if (lex_scan_double_quote(ls, w, depth + 1) != 0) return -1;
                    continue;
                } else if (c == '$') {
                    if (lex_scan_dollar(ls, w, depth + 1) != 0) return -1;
                    continue;
                } else if (c == '\n') {
                    ls->line++;
                }
                csg_sbuf_append_char(w, ls->src[ls->pos++]);
            }
            if (paren != 0) {
                lex_set_err(ls, "syntax error: unterminated $(( ))");
                return -1;
            }
            return 0;
        }
        csg_sbuf_append_char(w, ls->src[ls->pos++]);
        return lex_scan_balanced(ls, w, '(', ')', depth + 1);
    }
    return 0;
}

static int lex_scan_operator(csg_lex_state_t *ls, int io_fd) {
    char c = ls->src[ls->pos];
    char n = (ls->pos + 1 < ls->len) ? ls->src[ls->pos + 1] : '\0';
    char n2 = (ls->pos + 2 < ls->len) ? ls->src[ls->pos + 2] : '\0';

    if (c == '\n') {
        ls->pos++;
        ls->line++;
        if (lex_push_tok(ls, CSG_TOK_NEWLINE, csg_str_dup("\n"), -1) != 0) {
            return -1;
        }
        if (ls->hd_len > 0) {
            return lex_consume_heredocs(ls);
        }
        return 0;
    }
    if (c == '|') {
        if (n == '|') {
            ls->pos += 2;
            return lex_push_tok(ls, CSG_TOK_OR_IF, csg_str_dup("||"), -1);
        }
        ls->pos++;
        return lex_push_tok(ls, CSG_TOK_PIPE, csg_str_dup("|"), -1);
    }
    if (c == '&') {
        if (n == '&') {
            ls->pos += 2;
            return lex_push_tok(ls, CSG_TOK_AND_IF, csg_str_dup("&&"), -1);
        }
        if (n == '>' && n2 == '>') {
            ls->pos += 3;
            return lex_push_tok(ls, CSG_TOK_AND_DGREAT, csg_str_dup("&>>"), -1);
        }
        if (n == '>') {
            ls->pos += 2;
            return lex_push_tok(ls, CSG_TOK_AND_GREAT, csg_str_dup("&>"), -1);
        }
        ls->pos++;
        return lex_push_tok(ls, CSG_TOK_AMP, csg_str_dup("&"), -1);
    }
    if (c == ';') {
        if (n == ';') {
            ls->pos += 2;
            return lex_push_tok(ls, CSG_TOK_DSEMI, csg_str_dup(";;"), -1);
        }
        ls->pos++;
        return lex_push_tok(ls, CSG_TOK_SEMI, csg_str_dup(";"), -1);
    }
    if (c == '(') {
        ls->pos++;
        return lex_push_tok(ls, CSG_TOK_LPAREN, csg_str_dup("("), -1);
    }
    if (c == ')') {
        ls->pos++;
        return lex_push_tok(ls, CSG_TOK_RPAREN, csg_str_dup(")"), -1);
    }
    if (c == '>') {
        if (n == '>') {
            ls->pos += 2;
            return lex_push_tok(ls, CSG_TOK_DGREAT, csg_str_dup(">>"), io_fd);
        }
        if (n == '&') {
            ls->pos += 2;
            return lex_push_tok(ls, CSG_TOK_GREATAND, csg_str_dup(">&"), io_fd);
        }
        ls->pos++;
        return lex_push_tok(ls, CSG_TOK_GREAT, csg_str_dup(">"), io_fd);
    }
    if (c == '<') {
        if (n == '<' && n2 == '<') {
            ls->pos += 3;
            return lex_push_tok(ls, CSG_TOK_TLESS, csg_str_dup("<<<"), io_fd);
        }
        if (n == '<' && n2 == '-') {
            ls->pos += 3;
            size_t idx = ls->out->len;
            if (lex_push_tok(ls, CSG_TOK_DLESSDASH, csg_str_dup("<<-"), io_fd) != 0) {
                return -1;
            }
            return lex_queue_heredoc(ls, idx, true);
        }
        if (n == '<') {
            ls->pos += 2;
            size_t idx = ls->out->len;
            if (lex_push_tok(ls, CSG_TOK_DLESS, csg_str_dup("<<"), io_fd) != 0) {
                return -1;
            }
            return lex_queue_heredoc(ls, idx, false);
        }
        if (n == '&') {
            ls->pos += 2;
            return lex_push_tok(ls, CSG_TOK_LESSAND, csg_str_dup("<&"), io_fd);
        }
        ls->pos++;
        return lex_push_tok(ls, CSG_TOK_LESS, csg_str_dup("<"), io_fd);
    }
    ls->pos++;
    return 0;
}

int csg_bash_lex(const char *input, csg_tok_vec_t *out, char **err_out) {
    memset(out, 0, sizeof(*out));
    if (err_out) *err_out = NULL;
    if (!input) {
        return 0;
    }

    csg_lex_state_t ls;
    memset(&ls, 0, sizeof(ls));
    ls.src = input;
    ls.len = strlen(input);
    ls.pos = 0;
    ls.line = 1;
    ls.out = out;

    while (ls.pos < ls.len) {
        char c = ls.src[ls.pos];

        /* Line continuation outside quotes */
        if (c == '\\' && ls.pos + 1 < ls.len && ls.src[ls.pos + 1] == '\n') {
            ls.pos += 2;
            ls.line++;
            continue;
        }
        if (lex_is_ws(c)) {
            ls.pos++;
            continue;
        }
        if (c == '#') {
            while (ls.pos < ls.len && ls.src[ls.pos] != '\n') {
                ls.pos++;
            }
            continue;
        }
        if (lex_is_op_start(c)) {
            if (lex_scan_operator(&ls, -1) != 0) goto fail;
            continue;
        }

        /* Scan a word (may be an IO_NUMBER if digits directly precede < or >). */
        csg_sbuf_t w;
        csg_sbuf_init(&w, 1024 * 1024);
        bool all_digits = true;
        while (ls.pos < ls.len) {
            char ch = ls.src[ls.pos];
            if (lex_is_ws(ch) || lex_is_op_start(ch)) break;
            if (ch == '\\' && ls.pos + 1 < ls.len) {
                if (ls.src[ls.pos + 1] == '\n') {
                    ls.pos += 2;
                    ls.line++;
                    continue;
                }
                all_digits = false;
                csg_sbuf_append_char(&w, ls.src[ls.pos++]);
                csg_sbuf_append_char(&w, ls.src[ls.pos++]);
                continue;
            }
            if (ch == '\'') {
                all_digits = false;
                if (lex_scan_single_quote(&ls, &w) != 0) {
                    csg_sbuf_free(&w);
                    goto fail;
                }
                continue;
            }
            if (ch == '"') {
                all_digits = false;
                if (lex_scan_double_quote(&ls, &w, 0) != 0) {
                    csg_sbuf_free(&w);
                    goto fail;
                }
                continue;
            }
            if (ch == '`') {
                all_digits = false;
                if (lex_scan_backtick(&ls, &w) != 0) {
                    csg_sbuf_free(&w);
                    goto fail;
                }
                continue;
            }
            if (ch == '$') {
                all_digits = false;
                if (lex_scan_dollar(&ls, &w, 0) != 0) {
                    csg_sbuf_free(&w);
                    goto fail;
                }
                continue;
            }
            if (!lex_is_digit(ch)) all_digits = false;
            csg_sbuf_append_char(&w, ls.src[ls.pos++]);
        }

        if (all_digits && w.len > 0 && w.len <= 2 && ls.pos < ls.len &&
            (ls.src[ls.pos] == '>' || ls.src[ls.pos] == '<')) {
            int fd = 0;
            for (size_t i = 0; i < w.len; i++) {
                fd = fd * 10 + (w.data[i] - '0');
            }
            csg_sbuf_free(&w);
            if (lex_scan_operator(&ls, fd) != 0) goto fail;
            continue;
        }

        char *word = csg_sbuf_take(&w, NULL);
        if (!word) {
            lex_set_err(&ls, "lexer: out of memory");
            goto fail;
        }
        if (lex_push_tok(&ls, CSG_TOK_WORD, word, -1) != 0) goto fail;
    }

    if (ls.hd_len > 0) {
        lex_consume_heredocs(&ls);
    }
    if (lex_push_tok(&ls, CSG_TOK_EOF, csg_str_dup(""), -1) != 0) goto fail;

    free(ls.hd);
    return 0;

fail:
    for (size_t i = 0; i < ls.hd_len; i++) free(ls.hd[i].delim);
    free(ls.hd);
    csg_tok_vec_free(out);
    if (err_out) {
        *err_out = ls.err ? ls.err : csg_str_dup("lexer error");
    } else {
        free(ls.err);
    }
    return -1;
}

void csg_tok_vec_free(csg_tok_vec_t *tv) {
    if (!tv) return;
    for (size_t i = 0; i < tv->len; i++) {
        free(tv->items[i].text);
        free(tv->items[i].heredoc_body);
    }
    free(tv->items);
    tv->items = NULL;
    tv->len = 0;
    tv->cap = 0;
}
