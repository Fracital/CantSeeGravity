#!/usr/bin/env python3
"""
Deterministic parser for antigravity-android.apkm (Google Antigravity Android split APK bundle).
Parses binary AXML (AndroidManifest.xml and res/*.xml), resources.arsc,
DEX (classes*.dex), QuickJS bytecode (jetski_core_bundle.qbc),
and native ELF shared libraries (lib/*.so).
Outputs structured JSON and Markdown reports under reverse/android_apk/reports/.
"""

import hashlib
import json
import os
import re
import struct
import subprocess
from pathlib import Path

ROOT = Path("/home/dev/src/cantseegravity/reverse/android_apk")
APKM_DIR = ROOT / "apkm"
UNPACKED_DIR = ROOT / "unpacked"
BASE_DIR = UNPACKED_DIR / "base"
X86_DIR = UNPACKED_DIR / "split_config.x86_64"
REPORTS_DIR = ROOT / "reports"
DECODED_RES_DIR = ROOT / "decoded_res"

REPORTS_DIR.mkdir(parents=True, exist_ok=True)
DECODED_RES_DIR.mkdir(parents=True, exist_ok=True)


# ---------------------------------------------------------------------------
# 1. Android String Pool + Binary XML (AXML) parser
# ---------------------------------------------------------------------------

RES_NULL_TYPE = 0x0000
RES_STRING_POOL_TYPE = 0x0001
RES_TABLE_TYPE = 0x0002
RES_XML_TYPE = 0x0003
RES_XML_START_NAMESPACE_TYPE = 0x0100
RES_XML_END_NAMESPACE_TYPE = 0x0101
RES_XML_START_ELEMENT_TYPE = 0x0102
RES_XML_END_ELEMENT_TYPE = 0x0103
RES_XML_CDATA_TYPE = 0x0104
RES_XML_RESOURCE_MAP_TYPE = 0x0180
RES_TABLE_PACKAGE_TYPE = 0x0200
RES_TABLE_TYPE_TYPE = 0x0201
RES_TABLE_TYPE_SPEC_TYPE = 0x0202


def parse_string_pool(data: bytes, offset: int):
    chunk_type, header_size, chunk_size = struct.unpack_from("<HHI", data, offset)
    assert chunk_type == RES_STRING_POOL_TYPE
    string_count, style_count, flags, strings_start, styles_start = struct.unpack_from(
        "<IIIII", data, offset + 8
    )
    is_utf8 = bool(flags & (1 << 8))
    offsets_pos = offset + header_size
    strings_base = offset + strings_start
    strings = []
    for i in range(string_count):
        str_off = struct.unpack_from("<I", data, offsets_pos + i * 4)[0]
        p = strings_base + str_off
        if is_utf8:
            # u16len (1 or 2 bytes)
            b0 = data[p]
            p += 1
            if b0 & 0x80:
                p += 1
            # u8len (1 or 2 bytes)
            b1 = data[p]
            p += 1
            if b1 & 0x80:
                u8len = ((b1 & 0x7F) << 8) | data[p]
                p += 1
            else:
                u8len = b1
            s = data[p : p + u8len].decode("utf-8", errors="replace")
        else:
            u16len = struct.unpack_from("<H", data, p)[0]
            p += 2
            if u16len & 0x8000:
                u16len = ((u16len & 0x7FFF) << 16) | struct.unpack_from("<H", data, p)[0]
                p += 2
            s = data[p : p + u16len * 2].decode("utf-16-le", errors="replace")
        strings.append(s)
    return strings, offset + chunk_size


