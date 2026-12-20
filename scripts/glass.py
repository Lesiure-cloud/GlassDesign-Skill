#!/usr/bin/env python3
"""Read GlassDesign source locations or unpack the pinned library. Python 3.9+."""
import argparse
from contextlib import nullcontext
import hashlib
import io
import json
import os
import subprocess
import tempfile
from pathlib import Path
import re
import shutil
import sys
import zipfile

ASSETS = Path(__file__).resolve().parent.parent / "assets"
UPSTREAM = "https://github.com/Genlue/GlassDesign.git"
REVISION = "ad6c21c03ac088d481f7f253929eea34b0def8b1"
CACHE = Path(os.environ.get("XDG_CACHE_HOME") or Path.home() / ".cache") / "glass-design-skill"
ARCHIVE = CACHE / (REVISION + ".zip")
# Digest of sorted UTF-8 paths and file hashes, independent of Git's ZIP timestamps.
SHA256 = "7d99ff660db91f6bd02de2351c85652a75680d7f365acbe96b274c8c23311b99"
EXTRA = {
    "macos": "macos/Sources/GlassCore/",
    "android": "android/glass-core-ffi/src/main/kotlin/com/glassdesign/ffi/",
}
ROUTES = {
    "core": ("crates/glass-core/src/", "crates/glass-ffi/src/", ".rs"),
    "macos": ("macos/Sources/GlassDesign/", "macos/Sources/GlassDesignGallery/", ".swift"),
    "windows": ("控件/src/", "应用/ui/src/", ".rs"),
    "android": ("android/glass-design/src/", "android/glass-gallery/src/", ".kt"),
    "web": ("web/src/", "web/smoke", (".rs", ".js", ".mjs")),
}
ESSENTIAL = [
    "docs/09-AI审美与布局规范.md", "spec/design-tokens.json", "Cargo.lock",
    "crates/glass-ffi/Cargo.toml", "macos/Sources/GlassCore/Generated/GlassCore.swift",
    "控件/LICENSE", "控件/assets/glass-defs.svg", "控件/css/glass.css",
]

def verify(data):
    if not zipfile.is_zipfile(io.BytesIO(data)):
        raise ValueError("GlassDesign 源码校验失败。运行 setup 重新获取固定版本。")
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        digest = hashlib.sha256()
        for name in sorted(n for n in z.namelist() if not n.endswith("/")):
            digest.update(name.encode() + b"\0" + hashlib.sha256(z.read(name)).digest())
        if z.comment != REVISION.encode() or digest.hexdigest() != SHA256:
            raise ValueError("GlassDesign 源码校验失败。运行 setup 重新获取固定版本。")

def setup():
    """The only network operation. Never execute files from the downloaded tree."""
    with tempfile.TemporaryDirectory() as tmp:
        def git(*args):
            return subprocess.check_output(["git", *args], cwd=tmp, stderr=subprocess.PIPE,
                                           env={**os.environ, "GIT_TERMINAL_PROMPT": "0"})
        try:
            git("init", "--bare", "-q")
            git("fetch", "--quiet", "--no-tags", "--depth=1", UPSTREAM, REVISION)
            data = git("archive", "--format=zip", REVISION, "--", ".", ":(exclude).cargo",
                       ":(exclude).github", ":(exclude)index.html", ":(exclude)index-static.html",
                       ":(exclude)docs/03-*")
        except FileNotFoundError:
            raise ValueError("setup 需要 Git。已有源码可直接用 --root 指定路径。") from None
        except subprocess.CalledProcessError as exc:
            raise ValueError(f"Git {exc.cmd[1]} 失败。请检查 Git 与上游连接，或用 --root 查询本地源码。") from None
    verify(data)
    CACHE.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=CACHE) as stage:
        pending = Path(stage) / ARCHIVE.name
        pending.write_bytes(data)
        pending.replace(ARCHIVE)
    print("GlassDesign 0.15.0 已校验并缓存。")

