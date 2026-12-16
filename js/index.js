const account = /^[a-z0-9][a-z0-9_-]{0,95}$/;
const instance = /^(ins_[a-f0-9]{32}|i-spl-[st][a-z0-9]{17}|i-spl-ha[a-z0-9]{16})$/;
const attempt = /^[a-f0-9]{8}-[a-f0-9]{4}-7[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const locationID = /^(?=.{1,63}$)[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const label = /^[a-z][a-z0-9_]{0,63}$/;
const timestamp = /^(?!0000)\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{1,6})?Z$/;
const errors = new Set([
  "INVALID_QUERY", "INVALID_CURSOR", "INVALID_REQUEST", "INVALID_AVAILABILITY_ZONE",
  "UNAUTHENTICATED", "NOT_FOUND", "IDEMPOTENCY_CONFLICT", "ORGANIZATION_BINDING_CONFLICT",
  "OFFERING_UNAVAILABLE", "PERSONAL_ALREADY_ALLOCATED", "PERSONAL_CAPACITY_EXHAUSTED",
  "PERSONAL_ACTIVATION_RATE_LIMITED", "UNAVAILABLE",
]);

export class ApiError extends Error {
  constructor(code, status, uncertain, retryAfterSeconds = 0) {
    super(uncertain ? code + ": write outcome unknown" : code);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.uncertain = uncertain;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

function check(value, pattern, field) {
  if (typeof value !== "string" || !pattern.test(value)) throw new TypeError("Invalid " + field);
  return value;
}

function apiOrigin(origin) {
  check(origin, /^https?:\/\/(?:[a-zA-Z0-9.-]+|\[[a-fA-F0-9:]+\])(?::\d{1,5})?\/?$/, "origin");
  let url;
  try { url = new URL(origin); } catch { throw new TypeError("Invalid origin"); }
  if (url.port === "0" || (url.protocol === "http:" &&
      !/^http:\/\/(127\.0\.0\.1|\[::1\])(?::\d+)?\/?$/.test(origin))) {
    throw new TypeError("Use HTTPS or an explicit loopback address");
  }
  return url.origin;
}

function accountPath(accountId) {
  return "/" + check(accountId, account, "account ID");
}

function teamPath(accountId, instanceId) {
  return accountPath(accountId) + "/instances/" + check(instanceId, instance, "allocation ID");
}

function object(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function strings(item, fields) {
  return object(item) && fields.every(key => typeof item[key] === "string" && item[key].length > 0);
}

function validInstance(item, accountId) {
  return item?.account_id === accountId && instance.test(item.id) &&
    strings(item, ["id", "region", "availability_zone", "product", "offering", "name", "desired_state", "observed_state"]);
}

function validOperation(item) {
  return strings(item, ["id", "instance_id", "status", "created_at"]) && instance.test(item.instance_id);
}

function validOrigin(value) {
  try {
    apiOrigin(value);
    return !value.endsWith("/");
  } catch {
    return false;
  }
}

function validBinding(item, accountId, instanceId) {
  return item?.cloud_account_id === accountId && item.instance_id === instanceId &&
    !Object.hasOwn(item, "status") && validOrigin(item.deployment_origin) &&
    strings(item, ["attempt_id", "organization_id", "redeemed_at", "bound_at"]) &&
    attempt.test(item.attempt_id) && attempt.test(item.organization_id);
}

function query(options, cursor = account, usage = false) {
  if (!object(options)) throw new TypeError("Invalid query");
  const filters = { after: cursor };
  if (usage) Object.assign(filters, {
    instance_id: instance, product: /^(auth|scoplen)$/, meter: label, source: label,
    event_id: /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}$/, from: timestamp, to: timestamp,
  });
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(options)) {
    if (value === undefined) continue;
    if (key === "limit") {
      if (!Number.isInteger(value) || value < 1 || value > 50) throw new TypeError("Invalid limit");
    } else {
      if (!Object.hasOwn(filters, key)) throw new TypeError("Unknown query parameter");
      check(value, filters[key], key);
    }
    params.set(key, String(value));
  }
  if (params.has("source") !== params.has("event_id")) throw new TypeError("Supply both source and event_id");
  return params.size ? "?" + params : "";
}

function creation(input) {
  if (!object(input) || Object.keys(input).some(k =>
    !["product", "offering", "name", "region", "availability_zone"].includes(k))) {
    throw new TypeError("Invalid instance request");
  }
  const { product, offering, name, region, availability_zone } = input;
  if (!(product === "scoplen" && ["team", "personal"].includes(offering) ||
        product === "auth" && offering === "instance")) throw new TypeError("Invalid product or offering");
  if (typeof name !== "string" || !name || name.trim() !== name || /\p{Cc}|\p{Cs}/u.test(name)
      || new TextEncoder().encode(name).length > 120) throw new TypeError("Invalid name");
  check(region, locationID, "region");
  if (availability_zone != null) check(availability_zone, locationID, "availability zone");
  return JSON.stringify({ product, offering, name, region, availability_zone });
}

async function read(response) {
  const reader = response.body?.getReader();
  if (!reader) throw new Error();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let text = "", size = 0;
  try {
    if (response.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
      throw new Error();
    }
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return JSON.parse(text + decoder.decode());
      size += value.byteLength;
      if (size > 4 * 1024 * 1024) throw new Error();
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel();
  }
}

export class Client {
  #origin;
  #token;
  #timeout;

  constructor({ origin, accessToken, timeoutMs = 20000 }) {
    this.#origin = apiOrigin(origin);
    this.#token = check(accessToken, /^[a-zA-Z0-9._~+/-]+=*$/, "access token");
    if (accessToken.length > 8192) throw new TypeError("Invalid access token");
    if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 300000) throw new TypeError("Invalid timeout");
    this.#timeout = timeoutMs;
  }

  async #request(path, valid, { post = false, body, key, statuses = [200] } = {}) {
    const headers = { Authorization: "Bearer " + this.#token, Accept: "application/json" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (key !== undefined) headers["Idempotency-Key"] = key;
    let status = 0;
    let retryAfterSeconds = 0;
    let payload;
    try {
      const response = await fetch(this.#origin + "/api/v1/accounts" + path, {
        method: post ? "POST" : "GET", body, headers, redirect: "manual",
        credentials: "omit", cache: "no-store", signal: AbortSignal.timeout(this.#timeout),
      });
      status = response.status;
      const retry = response.headers.get("retry-after");
      if (/^\d{1,9}$/.test(retry)) retryAfterSeconds = Number(retry);
      payload = await read(response);
    } catch {
      throw new ApiError(status ? "INVALID_RESPONSE" : "TRANSPORT_ERROR", status, post);
    }
    if (!statuses.includes(status)) {
      const code = payload?.error?.code;
      const known = errors.has(code);
      // The platform rechecks authority after consulting the native Team service.
      const binding = post && body === undefined;
      throw new ApiError(known ? code : "HTTP_ERROR", status,
        post && (!known || status < 400 || status === 408 || status >= 500 ||
          (binding && [401, 404, 409].includes(status))), retryAfterSeconds);
    }
    if (!object(payload) || Object.hasOwn(payload, "error") || !Object.hasOwn(payload, "data") || !valid(payload.data, status)) {
      throw new ApiError("INVALID_RESPONSE", status, post);
    }
    return payload.data;
  }

  listAccounts(options = {}) {
    return this.#request(query(options), d => Array.isArray(d?.accounts)
      && d.accounts.every(item => strings(item, ["id", "name", "kind"]) && account.test(item.id)));
  }

  listInstances(accountId, options = {}) {
    return this.#request(accountPath(accountId) + "/instances" + query(options),
      d => Array.isArray(d?.instances) && d.instances.every(item => validInstance(item, accountId)));
  }

  getInstance(accountId, instanceId) {
    return this.#request(accountPath(accountId) + "/instances/" + check(instanceId, instance, "instance ID"),
      d => validInstance(d, accountId) && (d.id === instanceId || d.iui === instanceId));
  }

  createInstance(accountId, input, idempotencyKey) {
    return this.#request(accountPath(accountId) + "/instances",
      d => validInstance(d?.instance, accountId) && validOperation(d.operation) &&
        d.operation.instance_id === d.instance.id, {
        post: true, statuses: [202], key: check(idempotencyKey, account, "idempotency key"), body: creation(input),
      });
  }

  getOperation(accountId, operationId) {
    return this.#request(accountPath(accountId) + "/operations/" + check(operationId, account, "operation ID"),
      d => validOperation(d) && d.id === operationId);
  }

  listUsageEvents(accountId, options = {}) {
    return this.#request(accountPath(accountId) + "/usage" + query(options, /^use_[a-f0-9]{32}$/, true),
      d => Array.isArray(d?.events) && d.events.every(e => e?.account_id === accountId &&
        typeof e.quantity === "string" && instance.test(e.instance_id)));
  }

  getBillingLedger(accountId, options = {}) {
    return this.#request(accountPath(accountId) + "/billing/ledger" + query(options, /^ble_[a-f0-9]{32}$/),
      d => d?.account_id === accountId && Array.isArray(d.entries) && d.book === "test" && d.currency === "USD"
        && strings(d, ["balance", "reserved", "available"]) && d.entries.every(e => typeof e?.amount === "string"));
  }

  startTeamOrganizationBinding(accountId, instanceId, idempotencyKey) {
    return this.#request(teamPath(accountId, instanceId) + "/organization-bindings",
      d => d?.cloud_account_id === accountId && d.allocation_id === instanceId
        && strings(d, ["id", "expires_at"]) && attempt.test(d.id)
        && validOrigin(d.cloud_origin) && validOrigin(d.deployment_origin)
        && d.console_url === d.deployment_origin + "/bind-team#" + d.id, {
        post: true, statuses: [201], key: check(idempotencyKey, account, "idempotency key"),
      });
  }

  completeTeamOrganizationBinding(accountId, instanceId, attemptId) {
    const path = teamPath(accountId, instanceId) + "/organization-bindings/" + check(attemptId, attempt, "attempt ID");
    return this.#request(path + "/complete", (d, status) => status === 202 ? d?.status === "pending" && Object.keys(d).length === 1 :
      validBinding(d, accountId, instanceId) && d.attempt_id === attemptId,
      { post: true, statuses: [200, 202] });
  }

  getTeamOrganizationBinding(accountId, instanceId) {
    return this.#request(teamPath(accountId, instanceId) + "/organization-binding",
      d => d === null || validBinding(d, accountId, instanceId));
  }
}
