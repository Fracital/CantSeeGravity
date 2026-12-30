/*
 * csg_bash_eval.c - Pure C11 evaluator, expander, arithmetic engine,
 * glob matcher, and builtins for CantSeeGravity shell engine.
 */
#include "csg_bash.h"
#include "csg_dusk_vfs.h"

#include <ctype.h>
#include <inttypes.h>
#include <limits.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

/* ------------------------------------------------------------------------- */
/* String and buffer utilities                                               */
/* ------------------------------------------------------------------------- */

char *csg_str_ndup(const char *s, size_t n) {
    char *p = (char *)malloc(n + 1);
    if (!p) return NULL;
    if (n > 0 && s) memcpy(p, s, n);
    p[n] = '\0';
    return p;
}

char *csg_str_dup(const char *s) {
    if (!s) return csg_str_ndup("", 0);
    return csg_str_ndup(s, strlen(s));
}

int csg_str_casecmp(const char *a, const char *b) {
    while (*a && *b) {
        int ca = tolower((unsigned char)*a);
        int cb = tolower((unsigned char)*b);
        if (ca != cb) return ca - cb;
        a++;
        b++;
    }
    return tolower((unsigned char)*a) - tolower((unsigned char)*b);
}

bool csg_is_valid_ident(const char *s, size_t n) {
    if (!s || n == 0) return false;
    if (!(isalpha((unsigned char)s[0]) || s[0] == '_')) return false;
    for (size_t i = 1; i < n; i++) {
        if (!(isalnum((unsigned char)s[i]) || s[i] == '_')) return false;
    }
    return true;
}

void csg_sbuf_init(csg_sbuf_t *b, size_t max_bytes) {
    b->data = NULL;
    b->len = 0;
    b->cap = 0;
    b->max_bytes = max_bytes ? max_bytes : (4u * 1024u * 1024u);
    b->truncated = false;
    b->oom = false;
}

void csg_sbuf_free(csg_sbuf_t *b) {
    if (!b) return;
    free(b->data);
    b->data = NULL;
    b->len = 0;
    b->cap = 0;
}

int csg_sbuf_reserve(csg_sbuf_t *b, size_t extra) {
    if (b->oom) return -1;
    if (extra > SIZE_MAX - b->len - 1) {
        b->oom = true;
        return -1;
    }
    size_t need = b->len + extra + 1;
    if (need <= b->cap) return 0;
    size_t ncap = b->cap ? b->cap : 64;
    while (ncap < need) {
        if (ncap > SIZE_MAX / 2) {
            ncap = need;
            break;
        }
        ncap *= 2;
    }
    char *nd = (char *)realloc(b->data, ncap);
    if (!nd) {
        b->oom = true;
        return -1;
    }
    b->data = nd;
    b->cap = ncap;
    return 0;
}

int csg_sbuf_append(csg_sbuf_t *b, const char *s, size_t n) {
    if (n == 0) return 0;
    if (b->len >= b->max_bytes) {
        b->truncated = true;
        return -1;
    }
    size_t avail = b->max_bytes - b->len;
    if (n > avail) {
        n = avail;
        b->truncated = true;
    }
    if (csg_sbuf_reserve(b, n) != 0) return -1;
    memcpy(b->data + b->len, s, n);
    b->len += n;
    b->data[b->len] = '\0';
    return b->truncated ? -1 : 0;
}

int csg_sbuf_append_str(csg_sbuf_t *b, const char *s) {
    if (!s) return 0;
    return csg_sbuf_append(b, s, strlen(s));
}

int csg_sbuf_append_char(csg_sbuf_t *b, char c) {
    return csg_sbuf_append(b, &c, 1);
}

char *csg_sbuf_take(csg_sbuf_t *b, size_t *out_len) {
    if (out_len) *out_len = b->len;
    if (!b->data) {
        char *empty = csg_str_ndup("", 0);
        return empty;
    }
    char *res = b->data;
    b->data = NULL;
    b->len = 0;
    b->cap = 0;
    return res;
}

/* Tracked allocations for DoS protection. */
void *csg_bash_malloc(csg_bash_t *sh, size_t n) {
    if (sh) {
        if (sh->alloc_count >= sh->limits.max_allocs) {
            sh->limit_hit = true;
            return NULL;
        }
        sh->alloc_count++;
    }
    return malloc(n ? n : 1);
}

void *csg_bash_calloc(csg_bash_t *sh, size_t count, size_t size) {
    if (sh) {
        if (sh->alloc_count >= sh->limits.max_allocs) {
            sh->limit_hit = true;
            return NULL;
        }
        sh->alloc_count++;
    }
    return calloc(count ? count : 1, size ? size : 1);
}

void *csg_bash_realloc(csg_bash_t *sh, void *p, size_t n) {
    if (sh && !p) {
        if (sh->alloc_count >= sh->limits.max_allocs) {
            sh->limit_hit = true;
            return NULL;
        }
        sh->alloc_count++;
    }
    return realloc(p, n ? n : 1);
}

void csg_bash_free(void *p) {
    free(p);
}

/* ------------------------------------------------------------------------- */
/* Lifecycle & environment                                                   */
/* ------------------------------------------------------------------------- */

void csg_bash_limits_default(csg_bash_limits_t *lim) {
    lim->max_ast_depth = 64;
    lim->max_recursion_depth = 32;
    lim->max_cmd_sub_depth = 16;
    lim->max_loop_iters = 10000;
    lim->max_output_bytes = 4u * 1024u * 1024u;
    lim->max_allocs = 500000;
}

static int var_set_internal(csg_bash_t *sh, const char *key, const char *val,
                            bool set_export, bool export_val, bool make_local) {
    if (!sh || !key) return -1;
    if (make_local) {
        /* Always check if variable already exists at current scope_depth. */
        for (size_t i = sh->var_len; i > 0; i--) {
            csg_var_t *v = &sh->vars[i - 1];
            if (v->scope_depth == sh->scope_depth && strcmp(v->key, key) == 0) {
                char *nv = csg_str_dup(val ? val : "");
                if (!nv) return -1;
                free(v->val);
                v->val = nv;
                if (set_export) v->exported = export_val;
                return 0;
            }
        }
        if (sh->var_len == sh->var_cap) {
            size_t ncap = sh->var_cap ? sh->var_cap * 2 : 32;
            csg_var_t *nv = (csg_var_t *)realloc(sh->vars, ncap * sizeof(csg_var_t));
            if (!nv) return -1;
            sh->vars = nv;
            sh->var_cap = ncap;
        }
        csg_var_t *v = &sh->vars[sh->var_len++];
        v->key = csg_str_dup(key);
        v->val = csg_str_dup(val ? val : "");
        v->exported = set_export ? export_val : false;
        v->scope_depth = sh->scope_depth;
        return 0;
    }

    /* Update innermost existing binding if any. */
    for (size_t i = sh->var_len; i > 0; i--) {
        csg_var_t *v = &sh->vars[i - 1];
        if (strcmp(v->key, key) == 0) {
            char *nv = csg_str_dup(val ? val : "");
            if (!nv) return -1;
            free(v->val);
            v->val = nv;
            if (set_export) v->exported = export_val;
            return 0;
        }
    }
    if (sh->var_len == sh->var_cap) {
        size_t ncap = sh->var_cap ? sh->var_cap * 2 : 32;
        csg_var_t *nv = (csg_var_t *)realloc(sh->vars, ncap * sizeof(csg_var_t));
        if (!nv) return -1;
        sh->vars = nv;
        sh->var_cap = ncap;
    }
    csg_var_t *v = &sh->vars[sh->var_len++];
    v->key = csg_str_dup(key);
    v->val = csg_str_dup(val ? val : "");
    v->exported = set_export ? export_val : false;
    v->scope_depth = 0;
    return 0;
}

static void var_pop_scope(csg_bash_t *sh, int depth) {
    size_t out = 0;
    for (size_t i = 0; i < sh->var_len; i++) {
        if (sh->vars[i].scope_depth >= depth) {
            free(sh->vars[i].key);
            free(sh->vars[i].val);
        } else {
            sh->vars[out++] = sh->vars[i];
        }
    }
    sh->var_len = out;
}

static const char *var_get(const csg_bash_t *sh, const char *key) {
    if (!sh || !key) return NULL;
    for (size_t i = sh->var_len; i > 0; i--) {
        if (strcmp(sh->vars[i - 1].key, key) == 0) {
            return sh->vars[i - 1].val;
        }
    }
    return NULL;
}

csg_bash_t *csg_bash_create(struct csg_dusk_vfs *vfs) {
    csg_bash_t *sh = (csg_bash_t *)calloc(1, sizeof(csg_bash_t));
    if (!sh) return NULL;
    sh->vfs = vfs;
    sh->pid = 1000u;
    sh->cwd = csg_str_dup(vfs && csg_vfs_get_cwd(vfs) ? csg_vfs_get_cwd(vfs) : "/");
    sh->arg0 = csg_str_dup("bash");
    csg_bash_limits_default(&sh->limits);

    var_set_internal(sh, "HOME", "/home/user", true, true, false);
    var_set_internal(sh, "PWD", sh->cwd, true, true, false);
    var_set_internal(sh, "PATH", "/bin:/usr/bin", true, true, false);
    var_set_internal(sh, "SHELL", "/bin/dusk-sh", true, true, false);
    var_set_internal(sh, "TERM", "xterm-256color", true, true, false);
    var_set_internal(sh, "USER", "user", true, true, false);
    var_set_internal(sh, "IFS", " \t\n", false, false, false);
    return sh;
}

void csg_bash_destroy(csg_bash_t *sh) {
    if (!sh) return;
    free(sh->cwd);
    free(sh->arg0);
    for (size_t i = 0; i < sh->var_len; i++) {
        free(sh->vars[i].key);
        free(sh->vars[i].val);
    }
    free(sh->vars);
    for (size_t i = 0; i < sh->func_len; i++) {
        free(sh->funcs[i].name);
        csg_ast_free(sh->funcs[i].body);
    }
    free(sh->funcs);
    for (size_t i = 0; i < sh->alias_len; i++) {
        free(sh->aliases[i].name);
        free(sh->aliases[i].value);
    }
    free(sh->aliases);
    for (size_t i = 0; i < sh->hist_len; i++) {
        free(sh->history[i]);
    }
    free(sh->history);
    for (size_t i = 0; i < sh->pos_argc; i++) {
        free(sh->pos_args[i]);
    }
    free(sh->pos_args);
    free(sh);
}

static csg_bash_t *bash_clone_subshell(const csg_bash_t *src) {
    csg_bash_t *sub = (csg_bash_t *)calloc(1, sizeof(csg_bash_t));
    if (!sub) return NULL;
    sub->vfs = src->vfs;
    sub->ext_cmd = src->ext_cmd;
    sub->ext_ctx = src->ext_ctx;
    sub->cwd = csg_str_dup(src->cwd);
    sub->arg0 = csg_str_dup(src->arg0);
    sub->last_status = src->last_status;
    sub->pid = src->pid;
    sub->scope_depth = src->scope_depth;
    sub->opt_e = src->opt_e;
    sub->opt_u = src->opt_u;
    sub->opt_x = src->opt_x;
    sub->opt_pipefail = src->opt_pipefail;
    sub->opt_noglob = src->opt_noglob;
    sub->recursion_depth = src->recursion_depth;
    sub->cmd_sub_depth = src->cmd_sub_depth;
    sub->alloc_count = src->alloc_count;
    sub->limits = src->limits;

    if (src->var_len > 0) {
        sub->vars = (csg_var_t *)calloc(src->var_len, sizeof(csg_var_t));
        sub->var_cap = src->var_len;
        sub->var_len = src->var_len;
        for (size_t i = 0; i < src->var_len; i++) {
            sub->vars[i].key = csg_str_dup(src->vars[i].key);
            sub->vars[i].val = csg_str_dup(src->vars[i].val);
            sub->vars[i].exported = src->vars[i].exported;
            sub->vars[i].scope_depth = src->vars[i].scope_depth;
        }
    }
    if (src->func_len > 0) {
        sub->funcs = (csg_func_t *)calloc(src->func_len, sizeof(csg_func_t));
        sub->func_cap = src->func_len;
        sub->func_len = src->func_len;
        for (size_t i = 0; i < src->func_len; i++) {
            sub->funcs[i].name = csg_str_dup(src->funcs[i].name);
            sub->funcs[i].body = csg_ast_clone(src->funcs[i].body);
        }
    }
    if (src->alias_len > 0) {
        sub->aliases = (csg_alias_t *)calloc(src->alias_len, sizeof(csg_alias_t));
        sub->alias_cap = src->alias_len;
        sub->alias_len = src->alias_len;
        for (size_t i = 0; i < src->alias_len; i++) {
            sub->aliases[i].name = csg_str_dup(src->aliases[i].name);
            sub->aliases[i].value = csg_str_dup(src->aliases[i].value);
        }
    }
    if (src->pos_argc > 0) {
        sub->pos_args = (char **)calloc(src->pos_argc, sizeof(char *));
        sub->pos_argc = src->pos_argc;
        for (size_t i = 0; i < src->pos_argc; i++) {
            sub->pos_args[i] = csg_str_dup(src->pos_args[i]);
        }
    }
    return sub;
}

void csg_bash_set_cmd_handler(csg_bash_t *sh, csg_bash_cmd_fn fn, void *ctx) {
    if (!sh) return;
    sh->ext_cmd = fn;
    sh->ext_ctx = ctx;
}

void csg_bash_set_limits(csg_bash_t *sh, const csg_bash_limits_t *lim) {
    if (!sh || !lim) return;
    sh->limits = *lim;
}

int csg_bash_set_env(csg_bash_t *sh, const char *key, const char *val) {
    return var_set_internal(sh, key, val, true, true, false);
}

const char *csg_bash_get_env(const csg_bash_t *sh, const char *key) {
    return var_get(sh, key);
}

int csg_bash_unset_env(csg_bash_t *sh, const char *key) {
    if (!sh || !key) return -1;
    size_t out = 0;
    for (size_t i = 0; i < sh->var_len; i++) {
        if (strcmp(sh->vars[i].key, key) == 0) {
            free(sh->vars[i].key);
            free(sh->vars[i].val);
        } else {
            sh->vars[out++] = sh->vars[i];
        }
    }
    sh->var_len = out;
    return 0;
}

const char *csg_bash_get_cwd(const csg_bash_t *sh) {
    return sh ? sh->cwd : "/";
}

