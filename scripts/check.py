"""Verify the v1 contract and public methods from the repository root."""

import subprocess
from pathlib import Path

import yaml
from jsonschema import Draft202012Validator
from openapi_spec_validator import validate


def run(*args):
    return subprocess.check_output(args, encoding="utf-8").strip()


spec = yaml.safe_load(Path("openapi.yaml").read_text(encoding="utf-8"))
validate(spec)
version = spec["info"]["version"]
cli = "github.com/airilyio/cli/cmd/airilyio@"
released = cli + "v0.1.0"
preview = cli + "v0.1.1-0.20261226161113-0e0a2697b47f"
assert run("go", "run", released, "--version") == "0.1.0"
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
    "getInstanceRetirement": "retirement get",
    "changeInstanceRetirement": "retirement update",
}
new_commands = {"getInstanceRetirement", "changeInstanceRetirement"}
readme = Path("README.md").read_text(encoding="utf-8")
skill = Path("skills/airilyio/SKILL.md").read_text(encoding="utf-8")
released_help = run("go", "run", released, "--help")
preview_help = run("go", "run", preview, "--help")
console_help = run("go", "run", preview, "console", "--help")
for command in ("login", "session", "select", "commands", "api GET", "vps list", "vps access", "logout"):
    assert command in console_help, command
    for document in (readme, skill):
        assert f"airilyio console {command}" in document, command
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
        assert commands[name] in preview_help, name
        if name in new_commands:
            assert commands[name] in skill, name
        else:
            assert commands[name] in released_help, name
        keys = [p for p in operation.get("parameters", []) if p.get("name") == "Idempotency-Key"]
        if name in {"createInstance", "startTeamOrganizationBinding", "changeInstanceRetirement"}:
            assert len(keys) == 1 and keys[0]["in"] == "header" and keys[0]["required"], name
        else:
            assert not keys, name
assert found == commands.keys()
resource = spec["paths"]["/api/v1/accounts/{account_id}/instances/{instance_id}/retirement"]
assert resource["get"]["operationId"] == "getInstanceRetirement"
assert resource["post"]["operationId"] == "changeInstanceRetirement"
schema = resource["post"]["requestBody"]["content"]["application/json"]["schema"]
check = Draft202012Validator({**schema, "components": spec["components"]})
for action in ("protect", "unprotect", "schedule", "cancel"):
    request = {"action": action, "revision": 0}
    confirm = action in {"unprotect", "schedule"}
    assert check.is_valid(request) == (not confirm)
    assert check.is_valid({**request, "confirmation": "ins_" + "0" * 32}) == confirm
    assert not check.is_valid({**request, "confirmation": "wrong"})
assert not check.is_valid({"action": "protect"})
assert not check.is_valid({"action": "protect", "revision": -1})
assert not check.is_valid({"action": "protect", "revision": 0, "request_key": "in-body"})
assert "RETIREMENT_CONFLICT" in spec["components"]["schemas"]["Error"]["properties"]["error"]["properties"]["code"]["enum"]
front = yaml.safe_load(skill.split("---", 2)[1])
assert front["name"] == "airilyio" and front["description"] and "TODO" not in skill
assert "https://on.airily.io/developers" in skill and "airilyio console session" in skill
print(f"v{version} · {len(found)} API operations · released and preview CLI, Console examples and skill checked")
