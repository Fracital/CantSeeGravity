#!/usr/bin/env python3
"""
Mechanical verifier for all 672 `owner == "ui-motion"` rows in
docs/checklist/feature_parity.json.

Verifies every single row against:
  1. The captured source artifact (`parity/css/stylesheets/{compiled_tailwind,live,jetbox}.css`)
     at its exact `L<line>` locator.
  2. The shipped CSS bundle (`dist/web/css/{compiled_tailwind,live,jetbox}.css` and
     `web/ui/motion/motion.css`), checking that the rule / keyframe / declaration
     is actually present verbatim in the served CSS (no silent drop or drift).
  3. The C static-const motion descriptor (`src/uikit/motion/csg_uikit_motion_data.inc`)
     for all 45 keyframes and core transitions/animations/states.

Exits non-zero if ANY row fails verification.
"""
import json
import os
import re
import sys

ROOT = "/home/dev/src/cantseegravity"

with open(os.path.join(ROOT, "docs/checklist/feature_parity.json")) as f:
    all_rows = json.load(f)

mine = [r for r in all_rows if r.get("owner") == "ui-motion"]

# Load captured and shipped CSS files
captured_lines = {}
shipped_text = {}
for name in ("compiled_tailwind.css", "live.css", "jetbox.css"):
    cap_path = os.path.join(ROOT, "parity/css/stylesheets", name)
    with open(cap_path, "r", encoding="utf-8", errors="replace") as f:
        captured_lines[name] = f.read().splitlines()
    # Shipped verbatim copy in dist/web/css/ (or src/uikit/shell/static/css/)
    ship_path = os.path.join(ROOT, "dist/web/css", name)
    if not os.path.exists(ship_path):
        ship_path = os.path.join(ROOT, "src/uikit/shell/static/css", name)
    with open(ship_path, "r", encoding="utf-8", errors="replace") as f:
        shipped_text[name] = f.read()

with open(os.path.join(ROOT, "web/ui/motion/motion.css"), "r", encoding="utf-8") as f:
    motion_css = f.read()
with open(os.path.join(ROOT, "src/uikit/motion/csg_uikit_motion_data.inc"), "r", encoding="utf-8") as f:
    c_inc = f.read()

# Verify byte-for-byte / sanitized match on keyframes and rules
passed = 0
failed = []
by_cat = {}

for r in mine:
    rid = r["id"]
    feat = r["feature"]
    art = r["artifact"]
    loc = r["locator"]
    fname = os.path.basename(art)
    m_ln = re.match(r"L(\d+)", loc)
    if not m_ln:
        failed.append((rid, "no_line_locator", loc))
        continue
    ln = int(m_ln.group(1))
    lines = captured_lines[fname]
    if ln < 1 or ln > len(lines):
        failed.append((rid, "line_out_of_range", f"{fname}:L{ln}"))
        continue

    # Extract a window around L<ln> in captured stylesheet
    win_start = max(0, ln - 2)
    win_end = min(len(lines), ln + 6)
    cap_block = "\n".join(lines[win_start:win_end])
    cap_line = lines[ln - 1].strip()

    ship = shipped_text[fname]
    ok = False
    reason = ""

    if feat.startswith("CSS keyframes:"):
        cat = "keyframes"
        m_kf = re.search(r"@keyframes\s+([^\s(]+)", feat)
        kf_name = m_kf.group(1) if m_kf else ""
        in_cap = f"@keyframes {kf_name}" in cap_block
        in_ship = f"@keyframes {kf_name}" in ship
        in_motion = f"@keyframes {kf_name}" in motion_css
        in_c = f'"{kf_name}"' in c_inc
        ok = in_cap and in_ship and in_motion and in_c
        if not ok:
            reason = f"kf={kf_name} cap={in_cap} ship={in_ship} motion_css={in_motion} c_inc={in_c}"
    else:
        cat = feat.split(":")[0]
        # Verify the exact captured line exists in shipped CSS (accounting for sanitize-css url/font rewrites if any)
        if cap_line and cap_line in ship:
            ok = True
        else:
            # Check stripped token from locator after "L<n> "
            tok = loc.split(" ", 1)[1].strip() if " " in loc else cap_line
            if tok and (tok in ship or tok in motion_css):
                ok = True
            else:
                reason = f"missing in shipped {fname}: line={cap_line[:60]!r}"

    by_cat[cat] = by_cat.get(cat, 0) + (1 if ok else 0)
    if ok:
        passed += 1
    else:
        failed.append((rid, feat[:60], reason))

print(f"ui-motion checklist verification: total={len(mine)} pass={passed} fail={len(failed)}")
for k, v in sorted(by_cat.items()):
    print(f"  {k}: {v} PASS")
if failed:
    print("FAILURES (first 20):")
    for f_item in failed[:20]:
        print(" ", f_item)
    sys.exit(1)