int csg_bash_set_cwd(csg_bash_t *sh, const char *cwd) {
    if (!sh || !cwd) return -1;
    char canon[CSG_VFS_PATH_MAX];
    if (csg_vfs_resolve_path(sh->cwd, cwd, canon, sizeof(canon)) != CSG_VFS_OK) {
        return -1;
    }
    char *nc = csg_str_dup(canon);
    if (!nc) return -1;
    free(sh->cwd);
    sh->cwd = nc;
    var_set_internal(sh, "PWD", sh->cwd, true, true, false);
    if (sh->vfs) (void)csg_vfs_set_cwd(sh->vfs, sh->cwd);
    return 0;
}

int csg_bash_get_last_status(const csg_bash_t *sh) {
    return sh ? sh->last_status : 0;
}

size_t csg_bash_history_count(const csg_bash_t *sh) {
    return sh ? sh->hist_len : 0;
}

const char *csg_bash_history_get(const csg_bash_t *sh, size_t idx) {
    if (!sh || idx >= sh->hist_len) return NULL;
    return sh->history[idx];
}

static void history_push(csg_bash_t *sh, const char *line) {
    if (!sh || !line || !line[0]) return;
    if (sh->hist_len >= 500) {
        free(sh->history[0]);
        memmove(sh->history, sh->history + 1, (sh->hist_len - 1) * sizeof(char *));
        sh->hist_len--;
    }
    if (sh->hist_len == sh->hist_cap) {
        size_t ncap = sh->hist_cap ? sh->hist_cap * 2 : 32;
        char **nh = (char **)realloc(sh->history, ncap * sizeof(char *));
        if (!nh) return;
        sh->history = nh;
        sh->hist_cap = ncap;
    }
    sh->history[sh->hist_len++] = csg_str_dup(line);
}

char *csg_bash_resolve_path(const csg_bash_t *sh, const char *path) {
    if (!path) return NULL;
    char canon[CSG_VFS_PATH_MAX];
    const char *cwd = (sh && sh->cwd) ? sh->cwd : "/";
    if (csg_vfs_resolve_path(cwd, path, canon, sizeof(canon)) != CSG_VFS_OK) {
        return NULL;
    }
    return csg_str_dup(canon);
}

static void set_func(csg_bash_t *sh, const char *name, const csg_ast_t *body) {
    for (size_t i = 0; i < sh->func_len; i++) {
        if (strcmp(sh->funcs[i].name, name) == 0) {
            csg_ast_free(sh->funcs[i].body);
            sh->funcs[i].body = csg_ast_clone(body);
            return;
        }
    }
    if (sh->func_len == sh->func_cap) {
        size_t ncap = sh->func_cap ? sh->func_cap * 2 : 16;
        csg_func_t *nf = (csg_func_t *)realloc(sh->funcs, ncap * sizeof(csg_func_t));
        if (!nf) return;
        sh->funcs = nf;
        sh->func_cap = ncap;
    }
    sh->funcs[sh->func_len].name = csg_str_dup(name);
    sh->funcs[sh->func_len].body = csg_ast_clone(body);
    sh->func_len++;
}

static const csg_func_t *get_func(const csg_bash_t *sh, const char *name) {
    for (size_t i = 0; i < sh->func_len; i++) {
        if (strcmp(sh->funcs[i].name, name) == 0) return &sh->funcs[i];
    }
    return NULL;
}

static void unset_func(csg_bash_t *sh, const char *name) {
    size_t out = 0;
    for (size_t i = 0; i < sh->func_len; i++) {
        if (strcmp(sh->funcs[i].name, name) == 0) {
            free(sh->funcs[i].name);
            csg_ast_free(sh->funcs[i].body);
        } else {
            sh->funcs[out++] = sh->funcs[i];
        }
    }
    sh->func_len = out;
}

static void set_alias(csg_bash_t *sh, const char *name, const char *val) {
    for (size_t i = 0; i < sh->alias_len; i++) {
        if (strcmp(sh->aliases[i].name, name) == 0) {
            free(sh->aliases[i].value);
            sh->aliases[i].value = csg_str_dup(val);
            return;
        }
    }
    if (sh->alias_len == sh->alias_cap) {
        size_t ncap = sh->alias_cap ? sh->alias_cap * 2 : 8;
        csg_alias_t *na = (csg_alias_t *)realloc(sh->aliases, ncap * sizeof(csg_alias_t));
        if (!na) return;
        sh->aliases = na;
        sh->alias_cap = ncap;
    }
    sh->aliases[sh->alias_len].name = csg_str_dup(name);
    sh->aliases[sh->alias_len].value = csg_str_dup(val);
    sh->alias_len++;
}

static const char *get_alias(const csg_bash_t *sh, const char *name) {
    for (size_t i = 0; i < sh->alias_len; i++) {
        if (strcmp(sh->aliases[i].name, name) == 0) return sh->aliases[i].value;
    }
    return NULL;
}

static void unset_alias(csg_bash_t *sh, const char *name) {
    size_t out = 0;
    for (size_t i = 0; i < sh->alias_len; i++) {
        if (strcmp(sh->aliases[i].name, name) == 0) {
            free(sh->aliases[i].name);
            free(sh->aliases[i].value);
        } else {
            sh->aliases[out++] = sh->aliases[i];
        }
    }
    sh->alias_len = out;
}

/* ------------------------------------------------------------------------- */
/* Glob pattern matcher (*, ?, [...])                                        */
/* ------------------------------------------------------------------------- */

static bool glob_match_impl(const char *pat, const char *str) {
    while (*pat) {
        if (*pat == '\\' && pat[1]) {
            if (*str != pat[1]) return false;
            pat += 2;
            str++;
            continue;
        }
        if (*pat == '*') {
            while (*pat == '*') pat++;
            if (!*pat) return true;
            while (*str) {
                if (glob_match_impl(pat, str)) return true;
                str++;
            }
            return false;
        }
        if (*pat == '?') {
            if (!*str) return false;
            pat++;
            str++;
            continue;
        }
        if (*pat == '[') {
            if (!*str) return false;
            const char *p = pat + 1;
            bool neg = false;
            if (*p == '!' || *p == '^') {
                neg = true;
                p++;
            }
            bool matched = false;
            bool first = true;
            while (*p && (*p != ']' || first)) {
                first = false;
                char lo = *p++;
                if (*p == '-' && p[1] && p[1] != ']') {
                    p++;
                    char hi = *p++;
                    if ((unsigned char)*str >= (unsigned char)lo &&
                        (unsigned char)*str <= (unsigned char)hi) {
                        matched = true;
                    }
                } else {
                    if (*str == lo) matched = true;
                }
            }
            if (*p != ']') {
                if (*str != '[') return false;
                pat++;
                str++;
                continue;
            }
            if (neg) matched = !matched;
            if (!matched) return false;
            pat = p + 1;
            str++;
            continue;
        }
        if (*pat != *str) return false;
        pat++;
        str++;
    }
    return *str == '\0';
}

/* ------------------------------------------------------------------------- */
/* Safe signed 64-bit arithmetic evaluator                                   */
/* ------------------------------------------------------------------------- */

typedef struct csg_arith {
    csg_bash_t *sh;
    const char *s;
    size_t pos;
    bool err;
    char errmsg[128];
} csg_arith_t;

static void arith_err(csg_arith_t *a, const char *msg) {
    if (!a->err) {
        a->err = true;
        snprintf(a->errmsg, sizeof(a->errmsg), "%s", msg);
    }
}

static void arith_ws(csg_arith_t *a) {
    while (a->s[a->pos] && isspace((unsigned char)a->s[a->pos])) a->pos++;
}

static int64_t arith_expr(csg_arith_t *a, int depth);

static int64_t arith_wrap_add(int64_t x, int64_t y) {
    return (int64_t)((uint64_t)x + (uint64_t)y);
}
static int64_t arith_wrap_sub(int64_t x, int64_t y) {
    return (int64_t)((uint64_t)x - (uint64_t)y);
}
static int64_t arith_wrap_mul(int64_t x, int64_t y) {
    return (int64_t)((uint64_t)x * (uint64_t)y);
}
static int64_t arith_safe_div(csg_arith_t *a, int64_t x, int64_t y) {
    if (y == 0) {
        arith_err(a, "division by 0");
        return 0;
    }
    if (x == INT64_MIN && y == -1) return INT64_MIN;
    return x / y;
}
static int64_t arith_safe_mod(csg_arith_t *a, int64_t x, int64_t y) {
    if (y == 0) {
        arith_err(a, "division by 0");
        return 0;
    }
    if (x == INT64_MIN && y == -1) return 0;
    return x % y;
}

static int64_t arith_primary(csg_arith_t *a, int depth) {
    if (depth > 64) {
        arith_err(a, "arithmetic recursion too deep");
        return 0;
    }
    arith_ws(a);
    char c = a->s[a->pos];
    if (c == '(') {
        a->pos++;
        int64_t v = arith_expr(a, depth + 1);
        arith_ws(a);
        if (a->s[a->pos] == ')') a->pos++;
        else arith_err(a, "missing ')'");
        return v;
    }
    if (isdigit((unsigned char)c)) {
        uint64_t val = 0;
        if (c == '0' && (a->s[a->pos + 1] == 'x' || a->s[a->pos + 1] == 'X')) {
            a->pos += 2;
            while (isxdigit((unsigned char)a->s[a->pos])) {
                char d = a->s[a->pos++];
                uint64_t nib = (d >= '0' && d <= '9') ? (uint64_t)(d - '0')
                             : (d >= 'a' && d <= 'f') ? (uint64_t)(d - 'a' + 10)
                             : (uint64_t)(d - 'A' + 10);
                val = (val << 4) | nib;
            }
        } else if (c == '0') {
            while (a->s[a->pos] >= '0' && a->s[a->pos] <= '7') {
                val = val * 8 + (uint64_t)(a->s[a->pos++] - '0');
            }
        } else {
            while (isdigit((unsigned char)a->s[a->pos])) {
                val = val * 10 + (uint64_t)(a->s[a->pos++] - '0');
            }
        }
        return (int64_t)val;
    }
    if (isalpha((unsigned char)c) || c == '_') {
        size_t start = a->pos;
        while (isalnum((unsigned char)a->s[a->pos]) || a->s[a->pos] == '_') a->pos++;
        char *name = csg_str_ndup(a->s + start, a->pos - start);
        const char *sv = var_get(a->sh, name);
        int64_t cur = 0;
        if (sv && sv[0]) {
            char *endp = NULL;
            cur = (int64_t)strtoll(sv, &endp, 0);
        }
        arith_ws(a);
        if (a->s[a->pos] == '+' && a->s[a->pos + 1] == '+') {
            a->pos += 2;
            char buf[32];
            snprintf(buf, sizeof(buf), "%" PRId64, arith_wrap_add(cur, 1));
            var_set_internal(a->sh, name, buf, false, false, false);
            free(name);
            return cur;
        }
        if (a->s[a->pos] == '-' && a->s[a->pos + 1] == '-') {
            a->pos += 2;
            char buf[32];
            snprintf(buf, sizeof(buf), "%" PRId64, arith_wrap_sub(cur, 1));
            var_set_internal(a->sh, name, buf, false, false, false);
            free(name);
            return cur;
        }
        free(name);
        return cur;
    }
    return 0;
}

static int64_t arith_unary(csg_arith_t *a, int depth) {
    if (depth > 64) {
        arith_err(a, "arithmetic recursion too deep");
        return 0;
    }
    arith_ws(a);
    char c = a->s[a->pos];
    char n = c ? a->s[a->pos + 1] : '\0';
    if ((c == '+' && n == '+') || (c == '-' && n == '-')) {
        bool inc = (c == '+');
        a->pos += 2;
        arith_ws(a);
        if (isalpha((unsigned char)a->s[a->pos]) || a->s[a->pos] == '_') {
            size_t start = a->pos;
            while (isalnum((unsigned char)a->s[a->pos]) || a->s[a->pos] == '_') a->pos++;
            char *name = csg_str_ndup(a->s + start, a->pos - start);
            const char *sv = var_get(a->sh, name);
            int64_t cur = (sv && sv[0]) ? (int64_t)strtoll(sv, NULL, 0) : 0;
            cur = inc ? arith_wrap_add(cur, 1) : arith_wrap_sub(cur, 1);
            char buf[32];
            snprintf(buf, sizeof(buf), "%" PRId64, cur);
            var_set_internal(a->sh, name, buf, false, false, false);
            free(name);
            return cur;
        }
        return 0;
    }
    if (c == '+') { a->pos++; return arith_unary(a, depth + 1); }
    if (c == '-') { a->pos++; return (int64_t)(0u - (uint64_t)arith_unary(a, depth + 1)); }
    if (c == '!') { a->pos++; return arith_unary(a, depth + 1) ? 0 : 1; }
    if (c == '~') { a->pos++; return ~arith_unary(a, depth + 1); }
    return arith_primary(a, depth + 1);
}

static int64_t arith_mul(csg_arith_t *a, int depth) {
    int64_t v = arith_unary(a, depth + 1);
    for (;;) {
        arith_ws(a);
        char c = a->s[a->pos];
        if (c == '*' && a->s[a->pos + 1] != '=') {
            a->pos++;
            v = arith_wrap_mul(v, arith_unary(a, depth + 1));
        } else if (c == '/' && a->s[a->pos + 1] != '=') {
            a->pos++;
            v = arith_safe_div(a, v, arith_unary(a, depth + 1));
        } else if (c == '%' && a->s[a->pos + 1] != '=') {
            a->pos++;
            v = arith_safe_mod(a, v, arith_unary(a, depth + 1));
        } else break;
    }
    return v;
}

static int64_t arith_add(csg_arith_t *a, int depth) {
    int64_t v = arith_mul(a, depth + 1);
    for (;;) {
        arith_ws(a);
        char c = a->s[a->pos];
        if (c == '+' && a->s[a->pos + 1] != '=') {
            a->pos++;
            v = arith_wrap_add(v, arith_mul(a, depth + 1));
        } else if (c == '-' && a->s[a->pos + 1] != '=') {
            a->pos++;
            v = arith_wrap_sub(v, arith_mul(a, depth + 1));
        } else break;
    }
    return v;
}

