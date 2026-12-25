#include "csg_krunk_frontend.h"

#include <string.h>

#ifdef CSG_WITH_KRUNK_GL
#include <glad/glad.h>
#include <GLFW/glfw3.h>
#endif

#ifdef CSG_WITH_LEXBOR
#include <lexbor.h>
#endif

#ifdef CSG_WITH_KRUNK_GL
static const char *k_vs_src =
    "#version 330 core\n"
    "out vec2 v_uv;\n"
    "void main() {\n"
    "  vec2 p = vec2((gl_VertexID == 1) ? 3.0 : -1.0, (gl_VertexID == 2) ? 3.0 : -1.0);\n"
    "  v_uv = vec2((p.x + 1.0) * 0.5, 1.0 - (p.y + 1.0) * 0.5);\n"
    "  gl_Position = vec4(p, 0.0, 1.0);\n"
    "}\n";

static const char *k_fs_src =
    "#version 330 core\n"
    "in vec2 v_uv;\n"
    "uniform sampler2D u_tex;\n"
    "out vec4 o_col;\n"
    "void main() { o_col = texture(u_tex, v_uv); }\n";

static GLuint compile_shader(GLenum type, const char *src) {
    GLuint s = glCreateShader(type);
    glShaderSource(s, 1, &src, NULL);
    glCompileShader(s);
    GLint ok = 0;
    glGetShaderiv(s, GL_COMPILE_STATUS, &ok);
    if (!ok) {
        glDeleteShader(s);
        return 0;
    }
    return s;
}
#endif

bool csg_krunk_frontend_init(
    csg_krunk_frontend_t *fe,
    uint32_t width,
    uint32_t height,
    const char *title,
    bool hidden_window
) {
    if (!fe || width == 0 || height == 0) {
        return false;
    }
    memset(fe, 0, sizeof(*fe));
    fe->width = width;
    fe->height = height;

#ifdef CSG_WITH_KRUNK_GL
    if (!glfwInit()) {
        return false;
    }
    glfwWindowHint(GLFW_CONTEXT_VERSION_MAJOR, 3);
    glfwWindowHint(GLFW_CONTEXT_VERSION_MINOR, 3);
    glfwWindowHint(GLFW_OPENGL_PROFILE, GLFW_OPENGL_CORE_PROFILE);
    glfwWindowHint(GLFW_VISIBLE, hidden_window ? GLFW_FALSE : GLFW_TRUE);

    GLFWwindow *win = glfwCreateWindow((int)width, (int)height, title ? title : "CantSeeGravity", NULL, NULL);
    if (!win) {
        glfwTerminate();
        return false;
    }
    glfwMakeContextCurrent(win);
    if (!gladLoadGLLoader((GLADloadproc)glfwGetProcAddress)) {
        glfwDestroyWindow(win);
        glfwTerminate();
        return false;
    }

    GLuint vs = compile_shader(GL_VERTEX_SHADER, k_vs_src);
    GLuint fs = compile_shader(GL_FRAGMENT_SHADER, k_fs_src);
    GLuint prog = glCreateProgram();
    glAttachShader(prog, vs);
    glAttachShader(prog, fs);
    glLinkProgram(prog);
    glDeleteShader(vs);
    glDeleteShader(fs);

    GLuint vao = 0, tex = 0;
    glGenVertexArrays(1, &vao);
    glGenTextures(1, &tex);
    glBindTexture(GL_TEXTURE_2D, tex);
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MIN_FILTER, GL_NEAREST);
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MAG_FILTER, GL_NEAREST);

    fe->glfw_window = win;
    fe->gl_prog = prog;
    fe->gl_vao = vao;
    fe->gl_tex = tex;
    fe->initialized = true;
    return true;
#else
    (void)title;
    (void)hidden_window;
    fe->initialized = true;
    return true;
#endif
}

void csg_krunk_frontend_destroy(csg_krunk_frontend_t *fe) {
    if (!fe || !fe->initialized) {
        return;
    }
#ifdef CSG_WITH_KRUNK_GL
    if (fe->gl_tex) glDeleteTextures(1, &fe->gl_tex);
    if (fe->gl_vao) glDeleteVertexArrays(1, &fe->gl_vao);
    if (fe->gl_prog) glDeleteProgram(fe->gl_prog);
    if (fe->glfw_window) glfwDestroyWindow((GLFWwindow *)fe->glfw_window);
    glfwTerminate();
#endif
    memset(fe, 0, sizeof(*fe));
}

bool csg_krunk_frontend_poll_and_present(
    csg_krunk_frontend_t *fe,
    csg_ide_t *ide,
    csg_surface_t *surface,
    float dt_sec
) {
    if (!fe || !fe->initialized || !ide || !surface) {
        return false;
    }
#ifdef CSG_WITH_KRUNK_GL
    GLFWwindow *win = (GLFWwindow *)fe->glfw_window;
    glfwPollEvents();
    if (glfwWindowShouldClose(win)) {
        return false;
    }
    bool focused = glfwGetWindowAttrib(win, GLFW_FOCUSED) != 0;
    csg_ide_set_focus(ide, focused);
#endif

    if (csg_ide_tick(ide, dt_sec)) {
        csg_paint_software(surface, &ide->render);
#ifdef CSG_WITH_KRUNK_GL
        csg_gl_present_surface(surface, fe->gl_tex);
        glViewport(0, 0, (GLsizei)fe->width, (GLsizei)fe->height);
        glUseProgram(fe->gl_prog);
        glBindVertexArray(fe->gl_vao);
        glDrawArrays(GL_TRIANGLES, 0, 3);
        glfwSwapBuffers((GLFWwindow *)fe->glfw_window);
#endif
    }
    return true;
}

size_t csg_krunk_lexbor_count_elements(const char *html, size_t len) {
    if (!html || len == 0) {
        return 0;
    }
#ifdef CSG_WITH_LEXBOR
    lxb_html_document_t *doc = lxb_html_document_create();
    if (!doc) {
        return 0;
    }
    lxb_status_t st = lxb_html_document_parse(doc, (const lxb_char_t *)html, len);
    size_t count = 0;
    if (st == LXB_STATUS_OK && doc->body) {
        lxb_dom_node_t *node = lxb_dom_interface_node(doc->body);
        for (lxb_dom_node_t *cur = node->first_child; cur != NULL; cur = cur->next) {
            if (cur->type == LXB_DOM_NODE_TYPE_ELEMENT) {
                count++;
            }
        }
    }
    lxb_html_document_destroy(doc);
    return count;
#else
    return 0;
#endif
}
