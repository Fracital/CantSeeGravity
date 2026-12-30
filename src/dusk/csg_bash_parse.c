/*
 * csg_bash_parse.c - Pure C11 recursive-descent parser for CantSeeGravity shell.
 * Parses lists (; &), and-or (&& ||), pipelines (| !), simple commands,
 * assignments, redirections, heredocs, subshells (...), brace groups { ...; },
 * if/elif/else/fi, for x in ...; do ...; done, while/until, case ... esac,
 * and function definitions.
 */
#include "csg_bash.h"

#include <stdlib.h>
#include <string.h>

typedef struct csg_parse_state {
    const csg_tok_vec_t *tv;
    size_t pos;
    size_t depth;
    size_t max_depth;
    char *err;
} csg_parse_state_t;

static void parse_set_err(csg_parse_state_t *ps, const char *msg) {
    if (!ps->err) {
        ps->err = csg_str_dup(msg);
    }
}

static const csg_tok_t *peek(const csg_parse_state_t *ps) {
    if (ps->pos < ps->tv->len) return &ps->tv->items[ps->pos];
    return &ps->tv->items[ps->tv->len - 1];
}

static const csg_tok_t *peek_at(const csg_parse_state_t *ps, size_t off) {
    if (ps->pos + off < ps->tv->len) return &ps->tv->items[ps->pos + off];
    return &ps->tv->items[ps->tv->len - 1];
}

static const csg_tok_t *advance(csg_parse_state_t *ps) {
    const csg_tok_t *t = peek(ps);
    if (ps->pos < ps->tv->len && t->type != CSG_TOK_EOF) ps->pos++;
    return t;
}

static bool is_word_eq(const csg_tok_t *t, const char *s) {
    return t->type == CSG_TOK_WORD && t->text && strcmp(t->text, s) == 0;
}

static void skip_newlines(csg_parse_state_t *ps) {
    while (peek(ps)->type == CSG_TOK_NEWLINE) {
        advance(ps);
    }
}

static bool is_redir_tok(csg_tok_type_t type) {
    return type == CSG_TOK_LESS || type == CSG_TOK_GREAT ||
           type == CSG_TOK_DGREAT || type == CSG_TOK_DLESS ||
           type == CSG_TOK_DLESSDASH || type == CSG_TOK_TLESS ||
           type == CSG_TOK_GREATAND || type == CSG_TOK_LESSAND ||
           type == CSG_TOK_AND_GREAT || type == CSG_TOK_AND_DGREAT;
}

static bool is_end_keyword(const csg_tok_t *t) {
    return is_word_eq(t, "then") || is_word_eq(t, "elif") ||
           is_word_eq(t, "else") || is_word_eq(t, "fi") ||
           is_word_eq(t, "do") || is_word_eq(t, "done") ||
           is_word_eq(t, "esac") || is_word_eq(t, "}");
}

static bool parse_check_assignment(const char *w, char **name_out,
                                   char **val_out, bool *append_out) {
    if (!w) return false;
    const char *eq = strchr(w, '=');
    if (!eq || eq == w) return false;
    bool append = false;
    size_t nlen = (size_t)(eq - w);
    if (nlen > 1 && w[nlen - 1] == '+') {
        append = true;
        nlen--;
    }
    if (!csg_is_valid_ident(w, nlen)) return false;
    if (name_out) *name_out = csg_str_ndup(w, nlen);
    if (val_out) *val_out = csg_str_dup(eq + 1);
    if (append_out) *append_out = append;
    return true;
}

static csg_ast_t *ast_new(csg_ast_type_t type) {
    csg_ast_t *n = (csg_ast_t *)calloc(1, sizeof(csg_ast_t));
    if (n) n->type = type;
    return n;
}

static int add_redir(csg_ast_t *node, csg_redir_t r) {
    csg_redir_t *nr = (csg_redir_t *)realloc(
        node->redirs, (node->redir_count + 1) * sizeof(csg_redir_t));
    if (!nr) {
        free(r.target);
        return -1;
    }
    node->redirs = nr;
    node->redirs[node->redir_count++] = r;
    return 0;
}

static int parse_redir(csg_parse_state_t *ps, csg_ast_t *node) {
    const csg_tok_t *op = advance(ps);
    csg_redir_t r;
    memset(&r, 0, sizeof(r));
    r.fd = op->io_fd;

    switch (op->type) {
        case CSG_TOK_LESS: r.kind = CSG_REDIR_READ; break;
        case CSG_TOK_GREAT: r.kind = CSG_REDIR_WRITE; break;
        case CSG_TOK_DGREAT: r.kind = CSG_REDIR_APPEND; break;
        case CSG_TOK_DLESS:
        case CSG_TOK_DLESSDASH:
            r.kind = CSG_REDIR_HEREDOC;
            break;
        case CSG_TOK_TLESS: r.kind = CSG_REDIR_HERESTR; break;
        case CSG_TOK_GREATAND: r.kind = CSG_REDIR_DUP_OUT; break;
        case CSG_TOK_LESSAND: r.kind = CSG_REDIR_DUP_IN; break;
        case CSG_TOK_AND_GREAT: r.kind = CSG_REDIR_BOTH; break;
        case CSG_TOK_AND_DGREAT: r.kind = CSG_REDIR_BOTH_APPEND; break;
        default:
            parse_set_err(ps, "syntax error: invalid redirection");
            return -1;
    }

    const csg_tok_t *target = peek(ps);
    if (target->type != CSG_TOK_WORD) {
        parse_set_err(ps, "syntax error: expected redirection target");
        return -1;
    }
    advance(ps);

    if (r.kind == CSG_REDIR_HEREDOC) {
        r.target = csg_str_dup(op->heredoc_body ? op->heredoc_body : "");
        r.heredoc_quoted = op->heredoc_quoted;
    } else {
        r.target = csg_str_dup(target->text ? target->text : "");
    }
    return add_redir(node, r);
}