static int64_t arith_shift(csg_arith_t *a, int depth) {
    int64_t v = arith_add(a, depth + 1);
    for (;;) {
        arith_ws(a);
        if (a->s[a->pos] == '<' && a->s[a->pos + 1] == '<' && a->s[a->pos + 2] != '=') {
            a->pos += 2;
            int64_t sh = arith_add(a, depth + 1);
            v = (sh < 0 || sh >= 64) ? 0 : (int64_t)((uint64_t)v << (unsigned)sh);
        } else if (a->s[a->pos] == '>' && a->s[a->pos + 1] == '>' && a->s[a->pos + 2] != '=') {
            a->pos += 2;
            int64_t sh = arith_add(a, depth + 1);
            v = (sh < 0 || sh >= 64) ? 0 : (v >> (unsigned)sh);
        } else break;
    }
    return v;
}

static int64_t arith_rel(csg_arith_t *a, int depth) {
    int64_t v = arith_shift(a, depth + 1);
    for (;;) {
        arith_ws(a);
        if (a->s[a->pos] == '<' && a->s[a->pos + 1] == '=') {
            a->pos += 2; v = (v <= arith_shift(a, depth + 1)) ? 1 : 0;
        } else if (a->s[a->pos] == '>' && a->s[a->pos + 1] == '=') {
            a->pos += 2; v = (v >= arith_shift(a, depth + 1)) ? 1 : 0;
        } else if (a->s[a->pos] == '<' && a->s[a->pos + 1] != '<') {
            a->pos++; v = (v < arith_shift(a, depth + 1)) ? 1 : 0;
        } else if (a->s[a->pos] == '>' && a->s[a->pos + 1] != '>') {
            a->pos++; v = (v > arith_shift(a, depth + 1)) ? 1 : 0;
        } else break;
    }
    return v;
}

static int64_t arith_eq(csg_arith_t *a, int depth) {
    int64_t v = arith_rel(a, depth + 1);
    for (;;) {
        arith_ws(a);
        if (a->s[a->pos] == '=' && a->s[a->pos + 1] == '=') {
            a->pos += 2; v = (v == arith_rel(a, depth + 1)) ? 1 : 0;
        } else if (a->s[a->pos] == '!' && a->s[a->pos + 1] == '=') {
            a->pos += 2; v = (v != arith_rel(a, depth + 1)) ? 1 : 0;
        } else break;
    }
    return v;
}

static int64_t arith_band(csg_arith_t *a, int depth) {
    int64_t v = arith_eq(a, depth + 1);
    for (;;) {
        arith_ws(a);
        if (a->s[a->pos] == '&' && a->s[a->pos + 1] != '&' && a->s[a->pos + 1] != '=') {
            a->pos++; v &= arith_eq(a, depth + 1);
        } else break;
    }
    return v;
}

static int64_t arith_bxor(csg_arith_t *a, int depth) {
    int64_t v = arith_band(a, depth + 1);
    for (;;) {
        arith_ws(a);
        if (a->s[a->pos] == '^' && a->s[a->pos + 1] != '=') {
            a->pos++; v ^= arith_band(a, depth + 1);
        } else break;
    }
    return v;
}

static int64_t arith_bor(csg_arith_t *a, int depth) {
    int64_t v = arith_bxor(a, depth + 1);
    for (;;) {
        arith_ws(a);
        if (a->s[a->pos] == '|' && a->s[a->pos + 1] != '|' && a->s[a->pos + 1] != '=') {
            a->pos++; v |= arith_bxor(a, depth + 1);
        } else break;
    }
    return v;
}

static int64_t arith_land(csg_arith_t *a, int depth) {
    int64_t v = arith_bor(a, depth + 1);
    for (;;) {
        arith_ws(a);
        if (a->s[a->pos] == '&' && a->s[a->pos + 1] == '&') {
            a->pos += 2;
            int64_t r = arith_bor(a, depth + 1);
            v = (v && r) ? 1 : 0;
        } else break;
    }
    return v;
}

static int64_t arith_lor(csg_arith_t *a, int depth) {
    int64_t v = arith_land(a, depth + 1);
    for (;;) {
        arith_ws(a);
        if (a->s[a->pos] == '|' && a->s[a->pos + 1] == '|') {
            a->pos += 2;
            int64_t r = arith_land(a, depth + 1);
            v = (v || r) ? 1 : 0;
        } else break;
    }
    return v;
}

static int64_t arith_ternary(csg_arith_t *a, int depth) {
    int64_t c = arith_lor(a, depth + 1);
    arith_ws(a);
    if (a->s[a->pos] == '?') {
        a->pos++;
        int64_t t = arith_expr(a, depth + 1);
        arith_ws(a);
        if (a->s[a->pos] == ':') {
            a->pos++;
            int64_t f = arith_ternary(a, depth + 1);
            return c ? t : f;
        }
        arith_err(a, "missing ':' in ternary");
        return 0;
    }
    return c;
}

static int64_t arith_assign(csg_arith_t *a, int depth) {
    size_t save = a->pos;
    arith_ws(a);
    if (isalpha((unsigned char)a->s[a->pos]) || a->s[a->pos] == '_') {
        size_t start = a->pos;
        while (isalnum((unsigned char)a->s[a->pos]) || a->s[a->pos] == '_') a->pos++;
        size_t nlen = a->pos - start;
        arith_ws(a);
        const char *p = a->s + a->pos;
        int op = 0;
        if (p[0] == '=' && p[1] != '=') { op = '='; a->pos += 1; }
        else if (p[0] == '+' && p[1] == '=') { op = '+'; a->pos += 2; }
        else if (p[0] == '-' && p[1] == '=') { op = '-'; a->pos += 2; }
        else if (p[0] == '*' && p[1] == '=') { op = '*'; a->pos += 2; }
        else if (p[0] == '/' && p[1] == '=') { op = '/'; a->pos += 2; }
        else if (p[0] == '%' && p[1] == '=') { op = '%'; a->pos += 2; }

        if (op) {
            char *name = csg_str_ndup(a->s + start, nlen);
            int64_t rhs = arith_assign(a, depth + 1);
            const char *sv = var_get(a->sh, name);
            int64_t cur = (sv && sv[0]) ? (int64_t)strtoll(sv, NULL, 0) : 0;
            int64_t res = rhs;
            if (op == '+') res = arith_wrap_add(cur, rhs);
            else if (op == '-') res = arith_wrap_sub(cur, rhs);
            else if (op == '*') res = arith_wrap_mul(cur, rhs);
            else if (op == '/') res = arith_safe_div(a, cur, rhs);
            else if (op == '%') res = arith_safe_mod(a, cur, rhs);
            if (!a->err) {
                char buf[32];
                snprintf(buf, sizeof(buf), "%" PRId64, res);
                var_set_internal(a->sh, name, buf, false, false, false);
            }
            free(name);
            return res;
        }
    }
    a->pos = save;
    return arith_ternary(a, depth + 1);
}

static int64_t arith_expr(csg_arith_t *a, int depth) {
    int64_t v = arith_assign(a, depth + 1);
    for (;;) {
        arith_ws(a);
        if (a->s[a->pos] == ',') {
            a->pos++;
            v = arith_assign(a, depth + 1);
        } else break;
    }
    return v;
}

/* Forward declarations for eval */
typedef struct csg_exec_ctx {
    const char *stdin_buf;
    size_t stdin_len;
    csg_sbuf_t *out;
    csg_sbuf_t *err;
} csg_exec_ctx_t;

static int eval_ast(csg_bash_t *sh, const csg_ast_t *node, csg_exec_ctx_t *io);
static char *expand_word_scalar(csg_bash_t *sh, const char *raw, csg_sbuf_t *err);

static int eval_arith_str(csg_bash_t *sh, const char *raw_expr,
                          int64_t *val_out, csg_sbuf_t *err) {
    char *exp = expand_word_scalar(sh, raw_expr, err);
    if (!exp) return -1;
    csg_arith_t a;
    memset(&a, 0, sizeof(a));
    a.sh = sh;
    a.s = exp;
    int64_t v = arith_expr(&a, 0);
    free(exp);
    if (a.err) {
        if (err) {
            csg_sbuf_append_str(err, "bash: arithmetic error: ");
            csg_sbuf_append_str(err, a.errmsg);
            csg_sbuf_append_char(err, '\n');
        }
        return -1;
    }
    *val_out = v;
    return 0;
}

/* ------------------------------------------------------------------------- */
/* Command substitution, parameter expansion, ANSI-C quotes, globbing        */
/* ------------------------------------------------------------------------- */

static char *eval_cmd_sub(csg_bash_t *sh, const char *cmd, csg_sbuf_t *err) {
    if (sh->cmd_sub_depth >= sh->limits.max_cmd_sub_depth) {
        sh->limit_hit = true;
        if (err) csg_sbuf_append_str(err, "bash: maximum command substitution depth exceeded\n");
        return csg_str_dup("");
    }
    sh->cmd_sub_depth++;
    csg_bash_t *sub = bash_clone_subshell(sh);
    if (!sub) {
        sh->cmd_sub_depth--;
        return csg_str_dup("");
    }
    csg_bash_result_t r;
    memset(&r, 0, sizeof(r));
    csg_bash_exec(sub, cmd, &r);
    if (r.limit_hit) sh->limit_hit = true;
    sh->alloc_count = sub->alloc_count;
    sh->last_status = r.exit_code;
    if (err && r.stderr_buf && r.stderr_len > 0) {
        csg_sbuf_append(err, r.stderr_buf, r.stderr_len);
    }
    csg_bash_destroy(sub);
    sh->cmd_sub_depth--;

    size_t len = r.stdout_len;
    while (len > 0 && r.stdout_buf[len - 1] == '\n') len--;
    char *out = csg_str_ndup(r.stdout_buf ? r.stdout_buf : "", len);
    csg_bash_result_free(&r);
    return out;
}

static char *lookup_special_or_var(const csg_bash_t *sh, const char *name,
                                   size_t nlen, bool *is_set) {
    *is_set = false;
    if (nlen == 1) {
        char c = name[0];
        if (c == '?') {
            char buf[32];
            snprintf(buf, sizeof(buf), "%d", sh->last_status);
            *is_set = true;
            return csg_str_dup(buf);
        }
        if (c == '#') {
            char buf[32];
            snprintf(buf, sizeof(buf), "%zu", sh->pos_argc);
            *is_set = true;
            return csg_str_dup(buf);
        }
        if (c == '$') {
            char buf[32];
            snprintf(buf, sizeof(buf), "%u", sh->pid);
            *is_set = true;
            return csg_str_dup(buf);
        }
        if (c == '0') {
            *is_set = true;
            return csg_str_dup(sh->arg0 ? sh->arg0 : "bash");
        }
        if (c == '@' || c == '*') {
            csg_sbuf_t b;
            csg_sbuf_init(&b, sh->limits.max_output_bytes);
            for (size_t i = 0; i < sh->pos_argc; i++) {
                if (i > 0) csg_sbuf_append_char(&b, ' ');
                csg_sbuf_append_str(&b, sh->pos_args[i]);
            }
            *is_set = (sh->pos_argc > 0);
            return csg_sbuf_take(&b, NULL);
        }
        if (c == '-') {
            csg_sbuf_t b;
            csg_sbuf_init(&b, 32);
            if (sh->opt_e) csg_sbuf_append_char(&b, 'e');
            if (sh->opt_u) csg_sbuf_append_char(&b, 'u');
            if (sh->opt_x) csg_sbuf_append_char(&b, 'x');
            if (sh->opt_noglob) csg_sbuf_append_char(&b, 'f');
            *is_set = true;
            return csg_sbuf_take(&b, NULL);
        }
    }
    /* Positional integer $1..$N */
    bool all_digits = nlen > 0;
    size_t idx = 0;
    for (size_t i = 0; i < nlen; i++) {
        if (!isdigit((unsigned char)name[i])) {
            all_digits = false;
            break;
        }
        idx = idx * 10 + (size_t)(name[i] - '0');
    }
    if (all_digits) {
        if (idx == 0) {
            *is_set = true;
            return csg_str_dup(sh->arg0 ? sh->arg0 : "bash");
        }
        if (idx <= sh->pos_argc) {
            *is_set = true;
            return csg_str_dup(sh->pos_args[idx - 1]);
        }
        return csg_str_dup("");
    }

    char *key = csg_str_ndup(name, nlen);
    const char *v = var_get(sh, key);
    free(key);
    if (v) {
        *is_set = true;
        return csg_str_dup(v);
    }
    return csg_str_dup("");
}

static char *expand_pattern_trim(const char *val, const char *pat,
                                 bool from_prefix, bool greedy) {
    size_t vlen = strlen(val);
    if (from_prefix) {
        if (greedy) {
            for (size_t i = vlen + 1; i > 0; i--) {
                size_t k = i - 1;
                char *sub = csg_str_ndup(val, k);
                bool hit = glob_match_impl(pat, sub);
                free(sub);
                if (hit) return csg_str_dup(val + k);
            }
        } else {
            for (size_t k = 0; k <= vlen; k++) {
                char *sub = csg_str_ndup(val, k);
                bool hit = glob_match_impl(pat, sub);
                free(sub);
                if (hit) return csg_str_dup(val + k);
            }
        }
    } else {
        if (greedy) {
            for (size_t k = 0; k <= vlen; k++) {
                if (glob_match_impl(pat, val + k)) {
                    return csg_str_ndup(val, k);
                }
            }
        } else {
            for (size_t i = vlen + 1; i > 0; i--) {
                size_t k = i - 1;
                if (glob_match_impl(pat, val + k)) {
                    return csg_str_ndup(val, k);
                }
            }
        }
    }
    return csg_str_dup(val);
}

static char *expand_pattern_replace(const char *val, const char *old_s,
                                    const char *new_s, bool replace_all,
                                    size_t max_bytes) {
    size_t olen = strlen(old_s);
    if (olen == 0) return csg_str_dup(val);
    csg_sbuf_t out;
    csg_sbuf_init(&out, max_bytes);
    const char *p = val;
    bool replaced = false;
    while (*p) {
        if ((!replaced || replace_all) && strncmp(p, old_s, olen) == 0) {
            csg_sbuf_append_str(&out, new_s);
            p += olen;
            replaced = true;
            continue;
        }
        csg_sbuf_append_char(&out, *p++);
    }
    return csg_sbuf_take(&out, NULL);
}

