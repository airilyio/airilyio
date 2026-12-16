# airily.io · Developer tools

Inspect cloud instances, track provisioning and read metered usage from a terminal, application or AI assistant.

[CLI](https://github.com/airilyio/cli) · [API reference](openapi.yaml) · [JavaScript](https://github.com/airilyio/airilyio.js) · [Go](https://github.com/airilyio/go-airilyio) · [Python](https://github.com/airilyio/airilyio-py) · [Agent skill](skills/airilyio/SKILL.md)

**Developer preview · v0.1.0**

airily.io is in Private Alpha. Live calls require a deployment with the developer API enabled and a short-lived human access token issued for that deployment. Console invitations alone do not grant API access. This preview has no public hosted API endpoint, device login or independent agent credentials.

## Try the CLI

With Homebrew on macOS or Linux, run `brew install airilyio/tap/airilyio`.
Check the [CLI installation guide](https://github.com/airilyio/cli#install)
for Windows options and existing command conflicts.

Download a [CLI release archive](https://github.com/airilyio/cli/releases/tag/v0.1.0) for macOS, Linux or Windows. Compare its SHA-256 digest with `SHA256SUMS`, extract it to a private directory and run the included binary. The preview binaries are unsigned. To build from source, use Go 1.24 or later. Check for an existing command first and use a separate `GOBIN` to avoid replacing it.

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

Each SDK has its own repository and release cycle. All three use the v1 API, have no runtime dependencies outside their standard libraries and expose the same ten operations. Use them in a trusted server process.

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

Install the CLI. Extract the [skill archive](https://github.com/airilyio/airilyio/releases/download/v0.1.0/airilyio-skill-v0.1.0.zip) under your agent's skills directory. For Codex the default file is `~/.codex/skills/airilyio/SKILL.md`. Restart the client. Alternatively, use a compatible installer with `skills/airilyio` from this repository.

> Use $airilyio to show the accounts I can access. Wait for my choice, then summarize instances and their observed states. Make no changes.

Keep the runner isolated. Its credentials determine the actions it can perform. The [skill](skills/airilyio/SKILL.md) asks for approval before a write. Authorization is enforced by the API on each request.

## API v1

The [OpenAPI 3.1 document](openapi.yaml) describes request bodies, required grants, response envelopes and error codes. Send the bearer token only to the trusted deployment origin. A read-only HTTP request in a POSIX shell with tracing disabled looks like this.

```sh
printf 'Authorization: Bearer %s\n' "$AIRILYIO_ACCESS_TOKEN" |
  curl --silent --show-error --fail-with-body --header @- \
    "$AIRILYIO_API_ORIGIN/api/v1/accounts?limit=10"
```

| Task | Behavior |
| --- | --- |
| Accounts and instances | Read the selected account's inventory. Pass `next_cursor` as `after` with the same filters. |
| Provisioning | Creation requires an idempotency key. A 202 receipt identifies an operation. Check its status and the instance's observed state. Availability depends on deployment and capacity. |
| Usage and test billing | Keep quantities and amounts as exact decimals. The isolated test ledger cannot report or move real funds. |
| Team organization binding | The owner must approve in the native Console. Keep the attempt and link private. A 202 response indicates pending confirmation. |

Never retry a write with a fresh key after losing a response. Reconcile the operation first. The clients do not follow redirects or automatically repeat writes.

[Apache License 2.0](LICENSE)