static csg_ast_t *parse_list(csg_parse_state_t *ps, bool stop_on_rparen,
                             bool stop_on_dsemi, bool stop_on_kw);
static csg_ast_t *parse_and_or(csg_parse_state_t *ps);
static csg_ast_t *parse_pipeline(csg_parse_state_t *ps);
static csg_ast_t *parse_command(csg_parse_state_t *ps);

static int parse_trailing_redirs(csg_parse_state_t *ps, csg_ast_t *node) {
    while (is_redir_tok(peek(ps)->type)) {
        if (parse_redir(ps, node) != 0) return -1;
    }
    return 0;
}

static csg_ast_t *parse_subshell(csg_parse_state_t *ps) {
    advance(ps); /* ( */
    skip_newlines(ps);
    csg_ast_t *body = parse_list(ps, true, false, false);
    if (!body && ps->err) return NULL;
    skip_newlines(ps);
    if (peek(ps)->type != CSG_TOK_RPAREN) {
        csg_ast_free(body);
        parse_set_err(ps, "syntax error: expected ')'");
        return NULL;
    }
    advance(ps); /* ) */
    csg_ast_t *n = ast_new(CSG_AST_SUBSHELL);
    if (!n) {
        csg_ast_free(body);
        parse_set_err(ps, "parser: out of memory");
        return NULL;
    }
    n->as.group.body = body;
    if (parse_trailing_redirs(ps, n) != 0) {
        csg_ast_free(n);
        return NULL;
    }
    return n;
}

static csg_ast_t *parse_brace_group(csg_parse_state_t *ps) {
    advance(ps); /* { */
    skip_newlines(ps);
    csg_ast_t *body = parse_list(ps, false, false, true);
    if (!body && ps->err) return NULL;
    skip_newlines(ps);
    if (!is_word_eq(peek(ps), "}")) {
        csg_ast_free(body);
        parse_set_err(ps, "syntax error: expected '}'");
        return NULL;
    }
    advance(ps); /* } */
    csg_ast_t *n = ast_new(CSG_AST_BRACE);
    if (!n) {
        csg_ast_free(body);
        parse_set_err(ps, "parser: out of memory");
        return NULL;
    }
    n->as.group.body = body;
    if (parse_trailing_redirs(ps, n) != 0) {
        csg_ast_free(n);
        return NULL;
    }
    return n;
}

static csg_ast_t *parse_if(csg_parse_state_t *ps) {
    advance(ps); /* if */
    csg_ast_t *n = ast_new(CSG_AST_IF);
    if (!n) {
        parse_set_err(ps, "parser: out of memory");
        return NULL;
    }

    for (;;) {
        skip_newlines(ps);
        csg_ast_t *cond = parse_list(ps, false, false, true);
        if (!cond) {
            if (!ps->err) parse_set_err(ps, "syntax error: expected condition after if/elif");
            csg_ast_free(n);
            return NULL;
        }
        skip_newlines(ps);
        if (!is_word_eq(peek(ps), "then")) {
            csg_ast_free(cond);
            csg_ast_free(n);
            parse_set_err(ps, "syntax error: expected 'then'");
            return NULL;
        }
        advance(ps); /* then */
        skip_newlines(ps);
        csg_ast_t *body = parse_list(ps, false, false, true);
        if (!body && ps->err) {
            csg_ast_free(cond);
            csg_ast_free(n);
            return NULL;
        }

        csg_if_branch_t *nb = (csg_if_branch_t *)realloc(
            n->as.if_stmt.branches,
            (n->as.if_stmt.branch_count + 1) * sizeof(csg_if_branch_t));
        if (!nb) {
            csg_ast_free(cond);
            csg_ast_free(body);
            csg_ast_free(n);
            parse_set_err(ps, "parser: out of memory");
            return NULL;
        }
        n->as.if_stmt.branches = nb;
        n->as.if_stmt.branches[n->as.if_stmt.branch_count].cond = cond;
        n->as.if_stmt.branches[n->as.if_stmt.branch_count].body = body;
        n->as.if_stmt.branch_count++;

        skip_newlines(ps);
        if (is_word_eq(peek(ps), "elif")) {
            advance(ps);
            continue;
        }
        if (is_word_eq(peek(ps), "else")) {
            advance(ps);
            skip_newlines(ps);
            n->as.if_stmt.else_body = parse_list(ps, false, false, true);
            if (!n->as.if_stmt.else_body && ps->err) {
                csg_ast_free(n);
                return NULL;
            }
            skip_newlines(ps);
        }
        break;
    }

    if (!is_word_eq(peek(ps), "fi")) {
        csg_ast_free(n);
        parse_set_err(ps, "syntax error: expected 'fi'");
        return NULL;
    }
    advance(ps); /* fi */
    if (parse_trailing_redirs(ps, n) != 0) {
        csg_ast_free(n);
        return NULL;
    }
    return n;
}

