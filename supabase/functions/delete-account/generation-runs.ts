// gift_generation_runs has no foreign keys so the generation funnel counts
// outlive the account. The rows stay; what ties them to the person goes.

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/** A failure reason can quote the ID it failed on ("capacity read failed for
 * <recipient id>"). Every UUID goes, not only this user's known IDs: the text
 * is free-form and nothing in the funnel reads an ID out of it. */
export function scrubIds(reason: string): string {
  return reason.replace(UUID, "[removed]");
}

/**
 * Clears the user, recipient and occasion IDs from the user's run records.
 * Returns an error message, or null once no row carries them.
 */
export async function anonymizeGenerationRuns(
  // deno-lint-ignore no-explicit-any
  admin: any,
  userId: string
): Promise<string | null> {
  // Reasons first, while user_id still finds the rows: a failure between the
  // two steps leaves the delete retryable with nothing out of reach.
  const { data: quoted, error: readError } = await admin
    .from("gift_generation_runs")
    .select("run_id, status_reason")
    .eq("user_id", userId)
    .like("status_reason", "%-%-%-%-%");
  if (readError) return readError.message;

  for (const row of quoted ?? []) {
    const scrubbed = scrubIds(row.status_reason);
    if (scrubbed === row.status_reason) continue;
    const { error } = await admin
      .from("gift_generation_runs")
      .update({ status_reason: scrubbed })
      .eq("run_id", row.run_id);
    if (error) return error.message;
  }

  const { error } = await admin
    .from("gift_generation_runs")
    .update({ user_id: null, recipient_id: null, occasion_id: null })
    .eq("user_id", userId);
  return error?.message ?? null;
}
