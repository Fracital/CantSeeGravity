/*
 * csg_bash.h - Pure C11 POSIX/Bash-compatible shell engine for CantSeeGravity.
 * Port of vercel-labs/just-bash + web/ui/dusk/dusk_shell.js operating
 * directly on csg_dusk_vfs with a pluggable external command dispatch hook.
 */
#ifndef CSG_BASH_H
#define CSG_BASH_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

struct csg_dusk_vfs;

/* Pluggable external command dispatch hook (coreutils, git, etc.).
 * Callee returns exit status (0-255). Callee allocates *stdout_buf and
 * *stderr_buf with malloc() (or sets them to NULL when empty); caller frees.
 */
typedef int (*csg_bash_cmd_fn)(void *ctx,
                               int argc,
                               const char *const *argv,
                               const char *stdin_buf,
                               size_t stdin_len,
                               char **stdout_buf,
                               size_t *stdout_len,
                               char **stderr_buf,
                               size_t *stderr_len,
                               const char *cwd,
                               const char *const *env_keys,
                               const char *const *env_vals,
                               size_t env_count);

/* Hard DoS / safety limits. */
typedef struct csg_bash_limits {
    size_t max_ast_depth;
    size_t max_recursion_depth;
    size_t max_cmd_sub_depth;
    size_t max_loop_iters;
    size_t max_output_bytes;
    size_t max_allocs;
} csg_bash_limits_t;

/* Result of executing a command string. */
typedef struct csg_bash_result {
    int exit_code;
    char *stdout_buf;
    size_t stdout_len;
    char *stderr_buf;
    size_t stderr_len;
    bool limit_hit;
} csg_bash_result_t;

/* Opaque shell handle (defined below for internal modules). */
typedef struct csg_bash csg_bash_t;

/* Public lifecycle and configuration API. */
void csg_bash_limits_default(csg_bash_limits_t *lim);
csg_bash_t *csg_bash_create(struct csg_dusk_vfs *vfs);
void csg_bash_destroy(csg_bash_t *sh);

void csg_bash_set_cmd_handler(csg_bash_t *sh, csg_bash_cmd_fn fn, void *ctx);
void csg_bash_set_limits(csg_bash_t *sh, const csg_bash_limits_t *lim);

int csg_bash_set_env(csg_bash_t *sh, const char *key, const char *val);
const char *csg_bash_get_env(const csg_bash_t *sh, const char *key);
int csg_bash_unset_env(csg_bash_t *sh, const char *key);

const char *csg_bash_get_cwd(const csg_bash_t *sh);
int csg_bash_set_cwd(csg_bash_t *sh, const char *cwd);
int csg_bash_get_last_status(const csg_bash_t *sh);

/* Execute a script string and collect stdout/stderr/exit_code. */
int csg_bash_exec(csg_bash_t *sh, const char *script, csg_bash_result_t *res);
void csg_bash_result_free(csg_bash_result_t *res);

/* History inspection. */
size_t csg_bash_history_count(const csg_bash_t *sh);
const char *csg_bash_history_get(const csg_bash_t *sh, size_t idx);

/* ------------------------------------------------------------------------- */
/* Internal shared types & helpers (lex / parse / eval)                      */
/* ------------------------------------------------------------------------- */

typedef struct csg_sbuf {
    char *data;
    size_t len;
    size_t cap;
    size_t max_bytes;
    bool truncated;
    bool oom;
} csg_sbuf_t;

void csg_sbuf_init(csg_sbuf_t *b, size_t max_bytes);
void csg_sbuf_free(csg_sbuf_t *b);
int csg_sbuf_reserve(csg_sbuf_t *b, size_t extra);
int csg_sbuf_append(csg_sbuf_t *b, const char *s, size_t n);
int csg_sbuf_append_str(csg_sbuf_t *b, const char *s);
int csg_sbuf_append_char(csg_sbuf_t *b, char c);
char *csg_sbuf_take(csg_sbuf_t *b, size_t *out_len);

