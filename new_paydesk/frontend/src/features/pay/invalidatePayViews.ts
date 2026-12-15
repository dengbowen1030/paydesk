import type { QueryClient } from "@tanstack/react-query";

// A correction can invalidate both the wage snapshot and a linked daily ledger.
export async function invalidatePayViews(client: QueryClient) {
  await Promise.all(["m4", "m5", "schedules", "handoff", "audit-logs"].map(
    key => client.invalidateQueries({ queryKey: [key] }),
  ));
}