def format_typed_value(vtype: int, vdata: int, strings: list, res_names: dict = None):
    if vtype == 0x03:  # STRING
        return strings[vdata] if 0 <= vdata < len(strings) else f"@str/{vdata}"
    if vtype == 0x01:  # REFERENCE
        if res_names and vdata in res_names:
            return f"@{res_names[vdata]} (0x{vdata:08x})"
        return f"@0x{vdata:08x}"
    if vtype == 0x02:  # ATTRIBUTE
        if res_names and vdata in res_names:
            return f"?{res_names[vdata]} (0x{vdata:08x})"
        return f"?0x{vdata:08x}"
    if vtype == 0x10:  # INT_DEC
        return str(struct.unpack("<i", struct.pack("<I", vdata))[0])
    if vtype == 0x11:  # INT_HEX
        return f"0x{vdata:x}"
    if vtype == 0x12:  # INT_BOOLEAN
        return "true" if vdata != 0 else "false"
    if vtype in (0x1C, 0x1D, 0x1E, 0x1F):  # COLOR
        return f"#{vdata:08x}"
    if vtype == 0x04:  # FLOAT
        return f"{struct.unpack('<f', struct.pack('<I', vdata))[0]:.4g}"
    if vtype == 0x05:  # DIMENSION
        units = ["px", "dp", "sp", "pt", "in", "mm"]
        radix_shifts = [23, 16, 8, 0]
        unit = units[vdata & 0xF] if (vdata & 0xF) < len(units) else "u"
        radix = (vdata >> 4) & 0x3
        mantissa = struct.unpack("<i", struct.pack("<I", vdata & 0xFFFFFF00))[0]
        val = mantissa / float(1 << (radix_shifts[radix]))
        # Standard Android complexToFloat:
        radix_mults = [1.0 / (1 << 8), 1.0 / (1 << 15), 1.0 / (1 << 23), 1.0 / (1 << 31)]
        val = mantissa * radix_mults[radix]
        return f"{val:.4g}{unit}"
    if vtype == 0x06:  # FRACTION
        return f"frac:0x{vdata:08x}"
    return f"type=0x{vtype:02x}:0x{vdata:08x}"


def parse_axml(data: bytes, res_names: dict = None):
    if len(data) < 8:
        return None
    chunk_type, header_size, file_size = struct.unpack_from("<HHI", data, 0)
    if chunk_type != RES_XML_TYPE:
        return None
    pos = header_size
    strings = []
    res_map = []
    ns_map = {}
    root = None
    stack = []

    while pos + 8 <= len(data):
        ctype, cheader, csize = struct.unpack_from("<HHI", data, pos)
        if csize < 8 or pos + csize > len(data):
            break
        if ctype == RES_STRING_POOL_TYPE:
            strings, _ = parse_string_pool(data, pos)
        elif ctype == RES_XML_RESOURCE_MAP_TYPE:
            count = (csize - cheader) // 4
            res_map = list(struct.unpack_from(f"<{count}I", data, pos + cheader))
        elif ctype == RES_XML_START_NAMESPACE_TYPE:
            prefix_idx, uri_idx = struct.unpack_from("<II", data, pos + cheader)
            prefix = strings[prefix_idx] if prefix_idx < len(strings) else ""
            uri = strings[uri_idx] if uri_idx < len(strings) else ""
            ns_map[uri] = prefix
        elif ctype == RES_XML_START_ELEMENT_TYPE:
            ns_idx, name_idx = struct.unpack_from("<II", data, pos + cheader)
            attr_start, attr_size, attr_count, id_idx, class_idx, style_idx = struct.unpack_from(
                "<HHHHHH", data, pos + cheader + 8
            )
            tag = strings[name_idx] if name_idx < len(strings) else f"tag_{name_idx}"
            attrs = {}
            apos = pos + cheader + attr_start
            for _ in range(attr_count):
                a_ns, a_name, a_raw = struct.unpack_from("<iii", data, apos)
                v_size, v_res0, v_type, v_data = struct.unpack_from("<HBBI", data, apos + 12)
                aname = strings[a_name] if 0 <= a_name < len(strings) else f"attr_{a_name}"
                if not aname and 0 <= a_name < len(res_map):
                    aname = f"res_0x{res_map[a_name]:08x}"
                if 0 <= a_ns < len(strings):
                    ns_uri = strings[a_ns]
                    pfx = ns_map.get(ns_uri, "")
                    if pfx:
                        aname = f"{pfx}:{aname}"
                if a_raw >= 0 and a_raw < len(strings):
                    val = strings[a_raw]
                else:
                    val = format_typed_value(v_type, v_data, strings, res_names)
                attrs[aname] = val
                apos += attr_size
            node = {"tag": tag, "attrs": attrs, "children": []}
            if stack:
                stack[-1]["children"].append(node)
            else:
                root = node
            stack.append(node)
        elif ctype == RES_XML_END_ELEMENT_TYPE:
            if stack:
                stack.pop()
        pos += csize
    return root