char *csg_str_dup(const char *s);
char *csg_str_ndup(const char *s, size_t n);
int csg_str_casecmp(const char *a, const char *b);
bool csg_is_valid_ident(const char *s, size_t n);
char *csg_bash_resolve_path(const csg_bash_t *sh, const char *path);

/* Tracked allocation wrappers on shell handle. */
void *csg_bash_malloc(csg_bash_t *sh, size_t n);
void *csg_bash_calloc(csg_bash_t *sh, size_t count, size_t size);
void *csg_bash_realloc(csg_bash_t *sh, void *p, size_t n);
void csg_bash_free(void *p);

/* Token types. */
typedef enum csg_tok_type {
    CSG_TOK_EOF = 0,
    CSG_TOK_NEWLINE,
    CSG_TOK_WORD,
    CSG_TOK_SEMI,       /* ; */
    CSG_TOK_DSEMI,      /* ;; */
    CSG_TOK_AMP,        /* & */
    CSG_TOK_PIPE,       /* | */
    CSG_TOK_AND_IF,     /* && */
    CSG_TOK_OR_IF,      /* || */
    CSG_TOK_LPAREN,     /* ( */
    CSG_TOK_RPAREN,     /* ) */
    CSG_TOK_LESS,       /* < */
    CSG_TOK_GREAT,      /* > */
    CSG_TOK_DGREAT,     /* >> */
    CSG_TOK_DLESS,      /* << */
    CSG_TOK_DLESSDASH,  /* <<- */
    CSG_TOK_TLESS,      /* <<< */
    CSG_TOK_GREATAND,   /* >& */
    CSG_TOK_LESSAND,    /* <& */
    CSG_TOK_AND_GREAT,  /* &> */
    CSG_TOK_AND_DGREAT  /* &>> */
} csg_tok_type_t;

typedef struct csg_tok {
    csg_tok_type_t type;
    char *text;
    int io_fd;            /* -1 if unspecified */
    char *heredoc_body;   /* attached by lexer for << / <<- */
    bool heredoc_quoted;  /* true if delimiter contained quotes */
    size_t line;
} csg_tok_t;

typedef struct csg_tok_vec {
    csg_tok_t *items;
    size_t len;
    size_t cap;
} csg_tok_vec_t;

int csg_bash_lex(const char *input, csg_tok_vec_t *out, char **err_out);
void csg_tok_vec_free(csg_tok_vec_t *tv);

/* AST definitions. */
typedef enum csg_redir_kind {
    CSG_REDIR_READ = 0,    /* < */
    CSG_REDIR_WRITE,       /* > */
    CSG_REDIR_APPEND,      /* >> */
    CSG_REDIR_HEREDOC,     /* << / <<- */
    CSG_REDIR_HERESTR,     /* <<< */
    CSG_REDIR_DUP_OUT,     /* >& */
    CSG_REDIR_DUP_IN,      /* <& */
    CSG_REDIR_BOTH,        /* &> */
    CSG_REDIR_BOTH_APPEND  /* &>> */
} csg_redir_kind_t;

typedef struct csg_redir {
    csg_redir_kind_t kind;
    int fd;               /* -1 means default (0 for input, 1 for output) */
    char *target;         /* raw word, or heredoc body for HEREDOC */
    bool heredoc_quoted;
} csg_redir_t;

typedef struct csg_assign {
    char *name;
    char *value;          /* raw value word */
    bool append;          /* += */
} csg_assign_t;

typedef enum csg_ast_type {
    CSG_AST_LIST = 0,
    CSG_AST_AND_OR,
    CSG_AST_PIPELINE,
    CSG_AST_SIMPLE,
    CSG_AST_SUBSHELL,
    CSG_AST_BRACE,
    CSG_AST_IF,
    CSG_AST_FOR,
    CSG_AST_WHILE,
    CSG_AST_UNTIL,
    CSG_AST_CASE,
    CSG_AST_FUNCDEF
} csg_ast_type_t;