static csg_ast_t *parse_for(csg_parse_state_t *ps) {
    advance(ps); /* for */
    const csg_tok_t *name = peek(ps);
    if (name->type != CSG_TOK_WORD || !name->text ||
        !csg_is_valid_ident(name->text, strlen(name->text))) {
        parse_set_err(ps, "syntax error: invalid identifier in 'for'");
        return NULL;
    }
    advance(ps);
    csg_ast_t *n = ast_new(CSG_AST_FOR);
    if (!n) {
        parse_set_err(ps, "parser: out of memory");
        return NULL;
    }
    n->as.for_stmt.var_name = csg_str_dup(name->text);

    skip_newlines(ps);
    if (is_word_eq(peek(ps), "in")) {
        advance(ps);
        n->as.for_stmt.has_in = true;
        while (peek(ps)->type == CSG_TOK_WORD) {
            const csg_tok_t *w = advance(ps);
            char **nw = (char **)realloc(
                n->as.for_stmt.words,
                (n->as.for_stmt.word_count + 1) * sizeof(char *));
            if (!nw) {
                csg_ast_free(n);
                parse_set_err(ps, "parser: out of memory");
                return NULL;
            }
            n->as.for_stmt.words = nw;
            n->as.for_stmt.words[n->as.for_stmt.word_count++] =
                csg_str_dup(w->text ? w->text : "");
        }
        if (peek(ps)->type == CSG_TOK_SEMI) advance(ps);
    } else if (peek(ps)->type == CSG_TOK_SEMI) {
        advance(ps);
    }
    skip_newlines(ps);
    if (!is_word_eq(peek(ps), "do")) {
        csg_ast_free(n);
        parse_set_err(ps, "syntax error: expected 'do'");
        return NULL;
    }
    advance(ps); /* do */
    skip_newlines(ps);
    n->as.for_stmt.body = parse_list(ps, false, false, true);
    if (!n->as.for_stmt.body && ps->err) {
        csg_ast_free(n);
        return NULL;
    }
    skip_newlines(ps);
    if (!is_word_eq(peek(ps), "done")) {
        csg_ast_free(n);
        parse_set_err(ps, "syntax error: expected 'done'");
        return NULL;
    }
    advance(ps); /* done */
    if (parse_trailing_redirs(ps, n) != 0) {
        csg_ast_free(n);
        return NULL;
    }
    return n;
}

static csg_ast_t *parse_while_until(csg_parse_state_t *ps, bool is_until) {
    advance(ps); /* while / until */
    skip_newlines(ps);
    csg_ast_t *cond = parse_list(ps, false, false, true);
    if (!cond) {
        if (!ps->err) parse_set_err(ps, "syntax error: expected loop condition");
        return NULL;
    }
    skip_newlines(ps);
    if (!is_word_eq(peek(ps), "do")) {
        csg_ast_free(cond);
        parse_set_err(ps, "syntax error: expected 'do'");
        return NULL;
    }
    advance(ps);
    skip_newlines(ps);
    csg_ast_t *body = parse_list(ps, false, false, true);
    if (!body && ps->err) {
        csg_ast_free(cond);
        return NULL;
    }
    skip_newlines(ps);
    if (!is_word_eq(peek(ps), "done")) {
        csg_ast_free(cond);
        csg_ast_free(body);
        parse_set_err(ps, "syntax error: expected 'done'");
        return NULL;
    }
    advance(ps);
    csg_ast_t *n = ast_new(is_until ? CSG_AST_UNTIL : CSG_AST_WHILE);
    if (!n) {
        csg_ast_free(cond);
        csg_ast_free(body);
        parse_set_err(ps, "parser: out of memory");
        return NULL;
    }
    n->as.loop.cond = cond;
    n->as.loop.body = body;
    if (parse_trailing_redirs(ps, n) != 0) {
        csg_ast_free(n);
        return NULL;
    }
    return n;
}