def bundle():
    if not ARCHIVE.is_file():
        raise ValueError("尚未缓存源码。先运行 glass.py setup，或用 --root 查询已有源码。")
    data = ARCHIVE.read_bytes()
    verify(data)
    return zipfile.ZipFile(io.BytesIO(data))

def controls_only(name):
    # Preserve Cargo's ../crates/glass-core path and the two include_str! assets.
    return name.startswith(("控件/src/", "控件/examples/", "crates/glass-core/src/")) or name in {
        "控件/Cargo.toml", "控件/README.md", "控件/LICENSE", "crates/glass-core/Cargo.toml",
        "控件/assets/glass-defs.svg", "控件/css/glass.css",
    }

def extract(dest, example, controls):
    if dest.exists() or dest.is_symlink():
        raise ValueError(f"目标已存在，请指定新目录：{dest}")
    with bundle() as z:
        dest.mkdir(parents=True, exist_ok=False)
        try:
            root = dest / "GlassDesign" if example else dest
            z.extractall(root, members=[f for f in z.infolist() if not f.is_dir()
                                        and (not controls or controls_only(f.filename))])
            if example:
                shutil.copytree(ASSETS / example, dest / example,
                                ignore=shutil.ignore_patterns("target", "dist", "node_modules", ".build", "__pycache__", ".DS_Store"))
            print(root.resolve())
        except Exception:
            shutil.rmtree(dest)
            raise

def source(root):
    if root is None:
        print("[固定版 GlassDesign 0.15.0]")
        return bundle()
    if not root.is_dir():
        raise ValueError("找不到指定源码根目录，请检查 --root。")
    print("[项目源码]", root.resolve())
    return nullcontext(root.resolve())

def read(tree, name):
    if not name or name.startswith("/") or "\\" in name or ":" in name or ".." in name.split("/"):
        raise ValueError("需提供源码根目录内的相对路径，禁止越界。")
    if isinstance(tree, Path):
        file = (tree/name).resolve()
        if not file.is_relative_to(tree):
            raise ValueError("路径越界：" + name)
        return file.read_text(encoding="utf-8")
    try:
        return tree.read(name).decode("utf-8")
    except KeyError:
        raise ValueError("固定版未收录：" + name) from None

def show(tree, name, span):
    lines = read(tree,name).splitlines()
    match = re.fullmatch(r"([1-9]\d*):([1-9]\d*)", span)
    if not match:
        raise ValueError("行号格式为 起始行:结束行，第一行为 1。")
    start, last = map(int,match.groups())
    if start > last or start > len(lines):
        raise ValueError(f"无效行号，文件共 {len(lines)} 行。")
    print(f"{name}（共 {len(lines)} 行）")
    for n in range(start,min(last,len(lines))+1):
        print(f"{n:4}  {lines[n-1]}")

def files(tree, prefix, suffix):
    if isinstance(tree,Path):
        folder = tree / prefix
        if not folder.resolve().is_relative_to(tree):
            raise ValueError("源码目录越界")
        if prefix.endswith("/"):
            paths = folder.rglob("*")
        else:
            paths = folder.parent.glob(folder.name+"*")
        return sorted(p.relative_to(tree).as_posix() for p in paths
                      if p.is_file() and p.name.endswith(suffix) and p.resolve().is_relative_to(tree))
    return sorted(n for n in tree.namelist() if n.startswith(prefix) and n.endswith(suffix))

DECL = {
    "macos": r"(?:open|public)\s+(?:(?:final|static|class|indirect|nonisolated|override)\s+)*(?:struct|class|enum|protocol|typealias|func|var|let)",
    "android": r"(?:public\s+)?(?:(?:data|sealed|open|value|enum|inline|suspend|annotation)\s+)*(?:class|object|interface|fun|typealias|val|var)",
    "windows": r"pub\s+(?:(?:async|const|unsafe)\s+)*(?:fn|struct|enum|type|trait|const|static)",
}
DECL["core"] = DECL["web"] = DECL["windows"]

