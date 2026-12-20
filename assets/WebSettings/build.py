"""Build this example outside the Skill, next to the pinned GlassDesign tree."""
from pathlib import Path
import shutil
import subprocess

root = Path(__file__).resolve().parent
gd = root.parent / "GlassDesign"
out = root / "dist"
if not (gd/"控件"/"Cargo.toml").is_file():
    raise SystemExit("Run glass.py extract <new directory> --web-example first.")
if subprocess.check_output(["wasm-bindgen", "--version"], text=True).strip() != "wasm-bindgen 0.2.130":
    raise SystemExit("Expected wasm-bindgen-cli 0.2.130.")
target = root / "target"
subprocess.run(["cargo", "build", "--release", "--locked", "--target", "wasm32-unknown-unknown",
                "--target-dir", str(target)], cwd=root, check=True)
subprocess.run(["wasm-bindgen", "--target", "web", "--out-dir", str(out),
                str(target/"wasm32-unknown-unknown/release/glass_settings.wasm")], check=True)
for file in (gd/"控件/css/glass.css", gd/"控件/assets/glass-defs.svg", root/"settings.css", root/"settings.js"):
    shutil.copyfile(file, out/file.name)
(out/"glass").mkdir(exist_ok=True)
for file in (root/"responsive.js", *(gd/"scripts/glass"/f"glass-{name}.js" for name in ["schema","shape","optics"])):
    shutil.copyfile(file, out/"glass"/file.name)
page = (root/"index.html").read_text(encoding="utf-8")
(out/"index.html").write_text(page.replace("<!-- filters -->", (out/"glass-defs.svg").read_text(encoding="utf-8")), encoding="utf-8")
print(out)