static csg_ast_t *parse_case(csg_parse_state_t *ps) {
    advance(ps); /* case */
    const csg_tok_t *w = peek(ps);
    if (w->type != CSG_TOK_WORD) {
        parse_set_err(ps, "syntax error: expected word after 'case'");
        return NULL;
    }
    advance(ps);
    csg_ast_t *n = ast_new(CSG_AST_CASE);
    if (!n) {
        parse_set_err(ps, "parser: out of memory");
        return NULL;
    }
    n->as.case_stmt.word = csg_str_dup(w->text ? w->text : "");
    skip_newlines(ps);
    if (!is_word_eq(peek(ps), "in")) {
        csg_ast_free(n);
        parse_set_err(ps, "syntax error: expected 'in' in case statement");
        return NULL;
    }
    advance(ps);
    skip_newlines(ps);

    while (!is_word_eq(peek(ps), "esac") && peek(ps)->type != CSG_TOK_EOF) {
        if (peek(ps)->type == CSG_TOK_LPAREN) advance(ps);
        csg_case_item_t item;
        memset(&item, 0, sizeof(item));

        while (peek(ps)->type == CSG_TOK_WORD) {
            const csg_tok_t *pat = advance(ps);
            char **np = (char **)realloc(
                item.patterns, (item.pattern_count + 1) * sizeof(char *));
            if (!np) {
                for (size_t i = 0; i < item.pattern_count; i++) free(item.patterns[i]);
                free(item.patterns);
                csg_ast_free(n);
                parse_set_err(ps, "parser: out of memory");
                return NULL;
            }
            item.patterns = np;
            item.patterns[item.pattern_count++] =
                csg_str_dup(pat->text ? pat->text : "");
            if (peek(ps)->type == CSG_TOK_PIPE) {
                advance(ps);
                continue;
            }
            break;
        }
        if (peek(ps)->type != CSG_TOK_RPAREN) {
            for (size_t i = 0; i < item.pattern_count; i++) free(item.patterns[i]);
            free(item.patterns);
            csg_ast_free(n);
            parse_set_err(ps, "syntax error: expected ')' in case pattern");
            return NULL;
        }
        advance(ps); /* ) */
        skip_newlines(ps);
        item.body = parse_list(ps, false, true, true);
        if (!item.body && ps->err) {
            for (size_t i = 0; i < item.pattern_count; i++) free(item.patterns[i]);
            free(item.patterns);
            csg_ast_free(n);
            return NULL;
        }
        csg_case_item_t *ni = (csg_case_item_t *)realloc(
            n->as.case_stmt.items,
            (n->as.case_stmt.item_count + 1) * sizeof(csg_case_item_t));
        if (!ni) {
            for (size_t i = 0; i < item.pattern_count; i++) free(item.patterns[i]);
            free(item.patterns);
            csg_ast_free(item.body);
            csg_ast_free(n);
            parse_set_err(ps, "parser: out of memory");
            return NULL;
        }
        n->as.case_stmt.items = ni;
        n->as.case_stmt.items[n->as.case_stmt.item_count++] = item;

        skip_newlines(ps);
        if (peek(ps)->type == CSG_TOK_DSEMI) {
            advance(ps);
            skip_newlines(ps);
        } else {
            break;
        }
    }

    if (!is_word_eq(peek(ps), "esac")) {
        csg_ast_free(n);
        parse_set_err(ps, "syntax error: expected 'esac'");
        return NULL;
    }
    advance(ps); /* esac */
    if (parse_trailing_redirs(ps, n) != 0) {
        csg_ast_free(n);
        return NULL;
    }
    return n;
}

static csg_ast_t *parse_funcdef(csg_parse_state_t *ps, const char *name) {
    skip_newlines(ps);
    csg_ast_t *body = parse_command(ps);
    if (!body) {
        if (!ps->err) parse_set_err(ps, "syntax error: expected function body");
        return NULL;
    }
    csg_ast_t *n = ast_new(CSG_AST_FUNCDEF);
    if (!n) {
        csg_ast_free(body);
        parse_set_err(ps, "parser: out of memory");
        return NULL;
    }
    n->as.funcdef.name = csg_str_dup(name);
    n->as.funcdef.body = body;
    return n;
}

