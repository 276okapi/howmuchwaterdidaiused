// Transfers an anonymous user's data and agent key to a full account when Better Auth links them.
// Plain JS on purpose, so auth-options.mjs and tests can import it directly with bare Node.
import { refreshUserDays } from "./water-core.mjs";

function isMissingTable(err) {
  return err && (err.code === "ER_NO_SUCH_TABLE" || err.errno === 1146);
}

/** Moves turns, daily totals, agent key and pending pairings from anonymousUserId to newUserId. */
export async function linkAnonymousAccount(pool, anonymousUserId, newUserId) {
  if (!anonymousUserId || !newUserId || anonymousUserId === newUserId) return;

  // 1. Move turns (skip exact duplicates if logging into an existing account that already has them;
  //    leftover duplicates are removed automatically by ON DELETE CASCADE when the anonymous user is deleted).
  let movedTurns = false;
  try {
    const [res] = await pool.query(
      "UPDATE IGNORE cw_turn SET user_id = ? WHERE user_id = ?",
      [newUserId, anonymousUserId],
    );
    movedTurns = Number(res?.affectedRows ?? 0) > 0;
  } catch (err) {
    if (!isMissingTable(err)) throw err;
  }

  // 2. Rebuild cw_user_day for the target user so merged days stay accurate.
  if (movedTurns) {
    try {
      await refreshUserDays(pool, newUserId);
    } catch (err) {
      if (!isMissingTable(err)) throw err;
    }
  }

  // 3. Keep the already-installed webhook working by transferring the agent key if the target account has none.
  try {
    const [existing] = await pool.query(
      "SELECT user_id FROM cw_agent_key WHERE user_id = ? LIMIT 1",
      [newUserId],
    );
    if (!existing.length) {
      await pool.query("UPDATE cw_apikey SET referenceId = ? WHERE referenceId = ?", [newUserId, anonymousUserId]);
      await pool.query("UPDATE cw_agent_key SET user_id = ? WHERE user_id = ?", [newUserId, anonymousUserId]);
    } else {
      // cw_apikey has no FK to cw_user, so clean up the anonymous API key explicitly.
      await pool.query("DELETE FROM cw_apikey WHERE referenceId = ?", [anonymousUserId]);
    }
  } catch (err) {
    if (!isMissingTable(err)) throw err;
  }

  // 4. Carry over any in-flight desktop app pairing that has been approved but not collected yet.
  try {
    await pool.query(
      `UPDATE cw_agent_pair
          SET user_id = ?
        WHERE user_id = ? AND collected_at IS NULL AND expires_at >= NOW(3)`,
      [newUserId, anonymousUserId],
    );
  } catch (err) {
    if (!isMissingTable(err)) throw err;
  }
}