def library_files(tree, platform):
    lib, _, suffix = ROUTES[platform]
    paths = files(tree, lib, suffix)
    if platform in EXTRA:
        paths.extend(files(tree, EXTRA[platform], suffix))
    return paths

def search(platform, term, tree, limit):
    if limit <= 0 or not term.isidentifier():
        raise ValueError("请用区分大小写的标识符和正整数 --limit。JS 的 kind 请使用 kind 子命令。")
    lib, gallery, suffix = ROUTES[platform]
    decl = re.compile(r"^\s*(?:@\w+\s+)*(?:" + DECL[platform] + r")\s+" + term + r"\b")
    usage = re.compile(r"(?:<" + term + r"\b|\b" + term + r"\s*[.(]|\b" + term + r"\s*\{)")
    definitions, examples = [], []
    for paths, group, pattern in [
        (library_files(tree, platform), definitions, decl),
        (files(tree, gallery, suffix), examples, usage),
    ]:
        for name in paths:
            for n, line in enumerate(read(tree,name).splitlines(), 1):
                if not line.lstrip().startswith(("//","*","import ")) and pattern.search(line):
                    group.append(f"{name}:{n}  {line.strip()[:180]}")
    label = "FFI 线索" if platform == "core" else "示例线索"
    for label, group in [("声明候选",definitions), (label,examples)]:
        for hit in group[:limit]:
            print(f"[{label}] {hit}")
    if not definitions:
        raise ValueError("未定位同名公开声明。复核大小写、源码布局、重导出或生成代码。示例不能证明可用。")

def kinds(tree, term=None):
    path = "web/src/widget.rs"
    doc = "web/README.md"
    source_lines = read(tree,path).splitlines()
    entries = {}
    active = False
    for i,line in enumerate(source_lines,1):
        if "match kind {" in line:
            active = True
        elif active and line.strip().startswith("_ =>"):
            break
        elif active:
            m = re.match(r'^\s*"([^"]+)"\s*=>',line)
            if m:
                entries[m[1]] = i
    rows = {}
    for i,line in enumerate(read(tree,doc).splitlines(),1):
        m = re.match(r"^\|\s*\x60([^\x60]+)\x60\s*\|",line)
        if m:
            rows[m[1]] = (i,line)
    if not entries or entries.keys() != rows.keys():
        raise ValueError("无法核对 kind 表与分派代码，请直接查看 web/src/widget.rs 和 web/README.md。")
    if term is not None and term not in entries:
        hint = " 可用 Skill 独立示例 --web-example 的 mountSetting。" if term in ("slider", "switch") else ""
        raise ValueError(f"未匹配 JS kind {term}。可用项：" + ", ".join(entries) + hint)
    for name in ([term] if term else sorted(entries)):
        line, contract = rows[name]
        print(f"{path}:{entries[name]}  {doc}:{line}  {contract if term else name}")

def check_controls(root):
    """Check the pinned Leptos path layout without evaluating the project's build scripts."""
    for rel in ("控件/Cargo.toml", "控件/src/lib.rs", "控件/css/glass.css",
                "控件/assets/glass-defs.svg", "crates/glass-core/Cargo.toml",
                "crates/glass-core/src/lib.rs"):
        if not (root / rel).is_file():
            raise ValueError(f"缺少 {rel}。需同时保留 控件/ 和 crates/glass-core/ 的相对位置。")
    for crate in ("控件", "crates/glass-core"):
        manifest = read(root.resolve(), f"{crate}/Cargo.toml")
        version = re.search(r'^version\s*=\s*"([^"]+)"', manifest, re.MULTILINE)
        if not version or version[1] != "0.15.0":
            raise ValueError(f"{crate} 与示例版本 0.15.0 不同，请按项目版本核对 Cargo 依赖。")
    print("Leptos 0.15.0 目录和版本检查通过。还需在消费项目运行 cargo check。")

