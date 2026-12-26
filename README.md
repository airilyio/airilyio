# airily.io · Developer tools

Inspect cloud instances, track provisioning and read metered usage from a terminal, application or AI assistant.

[Console API](https://on.airily.io/developers) · [CLI](https://github.com/airilyio/cli) · [Developer OpenAPI](openapi.yaml) · [JavaScript](https://github.com/airilyio/airilyio.js) · [Go](https://github.com/airilyio/go-airilyio) · [Python](https://github.com/airilyio/airilyio-py) · [Agent skill](skills/airilyio/SKILL.md)

**Developer preview · API v1**

airily.io is in Private Alpha. Choose the API that matches your access.

| Access | Where to start | Authorization |
| --- | --- | --- |
| An invitation to on.airily.io | [Console API](https://on.airily.io/developers) under `/console/api/v1` | Sign in and choose a Space. The CLI creates its own user session and handles CSRF. |
| A deployment with the developer API enabled | [OpenAPI 3.1](openapi.yaml) under `/api/v1/accounts` | Get a short-lived human bearer token from that deployment's identity service. A Console invitation alone cannot issue one. |

## Call the Console API

On deployments with API discovery, list routes without sending credentials.

```sh
curl --silent --show-error --fail-with-body https://on.airily.io/console/api/v1/reference
```

Inspect `data.operations[]` for the method, path, input and required permission. A registered route may still be restricted by your Space, resource permissions or service availability.

The v0.1.0 archives predate the Console and retirement commands. To try both, use [the CLI source](https://github.com/airilyio/cli#go) with Go 1.25 or later. Choose a new, private `GOBIN` directory so existing commands stay intact.

```sh
bin="$HOME/.local/airilyio-cli-main"
mkdir -p "$HOME/.local" &&
  mkdir -m 700 "$bin" &&
  GOBIN="$bin" go install github.com/airilyio/cli/cmd/airilyio@main &&
  "$bin/airilyio" console --help
```

The following examples assume this binary is on your PATH. Sign in privately and choose an ID from `data.accounts[].id` in the session response.

```sh
airilyio console login
airilyio console session
# Set ACCOUNT_ID to the selected Space's account ID.
airilyio console select --account "$ACCOUNT_ID" --confirm
airilyio console api GET /console/api/v1/overview --account "$ACCOUNT_ID"
airilyio console commands --search vps
airilyio console vps list --account "$ACCOUNT_ID"
```

### Who can manage a VPS?

Set `SERVER` to an ID in `data.servers[]`. With member and grant management rights and read access to the server, inspect the same permissions with either command.

```sh
airilyio console vps access --account "$ACCOUNT_ID" --server "$SERVER"
airilyio console api GET "/console/api/v1/vps/servers/$SERVER/access?account_id=$ACCOUNT_ID" \
  --account "$ACCOUNT_ID"
```

Each member's `read`, `manage` and `destroy` fields show effective access. The `grants` array lists direct grants for this server. A member may retain access through the Space after a direct grant is removed. For a single server, `viewer` gives read access and `operator` adds power controls and enabling deletion protection. Neither role allows removing protection, deleting the VPS or spending funds.

See [grant and revoke examples](https://github.com/airilyio/cli/blob/main/docs/cli.md#manage-access-to-one-vps) for the exact request fields and confirmation rules. Keep browser cookies, login codes and CSRF tokens private. End the CLI session with `airilyio console logout --confirm`.

## Try the developer CLI

With Homebrew on macOS or Linux, run `brew install airilyio/tap/airilyio`.
Check the [CLI installation guide](https://github.com/airilyio/cli#install)
for Windows options and existing command conflicts.

Download a [CLI release archive](https://github.com/airilyio/cli/releases/tag/v0.1.0) for macOS, Linux or Windows. Compare its SHA-256 digest with `SHA256SUMS`, extract it to a private directory and run the included binary. The preview binaries are unsigned. To build the original v0.1.0 preview, use Go 1.24 or later. Check for an existing command first and use a separate `GOBIN` to avoid replacing it.

```sh
go install github.com/airilyio/cli/cmd/airilyio@v0.1.0
airilyio --help
```

Help and version work offline. For live calls, configure the following variables through your runner or secret manager.

| Variable | Value |
| --- | --- |
| `AIRILYIO_API_ORIGIN` | Trusted HTTPS origin without a path. Local testing also supports HTTP on 127.0.0.1 or [::1]. |
| `AIRILYIO_ACCESS_TOKEN` | Short-lived bearer token for the platform user. Keep it out of command history, logs and prompts. |

```sh
airilyio accounts list --limit 10
airilyio instances list --account "$ACCOUNT_ID"
airilyio usage list --account "$ACCOUNT_ID" --limit 10
```

Set `ACCOUNT_ID` to the selected account's `id` from the first response. Commands print JSON on stdout and structured errors on stderr. [Exit codes and recovery](https://github.com/airilyio/cli/blob/main/docs/cli.md#automation-and-recovery) cover lost responses and pending operations.

## Use an SDK

Each SDK has its own repository and release cycle. The v0.1.0 packages cover the original ten developer API operations. Check the installed version for support for newer operations such as retirement. Use the SDKs in a trusted server process.

| Runtime | Install the preview |
| --- | --- |
| [Node.js 22+ / TypeScript](https://github.com/airilyio/airilyio.js) | `npm install https://github.com/airilyio/airilyio.js/releases/download/v0.1.0/airilyio-sdk-0.1.0.tgz` |
| [Python 3.11+](https://github.com/airilyio/airilyio-py) | `python -m pip install https://github.com/airilyio/airilyio-py/releases/download/v0.1.0/airilyio-0.1.0-py3-none-any.whl` |
| [Go 1.24+](https://github.com/airilyio/go-airilyio) | `go get github.com/airilyio/go-airilyio@v0.1.0` |

```go
package main

import (
    "context"
    "fmt"
    "log"
    "os"

    "github.com/airilyio/go-airilyio"
)

func main() {
    c, err := airilyio.New(os.Getenv("AIRILYIO_API_ORIGIN"), os.Getenv("AIRILYIO_ACCESS_TOKEN"))
    if err != nil {
        log.Fatal(err)
    }
    page, err := c.ListAccounts(context.Background(), airilyio.PageOptions{Limit: 10})
    if err != nil {
        log.Fatal(err)
    }
    fmt.Println(len(page.Accounts))
}
```

## Connect an assistant

Install the CLI. For Console access and retirement, install [skills/airilyio](skills/airilyio) from this repository. The [v0.1.0 skill archive](https://github.com/airilyio/airilyio/releases/download/v0.1.0/airilyio-skill-v0.1.0.zip) covers the original developer commands. For Codex the default file is `~/.codex/skills/airilyio/SKILL.md`. Restart the client.

> Use $airilyio to show the accounts I can access. Wait for my choice, then summarize instances and their observed states. Make no changes.

Keep the runner isolated. Its credentials determine the actions it can perform. The [skill](skills/airilyio/SKILL.md) asks for approval before a write. Authorization is enforced by the API on each request.

## Developer API v1

The [OpenAPI 3.1 document](openapi.yaml) describes request bodies, required grants, response envelopes and error codes. Send the bearer token only to the trusted deployment origin. A read-only HTTP request in a POSIX shell with tracing disabled looks like this.

```sh
printf 'Authorization: Bearer %s\n' "$AIRILYIO_ACCESS_TOKEN" |
  curl -q --silent --show-error --fail-with-body --proto '=https' --header @- \
    "$AIRILYIO_API_ORIGIN/api/v1/accounts?limit=10"
```

| Task | Behavior |
| --- | --- |
| Accounts and instances | Read the selected account's inventory. Pass `next_cursor` as `after` with the same filters. |
| Provisioning | Creation requires an idempotency key. A 202 receipt identifies an operation. Check its status and the instance's observed state. Availability depends on deployment and capacity. |
| Usage and test billing | Keep quantities and amounts as exact decimals. The isolated test ledger cannot report or move real funds. |
| Team organization binding | The Scoplen Owner approves inside the airily.io Team instance page. Keep the attempt and link private. A 202 response indicates pending confirmation. |
| Hosted Scoplen Personal | Read deletion protection, change it or schedule and cancel retirement. Use the canonical instance `id` from the account inventory. |

### Check deletion protection

For a deployment that supports retirement, set `ACCOUNT_ID` from `data.accounts[].id`. Choose `INSTANCE_ID` from `data.instances[].id` returned by `GET /api/v1/accounts/{account_id}/instances`. Use the original ID even if a separate `iui` is present.

```sh
resource="$AIRILYIO_API_ORIGIN/api/v1/accounts/$ACCOUNT_ID/instances/$INSTANCE_ID/retirement"
printf 'Authorization: Bearer %s\n' "$AIRILYIO_ACCESS_TOKEN" |
  curl -q --silent --show-error --fail-with-body --proto '=https' --header @- "$resource"
```

Check `data.state`, `deletion_protected`, `can_manage` and `revision`. Reads require `cloud.instances:read`. Writes also require `cloud.instances:destroy` on this instance. To enable protection on an active, unprotected instance, set `REVISION` to the integer just returned and save a new lowercase UUID as `REQUEST_KEY` for this action.

```sh
printf 'Authorization: Bearer %s\n' "$AIRILYIO_ACCESS_TOKEN" |
  curl -q --silent --show-error --fail-with-body --proto '=https' --header @- \
    --header 'Content-Type: application/json' --header "Idempotency-Key: $REQUEST_KEY" \
    --data "{\"action\":\"protect\",\"revision\":$REVISION}" "$resource"
```

Use `unprotect` to remove protection or `schedule` to request deletion of an unprotected instance. Each requires its own key, latest revision and a `confirmation` field equal to the canonical instance ID. Review the returned `due_at`. Use `cancel` without `confirmation` while both `can_cancel` and `can_manage` are true. A scheduled instance is still pending deletion. A `review` state requires operator attention.

On HTTP 409, read the status again before deciding what to do. After a lost response, an exact replay with the same actor, target, key and body returns the current state.

Never retry a write with a fresh key after losing a response. Reconcile the operation first. The clients do not follow redirects or automatically repeat writes.

[Apache License 2.0](LICENSE)
