// Before an account is deleted: keep the groups alive for the people who stay.
// cw_group.owner_id / created_by and cw_group_member.invited_by are ON DELETE CASCADE, so without this
// deleting an owner would delete the whole group, and deleting anyone who invited others would drop
// the memberships of everybody they invited.

/**
 * Hands every live group owned by `userId` to its longest-standing other member, and points
 * created_by / invited_by references of `userId` at the current owner. Groups with nobody else in
 * them are left to the cascade (they disappear with the account).
 * @param {import("mysql2/promise").Pool} pool
 * @param {string} userId
 * @returns {Promise<number>} how many groups changed owner
 */
export async function transferGroupsBeforeDelete(pool, userId) {
  const conn = await pool.getConnection();
  let moved = 0;
  try {
    await conn.beginTransaction();
    const [owned] = await conn.query(
      "SELECT id FROM cw_group WHERE owner_id = ? AND deleted_at IS NULL FOR UPDATE",
      [userId],
    );
    for (const g of owned) {
      const [heirs] = await conn.query(
        `SELECT id, user_id FROM cw_group_member
         WHERE group_id = ? AND status = 'accepted' AND user_id <> ?
         ORDER BY created_at ASC, id ASC LIMIT 1`,
        [g.id, userId],
      );
      const heir = heirs[0];
      if (!heir) continue;
      await conn.query("UPDATE cw_group SET owner_id = ? WHERE id = ?", [heir.user_id, g.id]);
      await conn.query("UPDATE cw_group_member SET role = 'owner' WHERE id = ?", [heir.id]);
      await conn.query(
        "UPDATE cw_group_member SET role = 'member' WHERE group_id = ? AND user_id = ?",
        [g.id, userId],
      );
      await conn.query(
        "INSERT INTO cw_group_event (group_id, actor_id, target_user_id, action) VALUES (?, ?, ?, 'owner_transferred')",
        [g.id, heir.user_id, heir.user_id],
      );
      moved++;
    }
    // any group (also soft-deleted ones, to keep their history) that outlives the account
    await conn.query(
      "UPDATE cw_group SET created_by = owner_id WHERE created_by = ? AND owner_id <> ?",
      [userId, userId],
    );
    await conn.query(
      `UPDATE cw_group_member m JOIN cw_group g ON g.id = m.group_id
       SET m.invited_by = g.owner_id
       WHERE m.invited_by = ? AND g.owner_id <> ? AND m.user_id <> ?`,
      [userId, userId, userId],
    );
    await conn.commit();
  } catch (err) {
    await conn.rollback().catch(() => undefined);
    throw err;
  } finally {
    conn.release();
  }
  return moved;
}