def axml_to_xml(node, indent=0):
    if not node:
        return ""
    pad = "  " * indent
    attrs = " ".join(
        f'{k}="{str(v).replace("&", "&amp;").replace(chr(34), "&quot;").replace("<", "&lt;")}"'
        for k, v in node["attrs"].items()
    )
    open_tag = f"<{node['tag']} {attrs}" if attrs else f"<{node['tag']}"
    if not node["children"]:
        return f"{pad}{open_tag} />\n"
    out = [f"{pad}{open_tag}>\n"]
    for ch in node["children"]:
        out.append(axml_to_xml(ch, indent + 1))
    out.append(f"{pad}</{node['tag']}>\n")
    return "".join(out)


# ---------------------------------------------------------------------------
# 2. Android resources.arsc parser
# ---------------------------------------------------------------------------

def parse_arsc(path: Path):
    data = path.read_bytes()
    ctype, cheader, csize = struct.unpack_from("<HHI", data, 0)
    assert ctype == RES_TABLE_TYPE
    pkg_count = struct.unpack_from("<I", data, 8)[0]
    pos = cheader
    global_strings = []
    res_names = {}
    entries_by_type = {}
    packages = []

    while pos + 8 <= len(data):
        t, hs, sz = struct.unpack_from("<HHI", data, pos)
        if sz < 8 or pos + sz > len(data):
            break
        if t == RES_STRING_POOL_TYPE:
            global_strings, _ = parse_string_pool(data, pos)
        elif t == RES_TABLE_PACKAGE_TYPE:
            pkg_id = struct.unpack_from("<I", data, pos + 8)[0]
            pkg_name = data[pos + 12 : pos + 12 + 256].decode("utf-16-le", errors="ignore").rstrip("\x00")
            type_strings_off, last_pub_type, key_strings_off, last_pub_key = struct.unpack_from(
                "<IIII", data, pos + 12 + 256
            )
            type_strings = []
            key_strings = []
            if type_strings_off:
                type_strings, _ = parse_string_pool(data, pos + type_strings_off)
            if key_strings_off:
                key_strings, _ = parse_string_pool(data, pos + key_strings_off)
            packages.append({"id": pkg_id, "name": pkg_name, "types": type_strings, "key_count": len(key_strings)})

            sub = pos + hs
            pkg_end = pos + sz
            while sub + 8 <= pkg_end:
                st, shs, ssz = struct.unpack_from("<HHI", data, sub)
                if ssz < 8 or sub + ssz > pkg_end:
                    break
                if st == RES_TABLE_TYPE_TYPE:
                    type_id = data[sub + 8]
                    flags_byte = data[sub + 9]
                    entry_count, entries_start = struct.unpack_from("<II", data, sub + 12)
                    type_name = type_strings[type_id - 1] if 0 < type_id <= len(type_strings) else f"type_{type_id}"
                    offsets_pos = sub + shs
                    entries_base = sub + entries_start
                    is_sparse = bool(flags_byte & 0x01)
                    is_offset16 = bool(flags_byte & 0x02)

                    if not is_sparse:
                        for idx in range(entry_count):
                            if is_offset16:
                                rel = struct.unpack_from("<H", data, offsets_pos + idx * 2)[0]
                                if rel == 0xFFFF:
                                    continue
                                eoff = rel * 4
                            else:
                                eoff = struct.unpack_from("<I", data, offsets_pos + idx * 4)[0]
                                if eoff == 0xFFFFFFFF:
                                    continue
                            ep = entries_base + eoff
                            if ep + 8 > sub + ssz:
                                continue
                            esize, eflags, key_idx = struct.unpack_from("<HHI", data, ep)
                            kname = key_strings[key_idx] if key_idx < len(key_strings) else f"key_{key_idx}"
                            res_id = (pkg_id << 24) | (type_id << 16) | idx
                            res_names[res_id] = f"{type_name}/{kname}"
                            is_complex = bool(eflags & 0x0001)
                            if not is_complex and ep + esize + 8 <= sub + ssz:
                                vsize, vres0, vtype, vdata = struct.unpack_from("<HBBI", data, ep + esize)
                                val = format_typed_value(vtype, vdata, global_strings)
                                bucket = entries_by_type.setdefault(type_name, {})
                                if kname not in bucket or val:
                                    bucket[kname] = {"id": f"0x{res_id:08x}", "value": val}
                            elif is_complex and ep + 16 <= sub + ssz:
                                parent_id, count = struct.unpack_from("<II", data, ep + 8)
                                bucket = entries_by_type.setdefault(type_name, {})
                                if kname not in bucket:
                                    bucket[kname] = {
                                        "id": f"0x{res_id:08x}",
                                        "parent": f"0x{parent_id:08x}",
                                        "bag_count": count,
                                    }
                sub += ssz
        pos += sz
    return {
        "packages": packages,
        "global_string_count": len(global_strings),
        "res_names": res_names,
        "entries_by_type": entries_by_type,
    }


