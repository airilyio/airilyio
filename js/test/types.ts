import { Client, type Account, type TestBillingLedger } from "@airilyio/sdk";

export async function useClient(client: Client, account: Account, id: string) {
  const usage = await client.listUsageEvents(account.id, { instance_id: id });
  const quantities: string[] = usage.events.map(event => event.quantity);
  const ledger: TestBillingLedger = await client.getBillingLedger(account.id);
  const attempt = await client.startTeamOrganizationBinding(account.id, id, "request-1");
  const result = await client.completeTeamOrganizationBinding(account.id, id, attempt.id);
  return { quantities, ledger, complete: !("status" in result) };
}
