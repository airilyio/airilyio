"""Build release archives from a clean checkout with Go, npm and uv on PATH."""

import hashlib
import os
import shutil
import subprocess
import tarfile
import tempfile
import tomllib
import zipfile
from pathlib import Path

root = Path(__file__).resolve().parent.parent
os.chdir(root)
version = tomllib.loads(Path("python/pyproject.toml").read_text(encoding="utf-8"))["project"]["version"]
out = root / "dist" / f"v{version}"
if out.exists():
    raise SystemExit(f"Choose a clean checkout or move the previous output at {out}")
out.mkdir(parents=True)


def archive(name, entries):
    if name.endswith(".zip"):
        with zipfile.ZipFile(out / name, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            for src, dest in entries:
                zf.write(src, dest)
    else:
        with tarfile.open(out / name, "w:gz") as tar:
            for src, dest in entries:
                info = tar.gettarinfo(str(src), dest)
                info.uid = info.gid = 0
                info.uname = info.gname = ""
                info.mode = 0o755 if dest == "airilyio" else 0o644
                with open(src, "rb") as f:
                    tar.addfile(info, f)


with tempfile.TemporaryDirectory() as work:
    for system in ("windows", "linux", "darwin"):
        for arch in ("amd64", "arm64"):
            suffix = "zip" if system == "windows" else "tar.gz"
            binary = Path(work) / ("airilyio.exe" if system == "windows" else "airilyio")
            subprocess.run(
                ["go", "build", "-trimpath", "-buildvcs=false", "-ldflags=-s -w", "-o", binary, "./cmd/airilyio"],
                env=dict(os.environ, GOOS=system, GOARCH=arch, CGO_ENABLED="0"), check=True,
            )
            archive(f"airilyio-v{version}-{system}-{arch}.{suffix}",
                    [(binary, binary.name), ("LICENSE", "LICENSE"), ("docs/cli.md", "cli.md")])
    subprocess.run([shutil.which("npm"), "pack", "--ignore-scripts", "--pack-destination", work],
                   check=True, cwd="js")
    subprocess.run(["uv", "build", "--out-dir", work, "python"], check=True)
    for name in (f"airilyio-sdk-{version}.tgz", f"airilyio-{version}.tar.gz",
                 f"airilyio-{version}-py3-none-any.whl"):
        shutil.copyfile(Path(work) / name, out / name)

archive(f"airilyio-skill-v{version}.zip", [
    ("skills/airilyio/SKILL.md", "airilyio/SKILL.md"),
    ("skills/airilyio/agents/openai.yaml", "airilyio/agents/openai.yaml"),
    ("LICENSE", "airilyio/LICENSE"),
])
shutil.copyfile("openapi.yaml", out / "openapi.yaml")
sums = [f"{hashlib.sha256(path.read_bytes()).hexdigest()}  {path.name}\n" for path in sorted(out.iterdir())]
(out / "SHA256SUMS").write_text("".join(sums), encoding="ascii", newline="\n")
print(f"Built {len(sums)} archives and documents at {out}")