# ---------------------------------------------------------------------------
# 3. DEX parser (classes*.dex)
# ---------------------------------------------------------------------------

def read_uleb128(data: bytes, pos: int):
    result = 0
    shift = 0
    while True:
        b = data[pos]
        pos += 1
        result |= (b & 0x7F) << shift
        if (b & 0x80) == 0:
            break
        shift += 7
    return result, pos


def parse_dex(path: Path):
    data = path.read_bytes()
    if data[:4] != b"dex\n":
        return None
    magic = data[:8].decode("ascii", errors="replace")
    (
        file_size,
        header_size,
        endian_tag,
        link_size,
        link_off,
        map_off,
        string_ids_size,
        string_ids_off,
        type_ids_size,
        type_ids_off,
        proto_ids_size,
        proto_ids_off,
        field_ids_size,
        field_ids_off,
        method_ids_size,
        method_ids_off,
        class_defs_size,
        class_defs_off,
    ) = struct.unpack_from("<18I", data, 32)

    strings = []
    for i in range(string_ids_size):
        s_off = struct.unpack_from("<I", data, string_ids_off + i * 4)[0]
        _, p = read_uleb128(data, s_off)
        end = data.find(b"\x00", p)
        if end == -1:
            end = len(data)
        strings.append(data[p:end].decode("utf-8", errors="replace"))

    types = []
    for i in range(type_ids_size):
        desc_idx = struct.unpack_from("<I", data, type_ids_off + i * 4)[0]
        types.append(strings[desc_idx] if desc_idx < len(strings) else "")

    antigravity_classes = []
    all_class_names = []
    for i in range(class_defs_size):
        c_off = class_defs_off + i * 32
        (
            class_idx,
            access_flags,
            superclass_idx,
            interfaces_off,
            source_file_idx,
            annotations_off,
            class_data_off,
            static_values_off,
        ) = struct.unpack_from("<8I", data, c_off)
        cname = types[class_idx] if class_idx < len(types) else ""
        all_class_names.append(cname)
        if "antigravity" in cname.lower() or "jetski" in cname.lower():
            super_name = types[superclass_idx] if superclass_idx < len(types) else ""
            src_name = strings[source_file_idx] if source_file_idx < len(strings) else ""
            antigravity_classes.append({
                "class": cname,
                "super": super_name,
                "source": src_name,
                "access_flags": f"0x{access_flags:x}",
                "offset": f"0x{c_off:x}",
            })

    # Extract method_ids for antigravity/jetski classes
    antigravity_methods = []
    for i in range(method_ids_size):
        m_off = method_ids_off + i * 8
        class_idx, proto_idx, name_idx = struct.unpack_from("<HHI", data, m_off)
        cname = types[class_idx] if class_idx < len(types) else ""
        if "antigravity" in cname.lower() or "jetski" in cname.lower():
            mname = strings[name_idx] if name_idx < len(strings) else ""
            antigravity_methods.append({
                "class": cname,
                "method": mname,
                "offset": f"0x{m_off:x}",
            })

    # Extract URLs, endpoints, proto names, crypto strings
    url_re = re.compile(r"https?://[A-Za-z0-9._:/?&=+%#-]+|wss?://[A-Za-z0-9._:/?&=+%#-]+")
    urls = sorted({m.group(0) for s in strings for m in url_re.finditer(s)})
    interesting = []
    for idx, s in enumerate(strings):
        sl = s.lower()
        if any(k in sl for k in (
            "antigravity", "jetski", "cloudcode", "webrtc", "channelbinding",
            "x25519", "aes-gcm", "hkdf", "ed25519", "sha-256", "mesh",
            "language_server", "cascade", "cortex", "exalog", "daily-cloudcode",
        )):
            if len(s) <= 220:
                interesting.append({"idx": idx, "value": s})

    return {
        "file": path.name,
        "magic": magic.strip(),
        "file_size": file_size,
        "string_count": string_ids_size,
        "type_count": type_ids_size,
        "proto_count": proto_ids_size,
        "field_count": field_ids_size,
        "method_count": method_ids_size,
        "class_count": class_defs_size,
        "antigravity_classes": antigravity_classes,
        "antigravity_methods_count": len(antigravity_methods),
        "antigravity_methods_sample": antigravity_methods[:400],
        "urls": urls,
        "interesting_strings_count": len(interesting),
        "interesting_strings": interesting[:500],
    }