static csg_ast_t *parse_simple(csg_parse_state_t *ps) {
    csg_ast_t *n = ast_new(CSG_AST_SIMPLE);
    if (!n) {
        parse_set_err(ps, "parser: out of memory");
        return NULL;
    }
    bool saw_word = false;
    bool in_dbl_bracket = false;

    for (;;) {
        const csg_tok_t *t = peek(ps);
        if (in_dbl_bracket) {
            if (is_word_eq(t, "]]")) {
                advance(ps);
                char **nw = (char **)realloc(
                    n->as.simple.words, (n->as.simple.word_count + 1) * sizeof(char *));
                if (!nw) {
                    csg_ast_free(n);
                    parse_set_err(ps, "parser: out of memory");
                    return NULL;
                }
                n->as.simple.words = nw;
                n->as.simple.words[n->as.simple.word_count++] = csg_str_dup("]]");
                in_dbl_bracket = false;
                continue;
            }
            if (t->type == CSG_TOK_WORD || t->type == CSG_TOK_AND_IF ||
                t->type == CSG_TOK_OR_IF || t->type == CSG_TOK_LPAREN ||
                t->type == CSG_TOK_RPAREN || t->type == CSG_TOK_LESS ||
                t->type == CSG_TOK_GREAT) {
                advance(ps);
                char **nw = (char **)realloc(
                    n->as.simple.words, (n->as.simple.word_count + 1) * sizeof(char *));
                if (!nw) {
                    csg_ast_free(n);
                    parse_set_err(ps, "parser: out of memory");
                    return NULL;
                }
                n->as.simple.words = nw;
                n->as.simple.words[n->as.simple.word_count++] =
                    csg_str_dup(t->text ? t->text : "");
                continue;
            }
            break;
        }
        if (is_redir_tok(t->type)) {
            if (parse_redir(ps, n) != 0) {
                csg_ast_free(n);
                return NULL;
            }
            continue;
        }
        if (t->type != CSG_TOK_WORD) break;
        if (!saw_word && is_end_keyword(t)) break;

        if (!saw_word) {
            char *aname = NULL;
            char *aval = NULL;
            bool aapp = false;
            if (parse_check_assignment(t->text, &aname, &aval, &aapp)) {
                advance(ps);
                csg_assign_t *na = (csg_assign_t *)realloc(
                    n->as.simple.assigns,
                    (n->as.simple.assign_count + 1) * sizeof(csg_assign_t));
                if (!na) {
                    free(aname);
                    free(aval);
                    csg_ast_free(n);
                    parse_set_err(ps, "parser: out of memory");
                    return NULL;
                }
                n->as.simple.assigns = na;
                csg_assign_t *a = &n->as.simple.assigns[n->as.simple.assign_count++];
                a->name = aname;
                a->value = aval;
                a->append = aapp;
                continue;
            }
        }

        saw_word = true;
        if (n->as.simple.word_count == 0 && is_word_eq(t, "[[")) {
            in_dbl_bracket = true;
        }
        advance(ps);
        char **nw = (char **)realloc(
            n->as.simple.words, (n->as.simple.word_count + 1) * sizeof(char *));
        if (!nw) {
            csg_ast_free(n);
            parse_set_err(ps, "parser: out of memory");
            return NULL;
        }
        n->as.simple.words = nw;
        n->as.simple.words[n->as.simple.word_count++] =
            csg_str_dup(t->text ? t->text : "");
    }

    if (n->as.simple.word_count == 0 && n->as.simple.assign_count == 0 &&
        n->redir_count == 0) {
        csg_ast_free(n);
        return NULL;
    }
    return n;
}

static csg_ast_t *parse_command(csg_parse_state_t *ps) {
    if (ps->depth >= ps->max_depth) {
        parse_set_err(ps, "syntax error: maximum AST nesting depth exceeded");
        return NULL;
    }
    ps->depth++;
    csg_ast_t *res = NULL;
    const csg_tok_t *t = peek(ps);

    if (t->type == CSG_TOK_LPAREN) {
        res = parse_subshell(ps);
    } else if (is_word_eq(t, "{")) {
        res = parse_brace_group(ps);
    } else if (is_word_eq(t, "if")) {
        res = parse_if(ps);
    } else if (is_word_eq(t, "for")) {
        res = parse_for(ps);
    } else if (is_word_eq(t, "while")) {
        res = parse_while_until(ps, false);
    } else if (is_word_eq(t, "until")) {
        res = parse_while_until(ps, true);
    } else if (is_word_eq(t, "case")) {
        res = parse_case(ps);
    } else if (is_word_eq(t, "function")) {
        advance(ps);
        const csg_tok_t *nm = peek(ps);
        if (nm->type != CSG_TOK_WORD || !nm->text ||
            !csg_is_valid_ident(nm->text, strlen(nm->text))) {
            parse_set_err(ps, "syntax error: expected function name");
        } else {
            char *fname = csg_str_dup(nm->text);
            advance(ps);
            if (peek(ps)->type == CSG_TOK_LPAREN &&
                peek_at(ps, 1)->type == CSG_TOK_RPAREN) {
                advance(ps);
                advance(ps);
            }
            res = parse_funcdef(ps, fname);
            free(fname);
        }
    } else if (t->type == CSG_TOK_WORD && t->text &&
               csg_is_valid_ident(t->text, strlen(t->text)) &&
               peek_at(ps, 1)->type == CSG_TOK_LPAREN &&
               peek_at(ps, 2)->type == CSG_TOK_RPAREN) {
        char *fname = csg_str_dup(t->text);
        advance(ps); /* name */
        advance(ps); /* ( */
        advance(ps); /* ) */
        res = parse_funcdef(ps, fname);
        free(fname);
    } else {
        res = parse_simple(ps);
    }

    ps->depth--;
    return res;
}