static char *expand_param_braced(csg_bash_t *sh, const char *expr,
                                 csg_sbuf_t *err) {
    size_t elen = strlen(expr);
    if (elen == 0) return csg_str_dup("");

    /* ${#VAR} */
    if (expr[0] == '#' && elen > 1) {
        bool is_set = false;
        char *val = lookup_special_or_var(sh, expr + 1, elen - 1, &is_set);
        char buf[32];
        snprintf(buf, sizeof(buf), "%zu", strlen(val));
        free(val);
        return csg_str_dup(buf);
    }

    /* Extract variable name */
    size_t nlen = 0;
    if (expr[0] == '?' || expr[0] == '#' || expr[0] == '$' ||
        expr[0] == '@' || expr[0] == '*' || expr[0] == '-') {
        nlen = 1;
    } else if (isdigit((unsigned char)expr[0])) {
        while (nlen < elen && isdigit((unsigned char)expr[nlen])) nlen++;
    } else {
        while (nlen < elen && (isalnum((unsigned char)expr[nlen]) || expr[nlen] == '_')) nlen++;
    }

    bool is_set = false;
    char *val = lookup_special_or_var(sh, expr, nlen, &is_set);
    if (nlen == elen) {
        if (!is_set && sh->opt_u && err) {
            csg_sbuf_append_str(err, "bash: unbound variable\n");
        }
        return val;
    }

    const char *rest = expr + nlen;
    bool check_null = false;
    if (rest[0] == ':' && (rest[1] == '-' || rest[1] == '=' || rest[1] == '+' || rest[1] == '?')) {
        check_null = true;
        rest++;
    }

    /* ${VAR:-def}, ${VAR:=def}, ${VAR:+alt}, ${VAR:?msg} */
    if (rest[0] == '-' || rest[0] == '=' || rest[0] == '+' || rest[0] == '?') {
        char op = rest[0];
        bool empty_or_unset = !is_set || (check_null && val[0] == '\0');
        char *arg = expand_word_scalar(sh, rest + 1, err);
        if (op == '-') {
            if (empty_or_unset) {
                free(val);
                return arg;
            }
            free(arg);
            return val;
        }
        if (op == '=') {
            if (empty_or_unset) {
                char *key = csg_str_ndup(expr, nlen);
                var_set_internal(sh, key, arg, false, false, false);
                free(key);
                free(val);
                return arg;
            }
            free(arg);
            return val;
        }
        if (op == '+') {
            free(val);
            if (!empty_or_unset) return arg;
            free(arg);
            return csg_str_dup("");
        }
        if (op == '?') {
            if (empty_or_unset) {
                if (err) {
                    csg_sbuf_append_str(err, "bash: ");
                    csg_sbuf_append_str(err, arg && arg[0] ? arg : "parameter null or not set");
                    csg_sbuf_append_char(err, '\n');
                }
                free(arg);
                free(val);
                sh->last_status = 1;
                return csg_str_dup("");
            }
            free(arg);
            return val;
        }
    }

    /* ${VAR#pat}, ${VAR##pat}, ${VAR%pat}, ${VAR%%pat} */
    if (rest[0] == '#') {
        bool greedy = (rest[1] == '#');
        char *pat = expand_word_scalar(sh, rest + (greedy ? 2 : 1), err);
        char *res = expand_pattern_trim(val, pat, true, greedy);
        free(pat);
        free(val);
        return res;
    }
    if (rest[0] == '%') {
        bool greedy = (rest[1] == '%');
        char *pat = expand_word_scalar(sh, rest + (greedy ? 2 : 1), err);
        char *res = expand_pattern_trim(val, pat, false, greedy);
        free(pat);
        free(val);
        return res;
    }

    /* ${VAR/old/new}, ${VAR//old/new} */
    if (rest[0] == '/') {
        bool all = (rest[1] == '/');
        const char *p = rest + (all ? 2 : 1);
        const char *slash = strchr(p, '/');
        char *raw_old = slash ? csg_str_ndup(p, (size_t)(slash - p)) : csg_str_dup(p);
        char *raw_new = slash ? csg_str_dup(slash + 1) : csg_str_dup("");
        char *old_s = expand_word_scalar(sh, raw_old, err);
        char *new_s = expand_word_scalar(sh, raw_new, err);
        free(raw_old);
        free(raw_new);
        char *res = expand_pattern_replace(val, old_s, new_s, all, sh->limits.max_output_bytes);
        free(old_s);
        free(new_s);
        free(val);
        return res;
    }

    /* ${VAR:offset[:len]} */
    if (rest[0] == ':') {
        const char *colon = strchr(rest + 1, ':');
        char *off_s = colon ? csg_str_ndup(rest + 1, (size_t)(colon - (rest + 1))) : csg_str_dup(rest + 1);
        int64_t off = 0;
        int64_t slen = (int64_t)strlen(val);
        eval_arith_str(sh, off_s, &off, err);
        free(off_s);
        if (off < 0) {
            off = (int64_t)strlen(val) + off;
            if (off < 0) off = 0;
        }
        if (colon) {
            eval_arith_str(sh, colon + 1, &slen, err);
            if (slen < 0) slen = 0;
        }
        size_t vlen = strlen(val);
        if ((size_t)off >= vlen) {
            free(val);
            return csg_str_dup("");
        }
        size_t avail = vlen - (size_t)off;
        if ((size_t)slen > avail) slen = (int64_t)avail;
        char *res = csg_str_ndup(val + (size_t)off, (size_t)slen);
        free(val);
        return res;
    }

    return val;
}

static void decode_ansi_c(const char *src, size_t len, csg_sbuf_t *out) {
    for (size_t i = 0; i < len; i++) {
        if (src[i] == '\\' && i + 1 < len) {
            char e = src[++i];
            switch (e) {
                case 'n': csg_sbuf_append_char(out, '\n'); break;
                case 't': csg_sbuf_append_char(out, '\t'); break;
                case 'r': csg_sbuf_append_char(out, '\r'); break;
                case 'a': csg_sbuf_append_char(out, '\a'); break;
                case 'b': csg_sbuf_append_char(out, '\b'); break;
                case 'e':
                case 'E': csg_sbuf_append_char(out, '\x1b'); break;
                case 'f': csg_sbuf_append_char(out, '\f'); break;
                case 'v': csg_sbuf_append_char(out, '\v'); break;
                case '\\': csg_sbuf_append_char(out, '\\'); break;
                case '\'': csg_sbuf_append_char(out, '\''); break;
                case '"': csg_sbuf_append_char(out, '"'); break;
                case 'x': {
                    unsigned v = 0;
                    int cnt = 0;
                    while (cnt < 2 && i + 1 < len && isxdigit((unsigned char)src[i + 1])) {
                        char d = src[++i];
                        v = (v << 4) | (unsigned)((d >= '0' && d <= '9') ? (d - '0')
                                                : (d >= 'a' && d <= 'f') ? (d - 'a' + 10)
                                                : (d - 'A' + 10));
                        cnt++;
                    }
                    if (cnt > 0) csg_sbuf_append_char(out, (char)v);
                    else csg_sbuf_append_str(out, "\\x");
                    break;
                }
                default:
                    if (e >= '0' && e <= '7') {
                        unsigned v = (unsigned)(e - '0');
                        int cnt = 1;
                        while (cnt < 3 && i + 1 < len && src[i + 1] >= '0' && src[i + 1] <= '7') {
                            v = (v << 3) | (unsigned)(src[++i] - '0');
                            cnt++;
                        }
                        csg_sbuf_append_char(out, (char)v);
                    } else {
                        csg_sbuf_append_char(out, '\\');
                        csg_sbuf_append_char(out, e);
                    }
                    break;
            }
        } else {
            csg_sbuf_append_char(out, src[i]);
        }
    }
}

static size_t find_matching_delim(const char *s, size_t start,
                                  char open_ch, char close_ch) {
    int depth = 1;
    size_t i = start;
    while (s[i] && depth > 0) {
        if (s[i] == '\\' && s[i + 1]) {
            i += 2;
            continue;
        }
        if (s[i] == '\'') {
            i++;
            while (s[i] && s[i] != '\'') i++;
            if (s[i]) i++;
            continue;
        }
        if (s[i] == '"') {
            i++;
            while (s[i] && s[i] != '"') {
                if (s[i] == '\\' && s[i + 1]) i += 2;
                else i++;
            }
            if (s[i]) i++;
            continue;
        }
        if (s[i] == open_ch) depth++;
        else if (s[i] == close_ch) {
            depth--;
            if (depth == 0) return i;
        }
        i++;
    }
    return i;
}

static void expand_dollar_into(csg_bash_t *sh, const char *raw, size_t *pos,
                               csg_sbuf_t *out, csg_sbuf_t *err) {
    size_t i = *pos; /* points at '$' */
    char n = raw[i + 1];
    if (n == '\0') {
        csg_sbuf_append_char(out, '$');
        *pos = i + 1;
        return;
    }
    if (n == '{') {
        size_t end = find_matching_delim(raw, i + 2, '{', '}');
        char *inner = csg_str_ndup(raw + i + 2, end - (i + 2));
        char *val = expand_param_braced(sh, inner, err);
        free(inner);
        csg_sbuf_append_str(out, val);
        free(val);
        *pos = raw[end] == '}' ? end + 1 : end;
        return;
    }
    if (n == '(' && raw[i + 2] == '(') {
        size_t j = i + 3;
        int depth = 2;
        while (raw[j] && depth > 0) {
            if (raw[j] == '(') depth++;
            else if (raw[j] == ')') depth--;
            if (depth == 0) break;
            j++;
        }
        size_t expr_end = (j > i + 3 && raw[j - 1] == ')') ? j - 1 : j;
        char *inner = csg_str_ndup(raw + i + 3, expr_end - (i + 3));
        int64_t val = 0;
        if (eval_arith_str(sh, inner, &val, err) == 0) {
            char buf[32];
            snprintf(buf, sizeof(buf), "%" PRId64, val);
            csg_sbuf_append_str(out, buf);
        }
        free(inner);
        *pos = raw[j] == ')' ? j + 1 : j;
        return;
    }
    if (n == '(') {
        size_t end = find_matching_delim(raw, i + 2, '(', ')');
        char *inner = csg_str_ndup(raw + i + 2, end - (i + 2));
        char *val = eval_cmd_sub(sh, inner, err);
        free(inner);
        csg_sbuf_append_str(out, val);
        free(val);
        *pos = raw[end] == ')' ? end + 1 : end;
        return;
    }
    if (n == '?' || n == '#' || n == '$' || n == '@' || n == '*' ||
        n == '-' || isdigit((unsigned char)n)) {
        bool is_set = false;
        char *val = lookup_special_or_var(sh, &raw[i + 1], 1, &is_set);
        csg_sbuf_append_str(out, val);
        free(val);
        *pos = i + 2;
        return;
    }
    if (isalpha((unsigned char)n) || n == '_') {
        size_t j = i + 2;
        while (isalnum((unsigned char)raw[j]) || raw[j] == '_') j++;
        bool is_set = false;
        char *val = lookup_special_or_var(sh, raw + i + 1, j - (i + 1), &is_set);
        csg_sbuf_append_str(out, val);
        free(val);
        *pos = j;
        return;
    }
    csg_sbuf_append_char(out, '$');
    *pos = i + 1;
}

static char *expand_word_impl(csg_bash_t *sh, const char *raw,
                              bool *had_quote_out, bool *has_unquoted_glob_out,
                              csg_sbuf_t *err) {
    csg_sbuf_t out;
    csg_sbuf_init(&out, sh->limits.max_output_bytes);
    bool had_quote = false;
    bool has_glob = false;
    size_t i = 0;

    /* Tilde expansion at word start */
    if (raw[0] == '~' && (raw[1] == '\0' || raw[1] == '/')) {
        const char *home = var_get(sh, "HOME");
        csg_sbuf_append_str(&out, home ? home : "/home/user");
        i = 1;
    }

    while (raw[i]) {
        char c = raw[i];
        if (c == '\'' ) {
            had_quote = true;
            i++;
            while (raw[i] && raw[i] != '\'') {
                csg_sbuf_append_char(&out, raw[i++]);
            }
            if (raw[i]) i++;
            continue;
        }
        if (c == '$' && raw[i + 1] == '\'') {
            had_quote = true;
            i += 2;
            size_t start = i;
            while (raw[i] && raw[i] != '\'') {
                if (raw[i] == '\\' && raw[i + 1]) i += 2;
                else i++;
            }
            decode_ansi_c(raw + start, i - start, &out);
            if (raw[i]) i++;
            continue;
        }
        if (c == '"') {
            had_quote = true;
            i++;
            while (raw[i] && raw[i] != '"') {
                if (raw[i] == '\\' && raw[i + 1]) {
                    char nx = raw[i + 1];
                    if (nx == '"' || nx == '\\' || nx == '$' || nx == '`') {
                        csg_sbuf_append_char(&out, nx);
                        i += 2;
                    } else {
                        csg_sbuf_append_char(&out, raw[i++]);
                    }
                    continue;
                }
                if (raw[i] == '$') {
                    expand_dollar_into(sh, raw, &i, &out, err);
                    continue;
                }
                if (raw[i] == '`') {
                    i++;
                    size_t start = i;
                    while (raw[i] && raw[i] != '`') {
                        if (raw[i] == '\\' && raw[i + 1]) i += 2;
                        else i++;
                    }
                    char *inner = csg_str_ndup(raw + start, i - start);
                    char *val = eval_cmd_sub(sh, inner, err);
                    free(inner);
                    csg_sbuf_append_str(&out, val);
                    free(val);
                    if (raw[i]) i++;
                    continue;
                }
                csg_sbuf_append_char(&out, raw[i++]);
            }
            if (raw[i]) i++;
            continue;
        }
        if (c == '\\' && raw[i + 1]) {
            had_quote = true;
            csg_sbuf_append_char(&out, raw[i + 1]);
            i += 2;
            continue;
        }
        if (c == '$') {
            expand_dollar_into(sh, raw, &i, &out, err);
            continue;
        }
        if (c == '`') {
            i++;
            size_t start = i;
            while (raw[i] && raw[i] != '`') {
                if (raw[i] == '\\' && raw[i + 1]) i += 2;
                else i++;
            }
            char *inner = csg_str_ndup(raw + start, i - start);
            char *val = eval_cmd_sub(sh, inner, err);
            free(inner);
            csg_sbuf_append_str(&out, val);
            free(val);
            if (raw[i]) i++;
            continue;
        }
        if (c == '*' || c == '?' || c == '[') has_glob = true;
        csg_sbuf_append_char(&out, raw[i++]);
    }

    if (had_quote_out) *had_quote_out = had_quote;
    if (has_unquoted_glob_out) *has_unquoted_glob_out = has_glob;
    return csg_sbuf_take(&out, NULL);
}

