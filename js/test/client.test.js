import assert from "node:assert/strict";
import { test } from "node:test";
import { createServer } from "node:http";
import { once } from "node:events";
import { ApiError, Client } from "@airilyio/sdk";

const id = "ins_" + "f".repeat(32);
const attempt = "01978776-b7b8-742d-b428-cfbfcbe0fb7a";
const input = { name: "Demo", product: "scoplen", offering: "team", region: "local" };
const instance = { ...input, id, account_id: "acct", availability_zone: "local-a", desired_state: "running", observed_state: "pending" };
const operation = { id: "op_1", instance_id: id, status: "queued", created_at: "2026-01-01T00:00:00Z" };
const accessToken = "example-only";

async function fixture(t, replies) {
  const calls = [];
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const data of req) body += data;
    calls.push({ path: req.url, method: req.method, body, headers: req.headers });
    const [status, payload, headers] = replies.shift() ?? [500, {}];
    res.writeHead(status, { "Content-Type": "application/json", ...headers });
    res.end(typeof payload === "string" ? payload : JSON.stringify(payload));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const origin = "http://127.0.0.1:" + server.address().port;
  return { client: new Client({ origin, accessToken }), calls };
}

test("resource methods preserve the account, key, page and exact decimals", async t => {
  const { client, calls } = await fixture(t, [
    [200, { data: { accounts: [{ id: "acct", name: "Demo", kind: "organization" }], next_cursor: "acct" } }],
    [202, { data: { instance, operation } }], [200, { data: { instances: [instance] } }],
    [200, { data: instance }], [200, { data: operation }],
    [200, { data: { events: [{ account_id: "acct", instance_id: id, quantity: "0.000000001" }] } }],
    [200, { data: { account_id: "acct", book: "test", currency: "USD", balance: "1.000000000000000001",
      reserved: "0", available: "1.000000000000000001", entries: [], entry_count: 0 } }],
  ]);
  assert.equal((await client.listAccounts({ limit: 1, after: "first" })).next_cursor, "acct");
  assert.deepEqual(await client.createInstance("acct", input, "same-key"), { instance, operation });
  assert.deepEqual(await client.listInstances("acct"), { instances: [instance] });
  assert.deepEqual(await client.getInstance("acct", id), instance);
  assert.deepEqual(await client.getOperation("acct", operation.id), operation);
  const usage = await client.listUsageEvents("acct", { from: operation.created_at, source: "runtime", event_id: "A_1" });
  assert.equal(usage.events[0].quantity, "0.000000001");
  assert.equal((await client.getBillingLedger("acct")).balance, "1.000000000000000001");
  assert.deepEqual(calls.map(c => c.path), [
    "/api/v1/accounts?limit=1&after=first",
    "/api/v1/accounts/acct/instances",
    "/api/v1/accounts/acct/instances",
    "/api/v1/accounts/acct/instances/" + id,
    "/api/v1/accounts/acct/operations/op_1",
    "/api/v1/accounts/acct/usage?from=2026-01-01T00%3A00%3A00Z&source=runtime&event_id=A_1",
    "/api/v1/accounts/acct/billing/ledger",
  ]);
  assert.ok(calls.every(c => c.headers.authorization === "Bearer " + accessToken));
  assert.equal(calls[1].method, "POST");
  assert.equal(calls[1].headers["idempotency-key"], "same-key");
  assert.deepEqual(JSON.parse(calls[1].body), input);
});

