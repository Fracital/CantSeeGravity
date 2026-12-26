#!/home/dev/.local/share/ida-pro-mcp-venv/bin/python
"""
Headless IDA Pro (idalib + Hex-Rays) decompilation of libagy_runtime.so
and libagy_webrtc_jni.so from antigravity-android.apkm.
Outputs structured JSON and readable C pseudocode reports under
reverse/android_apk/reports/.
"""

import json
import sys
from pathlib import Path

import idapro
import ida_auto
import ida_funcs
import ida_hexrays
import ida_name
import idautils

SO_DIR = Path("/home/dev/src/cantseegravity/reverse/android_apk/unpacked/split_config.x86_64/lib/x86_64")
REPORTS = Path("/home/dev/src/cantseegravity/reverse/android_apk/reports")


def decompile_ea(ea: int):
    func = ida_funcs.get_func(ea)
    if not func:
        return None
    try:
        cfunc = ida_hexrays.decompile(func.start_ea)
        return str(cfunc) if cfunc else None
    except Exception as e:
        return f"/* decompile error: {e} */"


def analyze_so(so_name: str, extra_eas: list, prefix_filter: str):
    so_path = SO_DIR / so_name
    print(f"[IDA] Opening {so_path} ...", flush=True)
    idapro.open_database(str(so_path), run_auto_analysis=True)
    ida_auto.auto_wait()
    has_hexrays = ida_hexrays.init_hexrays_plugin()
    print(f"[IDA] {so_name}: auto_wait done, hexrays={has_hexrays}", flush=True)

    results = []
    seen = set()

    for idx, ordinal, ea, name in idautils.Entries():
        if prefix_filter in name or name == "JNI_OnLoad":
            if ea in seen:
                continue
            seen.add(ea)
            code = decompile_ea(ea) if has_hexrays else None
            results.append({
                "name": name,
                "ea": f"0x{ea:x}",
                "decompiled": code,
            })

    for label, ea in extra_eas:
        if ea in seen:
            continue
        seen.add(ea)
        code = decompile_ea(ea) if has_hexrays else None
        results.append({
            "name": label,
            "ea": f"0x{ea:x}",
            "decompiled": code,
        })

    # Find xrefs to __host_ strings in libagy_runtime.so
    host_xrefs = []
    if so_name == "libagy_runtime.so":
        for s in idautils.Strings():
            sv = str(s)
            if sv.startswith("__host_") or sv == "JetskiCore":
                refs = [f"0x{x.frm:x}" for x in idautils.XrefsTo(s.ea)]
                host_xrefs.append({"string": sv, "ea": f"0x{s.ea:x}", "xrefs": refs})

    idapro.close_database(save=False)
    return {
        "binary": so_name,
        "hexrays": has_hexrays,
        "functions": results,
        "host_string_xrefs": host_xrefs,
    }


def main():
    target = sys.argv[1]
    if target == "runtime":
        out = analyze_so("libagy_runtime.so", [], "EngineNatives")
        (REPORTS / "ida_libagy_runtime.json").write_text(json.dumps(out, indent=2))
        md = ["# IDA Pro Hex-Rays decompilation: libagy_runtime.so\n\n"]
        md.append("## Host string xrefs\n\n")
        for x in out["host_string_xrefs"]:
            md.append(f"- `{x['string']}` (`{x['ea']}`): xrefs {', '.join(x['xrefs'])}\n")
        md.append("\n## Decompiled EngineNatives JNI functions\n\n")
        for fn in out["functions"]:
            md.append(f"### {fn['name']} (`{fn['ea']}`)\n\n```c\n{fn['decompiled'] or '// unavailable'}\n```\n\n")
        (REPORTS / "ida_libagy_runtime.md").write_text("".join(md))
        print(f"[IDA] Wrote {len(out['functions'])} functions for libagy_runtime.so")
    elif target == "webrtc":
        out = analyze_so(
            "libagy_webrtc_jni.so",
            [("channel_binding_impl", 0x147C07)],
            "WebrtcNatives",
        )
        (REPORTS / "ida_libagy_webrtc_jni.json").write_text(json.dumps(out, indent=2))
        md = ["# IDA Pro Hex-Rays decompilation: libagy_webrtc_jni.so\n\n"]
        for fn in out["functions"]:
            md.append(f"### {fn['name']} (`{fn['ea']}`)\n\n```c\n{fn['decompiled'] or '// unavailable'}\n```\n\n")
        (REPORTS / "ida_libagy_webrtc_jni.md").write_text("".join(md))
        print(f"[IDA] Wrote {len(out['functions'])} functions for libagy_webrtc_jni.so")


if __name__ == "__main__":
    main()
