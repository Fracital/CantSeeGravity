/*
 * Drop-in live shell controller for #sidebar-add-project-button ("Create New Project")
 * and #csg-projects-list / #csg-conversations-list in web/ui/shell/index.html.
 * Persists user-created projects in localStorage (zero hardcoded fake rows).
 */
(function () {
  "use strict";

  const STORAGE_KEY = "csg_sidebar_projects";
  const J2W_SIDEBAR_PROJ_NODE = Object.freeze({
    projectToggle: 401,
  });
  const J2W_EV_CLICK = 1 << 1;

  function dispatchSidebarProjectsJs2Wasm(nodeId, eventMask, payload) {
    try {
      const client = typeof window !== "undefined" ? window.CSGJs2WasmClient : null;
      if (!client || typeof client.dispatchEvent !== "function") return;
      const raw = typeof payload === "string" ? payload : JSON.stringify(payload || {});
      Promise.resolve(client.dispatchEvent(nodeId, eventMask, raw)).catch(() => {});
    } catch {}
  }

  const FOLDER_ICON_PATH =
    "M172.31-180Q142-180 121-201t-21-51.31V-707.69Q100-738 121-759t51.31-21H391.92l80,80H787.69Q818-700 839-679t21,51.31v375.38Q860-222 839-201t-51.31,21H172.31Zm0-60H787.69q5.39,0 8.85-3.46t3.46-8.85V-627.69q0-5.39-3.46-8.85T787.69-640H447.38l-80-80H172.31q-5.39,0-8.85,3.46T160-707.69v455.38q0,5.39 3.46,8.85t8.85,3.46ZM160-240q0,0 0-3.46t0-8.85V-707.69q0-5.39 0-8.85t0-3.46v80q0,0 0,3.46t0,8.85v375.38q0,5.39 0,8.85t0,3.46Z";

  function loadProjects() {
    const out = [];
    const seen = new Set();
    for (const key of [STORAGE_KEY, "csg_user_projects_v1"]) {
      try {
        const raw = localStorage.getItem(key);
        const parsed = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed)) {
          for (const p of parsed) {
            if (!p || !p.name) continue;
            const lower = String(p.name).trim().toLowerCase();
            if (!lower || seen.has(lower)) continue;
            seen.add(lower);
            out.push(p);
          }
        }
      } catch (_) {}
    }
    return out;
  }

  function saveProjects(list) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
      localStorage.setItem("csg_user_projects_v1", JSON.stringify(list));
    } catch (_) {}
  }

  function sanitizeHref(raw, fallback) {
    const s = String(raw == null ? "" : raw).trim();
    if (!s || /[\x00-\x1f\x7f]/.test(s)) return fallback;
    if (/^\/(?!\/|\\)/.test(s) || /^#/.test(s) || /^https?:\/\//i.test(s)) return s;
    return fallback;
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function renderProjectsIntoShell(projects) {
    const listEl =
      document.getElementById("csg-projects-list") ||
      document.querySelector('[data-testid="sidebar-projects-rows"]');
    if (!listEl) return;
    const visible = (Array.isArray(projects) ? projects : []).filter(
      (p) => p && p.name
    );
    if (!visible.length) {
      if (listEl.querySelector("[data-project-name], [data-project-id]")) return;
      listEl.innerHTML =
        '<div data-empty-section="projects" class="flex items-center justify-between gap-2 px-2 py-1.5 text-xs text-muted-foreground select-none">' +
        '<span>No projects yet</span>' +
        '<button type="button" data-action="empty-add-project" class="csg-mobile-only-add-project px-1.5 py-0.5 rounded text-xs text-foreground hover:bg-sidebar-muted cursor-pointer border-0 bg-transparent">Add Project</button>' +
        '</div>';
      const emptyBtn = listEl.querySelector('[data-action="empty-add-project"]');
      if (emptyBtn) {
        emptyBtn.addEventListener("click", (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          document.querySelector('[data-testid="sidebar-add-project-button"]')?.click();
        });
      }
      return;
    }
    listEl.innerHTML = visible
      .map(
        (p) => `
      <div class="pb-[1px]" data-project-row="true" data-project-id="${escapeHtml(p.id)}">
        <div class="relative w-full select-none [-webkit-touch-callout:none] cursor-pointer flex flex-row justify-between rounded-lg agy-sidebar-row group px-2 py-1.5 items-center hover:bg-sidebar-muted" style="--row-bg: var(--sidebar); font-size:14px; line-height:20px; font-weight:350;">
          <a href="${escapeHtml(sanitizeHref(p.href, "/?project=" + encodeURIComponent(p.id || p.name)))}" class="agy-button agy-button-custom inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 absolute inset-0 no-underline focus-visible:![--tw-ring-inset:inset] rounded-lg" aria-label="${escapeHtml(p.name)}" draggable="false"></a>
          <div class="relative flex gap-1.5 grow min-w-0 items-center pointer-events-none">
            <svg viewBox="0 -960 960 960" width="14" height="14" fill="currentColor" class="shrink-0 text-muted-foreground" style="opacity:0.72;" aria-hidden="true"><path d="${FOLDER_ICON_PATH}"/></svg>
            <span class="truncate text-sm leading-5 font-[350] text-secondary-foreground group-hover:text-foreground flex-1 min-w-0" style="font-size:14px;line-height:20px;font-weight:350;">${escapeHtml(p.name)}</span>
          </div>
        </div>
      </div>`
      )
      .join("");
    listEl.querySelectorAll("[data-project-id] a").forEach((a) => {
      a.addEventListener("click", (ev) => {
        ev.preventDefault();
        const pid = a.closest("[data-project-id]").dataset.projectId;
        const proj = projects.find((x) => x.id === pid) || null;
        dispatchSidebarProjectsJs2Wasm(J2W_SIDEBAR_PROJ_NODE.projectToggle, J2W_EV_CLICK, {
          projectId: pid,
          name: proj ? proj.name : "",
        });
        window.dispatchEvent(new CustomEvent("csg:open-project", { detail: { projectId: pid, project: proj } }));
      });
    });
  }

  function ensureProjectDialog() {
    let dlg = document.querySelector('[data-testid="project-folder-selection-step"]');
    if (dlg) return dlg;
    dlg = document.createElement("div");
    dlg.setAttribute("data-testid", "project-folder-selection-step");
    dlg.setAttribute("role", "dialog");
    dlg.setAttribute("aria-label", "Create New Project");
    dlg.style.cssText =
      "position:fixed;z-index:8000;width:320px;padding:10px;border-radius:12px;border:1px solid var(--card-border,rgba(255,255,255,0.086));background:var(--card,#131317);color:var(--foreground,#fff);box-shadow:0 20px 44px -12px rgba(0,0,0,0.45);display:none;";
    dlg.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
        <span style="font-size:13px;font-weight:500;">Create New Project</span>
        <button type="button" data-action="close-project-modal" aria-label="Close" style="border:0;background:transparent;color:inherit;cursor:pointer;width:24px;height:24px;border-radius:9999px;">x</button>
      </div>
      <div style="display:flex;flex-direction:column;gap:6px;margin-bottom:10px;">
        <input type="text" data-testid="project-folder-name-input" placeholder="Project name" style="width:100%;box-sizing:border-box;padding:6px 8px;border-radius:7px;border:1px solid var(--border,rgba(255,255,255,0.12));background:var(--background,#070708);color:var(--foreground,#fff);font-size:13px;" />
        <input type="text" data-testid="project-folder-path-input" placeholder="Folder path (optional)" style="width:100%;box-sizing:border-box;padding:6px 8px;border-radius:7px;border:1px solid var(--border,rgba(255,255,255,0.12));background:var(--background,#070708);color:var(--foreground,#fff);font-size:13px;" />
      </div>
      <div style="display:flex;justify-content:flex-end;gap:6px;">
        <button type="button" data-action="close-project-modal" style="padding:5px 10px;border-radius:7px;border:1px solid var(--border,rgba(255,255,255,0.12));background:transparent;color:var(--foreground,#fff);font-size:12px;cursor:pointer;">Cancel</button>
        <button type="button" data-testid="project-folder-selection-next" style="padding:5px 10px;border-radius:7px;border:0;background:var(--primary,#2F71E3);color:#fff;font-size:12px;cursor:pointer;">Create</button>
      </div>
    `;
    document.body.appendChild(dlg);
    return dlg;
  }

  function initSidebarProjects() {
    if (document.body.dataset.csgSidebarProjectsBound === "1") return;
    document.body.dataset.csgSidebarProjectsBound = "1";

    let projects = loadProjects();
    renderProjectsIntoShell(projects);

    document.addEventListener("click", (ev) => {
      const btn = ev.target && ev.target.closest('[data-testid="sidebar-add-project-button"]');
      if (!btn) return;
      ev.preventDefault();
      ev.stopPropagation();
      const dlg = ensureProjectDialog();
      const visible = dlg.style.display === "block";
      dlg.style.display = visible ? "none" : "block";
      if (!visible) {
        const br = btn.getBoundingClientRect();
        const dr = dlg.getBoundingClientRect();
        const vw = window.innerWidth || 1280;
        const vh = window.innerHeight || 800;
        const left = Math.max(8, Math.min(Math.round(br.right + 8), Math.round(vw - dr.width - 8)));
        const top = Math.max(8, Math.min(Math.round(br.top), Math.round(vh - dr.height - 8)));
        dlg.style.left = `${left}px`;
        dlg.style.top = `${top}px`;
        const inp = dlg.querySelector('[data-testid="project-folder-name-input"]');
        if (inp) inp.focus();
      }
      if (window.csgRuntime && typeof window.csgRuntime.dispatchEvent === "function") {
        window.csgRuntime.dispatchEvent(2110, 1, "open");
      }
    });

    document.addEventListener("click", (ev) => {
      const dlg = document.querySelector('[data-testid="project-folder-selection-step"]');
      if (!dlg || dlg.style.display !== "block") return;
      if (ev.target.closest('[data-action="close-project-modal"]')) {
        dlg.style.display = "none";
        return;
      }
      if (ev.target.closest('[data-testid="project-folder-selection-next"]')) {
        const nameInp = dlg.querySelector('[data-testid="project-folder-name-input"]');
        const pathInp = dlg.querySelector('[data-testid="project-folder-path-input"]');
        const name = (nameInp ? nameInp.value : "").trim();
        const folderPath = (pathInp ? pathInp.value : "").trim();
        const finalName = name || (folderPath ? folderPath.split("/").filter(Boolean).pop() : "");
        if (finalName) {
          const slug = finalName.toLowerCase().replace(/[^a-z0-9._-]+/g, "-");
          const proj = {
            id: `proj-${slug}-${Date.now().toString(36)}`,
            name: finalName,
            path: folderPath || `/workspace/${slug}`,
            href: `/p/${encodeURIComponent(finalName)}`,
          };
          projects.push(proj);
          saveProjects(projects);
          renderProjectsIntoShell(projects);
          if (window.csgRuntime && typeof window.csgRuntime.dispatchEvent === "function") {
            window.csgRuntime.dispatchEvent(2130, 1, proj.id);
          }
          window.dispatchEvent(new CustomEvent("csg:project-created", { detail: { project: proj } }));
          window.dispatchEvent(new CustomEvent("csg:projects-updated", { detail: projects.slice() }));
        }
        if (nameInp) nameInp.value = "";
        if (pathInp) pathInp.value = "";
        dlg.style.display = "none";
      }
    });

    window.csgSidebarProjects = {
      list: () => projects.slice(),
      add: (name, folderPath = "") => {
        const slug = String(name).toLowerCase().replace(/[^a-z0-9._-]+/g, "-");
        const proj = {
          id: `proj-${slug}-${Date.now().toString(36)}`,
          name: String(name),
          path: folderPath || `/workspace/${slug}`,
          href: `/p/${encodeURIComponent(name)}`,
        };
        projects.push(proj);
        saveProjects(projects);
        renderProjectsIntoShell(projects);
        return proj;
      },
    };
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", initSidebarProjects, { once: true });
    } else {
      initSidebarProjects();
    }
  }
})();
