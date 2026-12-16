"""Verify the v1 contract and public methods from the repository root."""

import importlib
import json
import re
import subprocess
import sys
import tomllib
from pathlib import Path

import yaml
from openapi_spec_validator import validate


def run(*args):
    return subprocess.check_output(args, encoding="utf-8").strip()


spec = yaml.safe_load(Path("openapi.yaml").read_text(encoding="utf-8"))
validate(spec)
version = spec["info"]["version"]
js = json.loads(Path("js/package.json").read_text(encoding="utf-8"))
python = tomllib.loads(Path("python/pyproject.toml").read_text(encoding="utf-8"))
assert js["version"] == python["project"]["version"] == version
assert run("go", "run", "./cmd/airilyio", "--version") == version

sys.path.insert(0, "python/src")
client = importlib.import_module("airilyio").Client
js_methods = run("node", "--input-type=module", "-e", """
import {Client} from './js/index.js'
console.log(Object.getOwnPropertyNames(Client.prototype).join(' '))
""").split()
ts = Path("js/index.d.ts").read_text(encoding="utf-8")
go = run("go", "doc", "-short", "Client")
commands = {
    "listAccounts": "accounts list",
    "listInstances": "instances list",
    "getInstance": "instances get",
    "createInstance": "instances create",
    "getOperation": "operations get",
    "listUsageEvents": "usage list",
    "getBillingLedger": "billing ledger",
    "startTeamOrganizationBinding": "bindings start",
    "getTeamOrganizationBinding": "bindings get",
    "completeTeamOrganizationBinding": "bindings complete",
}
help_text = run("go", "run", "./cmd/airilyio", "--help")
found = set()
for path, item in spec["paths"].items():
    assert path.startswith("/api/v1/accounts"), path
    for verb, operation in item.items():
        if verb == "parameters":
            continue
        name = operation["operationId"]
        assert name in commands and name not in found, name
        found.add(name)
        assert operation["security"] == [{"PlatformPrincipal": []}], name
        assert name in js_methods and f" {name}(" in ts, name
        assert callable(getattr(client, re.sub(r"([A-Z])", r"_\1", name).lower())), name
        assert f") {name[0].upper() + name[1:]}(" in go, name
        assert commands[name] in help_text, name
        keys = [p for p in operation.get("parameters", []) if p.get("name") == "Idempotency-Key"]
        if name in {"createInstance", "startTeamOrganizationBinding"}:
            assert len(keys) == 1 and keys[0]["in"] == "header" and keys[0]["required"], name
        else:
            assert not keys, name
assert found == commands.keys()
skill = Path("skills/airilyio/SKILL.md").read_text(encoding="utf-8")
front = yaml.safe_load(skill.split("---", 2)[1])
assert front["name"] == "airilyio" and front["description"] and "TODO" not in skill
print(f"v{version} · {len(found)} operations · OpenAPI, Go, JavaScript, TypeScript, Python, CLI and skill checked")