def check(root):
    base = ASSETS.parent
    for name in ("SKILL.md","agents/openai.yaml","references/design.md","references/macos.md",
                 "references/android.md","references/windows-web.md","references/examples.md","assets/MacSettings/build.sh",
                 "assets/MacSettings/Package.swift","assets/MacSettings/Sources/GlassSettings/GlassSettings.swift"):
        if not (base/name).is_file() or not (base/name).stat().st_size:
            raise ValueError("Skill 缺少必要文件：" + name)
    for folder, names in {
        "MacSettings": ("Sources/GlassVisualCheck/main.swift",),
        "WebSettings": ("Cargo.lock", "Cargo.toml", "src/lib.rs", "build.py", "index.html",
                        "settings.js", "settings.css", "responsive.js", "tests/visual.mjs",
                        "tests/package.json", "tests/package-lock.json", "tests/golden/light.png",
                        "tests/golden/dark.png", "tests/golden/solid.png"),
    }.items():
        for name in names:
            path = ASSETS / folder / name
            if not path.is_file() or not path.stat().st_size:
                raise ValueError(f"Skill 缺少必要文件：{folder}/{name}")
    if root is not None:
        check_controls(root)
        return
    if not ARCHIVE.exists():
        print("Skill 文件完整。未缓存上游源码，跳过源码检查。可运行 glass.py setup。")
        return
    with bundle() as z:
        if z.testzip() or not set(ESSENTIAL).issubset(z.namelist()):
            raise ValueError("源码包缺少必要文件")
        version = json.loads(z.read("spec/design-tokens.json"))["version"]
        if version != "0.15.0":
            raise ValueError("设计令牌版本有误")
        for platform, (lib, gallery, suffix) in ROUTES.items():
            counts = [len(library_files(z,platform)), len(files(z,gallery,suffix))]
            if not all(counts):
                raise ValueError(platform + " 缺少源码或示例")
            print(platform, "source + FFI:" if platform == "core" else "source + examples:", *counts)
        print("GlassDesign", version, "archive and paths OK")

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command",required=True)
    sub.add_parser("setup", help="download and verify pinned upstream sources using Git")
    verify_cmd = sub.add_parser("check", help="validate skill and any existing source cache")
    verify_cmd.add_argument("--root", type=Path, help="check the 0.15.0 Leptos source layout instead of the cache")
    find = sub.add_parser("find")
    find.add_argument("platform",choices=list(ROUTES))
    find.add_argument("symbol")
    find.add_argument("--root",type=Path,help="existing GlassDesign source tree")
    find.add_argument("--limit",type=int,default=5)
    view = sub.add_parser("read",help="read a source file with line numbers")
    view.add_argument("path")
    view.add_argument("--lines",default="1:100",help="inclusive START:END")
    kind = sub.add_parser("kind",help="cross-check JS kind names and contract against Rust dispatch")
    kind.add_argument("name",nargs="?")
    for command in (view,kind):
        command.add_argument("--root",type=Path,help="existing GlassDesign source tree")
    unpack = sub.add_parser("extract")
    unpack.add_argument("dest", type=Path)
    mode = unpack.add_mutually_exclusive_group()
    mode.add_argument("--example", dest="example", action="store_const", const="MacSettings",
                      help="also create a sibling macOS SwiftPM example")
    mode.add_argument("--web-example", dest="example", action="store_const", const="WebSettings",
                      help="also create a standalone JS/WASM settings example")
    mode.add_argument("--controls", action="store_true", help="vendor the Leptos library with glass-core")
    args = parser.parse_args()
    if args.command == "check":
        check(args.root)
    elif args.command == "setup":
        setup()
    elif args.command == "extract":
        extract(args.dest, args.example, args.controls)
    else:
        with source(args.root) as tree:
            if args.command == "find":
                search(args.platform,args.symbol,tree,args.limit)
            elif args.command == "read":
                show(tree,args.path,args.lines)
            else:
                kinds(tree,args.name)

if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, zipfile.BadZipFile) as error:
        sys.exit(str(error))