static csg_ast_t *parse_pipeline(csg_parse_state_t *ps) {
    bool negated = false;
    while (is_word_eq(peek(ps), "!")) {
        negated = !negated;
        advance(ps);
    }

    csg_ast_t *first = parse_command(ps);
    if (!first) {
        if (negated && !ps->err) {
            parse_set_err(ps, "syntax error: expected command after '!'");
        }
        return NULL;
    }

    if (peek(ps)->type != CSG_TOK_PIPE && !negated) {
        return first;
    }

    csg_ast_t *p = ast_new(CSG_AST_PIPELINE);
    if (!p) {
        csg_ast_free(first);
        parse_set_err(ps, "parser: out of memory");
        return NULL;
    }
    p->as.pipeline.negated = negated;
    p->as.pipeline.cmds = (csg_ast_t **)malloc(sizeof(csg_ast_t *));
    if (!p->as.pipeline.cmds) {
        csg_ast_free(first);
        csg_ast_free(p);
        parse_set_err(ps, "parser: out of memory");
        return NULL;
    }
    p->as.pipeline.cmds[0] = first;
    p->as.pipeline.count = 1;

    while (peek(ps)->type == CSG_TOK_PIPE) {
        advance(ps);
        skip_newlines(ps);
        csg_ast_t *next = parse_command(ps);
        if (!next) {
            if (!ps->err) parse_set_err(ps, "syntax error: expected command after '|'");
            csg_ast_free(p);
            return NULL;
        }
        csg_ast_t **nc = (csg_ast_t **)realloc(
            p->as.pipeline.cmds, (p->as.pipeline.count + 1) * sizeof(csg_ast_t *));
        if (!nc) {
            csg_ast_free(next);
            csg_ast_free(p);
            parse_set_err(ps, "parser: out of memory");
            return NULL;
        }
        p->as.pipeline.cmds = nc;
        p->as.pipeline.cmds[p->as.pipeline.count++] = next;
    }
    return p;
}

static csg_ast_t *parse_and_or(csg_parse_state_t *ps) {
    csg_ast_t *left = parse_pipeline(ps);
    if (!left) return NULL;

    while (peek(ps)->type == CSG_TOK_AND_IF || peek(ps)->type == CSG_TOK_OR_IF) {
        bool is_or = (advance(ps)->type == CSG_TOK_OR_IF);
        skip_newlines(ps);
        csg_ast_t *right = parse_pipeline(ps);
        if (!right) {
            if (!ps->err) parse_set_err(ps, "syntax error: expected command after &&/||");
            csg_ast_free(left);
            return NULL;
        }
        csg_ast_t *node = ast_new(CSG_AST_AND_OR);
        if (!node) {
            csg_ast_free(left);
            csg_ast_free(right);
            parse_set_err(ps, "parser: out of memory");
            return NULL;
        }
        node->as.and_or.left = left;
        node->as.and_or.right = right;
        node->as.and_or.is_or = is_or;
        left = node;
    }
    return left;
}

static csg_ast_t *parse_list(csg_parse_state_t *ps, bool stop_on_rparen,
                             bool stop_on_dsemi, bool stop_on_kw) {
    csg_ast_t *list = ast_new(CSG_AST_LIST);
    if (!list) {
        parse_set_err(ps, "parser: out of memory");
        return NULL;
    }

    for (;;) {
        skip_newlines(ps);
        const csg_tok_t *t = peek(ps);
        if (t->type == CSG_TOK_EOF) break;
        if (stop_on_rparen && t->type == CSG_TOK_RPAREN) break;
        if (stop_on_dsemi && t->type == CSG_TOK_DSEMI) break;
        if (stop_on_kw && is_end_keyword(t)) break;

        csg_ast_t *item = parse_and_or(ps);
        if (!item) {
            if (ps->err) {
                csg_ast_free(list);
                return NULL;
            }
            break;
        }
        bool bg = false;
        if (peek(ps)->type == CSG_TOK_AMP) {
            bg = true;
            advance(ps);
        } else if (peek(ps)->type == CSG_TOK_SEMI) {
            advance(ps);
        }

        size_t nc = list->as.list.count + 1;
        csg_ast_t **ni = (csg_ast_t **)realloc(
            list->as.list.items, nc * sizeof(csg_ast_t *));
        bool *nb = (bool *)realloc(list->as.list.background, nc * sizeof(bool));
        if (!ni || !nb) {
            if (ni) list->as.list.items = ni;
            if (nb) list->as.list.background = nb;
            csg_ast_free(item);
            csg_ast_free(list);
            parse_set_err(ps, "parser: out of memory");
            return NULL;
        }
        list->as.list.items = ni;
        list->as.list.background = nb;
        list->as.list.items[list->as.list.count] = item;
        list->as.list.background[list->as.list.count] = bg;
        list->as.list.count = nc;

        t = peek(ps);
        if (t->type == CSG_TOK_NEWLINE) {
            skip_newlines(ps);
        } else if (stop_on_rparen && t->type == CSG_TOK_RPAREN) {
            break;
        } else if (stop_on_dsemi && t->type == CSG_TOK_DSEMI) {
            break;
        } else if (stop_on_kw && is_end_keyword(t)) {
            break;
        }
    }

    if (list->as.list.count == 0) {
        csg_ast_free(list);
        return NULL;
    }
    return list;
}