static char *expand_word_scalar(csg_bash_t *sh, const char *raw, csg_sbuf_t *err) {
    return expand_word_impl(sh, raw, NULL, NULL, err);
}

static int str_cmp_ptr(const void *a, const void *b) {
    const char *sa = *(const char *const *)a;
    const char *sb = *(const char *const *)b;
    return strcmp(sa, sb);
}

static void expand_glob_into(csg_bash_t *sh, const char *pattern,
                             char ***argv, size_t *argc, size_t *cap) {
    if (!sh->vfs || sh->opt_noglob) {
        if (*argc == *cap) {
            *cap = *cap ? *cap * 2 : 8;
            *argv = (char **)realloc(*argv, (*cap) * sizeof(char *));
        }
        (*argv)[(*argc)++] = csg_str_dup(pattern);
        return;
    }

    const char *slash = strrchr(pattern, '/');
    char *dir_prefix = slash ? csg_str_ndup(pattern, (size_t)(slash - pattern) + 1) : csg_str_dup("");
    const char *base_pat = slash ? slash + 1 : pattern;
    char *dir_to_read = NULL;
    if (slash) {
        char *tmp = (slash == pattern) ? csg_str_dup("/") : csg_str_ndup(pattern, (size_t)(slash - pattern));
        dir_to_read = csg_bash_resolve_path(sh, tmp);
        free(tmp);
    } else {
        dir_to_read = csg_str_dup(sh->cwd);
    }

    csg_vfs_dirent_t *ents = NULL;
    size_t count = 0;
    bool found = false;
    if (dir_to_read && csg_vfs_readdir(sh->vfs, dir_to_read, &ents, &count) == CSG_VFS_OK) {
        size_t start_idx = *argc;
        for (size_t i = 0; i < count; i++) {
            const char *name = ents[i].name;
            if (name[0] == '.' && base_pat[0] != '.') continue;
            if (glob_match_impl(base_pat, name)) {
                size_t plen = strlen(dir_prefix);
                size_t nlen = strlen(name);
                char *full = (char *)malloc(plen + nlen + 1);
                if (!full) break;
                memcpy(full, dir_prefix, plen);
                memcpy(full + plen, name, nlen + 1);
                if (*argc == *cap) {
                    *cap = *cap ? *cap * 2 : 8;
                    *argv = (char **)realloc(*argv, (*cap) * sizeof(char *));
                }
                (*argv)[(*argc)++] = full;
                found = true;
            }
        }
        csg_vfs_readdir_free(ents);
        if (found && *argc > start_idx + 1) {
            qsort((*argv) + start_idx, *argc - start_idx, sizeof(char *), str_cmp_ptr);
        }
    }
    free(dir_to_read);
    free(dir_prefix);

    if (!found) {
        if (*argc == *cap) {
            *cap = *cap ? *cap * 2 : 8;
            *argv = (char **)realloc(*argv, (*cap) * sizeof(char *));
        }
        (*argv)[(*argc)++] = csg_str_dup(pattern);
    }
}

/* ------------------------------------------------------------------------- */
/* Builtins                                                                  */
/* ------------------------------------------------------------------------- */

static bool is_builtin(const char *name) {
    static const char *const list[] = {
        "cd", "pwd", "echo", "printf", "export", "unset", "local", "set",
        "shift", "test", "[", "[[", "true", ":", "false", "exit", "return",
        "break", "continue", "eval", "source", ".", "alias", "unalias",
        "type", "which", "read", "history", "help", "env", NULL
    };
    for (int i = 0; list[i]; i++) {
        if (strcmp(name, list[i]) == 0) return true;
    }
    return false;
}

static void echo_emit_escaped(const char *s, csg_sbuf_t *out, bool *stop) {
    for (size_t i = 0; s[i]; i++) {
        if (s[i] == '\\' && s[i + 1]) {
            char e = s[++i];
            switch (e) {
                case 'n': csg_sbuf_append_char(out, '\n'); break;
                case 't': csg_sbuf_append_char(out, '\t'); break;
                case 'r': csg_sbuf_append_char(out, '\r'); break;
                case 'a': csg_sbuf_append_char(out, '\a'); break;
                case 'b': csg_sbuf_append_char(out, '\b'); break;
                case 'e': csg_sbuf_append_char(out, '\x1b'); break;
                case 'f': csg_sbuf_append_char(out, '\f'); break;
                case 'v': csg_sbuf_append_char(out, '\v'); break;
                case '\\': csg_sbuf_append_char(out, '\\'); break;
                case 'c': *stop = true; return;
                default:
                    csg_sbuf_append_char(out, '\\');
                    csg_sbuf_append_char(out, e);
                    break;
            }
        } else {
            csg_sbuf_append_char(out, s[i]);
        }
    }
}

static int builtin_printf(int argc, char **argv, csg_sbuf_t *out, csg_sbuf_t *err) {
    if (argc < 2) {
        csg_sbuf_append_str(err, "printf: usage: printf format [arguments]\n");
        return 2;
    }
    const char *fmt = argv[1];
    int argi = 2;
    for (size_t i = 0; fmt[i]; i++) {
        if (fmt[i] == '\\' && fmt[i + 1]) {
            char e = fmt[++i];
            switch (e) {
                case 'n': csg_sbuf_append_char(out, '\n'); break;
                case 't': csg_sbuf_append_char(out, '\t'); break;
                case 'r': csg_sbuf_append_char(out, '\r'); break;
                case '\\': csg_sbuf_append_char(out, '\\'); break;
                default:
                    csg_sbuf_append_char(out, '\\');
                    csg_sbuf_append_char(out, e);
                    break;
            }
            continue;
        }
        if (fmt[i] == '%' && fmt[i + 1]) {
            if (fmt[i + 1] == '%') {
                csg_sbuf_append_char(out, '%');
                i++;
                continue;
            }
            char spec[32];
            size_t si = 0;
            spec[si++] = '%';
            i++;
            while (fmt[i] && si + 2 < sizeof(spec) &&
                   strchr("-+ #0123456789.", fmt[i])) {
                spec[si++] = fmt[i++];
            }
            char conv = fmt[i];
            const char *arg = (argi < argc) ? argv[argi++] : "";
            char buf[256];
            if (conv == 's') {
                spec[si++] = 's';
                spec[si] = '\0';
                snprintf(buf, sizeof(buf), spec, arg);
                csg_sbuf_append_str(out, buf);
            } else if (conv == 'd' || conv == 'i') {
                spec[si++] = 'l';
                spec[si++] = 'l';
                spec[si++] = 'd';
                spec[si] = '\0';
                long long v = arg[0] ? strtoll(arg, NULL, 0) : 0;
                snprintf(buf, sizeof(buf), spec, v);
                csg_sbuf_append_str(out, buf);
            } else if (conv == 'u' || conv == 'x' || conv == 'X' || conv == 'o') {
                spec[si++] = 'l';
                spec[si++] = 'l';
                spec[si++] = conv;
                spec[si] = '\0';
                unsigned long long v = arg[0] ? strtoull(arg, NULL, 0) : 0;
                snprintf(buf, sizeof(buf), spec, v);
                csg_sbuf_append_str(out, buf);
            } else if (conv == 'f' || conv == 'g' || conv == 'e') {
                spec[si++] = conv;
                spec[si] = '\0';
                double v = arg[0] ? strtod(arg, NULL) : 0.0;
                snprintf(buf, sizeof(buf), spec, v);
                csg_sbuf_append_str(out, buf);
            } else if (conv == 'c') {
                csg_sbuf_append_char(out, arg[0] ? arg[0] : '\0');
            } else {
                csg_sbuf_append_char(out, conv);
            }
            continue;
        }
        csg_sbuf_append_char(out, fmt[i]);
    }
    return 0;
}

typedef struct csg_test_state {
    csg_bash_t *sh;
    char **argv;
    int pos;
    int end;
    bool err;
} csg_test_state_t;

static bool test_or(csg_test_state_t *ts);

static bool test_file_flag(csg_bash_t *sh, const char *op, const char *path) {
    if (!sh->vfs) return false;
    char *full = csg_bash_resolve_path(sh, path);
    if (!full) return false;
    csg_vfs_stat_t st;
    int rc = (strcmp(op, "-L") == 0 || strcmp(op, "-h") == 0)
                 ? csg_vfs_lstat(sh->vfs, full, &st)
                 : csg_vfs_stat(sh->vfs, full, &st);
    free(full);
    if (rc != CSG_VFS_OK) return false;
    if (strcmp(op, "-e") == 0) return true;
    if (strcmp(op, "-f") == 0) return st.is_file;
    if (strcmp(op, "-d") == 0) return st.is_dir;
    if (strcmp(op, "-L") == 0 || strcmp(op, "-h") == 0) return st.is_symlink;
    if (strcmp(op, "-s") == 0) return st.size > 0;
    if (strcmp(op, "-r") == 0) return (st.mode & 0444u) != 0;
    if (strcmp(op, "-w") == 0) return (st.mode & 0222u) != 0;
    if (strcmp(op, "-x") == 0) return (st.mode & 0111u) != 0;
    return false;
}

static bool test_primary(csg_test_state_t *ts) {
    if (ts->pos >= ts->end) return false;
    const char *a = ts->argv[ts->pos];

    if (strcmp(a, "!") == 0) {
        ts->pos++;
        return !test_primary(ts);
    }
    if (strcmp(a, "(") == 0) {
        ts->pos++;
        bool v = test_or(ts);
        if (ts->pos < ts->end && strcmp(ts->argv[ts->pos], ")") == 0) ts->pos++;
        return v;
    }
    /* Unary operators */
    if (ts->pos + 1 < ts->end && a[0] == '-' && a[1] != '\0' && a[2] == '\0') {
        const char *b = ts->argv[ts->pos + 1];
        if (strcmp(a, "-z") == 0) { ts->pos += 2; return b[0] == '\0'; }
        if (strcmp(a, "-n") == 0) { ts->pos += 2; return b[0] != '\0'; }
        if (strchr("efdLhrwxs", a[1])) {
            ts->pos += 2;
            return test_file_flag(ts->sh, a, b);
        }
    }
    /* Binary operators */
    if (ts->pos + 2 < ts->end) {
        const char *op = ts->argv[ts->pos + 1];
        const char *b = ts->argv[ts->pos + 2];
        if (strcmp(op, "=") == 0 || strcmp(op, "==") == 0) {
            ts->pos += 3;
            return strcmp(a, b) == 0;
        }
        if (strcmp(op, "!=") == 0) {
            ts->pos += 3;
            return strcmp(a, b) != 0;
        }
        if (strcmp(op, "<") == 0) { ts->pos += 3; return strcmp(a, b) < 0; }
        if (strcmp(op, ">") == 0) { ts->pos += 3; return strcmp(a, b) > 0; }
        if (strcmp(op, "=~") == 0) {
            ts->pos += 3;
            return strstr(a, b) != NULL || glob_match_impl(b, a);
        }
        if (strcmp(op, "-eq") == 0 || strcmp(op, "-ne") == 0 ||
            strcmp(op, "-lt") == 0 || strcmp(op, "-le") == 0 ||
            strcmp(op, "-gt") == 0 || strcmp(op, "-ge") == 0) {
            ts->pos += 3;
            int64_t x = (int64_t)strtoll(a, NULL, 0);
            int64_t y = (int64_t)strtoll(b, NULL, 0);
            if (strcmp(op, "-eq") == 0) return x == y;
            if (strcmp(op, "-ne") == 0) return x != y;
            if (strcmp(op, "-lt") == 0) return x < y;
            if (strcmp(op, "-le") == 0) return x <= y;
            if (strcmp(op, "-gt") == 0) return x > y;
            if (strcmp(op, "-ge") == 0) return x >= y;
        }
    }
    ts->pos++;
    return a[0] != '\0';
}

static bool test_and(csg_test_state_t *ts) {
    bool v = test_primary(ts);
    while (ts->pos < ts->end &&
           (strcmp(ts->argv[ts->pos], "-a") == 0 || strcmp(ts->argv[ts->pos], "&&") == 0)) {
        ts->pos++;
        bool r = test_primary(ts);
        v = v && r;
    }
    return v;
}

static bool test_or(csg_test_state_t *ts) {
    bool v = test_and(ts);
    while (ts->pos < ts->end &&
           (strcmp(ts->argv[ts->pos], "-o") == 0 || strcmp(ts->argv[ts->pos], "||") == 0)) {
        ts->pos++;
        bool r = test_and(ts);
        v = v || r;
    }
    return v;
}