# ---------------------------------------------------------------------------
# 4. QuickJS Bytecode (jetski_core_bundle.qbc) parser
# ---------------------------------------------------------------------------

def parse_qbc(path: Path):
    data = path.read_bytes()
    version = data[0]
    pos = 1
    atom_count, pos = read_uleb128(data, pos)
    atoms = []
    # QuickJS bytecode string format: uleb128((len << 1) | is_wide_char), followed by bytes
    for i in range(atom_count):
        if pos >= len(data):
            break
        len_flag, pos = read_uleb128(data, pos)
        is_wide = len_flag & 1
        slen = len_flag >> 1
        byte_len = slen * 2 if is_wide else slen
        if pos + byte_len > len(data):
            break
        raw = data[pos : pos + byte_len]
        pos += byte_len
        if is_wide:
            s = raw.decode("utf-16-le", errors="replace")
        else:
            s = raw.decode("latin1", errors="replace")
        atoms.append(s)

    # Also scan printable ASCII strings across the entire QBC for embedded string literals
    ascii_strings = [m.group(0).decode("ascii") for m in re.finditer(rb"[\x20-\x7e]{6,}", data)]
    url_re = re.compile(r"https?://[A-Za-z0-9._:/?&=+%#-]+|wss?://[A-Za-z0-9._:/?&=+%#-]+")
    urls = sorted({m.group(0) for s in atoms + ascii_strings for m in url_re.finditer(s)})

    modules = sorted({a for a in atoms if a.startswith("module$contents$google3$") or a.startswith("module$exports$")})
    rpc_methods = sorted({
        a for a in atoms
        if any(a.startswith(p) for p in ("/exa.", "/google.", "Get", "List", "Send", "Start", "Stream", "Create", "Delete", "Update", "Subscribe", "Handle"))
        and len(a) <= 100
    })
    crypto_atoms = sorted({
        a for a in atoms
        if any(k in a.lower() for k in ("aes", "gcm", "hkdf", "hmac", "sha256", "x25519", "ed25519", "ecdh", "ecdsa", "pbkdf", "nonce", "cipher", "decrypt", "encrypt", "channelbinding", "meshkey", "pubkey", "privkey"))
        and len(a) <= 120
    })
    bridge_atoms = sorted({
        a for a in atoms
        if any(k in a.lower() for k in ("native", "__agy", "bridge", "webrtc", "bidi", "rpc", "stream", "timer", "storage", "auth", "token", "session", "cascade", "trajectory", "workspace", "approval", "permission", "terminal", "browser"))
        and len(a) <= 120
    })

    return {
        "file": str(path),
        "size": len(data),
        "sha256": hashlib.sha256(data).hexdigest(),
        "qjs_bc_version": version,
        "atom_count_header": atom_count,
        "atoms_parsed": len(atoms),
        "atom_table_end_offset": f"0x{pos:x}",
        "first_30_atoms": atoms[:30],
        "urls": urls,
        "google3_modules_count": len(modules),
        "google3_modules": modules[:300],
        "rpc_candidates_count": len(rpc_methods),
        "rpc_candidates": rpc_methods[:300],
        "crypto_atoms": crypto_atoms[:300],
        "bridge_atoms": bridge_atoms[:300],
        "all_atoms_path": str(REPORTS_DIR / "jetski_qbc_atoms.txt"),
    }, atoms


# ---------------------------------------------------------------------------
# 5. Native .so analyzer
# ---------------------------------------------------------------------------

