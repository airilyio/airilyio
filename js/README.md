# airily.io for JavaScript and TypeScript

A dependency-free client for Node.js 22+ servers. Install the release from GitHub.

```sh
npm install https://github.com/airilyio/airilyio/releases/download/v0.1.0/airilyio-sdk-0.1.0.tgz
```

Use an HTTPS API origin supplied by your operator and a short-lived airily.io human access token. Keep credentials out of browsers, source control and agent prompts. The SDK does not acquire credentials or use Console cookies.

```js
import { Client } from "@airilyio/sdk";

const client = new Client({
  origin: process.env.AIRILYIO_API_ORIGIN,
  accessToken: process.env.AIRILYIO_ACCESS_TOKEN,
});
const page = await client.listAccounts({ limit: 10 });
console.log(page.accounts.length);
```

Pass an explicitly selected account ID to `listInstances`, `getInstance`, `getOperation`, `listUsageEvents` or `getBillingLedger`. The ledger is for isolated test billing only. Return values contain the response's `data` directly. Use the previous page's `next_cursor` as `after` with identical filters. Amounts and quantities are decimal strings.

Only call `createInstance(accountId, request, idempotencyKey)` or `startTeamOrganizationBinding(accountId, instanceId, idempotencyKey)` after approval. Persist a lowercase key before submitting. Instance creation returns an operation receipt. Verify its status. Give the binding link privately to the authorized owner. `completeTeamOrganizationBinding(accountId, instanceId, attemptId)` can return `{status: "pending"}`. Check `getTeamOrganizationBinding` for the recorded association.

Calls do not follow redirects or retry. Errors expose a safe `ApiError` with `code`, `status` (zero for transport failures), `uncertain` and `retryAfterSeconds`. If a write is uncertain, reconcile before replaying the exact original request, key or attempt. Invalid local input throws `TypeError`. Responses are limited to 4 MiB. The default timeout is 20 seconds, adjustable with `timeoutMs`. Plain HTTP requires the literal address 127.0.0.1 or [::1].

See [the API contract](https://github.com/airilyio/airilyio/blob/main/openapi.yaml) and [type declarations](https://github.com/airilyio/airilyio/blob/main/js/index.d.ts). Run `npm test` to check the public package surface.