static int run_builtin(csg_bash_t *sh, int argc, char **argv, csg_exec_ctx_t *io) {
    const char *cmd = argv[0];

    if (strcmp(cmd, "true") == 0 || strcmp(cmd, ":") == 0) return 0;
    if (strcmp(cmd, "false") == 0) return 1;

    if (strcmp(cmd, "pwd") == 0) {
        csg_sbuf_append_str(io->out, sh->cwd);
        csg_sbuf_append_char(io->out, '\n');
        return 0;
    }

    if (strcmp(cmd, "cd") == 0) {
        const char *target = (argc > 1) ? argv[1] : var_get(sh, "HOME");
        if (!target || !target[0]) target = "/home/user";
        if (strcmp(target, "-") == 0) {
            target = var_get(sh, "OLDPWD");
            if (!target) {
                csg_sbuf_append_str(io->err, "cd: OLDPWD not set\n");
                return 1;
            }
            csg_sbuf_append_str(io->out, target);
            csg_sbuf_append_char(io->out, '\n');
        }
        char *full = csg_bash_resolve_path(sh, target);
        if (!full) {
            csg_sbuf_append_str(io->err, "cd: invalid path\n");
            return 1;
        }
        if (sh->vfs && !csg_vfs_is_dir(sh->vfs, full)) {
            csg_sbuf_append_str(io->err, "cd: not a directory: ");
            csg_sbuf_append_str(io->err, target);
            csg_sbuf_append_char(io->err, '\n');
            free(full);
            return 1;
        }
        var_set_internal(sh, "OLDPWD", sh->cwd, true, true, false);
        free(sh->cwd);
        sh->cwd = full;
        var_set_internal(sh, "PWD", sh->cwd, true, true, false);
        if (sh->vfs) (void)csg_vfs_set_cwd(sh->vfs, sh->cwd);
        return 0;
    }

    if (strcmp(cmd, "echo") == 0) {
        bool no_nl = false;
        bool interp = false;
        int i = 1;
        while (i < argc && argv[i][0] == '-' && argv[i][1] != '\0') {
            bool valid = true;
            for (const char *p = argv[i] + 1; *p; p++) {
                if (*p != 'n' && *p != 'e' && *p != 'E') { valid = false; break; }
            }
            if (!valid) break;
            for (const char *p = argv[i] + 1; *p; p++) {
                if (*p == 'n') no_nl = true;
                else if (*p == 'e') interp = true;
                else if (*p == 'E') interp = false;
            }
            i++;
        }
        bool stop = false;
        for (; i < argc && !stop; i++) {
            if (i > 1 && !(argv[i - 1][0] == '-' &&
                           (strcmp(argv[i - 1], "-n") == 0 ||
                            strcmp(argv[i - 1], "-e") == 0 ||
                            strcmp(argv[i - 1], "-E") == 0 ||
                            strcmp(argv[i - 1], "-ne") == 0 ||
                            strcmp(argv[i - 1], "-en") == 0))) {
                csg_sbuf_append_char(io->out, ' ');
            }
            if (interp) echo_emit_escaped(argv[i], io->out, &stop);
            else csg_sbuf_append_str(io->out, argv[i]);
        }
        if (!no_nl && !stop) csg_sbuf_append_char(io->out, '\n');
        return 0;
    }

    if (strcmp(cmd, "printf") == 0) {
        return builtin_printf(argc, argv, io->out, io->err);
    }

    if (strcmp(cmd, "export") == 0) {
        if (argc == 1 || (argc == 2 && strcmp(argv[1], "-p") == 0)) {
            for (size_t i = 0; i < sh->var_len; i++) {
                if (sh->vars[i].exported) {
                    csg_sbuf_append_str(io->out, "export ");
                    csg_sbuf_append_str(io->out, sh->vars[i].key);
                    csg_sbuf_append_char(io->out, '=');
                    csg_sbuf_append_str(io->out, sh->vars[i].val);
                    csg_sbuf_append_char(io->out, '\n');
                }
            }
            return 0;
        }
        bool unexport = (strcmp(argv[1], "-n") == 0);
        for (int i = unexport ? 2 : 1; i < argc; i++) {
            const char *eq = strchr(argv[i], '=');
            if (eq) {
                char *k = csg_str_ndup(argv[i], (size_t)(eq - argv[i]));
                if (!csg_is_valid_ident(k, strlen(k))) {
                    csg_sbuf_append_str(io->err, "export: not a valid identifier\n");
                    free(k);
                    return 1;
                }
                var_set_internal(sh, k, eq + 1, true, !unexport, false);
                free(k);
            } else {
                if (!csg_is_valid_ident(argv[i], strlen(argv[i]))) {
                    csg_sbuf_append_str(io->err, "export: not a valid identifier\n");
                    return 1;
                }
                const char *cur = var_get(sh, argv[i]);
                var_set_internal(sh, argv[i], cur ? cur : "", true, !unexport, false);
            }
        }
        return 0;
    }

    if (strcmp(cmd, "env") == 0) {
        for (size_t i = 0; i < sh->var_len; i++) {
            if (sh->vars[i].exported) {
                csg_sbuf_append_str(io->out, sh->vars[i].key);
                csg_sbuf_append_char(io->out, '=');
                csg_sbuf_append_str(io->out, sh->vars[i].val);
                csg_sbuf_append_char(io->out, '\n');
            }
        }
        return 0;
    }

    if (strcmp(cmd, "unset") == 0) {
        bool do_func = false;
        int start = 1;
        if (argc > 1 && strcmp(argv[1], "-f") == 0) { do_func = true; start = 2; }
        else if (argc > 1 && strcmp(argv[1], "-v") == 0) { start = 2; }
        for (int i = start; i < argc; i++) {
            if (do_func) unset_func(sh, argv[i]);
            else csg_bash_unset_env(sh, argv[i]);
        }
        return 0;
    }

    if (strcmp(cmd, "local") == 0) {
        for (int i = 1; i < argc; i++) {
            const char *eq = strchr(argv[i], '=');
            if (eq) {
                char *k = csg_str_ndup(argv[i], (size_t)(eq - argv[i]));
                var_set_internal(sh, k, eq + 1, false, false, true);
                free(k);
            } else {
                var_set_internal(sh, argv[i], "", false, false, true);
            }
        }
        return 0;
    }

    if (strcmp(cmd, "set") == 0) {
        for (int i = 1; i < argc; i++) {
            const char *a = argv[i];
            if (strcmp(a, "--") == 0) {
                for (size_t j = 0; j < sh->pos_argc; j++) free(sh->pos_args[j]);
                free(sh->pos_args);
                size_t nc = (size_t)(argc - (i + 1));
                sh->pos_args = nc ? (char **)calloc(nc, sizeof(char *)) : NULL;
                sh->pos_argc = nc;
                for (size_t j = 0; j < nc; j++) {
                    sh->pos_args[j] = csg_str_dup(argv[i + 1 + (int)j]);
                }
                break;
            }
            if ((a[0] == '-' || a[0] == '+') && a[1] != '\0') {
                bool on = (a[0] == '-');
                if (strcmp(a + 1, "o") == 0 && i + 1 < argc) {
                    const char *opt = argv[++i];
                    if (strcmp(opt, "pipefail") == 0) sh->opt_pipefail = on;
                    else if (strcmp(opt, "noglob") == 0) sh->opt_noglob = on;
                    else if (strcmp(opt, "errexit") == 0) sh->opt_e = on;
                    else if (strcmp(opt, "nounset") == 0) sh->opt_u = on;
                    else if (strcmp(opt, "xtrace") == 0) sh->opt_x = on;
                    continue;
                }
                for (const char *p = a + 1; *p; p++) {
                    if (*p == 'e') sh->opt_e = on;
                    else if (*p == 'u') sh->opt_u = on;
                    else if (*p == 'x') sh->opt_x = on;
                    else if (*p == 'f') sh->opt_noglob = on;
                }
            }
        }
        return 0;
    }

    if (strcmp(cmd, "shift") == 0) {
        size_t n = (argc > 1) ? (size_t)strtoul(argv[1], NULL, 10) : 1;
        if (n > sh->pos_argc) return 1;
        for (size_t i = 0; i < n; i++) free(sh->pos_args[i]);
        memmove(sh->pos_args, sh->pos_args + n, (sh->pos_argc - n) * sizeof(char *));
        sh->pos_argc -= n;
        return 0;
    }

    if (strcmp(cmd, "test") == 0 || strcmp(cmd, "[") == 0 || strcmp(cmd, "[[") == 0) {
        int end = argc;
        if (strcmp(cmd, "[") == 0) {
            if (argc < 2 || strcmp(argv[argc - 1], "]") != 0) {
                csg_sbuf_append_str(io->err, "[: missing ']'\n");
                return 2;
            }
            end = argc - 1;
        } else if (strcmp(cmd, "[[") == 0) {
            if (argc < 2 || strcmp(argv[argc - 1], "]]") != 0) {
                csg_sbuf_append_str(io->err, "[[: missing ']]'\n");
                return 2;
            }
            end = argc - 1;
        }
        csg_test_state_t ts;
        ts.sh = sh;
        ts.argv = argv;
        ts.pos = 1;
        ts.end = end;
        ts.err = false;
        return test_or(&ts) ? 0 : 1;
    }

    if (strcmp(cmd, "exit") == 0) {
        int code = (argc > 1) ? (int)strtol(argv[1], NULL, 10) : sh->last_status;
        sh->exit_flag = true;
        sh->exit_code = code & 0xFF;
        return sh->exit_code;
    }

    if (strcmp(cmd, "return") == 0) {
        int code = (argc > 1) ? (int)strtol(argv[1], NULL, 10) : sh->last_status;
        sh->return_flag = true;
        sh->return_code = code & 0xFF;
        return sh->return_code;
    }

    if (strcmp(cmd, "break") == 0) {
        int n = (argc > 1) ? (int)strtol(argv[1], NULL, 10) : 1;
        sh->break_count = (n > 0) ? n : 1;
        return 0;
    }

    if (strcmp(cmd, "continue") == 0) {
        int n = (argc > 1) ? (int)strtol(argv[1], NULL, 10) : 1;
        sh->continue_count = (n > 0) ? n : 1;
        return 0;
    }

    if (strcmp(cmd, "eval") == 0) {
        if (sh->recursion_depth >= sh->limits.max_recursion_depth) {
            sh->limit_hit = true;
            csg_sbuf_append_str(io->err, "eval: maximum recursion depth exceeded\n");
            return 1;
        }
        csg_sbuf_t joined;
        csg_sbuf_init(&joined, sh->limits.max_output_bytes);
        for (int i = 1; i < argc; i++) {
            if (i > 1) csg_sbuf_append_char(&joined, ' ');
            csg_sbuf_append_str(&joined, argv[i]);
        }
        char *script = csg_sbuf_take(&joined, NULL);
        sh->recursion_depth++;
        csg_tok_vec_t tv;
        char *lerr = NULL;
        int rc = 0;
        if (csg_bash_lex(script, &tv, &lerr) != 0) {
            csg_sbuf_append_str(io->err, lerr ? lerr : "eval: lex error");
            csg_sbuf_append_char(io->err, '\n');
            free(lerr);
            rc = 2;
        } else {
            char *perr = NULL;
            csg_ast_t *ast = csg_bash_parse(&tv, sh->limits.max_ast_depth, &perr);
            csg_tok_vec_free(&tv);
            if (perr) {
                csg_sbuf_append_str(io->err, perr);
                csg_sbuf_append_char(io->err, '\n');
                free(perr);
                rc = 2;
            } else if (ast) {
                rc = eval_ast(sh, ast, io);
                csg_ast_free(ast);
            }
        }
        sh->recursion_depth--;
        free(script);
        return rc;
    }

    if (strcmp(cmd, "source") == 0 || strcmp(cmd, ".") == 0) {
        if (argc < 2) {
            csg_sbuf_append_str(io->err, "source: filename argument required\n");
            return 2;
        }
        if (sh->recursion_depth >= sh->limits.max_recursion_depth) {
            sh->limit_hit = true;
            csg_sbuf_append_str(io->err, "source: maximum recursion depth exceeded\n");
            return 1;
        }
        if (!sh->vfs) return 1;
        char *full = csg_bash_resolve_path(sh, argv[1]);
        char *text = NULL;
        size_t tlen = 0;
        if (!full || csg_vfs_read_file_text(sh->vfs, full, &text, &tlen) != CSG_VFS_OK) {
            csg_sbuf_append_str(io->err, "source: cannot read file: ");
            csg_sbuf_append_str(io->err, argv[1]);
            csg_sbuf_append_char(io->err, '\n');
            free(full);
            return 1;
        }
        free(full);
        sh->recursion_depth++;
        csg_tok_vec_t tv;
        char *lerr = NULL;
        int rc = 0;
        if (csg_bash_lex(text, &tv, &lerr) != 0) {
            csg_sbuf_append_str(io->err, lerr ? lerr : "source: lex error");
            csg_sbuf_append_char(io->err, '\n');
            free(lerr);
            rc = 2;
        } else {
            char *perr = NULL;
            csg_ast_t *ast = csg_bash_parse(&tv, sh->limits.max_ast_depth, &perr);
            csg_tok_vec_free(&tv);
            if (perr) {
                csg_sbuf_append_str(io->err, perr);
                csg_sbuf_append_char(io->err, '\n');
                free(perr);
                rc = 2;
            } else if (ast) {
                rc = eval_ast(sh, ast, io);
                csg_ast_free(ast);
            }
        }
        sh->recursion_depth--;
        free(text);
        sh->return_flag = false;
        return rc;
    }

    if (strcmp(cmd, "alias") == 0) {
        if (argc == 1) {
            for (size_t i = 0; i < sh->alias_len; i++) {
                csg_sbuf_append_str(io->out, "alias ");
                csg_sbuf_append_str(io->out, sh->aliases[i].name);
                csg_sbuf_append_str(io->out, "='");
                csg_sbuf_append_str(io->out, sh->aliases[i].value);
                csg_sbuf_append_str(io->out, "'\n");
            }
            return 0;
        }
        for (int i = 1; i < argc; i++) {
            const char *eq = strchr(argv[i], '=');
            if (eq) {
                char *k = csg_str_ndup(argv[i], (size_t)(eq - argv[i]));
                set_alias(sh, k, eq + 1);
                free(k);
            } else {
                const char *v = get_alias(sh, argv[i]);
                if (!v) return 1;
                csg_sbuf_append_str(io->out, "alias ");
                csg_sbuf_append_str(io->out, argv[i]);
                csg_sbuf_append_str(io->out, "='");
                csg_sbuf_append_str(io->out, v);
                csg_sbuf_append_str(io->out, "'\n");
            }
        }
        return 0;
    }

    if (strcmp(cmd, "unalias") == 0) {
        for (int i = 1; i < argc; i++) unset_alias(sh, argv[i]);
        return 0;
    }

    if (strcmp(cmd, "type") == 0 || strcmp(cmd, "which") == 0) {
        int rc = 0;
        for (int i = 1; i < argc; i++) {
            if (get_alias(sh, argv[i])) {
                csg_sbuf_append_str(io->out, argv[i]);
                csg_sbuf_append_str(io->out, ": alias\n");
            } else if (get_func(sh, argv[i])) {
                csg_sbuf_append_str(io->out, argv[i]);
                csg_sbuf_append_str(io->out, ": function\n");
            } else if (is_builtin(argv[i])) {
                csg_sbuf_append_str(io->out, argv[i]);
                csg_sbuf_append_str(io->out, ": shell builtin\n");
            } else {
                csg_sbuf_append_str(io->err, argv[i]);
                csg_sbuf_append_str(io->err, ": not found\n");
                rc = 1;
            }
        }
        return rc;
    }

    if (strcmp(cmd, "read") == 0) {
        int i = 1;
        while (i < argc && argv[i][0] == '-' && argv[i][1] != '\0') {
            if (strcmp(argv[i], "-r") == 0) { i++; continue; }
            if (strcmp(argv[i], "-p") == 0 && i + 1 < argc) { i += 2; continue; }
            break;
        }
        if (!io->stdin_buf || io->stdin_len == 0) return 1;
        const char *nl = (const char *)memchr(io->stdin_buf, '\n', io->stdin_len);
        size_t llen = nl ? (size_t)(nl - io->stdin_buf) : io->stdin_len;
        char *line = csg_str_ndup(io->stdin_buf, llen);
        if (i >= argc) {
            var_set_internal(sh, "REPLY", line, false, false, false);
        } else if (i == argc - 1) {
            var_set_internal(sh, argv[i], line, false, false, false);
        } else {
            char *p = line;
            for (; i < argc; i++) {
                while (*p == ' ' || *p == '\t') p++;
                if (i == argc - 1) {
                    var_set_internal(sh, argv[i], p, false, false, false);
                    break;
                }
                char *start = p;
                while (*p && *p != ' ' && *p != '\t') p++;
                char *tok = csg_str_ndup(start, (size_t)(p - start));
                var_set_internal(sh, argv[i], tok, false, false, false);
                free(tok);
            }
        }
        free(line);
        return 0;
    }

    if (strcmp(cmd, "history") == 0) {
        for (size_t i = 0; i < sh->hist_len; i++) {
            char buf[32];
            snprintf(buf, sizeof(buf), "%4zu  ", i + 1);
            csg_sbuf_append_str(io->out, buf);
            csg_sbuf_append_str(io->out, sh->history[i]);
            csg_sbuf_append_char(io->out, '\n');
        }
        return 0;
    }

    if (strcmp(cmd, "help") == 0) {
        csg_sbuf_append_str(io->out,
            "Builtins: cd pwd echo printf export unset local set shift test [ [[ "
            "true false exit return break continue eval source . alias unalias "
            "type which read history help env\n");
        return 0;
    }

    return 127;
}