def analyze_so(path: Path):
    data = path.read_bytes()
    sha = hashlib.sha256(data).hexdigest()

    def run_cmd(args):
        p = subprocess.run(args, capture_output=True, text=True)
        return p.stdout

    exports_raw = run_cmd(["nm", "-D", "--defined-only", str(path)])
    imports_raw = run_cmd(["nm", "-D", "-u", str(path)])
    needed_raw = run_cmd(["readelf", "-d", str(path)])
    sections_raw = run_cmd(["readelf", "-S", "-W", str(path)])

    exports = []
    for line in exports_raw.splitlines():
        parts = line.split()
        if len(parts) >= 3:
            exports.append({"offset": f"0x{parts[0]}", "type": parts[1], "symbol": parts[2]})

    imports = [line.split()[-1] for line in imports_raw.splitlines() if line.strip()]
    needed = re.findall(r"Shared library: \[([^\]]+)\]", needed_raw)

    # Extract interesting strings with file offsets
    interesting_strs = []
    url_re = re.compile(rb"https?://[A-Za-z0-9._:/?&=+%#-]+|wss?://[A-Za-z0-9._:/?&=+%#-]+")
    urls = sorted({m.group(0).decode("ascii", errors="ignore") for m in url_re.finditer(data)})

    for m in re.finditer(rb"[\x20-\x7e]{6,200}", data):
        s = m.group(0).decode("ascii", errors="ignore")
        sl = s.lower()
        if any(k in sl for k in (
            "antigravity", "jetski", "quickjs", "webrtc", "channel_binding",
            "channelbinding", "hkdf", "sha256", "aes", "gcm", "x25519", "ed25519",
            "native", "jni", "com/google/android/apps/antigravity", "__agy",
            "datachannel", "sctp", "dtls", "ice", "stun", "turn", "offer", "answer",
        )):
            interesting_strs.append({"offset": f"0x{m.start():x}", "value": s})

    return {
        "file": path.name,
        "size": len(data),
        "sha256": sha,
        "needed_libs": needed,
        "export_count": len(exports),
        "exports": exports,
        "import_count": len(imports),
        "imports_sample": imports[:120],
        "urls": urls,
        "interesting_strings_count": len(interesting_strs),
        "interesting_strings": interesting_strs[:300],
    }


