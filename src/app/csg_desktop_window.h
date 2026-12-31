#ifndef CSG_DESKTOP_WINDOW_H
#define CSG_DESKTOP_WINDOW_H

#ifdef __cplusplus
extern "C" {
#endif

typedef struct csg_window_opts {
    const char *url;
    const char *title;
    int width;
    int height;
} csg_window_opts_t;

/*
 * Opens a real native desktop window displaying opts->url.
 * Returns 0 on clean window close or launch, non-zero on error.
 */
int csg_desktop_window_run(const csg_window_opts_t *opts);

#ifdef __cplusplus
}
#endif

#endif /* CSG_DESKTOP_WINDOW_H */