/* ------------------------------------------------------------------------- */
/* Redirections & AST evaluation                                             */
/* ------------------------------------------------------------------------- */

typedef struct csg_redir_saved {
    csg_sbuf_t cap_out;
    csg_sbuf_t cap_err;
    char *stdin_override;
    size_t stdin_override_len;
    bool redir_out_file;
    bool redir_err_file;
    bool redir_out_append;
    bool redir_err_append;
    bool redir_both;
    bool merge_err_to_out;
    bool merge_out_to_err;
    char *out_path;
    char *err_path;
} csg_redir_saved_t;

static const char *bash_vfs_err_str(int rc) {
    switch (rc) {
        case CSG_VFS_ERR_EACCES: return "Permission denied";
        case CSG_VFS_ERR_EROFS: return "Read-only file system";
        case CSG_VFS_ERR_EISDIR: return "Is a directory";
        case CSG_VFS_ERR_ENOTDIR: return "Not a directory";
        case CSG_VFS_ERR_ENOSPC: return "No space left on device";
        case CSG_VFS_ERR_ENAMETOOLONG: return "File name too long";
        case CSG_VFS_ERR_ELOOP: return "Too many levels of symbolic links";
        default: return "No such file or directory";
    }
}

static int apply_redirs(csg_bash_t *sh, const csg_redir_t *redirs,
                        size_t count, csg_exec_ctx_t *base,
                        csg_exec_ctx_t *eff, csg_redir_saved_t *sv) {
    memset(sv, 0, sizeof(*sv));
    *eff = *base;
    csg_sbuf_init(&sv->cap_out, sh->limits.max_output_bytes);
    csg_sbuf_init(&sv->cap_err, sh->limits.max_output_bytes);

    for (size_t i = 0; i < count; i++) {
        const csg_redir_t *r = &redirs[i];
        if (r->kind == CSG_REDIR_HEREDOC) {
            free(sv->stdin_override);
            if (r->heredoc_quoted) {
                sv->stdin_override = csg_str_dup(r->target ? r->target : "");
            } else {
                sv->stdin_override = expand_word_scalar(sh, r->target ? r->target : "", base->err);
            }
            sv->stdin_override_len = strlen(sv->stdin_override);
            eff->stdin_buf = sv->stdin_override;
            eff->stdin_len = sv->stdin_override_len;
            continue;
        }
        if (r->kind == CSG_REDIR_HERESTR) {
            char *w = expand_word_scalar(sh, r->target, base->err);
            size_t wl = strlen(w);
            free(sv->stdin_override);
            sv->stdin_override = (char *)malloc(wl + 2);
            memcpy(sv->stdin_override, w, wl);
            sv->stdin_override[wl] = '\n';
            sv->stdin_override[wl + 1] = '\0';
            sv->stdin_override_len = wl + 1;
            free(w);
            eff->stdin_buf = sv->stdin_override;
            eff->stdin_len = sv->stdin_override_len;
            continue;
        }
        char *tgt = expand_word_scalar(sh, r->target, base->err);
        if (r->kind == CSG_REDIR_READ) {
            if (!sh->vfs) {
                free(tgt);
                return -1;
            }
            char *full = csg_bash_resolve_path(sh, tgt);
            char *data = NULL;
            size_t dlen = 0;
            int rc = full ? csg_vfs_read_file_text(sh->vfs, full, &data, &dlen) : -1;
            free(full);
            if (rc != CSG_VFS_OK) {
                csg_sbuf_append_str(base->err, "bash: ");
                csg_sbuf_append_str(base->err, tgt);
                csg_sbuf_append_str(base->err, ": ");
                csg_sbuf_append_str(base->err, bash_vfs_err_str(rc));
                csg_sbuf_append_char(base->err, '\n');
                free(tgt);
                return -1;
            }
            free(tgt);
            free(sv->stdin_override);
            sv->stdin_override = data;
            sv->stdin_override_len = dlen;
            eff->stdin_buf = data;
            eff->stdin_len = dlen;
            continue;
        }
        if (r->kind == CSG_REDIR_DUP_OUT) {
            if (strcmp(tgt, "1") == 0 && r->fd == 2) {
                sv->merge_err_to_out = true;
                eff->err = &sv->cap_err;
            } else if (strcmp(tgt, "2") == 0 && (r->fd == -1 || r->fd == 1)) {
                sv->merge_out_to_err = true;
                eff->out = &sv->cap_out;
            }
            free(tgt);
            continue;
        }
        if (r->kind == CSG_REDIR_BOTH || r->kind == CSG_REDIR_BOTH_APPEND) {
            free(sv->out_path);
            sv->out_path = csg_bash_resolve_path(sh, tgt);
            sv->redir_out_file = true;
            sv->redir_both = true;
            sv->redir_out_append = (r->kind == CSG_REDIR_BOTH_APPEND);
            eff->out = &sv->cap_out;
            eff->err = &sv->cap_out;
            free(tgt);
            continue;
        }
        if (r->kind == CSG_REDIR_WRITE || r->kind == CSG_REDIR_APPEND) {
            bool app = (r->kind == CSG_REDIR_APPEND);
            if (r->fd == 2) {
                free(sv->err_path);
                sv->err_path = csg_bash_resolve_path(sh, tgt);
                sv->redir_err_file = true;
                sv->redir_err_append = app;
                eff->err = &sv->cap_err;
            } else {
                free(sv->out_path);
                sv->out_path = csg_bash_resolve_path(sh, tgt);
                sv->redir_out_file = true;
                sv->redir_out_append = app;
                eff->out = &sv->cap_out;
            }
            free(tgt);
            continue;
        }
        free(tgt);
    }
    return 0;
}

static int finish_redirs(csg_bash_t *sh, csg_exec_ctx_t *base, csg_redir_saved_t *sv, bool flush) {
    int err = 0;
    if (flush) {
        if (sv->merge_err_to_out && sv->cap_err.len > 0) {
            if (sv->redir_out_file) {
                csg_sbuf_append(&sv->cap_out, sv->cap_err.data, sv->cap_err.len);
            } else {
                csg_sbuf_append(base->out, sv->cap_err.data, sv->cap_err.len);
            }
        }
        if (sv->merge_out_to_err && sv->cap_out.len > 0) {
            csg_sbuf_append(base->err, sv->cap_out.data, sv->cap_out.len);
        }
        if (sv->redir_out_file && sv->out_path && sh->vfs) {
            const char *d = sv->cap_out.data ? sv->cap_out.data : "";
            int wrc = sv->redir_out_append
                ? csg_vfs_append_file(sh->vfs, sv->out_path, d, sv->cap_out.len)
                : csg_vfs_write_file(sh->vfs, sv->out_path, d, sv->cap_out.len,
                                     CSG_VFS_DEFAULT_FILE_MODE);
            if (wrc != CSG_VFS_OK) {
                csg_sbuf_append_str(base->err, "bash: ");
                csg_sbuf_append_str(base->err, sv->out_path);
                csg_sbuf_append_str(base->err, ": ");
                csg_sbuf_append_str(base->err, bash_vfs_err_str(wrc));
                csg_sbuf_append_char(base->err, '\n');
                err = -1;
            }
        }
        if (sv->redir_err_file && sv->err_path && sh->vfs) {
            const char *d = sv->cap_err.data ? sv->cap_err.data : "";
            int wrc = sv->redir_err_append
                ? csg_vfs_append_file(sh->vfs, sv->err_path, d, sv->cap_err.len)
                : csg_vfs_write_file(sh->vfs, sv->err_path, d, sv->cap_err.len,
                                     CSG_VFS_DEFAULT_FILE_MODE);
            if (wrc != CSG_VFS_OK) {
                csg_sbuf_append_str(base->err, "bash: ");
                csg_sbuf_append_str(base->err, sv->err_path);
                csg_sbuf_append_str(base->err, ": ");
                csg_sbuf_append_str(base->err, bash_vfs_err_str(wrc));
                csg_sbuf_append_char(base->err, '\n');
                err = -1;
            }
        }
    }
    csg_sbuf_free(&sv->cap_out);
    csg_sbuf_free(&sv->cap_err);
    free(sv->stdin_override);
    free(sv->out_path);
    free(sv->err_path);
    return err;
}

static int eval_simple(csg_bash_t *sh, const csg_ast_t *node, csg_exec_ctx_t *base) {
    csg_exec_ctx_t eff;
    csg_redir_saved_t sv;
    if (apply_redirs(sh, node->redirs, node->redir_count, base, &eff, &sv) != 0) {
        (void)finish_redirs(sh, base, &sv, false);
        return 1;
    }

    /* Expand command words */
    char **argv = NULL;
    size_t argc = 0;
    size_t cap = 0;
    for (size_t i = 0; i < node->as.simple.word_count; i++) {
        bool had_quote = false;
        bool has_glob = false;
        char *w = expand_word_impl(sh, node->as.simple.words[i],
                                   &had_quote, &has_glob, eff.err);
        if (has_glob && !had_quote) {
            expand_glob_into(sh, w, &argv, &argc, &cap);
            free(w);
        } else {
            if (argc == cap) {
                cap = cap ? cap * 2 : 8;
                argv = (char **)realloc(argv, cap * sizeof(char *));
            }
            argv[argc++] = w;
        }
    }

    /* Alias expansion for first word */
    if (argc > 0) {
        const char *av = get_alias(sh, argv[0]);
        if (av && sh->recursion_depth < sh->limits.max_recursion_depth) {
            csg_sbuf_t joined;
            csg_sbuf_init(&joined, sh->limits.max_output_bytes);
            csg_sbuf_append_str(&joined, av);
            for (size_t i = 1; i < argc; i++) {
                csg_sbuf_append_char(&joined, ' ');
                csg_sbuf_append_str(&joined, argv[i]);
            }
            for (size_t i = 0; i < argc; i++) free(argv[i]);
            free(argv);
            char *script = csg_sbuf_take(&joined, NULL);
            sh->recursion_depth++;
            csg_tok_vec_t tv;
            int rc = 0;
            if (csg_bash_lex(script, &tv, NULL) == 0) {
                csg_ast_t *ast = csg_bash_parse(&tv, sh->limits.max_ast_depth, NULL);
                csg_tok_vec_free(&tv);
                if (ast) {
                    rc = eval_ast(sh, ast, &eff);
                    csg_ast_free(ast);
                }
            }
            sh->recursion_depth--;
            free(script);
            if (finish_redirs(sh, base, &sv, true) != 0) rc = 1;
            return rc;
        }
    }

    /* Pure assignments (no command word) */
    if (argc == 0) {
        for (size_t i = 0; i < node->as.simple.assign_count; i++) {
            const csg_assign_t *a = &node->as.simple.assigns[i];
            char *v = expand_word_scalar(sh, a->value, eff.err);
            if (a->append) {
                const char *old = var_get(sh, a->name);
                csg_sbuf_t b;
                csg_sbuf_init(&b, sh->limits.max_output_bytes);
                if (old) csg_sbuf_append_str(&b, old);
                csg_sbuf_append_str(&b, v);
                free(v);
                v = csg_sbuf_take(&b, NULL);
            }
            var_set_internal(sh, a->name, v, false, false, false);
            free(v);
        }
        free(argv);
        if (finish_redirs(sh, base, &sv, true) != 0) sh->last_status = 1;
        return sh->last_status;
    }

    /* Temporary env overrides for command invocation */
    bool has_temp = (node->as.simple.assign_count > 0);
    int saved_scope = sh->scope_depth;
    if (has_temp) {
        sh->scope_depth++;
        for (size_t i = 0; i < node->as.simple.assign_count; i++) {
            const csg_assign_t *a = &node->as.simple.assigns[i];
            char *v = expand_word_scalar(sh, a->value, eff.err);
            var_set_internal(sh, a->name, v, true, true, true);
            free(v);
        }
    }

    int rc = 127;
    const csg_func_t *fn = get_func(sh, argv[0]);
    if (fn) {
        if (sh->recursion_depth >= sh->limits.max_recursion_depth) {
            sh->limit_hit = true;
            csg_sbuf_append_str(eff.err, "bash: maximum function recursion depth exceeded\n");
            rc = 1;
        } else {
            char **old_args = sh->pos_args;
            size_t old_argc = sh->pos_argc;
            sh->pos_argc = argc - 1;
            sh->pos_args = sh->pos_argc ? (char **)calloc(sh->pos_argc, sizeof(char *)) : NULL;
            for (size_t i = 0; i < sh->pos_argc; i++) {
                sh->pos_args[i] = csg_str_dup(argv[i + 1]);
            }
            sh->scope_depth++;
            sh->recursion_depth++;
            rc = eval_ast(sh, fn->body, &eff);
            sh->recursion_depth--;
            if (sh->return_flag) {
                rc = sh->return_code;
                sh->return_flag = false;
            }
            var_pop_scope(sh, sh->scope_depth);
            sh->scope_depth--;
            for (size_t i = 0; i < sh->pos_argc; i++) free(sh->pos_args[i]);
            free(sh->pos_args);
            sh->pos_args = old_args;
            sh->pos_argc = old_argc;
        }
    } else if (is_builtin(argv[0])) {
        rc = run_builtin(sh, (int)argc, argv, &eff);
    } else if (sh->ext_cmd) {
        const char **ek = (const char **)calloc(sh->var_len + 1, sizeof(char *));
        const char **ev = (const char **)calloc(sh->var_len + 1, sizeof(char *));
        size_t ec = 0;
        for (size_t i = 0; i < sh->var_len; i++) {
            if (sh->vars[i].exported) {
                ek[ec] = sh->vars[i].key;
                ev[ec] = sh->vars[i].val;
                ec++;
            }
        }
        char *sout = NULL;
        size_t sout_len = 0;
        char *serr = NULL;
        size_t serr_len = 0;
        rc = sh->ext_cmd(sh->ext_ctx, (int)argc, (const char *const *)argv,
                         eff.stdin_buf ? eff.stdin_buf : "", eff.stdin_len,
                         &sout, &sout_len, &serr, &serr_len,
                         sh->cwd, ek, ev, ec);
        if (sout && sout_len > 0) csg_sbuf_append(eff.out, sout, sout_len);
        if (serr && serr_len > 0) csg_sbuf_append(eff.err, serr, serr_len);
        free(sout);
        free(serr);
        free(ek);
        free(ev);
    } else {
        csg_sbuf_append_str(eff.err, argv[0]);
        csg_sbuf_append_str(eff.err, ": command not found\n");
        rc = 127;
    }

    if (has_temp) {
        var_pop_scope(sh, sh->scope_depth);
        sh->scope_depth = saved_scope;
    }
    for (size_t i = 0; i < argc; i++) free(argv[i]);
    free(argv);
    if (finish_redirs(sh, base, &sv, true) != 0) rc = 1;
    return rc;
}