def main():
    print("[1/6] Parsing resources.arsc (base + en)...")
    base_arsc = parse_arsc(BASE_DIR / "resources.arsc")
    en_arsc = parse_arsc(UNPACKED_DIR / "split_config.en" / "resources.arsc")
    res_names = dict(base_arsc["res_names"])
    res_names.update(en_arsc["res_names"])

    with open(REPORTS_DIR / "resources_base.json", "w") as f:
        json.dump(
            {
                "packages": base_arsc["packages"],
                "global_string_count": base_arsc["global_string_count"],
                "types_summary": {k: len(v) for k, v in base_arsc["entries_by_type"].items()},
                "colors": base_arsc["entries_by_type"].get("color", {}),
                "dimens": base_arsc["entries_by_type"].get("dimen", {}),
                "strings": base_arsc["entries_by_type"].get("string", {}),
                "styles": base_arsc["entries_by_type"].get("style", {}),
                "layouts": base_arsc["entries_by_type"].get("layout", {}),
                "drawables": base_arsc["entries_by_type"].get("drawable", {}),
            },
            f,
            indent=2,
        )

    with open(REPORTS_DIR / "resources_en.json", "w") as f:
        json.dump(
            {
                "packages": en_arsc["packages"],
                "strings": en_arsc["entries_by_type"].get("string", {}),
            },
            f,
            indent=2,
        )

    print("[2/6] Parsing AndroidManifest.xml...")
    manifest_tree = parse_axml((BASE_DIR / "AndroidManifest.xml").read_bytes(), res_names)
    (REPORTS_DIR / "AndroidManifest.decoded.xml").write_text(axml_to_xml(manifest_tree))

    manifest_summary = {
        "attrs": manifest_tree["attrs"] if manifest_tree else {},
        "uses_sdk": [],
        "permissions": [],
        "uses_features": [],
        "activities": [],
        "services": [],
        "receivers": [],
        "providers": [],
        "meta_data": [],
    }
    if manifest_tree:
        for ch in manifest_tree["children"]:
            t = ch["tag"]
            if t == "uses-sdk":
                manifest_summary["uses_sdk"].append(ch["attrs"])
            elif t in ("uses-permission", "uses-permission-sdk-23", "permission"):
                manifest_summary["permissions"].append({"tag": t, **ch["attrs"]})
            elif t == "uses-feature":
                manifest_summary["uses_features"].append(ch["attrs"])
            elif t == "application":
                manifest_summary["application_attrs"] = ch["attrs"]
                for ach in ch["children"]:
                    at = ach["tag"]
                    if at in ("activity", "activity-alias"):
                        manifest_summary["activities"].append({"tag": at, **ach["attrs"]})
                    elif at == "service":
                        manifest_summary["services"].append(ach["attrs"])
                    elif at == "receiver":
                        manifest_summary["receivers"].append(ach["attrs"])
                    elif at == "provider":
                        manifest_summary["providers"].append(ach["attrs"])
                    elif at == "meta-data":
                        manifest_summary["meta_data"].append(ach["attrs"])

    with open(REPORTS_DIR / "manifest.json", "w") as f:
        json.dump(manifest_summary, f, indent=2)

    print("[3/6] Decoding res/*.xml and hashing assets/drawables...")
    decoded_xml_count = 0
    layout_files = []
    for xml_path in sorted((BASE_DIR / "res").glob("*.xml")):
        raw = xml_path.read_bytes()
        tree = parse_axml(raw, res_names)
        if tree:
            decoded_xml_count += 1
            out_path = DECODED_RES_DIR / xml_path.name
            out_path.write_text(axml_to_xml(tree))
            if tree["tag"] in (
                "LinearLayout", "FrameLayout", "ConstraintLayout", "CoordinatorLayout",
                "RelativeLayout", "androidx.compose.ui.platform.ComposeView", "WebView",
                "androidx.constraintlayout.widget.ConstraintLayout",
                "androidx.coordinatorlayout.widget.CoordinatorLayout",
                "ScrollView", "RecyclerView", "merge",
            ):
                layout_files.append({"file": xml_path.name, "root_tag": tree["tag"], "size": len(raw)})

    assets_inventory = []
    for folder in [BASE_DIR / "assets", BASE_DIR / "res", UNPACKED_DIR / "split_config.xxhdpi" / "res"]:
        if not folder.exists():
            continue
        for p in sorted(folder.rglob("*")):
            if p.is_file():
                b = p.read_bytes()
                assets_inventory.append({
                    "path": str(p.relative_to(UNPACKED_DIR)),
                    "size": len(b),
                    "sha256": hashlib.sha256(b).hexdigest(),
                })
    with open(REPORTS_DIR / "assets_inventory.json", "w") as f:
        json.dump({
            "decoded_xml_count": decoded_xml_count,
            "layout_files_count": len(layout_files),
            "layout_files": layout_files,
            "total_files": len(assets_inventory),
            "files": assets_inventory,
        }, f, indent=2)

    print("[4/6] Parsing DEX files...")
    dex_reports = []
    for dex_path in sorted(BASE_DIR.glob("classes*.dex")):
        dex_reports.append(parse_dex(dex_path))
    with open(REPORTS_DIR / "dex_summary.json", "w") as f:
        json.dump(dex_reports, f, indent=2)

    print("[5/6] Parsing QuickJS bytecode (jetski_core_bundle.qbc)...")
    qbc_report, atoms = parse_qbc(BASE_DIR / "assets" / "jetski_core_bundle.qbc")
    (REPORTS_DIR / "jetski_qbc_atoms.txt").write_text("\n".join(atoms) + "\n")
    with open(REPORTS_DIR / "jetski_qbc.json", "w") as f:
        json.dump(qbc_report, f, indent=2)

    print("[6/6] Analyzing native .so libraries...")
    so_reports = []
    for so_path in sorted((X86_DIR / "lib" / "x86_64").glob("*.so")):
        so_reports.append(analyze_so(so_path))
    with open(REPORTS_DIR / "native_so.json", "w") as f:
        json.dump(so_reports, f, indent=2)

    print("Done! Reports written to", REPORTS_DIR)


if __name__ == "__main__":
    main()
