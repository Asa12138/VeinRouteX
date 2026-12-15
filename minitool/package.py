"""Check the offline build and write a reproducible Xiaohongshu ZIP."""
import hashlib
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

source = Path(__file__).resolve().parent
root = source.parent
dist = root / "dist"
stage = root / "output" / "minitool"
version = json.loads((source / "release.json").read_text("utf-8"))["version"]
archive = dist / f"VeinRouteX-Xiaohongshu-{version}.zip"
audit = root / ".codex/minitool-zip-builder/scripts/audit_artifact.py"
files = ["index.html", "boot.js", "app.js", "style.css"]

if not audit.is_file():
    sys.exit("请先将上传页指定的 minitool-zip-builder 解压到仓库的 .codex/ 目录。")
for name in files[:2]:
    shutil.copyfile(source / name, stage / name)
shutil.copyfile(source / "asa.jpg", stage / "asa.jpg")
files.append("asa.jpg")
audio = root / "app" / "public" / "voice"
(stage / "voice").mkdir(exist_ok=True)
for clip in sorted(audio.glob("*.mp3")):
    name = "voice/" + clip.name
    shutil.copyfile(clip, stage / name)
    files.append(name)
if not audio.is_dir() or len(files) == 5:
    sys.exit("Missing navigation audio")
if sorted(p.relative_to(stage).as_posix() for p in stage.rglob("*") if p.is_file()) != sorted(files):
    sys.exit("Unexpected files in minitool build")

html = (stage / "index.html").read_text("utf-8")
if re.findall(r'(?:src|href)="([^"]+)"', html) != ["./style.css", "./boot.js", "./app.js"]:
    sys.exit("Unexpected entry references or script order")
if re.search(r'<script(?! defer src=)|\son\w+=|<iframe', html, re.I):
    sys.exit("Unexpected inline script or embedded content")
if re.search(r'url\(|@import', (stage / "style.css").read_text("utf-8")):
    sys.exit("Unexpected CSS resource")
for name in files[1:3]:
    script = stage / name
    subprocess.run(["node", "--check", script], check=True)
    violation = re.search(
        r'\b(fetch|import|eval|require)\s*\(|\b(XMLHttpRequest|WebSocket|EventSource|'
        r'localStorage|sessionStorage|indexedDB|serviceWorker|sendBeacon)\b|'
        r'navigator\.(clipboard|share|geolocation)|window\.open\(|\.download\s*=|'
        r'[a-zA-Z0-9+/]{136536,}', script.read_text("utf-8"))
    if violation:
        sys.exit(f"Check offline compatibility in {name}: {violation[0][:48]}")

subprocess.run([sys.executable, audit, stage], check=True)
candidate = stage.parent / archive.with_suffix(".candidate.zip").name
with ZipFile(candidate, "w") as bundle:
    for name in files:
        bundle.writestr(ZipInfo(name), (stage / name).read_bytes(), ZIP_DEFLATED, 9)
with ZipFile(candidate) as bundle:
    if bundle.namelist() != files or bundle.testzip() is not None:
        sys.exit("ZIP contents or CRC check failed")
subprocess.run([sys.executable, audit, candidate], check=True)
dist.mkdir(exist_ok=True)
candidate.replace(archive)
print(archive, archive.stat().st_size, "bytes", hashlib.sha256(archive.read_bytes()).hexdigest())