csg_ast_t *csg_bash_parse(const csg_tok_vec_t *tokens,
                          size_t max_depth,
                          char **err_out) {
    if (err_out) *err_out = NULL;
    if (!tokens || tokens->len == 0) return NULL;

    csg_parse_state_t ps;
    memset(&ps, 0, sizeof(ps));
    ps.tv = tokens;
    ps.pos = 0;
    ps.depth = 0;
    ps.max_depth = max_depth ? max_depth : 64;

    csg_ast_t *root = parse_list(&ps, false, false, false);
    if (ps.err) {
        csg_ast_free(root);
        if (err_out) *err_out = ps.err;
        else free(ps.err);
        return NULL;
    }
    skip_newlines(&ps);
    if (peek(&ps)->type != CSG_TOK_EOF) {
        csg_ast_free(root);
        if (err_out) *err_out = csg_str_dup("syntax error: unexpected token");
        return NULL;
    }
    return root;
}

static void redirs_free(csg_redir_t *r, size_t n) {
    for (size_t i = 0; i < n; i++) free(r[i].target);
    free(r);
}

void csg_ast_free(csg_ast_t *node) {
    if (!node) return;
    redirs_free(node->redirs, node->redir_count);
    switch (node->type) {
        case CSG_AST_LIST:
            for (size_t i = 0; i < node->as.list.count; i++) {
                csg_ast_free(node->as.list.items[i]);
            }
            free(node->as.list.items);
            free(node->as.list.background);
            break;
        case CSG_AST_AND_OR:
            csg_ast_free(node->as.and_or.left);
            csg_ast_free(node->as.and_or.right);
            break;
        case CSG_AST_PIPELINE:
            for (size_t i = 0; i < node->as.pipeline.count; i++) {
                csg_ast_free(node->as.pipeline.cmds[i]);
            }
            free(node->as.pipeline.cmds);
            break;
        case CSG_AST_SIMPLE:
            for (size_t i = 0; i < node->as.simple.assign_count; i++) {
                free(node->as.simple.assigns[i].name);
                free(node->as.simple.assigns[i].value);
            }
            free(node->as.simple.assigns);
            for (size_t i = 0; i < node->as.simple.word_count; i++) {
                free(node->as.simple.words[i]);
            }
            free(node->as.simple.words);
            break;
        case CSG_AST_SUBSHELL:
        case CSG_AST_BRACE:
            csg_ast_free(node->as.group.body);
            break;
        case CSG_AST_IF:
            for (size_t i = 0; i < node->as.if_stmt.branch_count; i++) {
                csg_ast_free(node->as.if_stmt.branches[i].cond);
                csg_ast_free(node->as.if_stmt.branches[i].body);
            }
            free(node->as.if_stmt.branches);
            csg_ast_free(node->as.if_stmt.else_body);
            break;
        case CSG_AST_FOR:
            free(node->as.for_stmt.var_name);
            for (size_t i = 0; i < node->as.for_stmt.word_count; i++) {
                free(node->as.for_stmt.words[i]);
            }
            free(node->as.for_stmt.words);
            csg_ast_free(node->as.for_stmt.body);
            break;
        case CSG_AST_WHILE:
        case CSG_AST_UNTIL:
            csg_ast_free(node->as.loop.cond);
            csg_ast_free(node->as.loop.body);
            break;
        case CSG_AST_CASE:
            free(node->as.case_stmt.word);
            for (size_t i = 0; i < node->as.case_stmt.item_count; i++) {
                csg_case_item_t *it = &node->as.case_stmt.items[i];
                for (size_t j = 0; j < it->pattern_count; j++) {
                    free(it->patterns[j]);
                }
                free(it->patterns);
                csg_ast_free(it->body);
            }
            free(node->as.case_stmt.items);
            break;
        case CSG_AST_FUNCDEF:
            free(node->as.funcdef.name);
            csg_ast_free(node->as.funcdef.body);
            break;
    }
    free(node);
}