test("team writes use empty requests and distinguish pending, unbound and bound", async t => {
  const origin = "https://team.example.com";
  const binding = { cloud_account_id: "acct", instance_id: id, organization_id: attempt,
    attempt_id: attempt, deployment_origin: origin, bound_at: operation.created_at, redeemed_at: operation.created_at };
  const { client, calls } = await fixture(t, [
    [200, { data: null }],
    [201, { data: { id: attempt, cloud_account_id: "acct", allocation_id: id, cloud_origin: "https://api.example.com",
      deployment_origin: origin, console_url: origin + "/bind-team#" + attempt, expires_at: operation.created_at } }],
    [202, { data: { status: "pending" } }], [200, { data: binding }],
    [404, { error: { code: "NOT_FOUND" } }],
  ]);
  assert.equal(await client.getTeamOrganizationBinding("acct", id), null);
  assert.equal((await client.startTeamOrganizationBinding("acct", id, "once")).id, attempt);
  assert.equal((await client.completeTeamOrganizationBinding("acct", id, attempt)).status, "pending");
  assert.deepEqual(await client.completeTeamOrganizationBinding("acct", id, attempt), binding);
  await assert.rejects(client.completeTeamOrganizationBinding("acct", id, attempt), e => e.uncertain);
  assert.equal(calls[1].headers["idempotency-key"], "once");
  assert.equal(calls[2].headers["idempotency-key"], undefined);
  const base = "/api/v1/accounts/acct/instances/" + id + "/organization-binding";
  assert.equal(calls[0].path, base);
  assert.equal(calls[1].path, base + "s");
  assert.equal(calls[2].path, base + "s/" + attempt + "/complete");
  assert.ok(calls.slice(1).every(c => !c.body && !c.headers["content-type"] && c.method === "POST"));
});

test("reject unsafe binding links even if the path and attempt match", async t => {
  const origin = "http://team.example.com";
  const { client } = await fixture(t, [
    [201, { data: { id: attempt, cloud_account_id: "acct", allocation_id: id, cloud_origin: "https://api.example.com",
      deployment_origin: origin, console_url: origin + "/bind-team#" + attempt, expires_at: operation.created_at } }],
  ]);
  await assert.rejects(client.startTeamOrganizationBinding("acct", id, "once"),
    e => e instanceof ApiError && e.uncertain && e.code === "INVALID_RESPONSE");
});

test("reject invalid credentials, origin aliases, unsafe paths and invalid input before I/O", () => {
  for (const origin of ["http://example.com", "http://127.1", "http://localhost", "https://x@host", "https://host/?q=1"]) {
    assert.throws(() => new Client({ origin, accessToken }), TypeError);
  }
  const origin = "https://api.example.com";
  assert.throws(() => new Client({ origin, accessToken: "a\r\nb" }), TypeError);
  const client = new Client({ origin, accessToken });
  assert.throws(() => client.listInstances("../path"), TypeError);
  assert.throws(() => client.listUsageEvents("acct", { source: "test" }), TypeError);
  assert.throws(() => client.listAccounts({ limit: 51 }), TypeError);
  assert.throws(() => client.createInstance("acct", input, "INVALID"), TypeError);
  assert.throws(() => client.createInstance("acct", { ...input, extra: 1 }, "valid"), TypeError);
});

test("no redirect, replay or raw server details on ambiguous writes", async t => {
  const { client, calls } = await fixture(t, [
    [307, {}, { Location: "/redirect" }], [503, { error: { code: "UNAVAILABLE" } }],
    [202, { data: { instance, operation: { ...operation, instance_id: "wrong" } } }],
    [202, "x".repeat(4 * 1024 * 1024 + 1)],
    [429, { error: { code: "PERSONAL_ACTIVATION_RATE_LIMITED" } }, { "Retry-After": "45" }],
    [401, { error: { code: accessToken } }],
  ]);
  for (const status of [307, 503, 202, 202]) {
    await assert.rejects(client.createInstance("acct", input, "same-key"),
      e => e instanceof ApiError && e.uncertain && e.status === status);
  }
  await assert.rejects(client.createInstance("acct", input, "same-key"),
    e => !e.uncertain && e.retryAfterSeconds === 45);
  await assert.rejects(client.listAccounts(), e => e.status === 401 && !JSON.stringify(e).includes(accessToken));
  assert.equal(calls.length, 6);
});