static int eval_ast(csg_bash_t *sh, const csg_ast_t *node, csg_exec_ctx_t *io) {
    if (!node || sh->exit_flag || sh->return_flag || sh->limit_hit) {
        return sh->last_status;
    }
    if (sh->break_count > 0 || sh->continue_count > 0) {
        return sh->last_status;
    }

    int rc = 0;
    switch (node->type) {
        case CSG_AST_LIST:
            for (size_t i = 0; i < node->as.list.count; i++) {
                rc = eval_ast(sh, node->as.list.items[i], io);
                sh->last_status = rc;
                if (sh->exit_flag || sh->return_flag || sh->limit_hit ||
                    sh->break_count > 0 || sh->continue_count > 0) {
                    break;
                }
            }
            return rc;

        case CSG_AST_AND_OR:
            rc = eval_ast(sh, node->as.and_or.left, io);
            sh->last_status = rc;
            if (sh->exit_flag || sh->return_flag || sh->limit_hit ||
                sh->break_count > 0 || sh->continue_count > 0) {
                return rc;
            }
            if (node->as.and_or.is_or) {
                if (rc != 0) rc = eval_ast(sh, node->as.and_or.right, io);
            } else {
                if (rc == 0) rc = eval_ast(sh, node->as.and_or.right, io);
            }
            sh->last_status = rc;
            return rc;

        case CSG_AST_PIPELINE: {
            size_t cnt = node->as.pipeline.count;
            char *pipe_buf = NULL;
            size_t pipe_len = 0;
            int fail_rc = 0;
            for (size_t i = 0; i < cnt; i++) {
                bool last = (i + 1 == cnt);
                csg_sbuf_t stage_out;
                csg_sbuf_init(&stage_out, sh->limits.max_output_bytes);
                csg_exec_ctx_t st;
                st.stdin_buf = (i == 0) ? io->stdin_buf : pipe_buf;
                st.stdin_len = (i == 0) ? io->stdin_len : pipe_len;
                st.out = last ? io->out : &stage_out;
                st.err = io->err;
                rc = eval_ast(sh, node->as.pipeline.cmds[i], &st);
                if (rc != 0) fail_rc = rc;
                free(pipe_buf);
                pipe_buf = NULL;
                pipe_len = 0;
                if (!last) {
                    pipe_buf = csg_sbuf_take(&stage_out, &pipe_len);
                } else {
                    csg_sbuf_free(&stage_out);
                }
                if (stage_out.truncated) {
                    sh->limit_hit = true;
                    break;
                }
            }
            free(pipe_buf);
            if (sh->opt_pipefail && fail_rc != 0) rc = fail_rc;
            if (node->as.pipeline.negated) rc = (rc == 0) ? 1 : 0;
            sh->last_status = rc;
            return rc;
        }

        case CSG_AST_SIMPLE:
            rc = eval_simple(sh, node, io);
            sh->last_status = rc;
            return rc;

        case CSG_AST_SUBSHELL: {
            csg_exec_ctx_t eff;
            csg_redir_saved_t sv;
            if (apply_redirs(sh, node->redirs, node->redir_count, io, &eff, &sv) != 0) {
                (void)finish_redirs(sh, io, &sv, false);
                return 1;
            }
            csg_bash_t *sub = bash_clone_subshell(sh);
            if (!sub) {
                (void)finish_redirs(sh, io, &sv, false);
                return 1;
            }
            rc = eval_ast(sub, node->as.group.body, &eff);
            if (sub->limit_hit) sh->limit_hit = true;
            sh->alloc_count = sub->alloc_count;
            csg_bash_destroy(sub);
            if (finish_redirs(sh, io, &sv, true) != 0) rc = 1;
            sh->last_status = rc;
            return rc;
        }

        case CSG_AST_BRACE: {
            csg_exec_ctx_t eff;
            csg_redir_saved_t sv;
            if (apply_redirs(sh, node->redirs, node->redir_count, io, &eff, &sv) != 0) {
                (void)finish_redirs(sh, io, &sv, false);
                return 1;
            }
            rc = eval_ast(sh, node->as.group.body, &eff);
            if (finish_redirs(sh, io, &sv, true) != 0) rc = 1;
            sh->last_status = rc;
            return rc;
        }

        case CSG_AST_IF: {
            csg_exec_ctx_t eff;
            csg_redir_saved_t sv;
            if (apply_redirs(sh, node->redirs, node->redir_count, io, &eff, &sv) != 0) {
                (void)finish_redirs(sh, io, &sv, false);
                return 1;
            }
            bool matched = false;
            for (size_t i = 0; i < node->as.if_stmt.branch_count; i++) {
                int crc = eval_ast(sh, node->as.if_stmt.branches[i].cond, &eff);
                if (crc == 0) {
                    rc = eval_ast(sh, node->as.if_stmt.branches[i].body, &eff);
                    matched = true;
                    break;
                }
            }
            if (!matched && node->as.if_stmt.else_body) {
                rc = eval_ast(sh, node->as.if_stmt.else_body, &eff);
            }
            if (finish_redirs(sh, io, &sv, true) != 0) rc = 1;
            sh->last_status = rc;
            return rc;
        }

        case CSG_AST_FOR: {
            csg_exec_ctx_t eff;
            csg_redir_saved_t sv;
            if (apply_redirs(sh, node->redirs, node->redir_count, io, &eff, &sv) != 0) {
                (void)finish_redirs(sh, io, &sv, false);
                return 1;
            }
            char **items = NULL;
            size_t icnt = 0;
            size_t icap = 0;
            if (node->as.for_stmt.has_in) {
                for (size_t i = 0; i < node->as.for_stmt.word_count; i++) {
                    bool hq = false, hg = false;
                    char *w = expand_word_impl(sh, node->as.for_stmt.words[i], &hq, &hg, eff.err);
                    if (hg && !hq) {
                        expand_glob_into(sh, w, &items, &icnt, &icap);
                        free(w);
                    } else {
                        if (icnt == icap) {
                            icap = icap ? icap * 2 : 8;
                            items = (char **)realloc(items, icap * sizeof(char *));
                        }
                        items[icnt++] = w;
                    }
                }
            } else {
                icnt = sh->pos_argc;
                items = icnt ? (char **)calloc(icnt, sizeof(char *)) : NULL;
                for (size_t i = 0; i < icnt; i++) items[i] = csg_str_dup(sh->pos_args[i]);
            }
            sh->loop_depth++;
            for (size_t i = 0; i < icnt; i++) {
                if (i >= sh->limits.max_loop_iters) {
                    sh->limit_hit = true;
                    csg_sbuf_append_str(eff.err, "bash: maximum loop iterations exceeded\n");
                    rc = 1;
                    break;
                }
                var_set_internal(sh, node->as.for_stmt.var_name, items[i], false, false, false);
                rc = eval_ast(sh, node->as.for_stmt.body, &eff);
                if (sh->exit_flag || sh->return_flag || sh->limit_hit) break;
                if (sh->break_count > 0) {
                    sh->break_count--;
                    break;
                }
                if (sh->continue_count > 0) {
                    sh->continue_count--;
                    continue;
                }
            }
            sh->loop_depth--;
            for (size_t i = 0; i < icnt; i++) free(items[i]);
            free(items);
            if (finish_redirs(sh, io, &sv, true) != 0) rc = 1;
            sh->last_status = rc;
            return rc;
        }

        case CSG_AST_WHILE:
        case CSG_AST_UNTIL: {
            bool is_until = (node->type == CSG_AST_UNTIL);
            csg_exec_ctx_t eff;
            csg_redir_saved_t sv;
            if (apply_redirs(sh, node->redirs, node->redir_count, io, &eff, &sv) != 0) {
                (void)finish_redirs(sh, io, &sv, false);
                return 1;
            }
            sh->loop_depth++;
            size_t iters = 0;
            for (;;) {
                if (iters++ >= sh->limits.max_loop_iters) {
                    sh->limit_hit = true;
                    csg_sbuf_append_str(eff.err, "bash: maximum loop iterations exceeded\n");
                    rc = 1;
                    break;
                }
                int crc = eval_ast(sh, node->as.loop.cond, &eff);
                if (sh->exit_flag || sh->return_flag || sh->limit_hit) break;
                if ((!is_until && crc != 0) || (is_until && crc == 0)) break;
                rc = eval_ast(sh, node->as.loop.body, &eff);
                if (sh->exit_flag || sh->return_flag || sh->limit_hit) break;
                if (sh->break_count > 0) {
                    sh->break_count--;
                    break;
                }
                if (sh->continue_count > 0) {
                    sh->continue_count--;
                    continue;
                }
            }
            sh->loop_depth--;
            if (finish_redirs(sh, io, &sv, true) != 0) rc = 1;
            sh->last_status = rc;
            return rc;
        }

        case CSG_AST_CASE: {
            csg_exec_ctx_t eff;
            csg_redir_saved_t sv;
            if (apply_redirs(sh, node->redirs, node->redir_count, io, &eff, &sv) != 0) {
                (void)finish_redirs(sh, io, &sv, false);
                return 1;
            }
            char *word = expand_word_scalar(sh, node->as.case_stmt.word, eff.err);
            for (size_t i = 0; i < node->as.case_stmt.item_count; i++) {
                const csg_case_item_t *it = &node->as.case_stmt.items[i];
                bool matched = false;
                for (size_t j = 0; j < it->pattern_count; j++) {
                    char *pat = expand_word_scalar(sh, it->patterns[j], eff.err);
                    bool hit = glob_match_impl(pat, word);
                    free(pat);
                    if (hit) { matched = true; break; }
                }
                if (matched) {
                    if (it->body) rc = eval_ast(sh, it->body, &eff);
                    break;
                }
            }
            free(word);
            if (finish_redirs(sh, io, &sv, true) != 0) rc = 1;
            sh->last_status = rc;
            return rc;
        }

        case CSG_AST_FUNCDEF:
            set_func(sh, node->as.funcdef.name, node->as.funcdef.body);
            return 0;
    }
    return rc;
}

int csg_bash_exec(csg_bash_t *sh, const char *script, csg_bash_result_t *res) {
    if (res) memset(res, 0, sizeof(*res));
    if (!sh || !script) return 0;

    sh->exit_flag = false;
    sh->return_flag = false;
    sh->break_count = 0;
    sh->continue_count = 0;
    sh->limit_hit = false;

    history_push(sh, script);

    csg_sbuf_t out, err;
    csg_sbuf_init(&out, sh->limits.max_output_bytes);
    csg_sbuf_init(&err, sh->limits.max_output_bytes);

    csg_tok_vec_t tv;
    char *lerr = NULL;
    int rc = 0;
    if (csg_bash_lex(script, &tv, &lerr) != 0) {
        csg_sbuf_append_str(&err, lerr ? lerr : "syntax error");
        csg_sbuf_append_char(&err, '\n');
        free(lerr);
        rc = 2;
    } else {
        char *perr = NULL;
        csg_ast_t *ast = csg_bash_parse(&tv, sh->limits.max_ast_depth, &perr);
        csg_tok_vec_free(&tv);
        if (perr) {
            csg_sbuf_append_str(&err, perr);
            csg_sbuf_append_char(&err, '\n');
            free(perr);
            rc = 2;
        } else if (ast) {
            csg_exec_ctx_t io;
            io.stdin_buf = "";
            io.stdin_len = 0;
            io.out = &out;
            io.err = &err;
            rc = eval_ast(sh, ast, &io);
            if (sh->exit_flag) rc = sh->exit_code;
            csg_ast_free(ast);
        }
    }

    if (out.truncated || err.truncated) sh->limit_hit = true;
    sh->last_status = rc;

    if (res) {
        res->exit_code = rc;
        res->stdout_buf = csg_sbuf_take(&out, &res->stdout_len);
        res->stderr_buf = csg_sbuf_take(&err, &res->stderr_len);
        res->limit_hit = sh->limit_hit;
    } else {
        csg_sbuf_free(&out);
        csg_sbuf_free(&err);
    }
    return rc;
}

void csg_bash_result_free(csg_bash_result_t *res) {
    if (!res) return;
    free(res->stdout_buf);
    free(res->stderr_buf);
    memset(res, 0, sizeof(*res));
}