csg_ast_t *csg_ast_clone(const csg_ast_t *node) {
    if (!node) return NULL;
    csg_ast_t *c = ast_new(node->type);
    if (!c) return NULL;
    if (node->redir_count > 0) {
        c->redirs = (csg_redir_t *)calloc(node->redir_count, sizeof(csg_redir_t));
        if (!c->redirs) {
            free(c);
            return NULL;
        }
        c->redir_count = node->redir_count;
        for (size_t i = 0; i < node->redir_count; i++) {
            c->redirs[i].kind = node->redirs[i].kind;
            c->redirs[i].fd = node->redirs[i].fd;
            c->redirs[i].heredoc_quoted = node->redirs[i].heredoc_quoted;
            c->redirs[i].target = node->redirs[i].target
                                      ? csg_str_dup(node->redirs[i].target)
                                      : NULL;
        }
    }
    switch (node->type) {
        case CSG_AST_LIST:
            if (node->as.list.count > 0) {
                c->as.list.count = node->as.list.count;
                c->as.list.items = (csg_ast_t **)calloc(c->as.list.count, sizeof(csg_ast_t *));
                c->as.list.background = (bool *)calloc(c->as.list.count, sizeof(bool));
                for (size_t i = 0; i < c->as.list.count; i++) {
                    c->as.list.items[i] = csg_ast_clone(node->as.list.items[i]);
                    c->as.list.background[i] = node->as.list.background[i];
                }
            }
            break;
        case CSG_AST_AND_OR:
            c->as.and_or.left = csg_ast_clone(node->as.and_or.left);
            c->as.and_or.right = csg_ast_clone(node->as.and_or.right);
            c->as.and_or.is_or = node->as.and_or.is_or;
            break;
        case CSG_AST_PIPELINE:
            if (node->as.pipeline.count > 0) {
                c->as.pipeline.count = node->as.pipeline.count;
                c->as.pipeline.negated = node->as.pipeline.negated;
                c->as.pipeline.cmds = (csg_ast_t **)calloc(c->as.pipeline.count, sizeof(csg_ast_t *));
                for (size_t i = 0; i < c->as.pipeline.count; i++) {
                    c->as.pipeline.cmds[i] = csg_ast_clone(node->as.pipeline.cmds[i]);
                }
            }
            break;
        case CSG_AST_SIMPLE:
            if (node->as.simple.assign_count > 0) {
                c->as.simple.assign_count = node->as.simple.assign_count;
                c->as.simple.assigns = (csg_assign_t *)calloc(c->as.simple.assign_count, sizeof(csg_assign_t));
                for (size_t i = 0; i < c->as.simple.assign_count; i++) {
                    c->as.simple.assigns[i].name = csg_str_dup(node->as.simple.assigns[i].name);
                    c->as.simple.assigns[i].value = csg_str_dup(node->as.simple.assigns[i].value);
                    c->as.simple.assigns[i].append = node->as.simple.assigns[i].append;
                }
            }
            if (node->as.simple.word_count > 0) {
                c->as.simple.word_count = node->as.simple.word_count;
                c->as.simple.words = (char **)calloc(c->as.simple.word_count, sizeof(char *));
                for (size_t i = 0; i < c->as.simple.word_count; i++) {
                    c->as.simple.words[i] = csg_str_dup(node->as.simple.words[i]);
                }
            }
            break;
        case CSG_AST_SUBSHELL:
        case CSG_AST_BRACE:
            c->as.group.body = csg_ast_clone(node->as.group.body);
            break;
        case CSG_AST_IF:
            if (node->as.if_stmt.branch_count > 0) {
                c->as.if_stmt.branch_count = node->as.if_stmt.branch_count;
                c->as.if_stmt.branches = (csg_if_branch_t *)calloc(c->as.if_stmt.branch_count, sizeof(csg_if_branch_t));
                for (size_t i = 0; i < c->as.if_stmt.branch_count; i++) {
                    c->as.if_stmt.branches[i].cond = csg_ast_clone(node->as.if_stmt.branches[i].cond);
                    c->as.if_stmt.branches[i].body = csg_ast_clone(node->as.if_stmt.branches[i].body);
                }
            }
            c->as.if_stmt.else_body = csg_ast_clone(node->as.if_stmt.else_body);
            break;
        case CSG_AST_FOR:
            c->as.for_stmt.var_name = csg_str_dup(node->as.for_stmt.var_name);
            c->as.for_stmt.has_in = node->as.for_stmt.has_in;
            if (node->as.for_stmt.word_count > 0) {
                c->as.for_stmt.word_count = node->as.for_stmt.word_count;
                c->as.for_stmt.words = (char **)calloc(c->as.for_stmt.word_count, sizeof(char *));
                for (size_t i = 0; i < c->as.for_stmt.word_count; i++) {
                    c->as.for_stmt.words[i] = csg_str_dup(node->as.for_stmt.words[i]);
                }
            }
            c->as.for_stmt.body = csg_ast_clone(node->as.for_stmt.body);
            break;
        case CSG_AST_WHILE:
        case CSG_AST_UNTIL:
            c->as.loop.cond = csg_ast_clone(node->as.loop.cond);
            c->as.loop.body = csg_ast_clone(node->as.loop.body);
            break;
        case CSG_AST_CASE:
            c->as.case_stmt.word = csg_str_dup(node->as.case_stmt.word);
            if (node->as.case_stmt.item_count > 0) {
                c->as.case_stmt.item_count = node->as.case_stmt.item_count;
                c->as.case_stmt.items = (csg_case_item_t *)calloc(c->as.case_stmt.item_count, sizeof(csg_case_item_t));
                for (size_t i = 0; i < c->as.case_stmt.item_count; i++) {
                    const csg_case_item_t *src = &node->as.case_stmt.items[i];
                    csg_case_item_t *dst = &c->as.case_stmt.items[i];
                    dst->pattern_count = src->pattern_count;
                    if (src->pattern_count > 0) {
                        dst->patterns = (char **)calloc(src->pattern_count, sizeof(char *));
                        for (size_t j = 0; j < src->pattern_count; j++) {
                            dst->patterns[j] = csg_str_dup(src->patterns[j]);
                        }
                    }
                    dst->body = csg_ast_clone(src->body);
                }
            }
            break;
        case CSG_AST_FUNCDEF:
            c->as.funcdef.name = csg_str_dup(node->as.funcdef.name);
            c->as.funcdef.body = csg_ast_clone(node->as.funcdef.body);
            break;
    }
    return c;
}
