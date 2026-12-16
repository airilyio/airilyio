"""Package the API description and agent skill independently of the CLI."""

import hashlib
import shutil
import zipfile
from pathlib import Path

import yaml

root = Path(__file__).resolve().parent.parent
spec = root / "openapi.yaml"
version = yaml.safe_load(spec.read_text(encoding="utf-8"))["info"]["version"]
out = root / "dist" / f"v{version}"
out.mkdir(parents=True, exist_ok=False)
skill = out / f"airilyio-skill-v{version}.zip"
with zipfile.ZipFile(skill, "w", zipfile.ZIP_DEFLATED) as archive:
    for name in ["SKILL.md", "agents/openai.yaml"]:
        archive.write(root / "skills/airilyio" / name, "airilyio/" + name)
    archive.write(root / "LICENSE", "airilyio/LICENSE")
document = out / spec.name
shutil.copyfile(spec, document)
sums = [f"{hashlib.sha256(path.read_bytes()).hexdigest()}  {path.name}\n" for path in [skill, document]]
(out / "SHA256SUMS").write_text("".join(sums), encoding="ascii", newline="\n")