typedef struct csg_ast csg_ast_t;

typedef struct csg_case_item {
    char **patterns;
    size_t pattern_count;
    csg_ast_t *body;
} csg_case_item_t;

typedef struct csg_if_branch {
    csg_ast_t *cond;
    csg_ast_t *body;
} csg_if_branch_t;

struct csg_ast {
    csg_ast_type_t type;
    csg_redir_t *redirs;
    size_t redir_count;

    union {
        /* CSG_AST_LIST: sequential items with optional background flag */
        struct {
            csg_ast_t **items;
            bool *background;
            size_t count;
        } list;

        /* CSG_AST_AND_OR: left && right or left || right */
        struct {
            csg_ast_t *left;
            csg_ast_t *right;
            bool is_or;
        } and_or;

        /* CSG_AST_PIPELINE: cmd1 | cmd2 | ... with optional leading ! */
        struct {
            csg_ast_t **cmds;
            size_t count;
            bool negated;
        } pipeline;

        /* CSG_AST_SIMPLE */
        struct {
            csg_assign_t *assigns;
            size_t assign_count;
            char **words;
            size_t word_count;
        } simple;

        /* CSG_AST_SUBSHELL / CSG_AST_BRACE */
        struct {
            csg_ast_t *body;
        } group;

        /* CSG_AST_IF */
        struct {
            csg_if_branch_t *branches;
            size_t branch_count;
            csg_ast_t *else_body;
        } if_stmt;

        /* CSG_AST_FOR */
        struct {
            char *var_name;
            char **words;
            size_t word_count;
            bool has_in;
            csg_ast_t *body;
        } for_stmt;

        /* CSG_AST_WHILE / CSG_AST_UNTIL */
        struct {
            csg_ast_t *cond;
            csg_ast_t *body;
        } loop;

        /* CSG_AST_CASE */
        struct {
            char *word;
            csg_case_item_t *items;
            size_t item_count;
        } case_stmt;

        /* CSG_AST_FUNCDEF */
        struct {
            char *name;
            csg_ast_t *body;
        } funcdef;
    } as;
};

csg_ast_t *csg_bash_parse(const csg_tok_vec_t *tokens,
                          size_t max_depth,
                          char **err_out);
void csg_ast_free(csg_ast_t *node);
csg_ast_t *csg_ast_clone(const csg_ast_t *node);

/* Internal variable / function / alias tables. */
typedef struct csg_var {
    char *key;
    char *val;
    bool exported;
    int scope_depth;
} csg_var_t;

typedef struct csg_func {
    char *name;
    csg_ast_t *body;
} csg_func_t;

typedef struct csg_alias {
    char *name;
    char *value;
} csg_alias_t;

struct csg_bash {
    struct csg_dusk_vfs *vfs;
    csg_bash_cmd_fn ext_cmd;
    void *ext_ctx;
    char *cwd;

    csg_var_t *vars;
    size_t var_len;
    size_t var_cap;

    csg_func_t *funcs;
    size_t func_len;
    size_t func_cap;

    csg_alias_t *aliases;
    size_t alias_len;
    size_t alias_cap;

    char **history;
    size_t hist_len;
    size_t hist_cap;

    char **pos_args;
    size_t pos_argc;
    char *arg0;

    int last_status;
    uint32_t pid;
    int scope_depth;

    bool opt_e;
    bool opt_u;
    bool opt_x;
    bool opt_pipefail;
    bool opt_noglob;

    bool return_flag;
    int return_code;
    bool exit_flag;
    int exit_code;
    int break_count;
    int continue_count;
    size_t loop_depth;
    size_t recursion_depth;
    size_t cmd_sub_depth;
    size_t alloc_count;
    bool limit_hit;

    csg_bash_limits_t limits;
};

#ifdef __cplusplus
}
#endif

#endif /* CSG_BASH_H */
