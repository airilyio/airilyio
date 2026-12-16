export interface ClientOptions {
  origin: string;
  accessToken: string;
  timeoutMs?: number;
}

export interface PageOptions {
  limit?: number;
  after?: string;
}

export interface UsageOptions extends PageOptions {
  instance_id?: string;
  product?: "auth" | "scoplen";
  meter?: string;
  source?: string;
  event_id?: string;
  from?: string;
  to?: string;
}

export interface Account {
  id: string;
  name: string;
  kind: "personal" | "organization";
}

export type InstanceRequest = (
  | { product: "scoplen"; offering: "personal" | "team" }
  | { product: "auth"; offering: "instance" }
) & {
  name: string;
  region: string;
  availability_zone?: string | null;
};

export type Instance = InstanceRequest & {
  id: string;
  iui?: string;
  account_id: string;
  availability_zone: string;
  desired_state: string;
  observed_state: string;
  endpoint?: string;
  runtime_image?: string;
};

export interface Operation {
  id: string;
  instance_id: string;
  status: "queued" | "running" | "succeeded" | "failed";
  error_code?: string;
  created_at: string;
}

export interface UsageEvent {
  source: string;
  event_id: string;
  account_id: string;
  instance_id: string;
  product: "scoplen" | "auth";
  meter: string;
  quantity: string;
  unit: string;
  occurred_at: string;
  interval_start: string;
  interval_end: string;
  schema_version: 1;
}

export interface BillingEntry {
  id: string;
  kind: "credit" | "credit_reversal" | "budget_release" | "usage_charge" | "usage_charge_reversal" | "instance_charge";
  reference: string;
  amount: string;
  recorded_at: string;
  reverses_id?: string;
  instance_id?: string;
  budget_id?: string;
  source?: string;
  event_id?: string;
  price_version_id?: string;
  pricing?: {
    product: "scoplen" | "auth"; offering: "personal" | "team" | "instance";
    region: string; meter: string; unit: string; unit_price: string;
    quantity: string; effective_at: string; interval_start?: string; interval_end?: string;
  };
  lease_settlement?: {
    lease_id: string; primary_budget_id: string; position: number; run_count: number; exact_amount: string;
  };
  lease_overrun?: {
    lease_id: string; observed_quantity: string; observed_interval_start: string;
    observed_interval_end: string; unbilled_seconds: string;
    platform_exposure?: {
      currency: "USD"; exact_amount: string; peak_unit_price: string; observed_upper_bound: string;
      expiry_to_observation_seconds: string;
      segments: {
        interval_start: string; interval_end: string; seconds: string; price_version_id: string;
        price_effective_at: string; unit_price: string; exact_amount: string;
      }[];
    };
  };
}

export interface TestBillingLedger {
  account_id: string;
  entry_count: number;
  book: "test";
  currency: "USD";
  balance: string;
  reserved: string;
  available: string;
  entries: BillingEntry[];
  reservation_warning?: {
    count: number;
    reservations: { budget_id: string; instance_id: string; amount: string; shortfall: string }[];
  };
  next_cursor?: string;
}

export interface BindingAttempt {
  id: string;
  cloud_origin: string;
  deployment_origin: string;
  allocation_id: string;
  cloud_account_id: string;
  expires_at: string;
  console_url: string;
}

export interface TeamOrganizationBinding {
  instance_id: string;
  cloud_account_id: string;
  attempt_id: string;
  deployment_origin: string;
  organization_id: string;
  redeemed_at: string;
  bound_at: string;
}

export class ApiError extends Error {
  constructor(code: string, status: number, uncertain: boolean, retryAfterSeconds?: number);
  readonly code: string;
  readonly status: number;
  readonly uncertain: boolean;
  readonly retryAfterSeconds: number;
}

export class Client {
  constructor(options: ClientOptions);
  listAccounts(options?: PageOptions): Promise<{ accounts: Account[]; next_cursor?: string }>;
  listInstances(accountId: string, options?: PageOptions): Promise<{ instances: Instance[]; next_cursor?: string }>;
  getInstance(accountId: string, instanceId: string): Promise<Instance>;
  createInstance(accountId: string, request: InstanceRequest, idempotencyKey: string): Promise<{ instance: Instance; operation: Operation }>;
  getOperation(accountId: string, operationId: string): Promise<Operation>;
  listUsageEvents(accountId: string, options?: UsageOptions): Promise<{ events: UsageEvent[]; next_cursor?: string }>;
  getBillingLedger(accountId: string, options?: PageOptions): Promise<TestBillingLedger>;
  startTeamOrganizationBinding(accountId: string, instanceId: string, idempotencyKey: string): Promise<BindingAttempt>;
  completeTeamOrganizationBinding(accountId: string, instanceId: string, attemptId: string): Promise<TeamOrganizationBinding | { status: "pending" }>;
  getTeamOrganizationBinding(accountId: string, instanceId: string): Promise<TeamOrganizationBinding | null>;
}
