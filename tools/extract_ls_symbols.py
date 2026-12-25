#!/usr/bin/env python3
"""Extract embedded protobuf FileDescriptorProtos and Go pclntab symbols from language_server."""
import json
import os
import re
import struct
import zlib

BIN_PATH = "/home/dev/.antigravity-hub-server/bin/2.43.1-x64/language_server"
OUT_DIR = "/home/dev/src/cantseegravity/parity/reverse/language_server"


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    with open(BIN_PATH, "rb") as f:
        data = f.read()

    # 1. Extract gzipped protobuf FileDescriptorProto blobs
    protos = []
    seen = set()
    pdir = os.path.join(OUT_DIR, "proto_descriptors")
    os.makedirs(pdir, exist_ok=True)
    for m in re.finditer(b"\x1f\x8b\x08\x00\x00\x00\x00\x00", data):
        off = m.start()
        try:
            dec = zlib.decompress(data[off : off + 262144], 16 + zlib.MAX_WBITS)
            if b".proto" in dec[:200]:
                nm = re.search(rb"[a-zA-Z0-9_/\-\.]+\.proto", dec[:200])
                if nm:
                    name = nm.group(0).decode("ascii", "ignore")
                    if name not in seen:
                        seen.add(name)
                        protos.append(
                            {"name": name, "offset": hex(off), "raw_bytes": len(dec)}
                        )
                        safe = name.replace("/", "__")
                        with open(os.path.join(pdir, safe + ".pb"), "wb") as pf:
                            pf.write(dec)
        except Exception:
            pass

    protos.sort(key=lambda x: x["name"])
    with open(os.path.join(OUT_DIR, "proto_files.json"), "w") as f:
        json.dump({"count": len(protos), "files": protos}, f, indent=2)

    # 2. Parse Go 1.20+ pclntab (magic 0xfffffff1)
    magic = b"\xf1\xff\xff\xff\x00\x00"
    hits = [m.start() for m in re.finditer(re.escape(magic), data)]
    pcln_info = None
    for h in hits:
        ptr_size = data[h + 7]
        if ptr_size != 8:
            continue
        (
            nfunc,
            nfiles,
            text_start,
            funcname_off,
            cu_off,
            filetab_off,
            pctab_off,
            pcln_off,
        ) = struct.unpack_from("<8Q", data, h + 8)
        if 1000 < nfunc < 500000:
            fn_base = h + funcname_off
            chunk = data[fn_base : h + cu_off]
            names = [s.decode("utf-8", "ignore") for s in chunk.split(b"\x00") if s]
            keywords = (
                "jetski",
                "antigravity",
                "exa/",
                "codeium",
                "cascade",
                "cortex",
                "mcp",
                "auth",
                "oauth",
                "sidecar",
            )
            relevant = [n for n in names if any(k in n.lower() for k in keywords)]
            pcln_info = {
                "pclntab_offset": hex(h),
                "total_nfunc": nfunc,
                "total_nfiles": nfiles,
                "text_start": hex(text_start),
                "total_funcnames": len(names),
                "relevant_count": len(relevant),
                "sample_relevant": relevant[:300],
            }
            with open(os.path.join(OUT_DIR, "go_functions_summary.json"), "w") as f:
                json.dump(pcln_info, f, indent=2)
            with open(os.path.join(OUT_DIR, "go_functions_relevant.txt"), "w") as f:
                f.write("\n".join(relevant) + "\n")
            break

    print(f"Extracted {len(protos)} embedded .proto FileDescriptorProtos")
    if pcln_info:
        print(
            f"Go pclntab @ {pcln_info['pclntab_offset']}: nfunc={pcln_info['total_nfunc']}, "
            f"nfiles={pcln_info['total_nfiles']}, relevant={pcln_info['relevant_count']}"
        )
    for pr in protos[:20]:
        print(f"  proto: {pr['name']} ({pr['raw_bytes']} B)")


if __name__ == "__main__":
    main()
