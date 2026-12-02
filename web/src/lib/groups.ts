// Groups: a shared indicator for several accounts/devices (one person's computers, or a team).
// Membership does not require friendship. Nothing is ever hard-deleted: leaving, kicking, declining,
// cancelling and deleting a group only set status / deleted_at / deleted_by, and every action is
// appended to cw_group_event so there is always a trace of who did what.
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import type { PoolConnection } from "mysql2/promise";
import { getPool } from "./db.mjs";
import { buildAgentBreakdown, computeMaxStreakSeconds, computeTotalActiveSeconds } from "./agent-stats.mjs";
import {
  addDay,
  clampTzOffset,
  displayName,
  emptyStats,
  fetchAgentUsage,
  fetchDailyUsage,
  isValidEmail,
  localTodayKey,
  normalizeEmail,
  type AgentCount,
  type DailyUsage,
  type UsageStats,
} from "./friends";

export const GROUP_NAME_MAX = 80;
export const GROUP_DESC_MAX = 240;
const MAX_OWNED_GROUPS = 20;
const MAX_MEMBERS = 50;

export type GroupRole = "owner" | "member";
export type GroupAction =
  | "created"
  | "invited"
  | "accepted"
  | "declined"
  | "cancelled"
  | "removed"
  | "left"
  | "deleted";

export type GroupSummary = UsageStats & {
  id: number;
  name: string;
  description: string | null;
  role: GroupRole;
  memberCount: number;
  createdByName: string;
  createdAt: string;
  topAgent: AgentCount | null;
  agentBreakdown: AgentCount[];
  streakSeconds: number;
  totalActiveSeconds: number;
};

export type GroupInvite = {
  /** cw_group_member.id */
  id: number;
  groupId: number;
  groupName: string;
  invitedByName: string;
  createdAt: string;
};

export type GroupsOverview = { groups: GroupSummary[]; incoming: GroupInvite[] };

export type GroupMemberStats = UsageStats & {
  /** cw_group_member.id */
  memberId: number;
  userId: string;
  name: string;
  email: string;
  role: GroupRole;
  joinedAt: string;
  isMe: boolean;
  topAgent: AgentCount | null;
  streakSeconds: number;
  totalActiveSeconds: number;
};

export type GroupPendingMember = {
  memberId: number;
  userId: string;
  name: string;
  email: string;
  invitedByName: string;
  createdAt: string;
};

export type GroupEvent = {
  id: number;
  action: GroupAction | string;
  actorName: string;
  targetName: string | null;
  createdAt: string;
};

export type GroupDetail = {
  id: number;
  name: string;
  description: string | null;
  role: GroupRole;
  createdByName: string;
  createdAt: string;
  totals: UsageStats & {
    topAgent: AgentCount | null;
    agentBreakdown: AgentCount[];
    todayAgentBreakdown: AgentCount[];
    streakSeconds: number;
    totalActiveSeconds: number;
  };
  members: GroupMemberStats[];
  /** pending invitations, visible to the owner only */
  pending: GroupPendingMember[];
  events: GroupEvent[];
};

export type GroupSearchResult =
  | { status: "self" }
  | { status: "not_found" }
  | {
      status: "found";
      user: { id: string; name: string; email: string };
      /** none = can be invited; pending / accepted = already in the flow */
      membership: "none" | "pending" | "accepted";
    };

type Fail = { ok: false; error: string };
type Ok<T = object> = { ok: true } & T;

const iso = (d: unknown) => new Date(d as string | number | Date).toISOString();
const validId = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n > 0;

async function logEvent(
  conn: Pick<PoolConnection, "query">,
  groupId: number,
  actorId: string,
  action: GroupAction,
  targetUserId: string | null = null,
  meta: string | null = null,
) {
  await conn.query(
    "INSERT INTO cw_group_event (group_id, actor_id, target_user_id, action, meta) VALUES (?, ?, ?, ?, ?)",
    [groupId, actorId, targetUserId, action, meta],
  );
}

async function inTransaction<T>(fn: (conn: PoolConnection) => Promise<T>): Promise<T> {
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    const out = await fn(conn);
    await conn.commit();
    return out;
  } catch (err) {
    await conn.rollback().catch(() => undefined);
    throw err;
  } finally {
    conn.release();
  }
}

/** Is `userId` an owner of a live (not deleted) group? */
async function isOwner(conn: Pick<PoolConnection, "query">, groupId: number, userId: string): Promise<boolean> {
  const [rows] = await conn.query<RowDataPacket[]>(
    `SELECT 1 FROM cw_group g
     JOIN cw_group_member m ON m.group_id = g.id AND m.user_id = ? AND m.status = 'accepted' AND m.role = 'owner'
     WHERE g.id = ? AND g.deleted_at IS NULL LIMIT 1`,
    [userId, groupId],
  );
  return rows.length > 0;
}

// ---------------------------------------------------------------------------------------------
// create / delete
// ---------------------------------------------------------------------------------------------

export async function createGroup(
  userId: string,
  rawName: string,
  rawDescription: string,
): Promise<Ok<{ id: number }> | Fail> {
  const name = rawName.trim().replace(/\s+/g, " ");
  const description = rawDescription.trim();
  if (!name) return { ok: false, error: "Podaj nazwę grupy." };
  if (name.length > GROUP_NAME_MAX) return { ok: false, error: `Nazwa może mieć maks. ${GROUP_NAME_MAX} znaków.` };
  if (description.length > GROUP_DESC_MAX) {
    return { ok: false, error: `Opis może mieć maks. ${GROUP_DESC_MAX} znaków.` };
  }

  const [owned] = await getPool().query<RowDataPacket[]>(
    "SELECT COUNT(*) AS n FROM cw_group WHERE owner_id = ? AND deleted_at IS NULL",
    [userId],
  );
  if (Number(owned[0]?.n ?? 0) >= MAX_OWNED_GROUPS) {
    return { ok: false, error: `Możesz mieć maks. ${MAX_OWNED_GROUPS} własnych grup.` };
  }

  return inTransaction(async conn => {
    const [res] = await conn.query<ResultSetHeader>(
      "INSERT INTO cw_group (name, description, owner_id, created_by) VALUES (?, ?, ?, ?)",
      [name, description || null, userId, userId],
    );
    const id = Number(res.insertId);
    await conn.query(
      "INSERT INTO cw_group_member (group_id, user_id, invited_by, role, status) VALUES (?, ?, ?, 'owner', 'accepted')",
      [id, userId, userId],
    );
    await logEvent(conn, id, userId, "created", null, name);
    return { ok: true as const, id };
  });
}

/** Soft-deletes a group (owner only). Members and events stay in the database. */
export async function deleteGroup(userId: string, groupId: number): Promise<boolean> {
  if (!validId(groupId)) return false;
  return inTransaction(async conn => {
    if (!(await isOwner(conn, groupId, userId))) return false;
    await conn.query(
      "UPDATE cw_group SET deleted_at = CURRENT_TIMESTAMP(3), deleted_by = ? WHERE id = ? AND deleted_at IS NULL",
      [userId, groupId],
    );
    await logEvent(conn, groupId, userId, "deleted");
    return true;
  });
}

// ---------------------------------------------------------------------------------------------
// invitations
// ---------------------------------------------------------------------------------------------

/** Exact e-mail lookup for adding someone to a group (no friendship needed). Owner only. */
export async function searchUserForGroup(
  actorId: string,
  groupId: number,
  rawEmail: string,
): Promise<GroupSearchResult | Fail> {
  if (!validId(groupId)) return { ok: false, error: "Nieprawidłowa grupa." };
  const pool = getPool();
  if (!(await isOwner(pool, groupId, actorId))) return { ok: false, error: "Brak uprawnień." };

  const email = normalizeEmail(rawEmail);
  if (!isValidEmail(email)) return { status: "not_found" };
  const [users] = await pool.query<RowDataPacket[]>(
    "SELECT id, name, email FROM cw_user WHERE LOWER(email) = ? LIMIT 1",
    [email],
  );
  const u = users[0];
  if (!u) return { status: "not_found" };
  if (u.id === actorId) return { status: "self" };

  const [rows] = await pool.query<RowDataPacket[]>(
    "SELECT status FROM cw_group_member WHERE group_id = ? AND user_id = ? LIMIT 1",
    [groupId, u.id],
  );
  const st = rows[0]?.status;
  return {
    status: "found",
    user: { id: String(u.id), name: displayName(u.name, String(u.email)), email: String(u.email) },
    membership: st === "accepted" ? "accepted" : st === "pending" ? "pending" : "none",
  };
}

export async function inviteToGroup(
  actorId: string,
  groupId: number,
  targetUserId: string,
): Promise<Ok | Fail> {
  if (!validId(groupId) || !targetUserId || targetUserId === actorId) {
    return { ok: false, error: "Nieprawidłowe dane." };
  }
  return inTransaction<Ok | Fail>(async conn => {
    if (!(await isOwner(conn, groupId, actorId))) return { ok: false, error: "Brak uprawnień." };

    const [users] = await conn.query<RowDataPacket[]>("SELECT id FROM cw_user WHERE id = ? LIMIT 1", [targetUserId]);
    if (!users[0]) return { ok: false, error: "Nie znaleziono użytkownika." };

    const [cnt] = await conn.query<RowDataPacket[]>(
      "SELECT COUNT(*) AS n FROM cw_group_member WHERE group_id = ? AND status IN ('accepted', 'pending')",
      [groupId],
    );
    const [existing] = await conn.query<RowDataPacket[]>(
      "SELECT id, status FROM cw_group_member WHERE group_id = ? AND user_id = ? LIMIT 1 FOR UPDATE",
      [groupId, targetUserId],
    );
    const row = existing[0];
    if (row && (row.status === "accepted" || row.status === "pending")) return { ok: true }; // idempotent
    if (Number(cnt[0]?.n ?? 0) >= MAX_MEMBERS) {
      return { ok: false, error: `Grupa może mieć maks. ${MAX_MEMBERS} osób.` };
    }

    if (row) {
      // re-invite after declined / removed / left / cancelled: reuse the row, history stays in cw_group_event
      await conn.query(
        `UPDATE cw_group_member
         SET status = 'pending', invited_by = ?, role = 'member', deleted_at = NULL, deleted_by = NULL,
             created_at = CURRENT_TIMESTAMP(3)
         WHERE id = ?`,
        [actorId, row.id],
      );
    } else {
      await conn.query(
        "INSERT INTO cw_group_member (group_id, user_id, invited_by, role, status) VALUES (?, ?, ?, 'member', 'pending')",
        [groupId, targetUserId, actorId],
      );
    }
    await logEvent(conn, groupId, actorId, "invited", targetUserId);
    return { ok: true };
  });
}

/** The invited user accepts or declines. `memberId` is cw_group_member.id. */
export async function respondToGroupInvite(
  userId: string,
  memberId: number,
  action: "accept" | "decline",
): Promise<boolean> {
  if (!validId(memberId)) return false;
  return inTransaction(async conn => {
    const [rows] = await conn.query<RowDataPacket[]>(
      `SELECT m.id, m.group_id FROM cw_group_member m
       JOIN cw_group g ON g.id = m.group_id AND g.deleted_at IS NULL
       WHERE m.id = ? AND m.user_id = ? AND m.status = 'pending' LIMIT 1 FOR UPDATE`,
      [memberId, userId],
    );
    const row = rows[0];
    if (!row) return false;
    if (action === "accept") {
      await conn.query("UPDATE cw_group_member SET status = 'accepted' WHERE id = ?", [memberId]);
      await logEvent(conn, Number(row.group_id), userId, "accepted", userId);
    } else {
      await conn.query(
        "UPDATE cw_group_member SET status = 'declined', deleted_at = CURRENT_TIMESTAMP(3), deleted_by = ? WHERE id = ?",
        [userId, memberId],
      );
      await logEvent(conn, Number(row.group_id), userId, "declined", userId);
    }
    return true;
  });
}

/** Owner cancels a pending invitation or kicks an accepted member (soft delete). */
export async function removeGroupMember(actorId: string, groupId: number, memberId: number): Promise<boolean> {
  if (!validId(groupId) || !validId(memberId)) return false;
  return inTransaction(async conn => {
    if (!(await isOwner(conn, groupId, actorId))) return false;
    const [rows] = await conn.query<RowDataPacket[]>(
      `SELECT id, user_id, status FROM cw_group_member
       WHERE id = ? AND group_id = ? AND role = 'member' AND status IN ('pending', 'accepted') LIMIT 1 FOR UPDATE`,
      [memberId, groupId],
    );
    const row = rows[0];
    if (!row) return false;
    const next = row.status === "pending" ? "cancelled" : "removed";
    await conn.query(
      "UPDATE cw_group_member SET status = ?, deleted_at = CURRENT_TIMESTAMP(3), deleted_by = ? WHERE id = ?",
      [next, actorId, memberId],
    );
    await logEvent(conn, groupId, actorId, next, String(row.user_id));
    return true;
  });
}

/** A member leaves on their own. The owner cannot leave (delete the group instead). */
export async function leaveGroup(userId: string, groupId: number): Promise<boolean> {
  if (!validId(groupId)) return false;
  return inTransaction(async conn => {
    const [rows] = await conn.query<RowDataPacket[]>(
      `SELECT m.id FROM cw_group_member m
       JOIN cw_group g ON g.id = m.group_id AND g.deleted_at IS NULL
       WHERE m.group_id = ? AND m.user_id = ? AND m.status = 'accepted' AND m.role = 'member' LIMIT 1 FOR UPDATE`,
      [groupId, userId],
    );
    if (!rows[0]) return false;
    await conn.query(
      "UPDATE cw_group_member SET status = 'left', deleted_at = CURRENT_TIMESTAMP(3), deleted_by = ? WHERE id = ?",
      [userId, rows[0].id],
    );
    await logEvent(conn, groupId, userId, "left", userId);
    return true;
  });
}

export async function getPendingGroupInviteCount(userId: string): Promise<number> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    `SELECT COUNT(*) AS n FROM cw_group_member m
     JOIN cw_group g ON g.id = m.group_id AND g.deleted_at IS NULL
     WHERE m.user_id = ? AND m.status = 'pending'`,
    [userId],
  );
  return Number(rows[0]?.n ?? 0);
}

// ---------------------------------------------------------------------------------------------
// reads
// ---------------------------------------------------------------------------------------------

function sumStats(userIds: string[], byUser: Map<string, DailyUsage[]>, todayKey: string): UsageStats {
  // best day of a group = the best day of the *combined* usage, so sum members per day first
  const perDay = new Map<string, { prompts: number; litres: number }>();
  for (const id of userIds) {
    for (const d of byUser.get(id) ?? []) {
      const cur = perDay.get(d.dayKey) ?? { prompts: 0, litres: 0 };
      cur.prompts += d.prompts;
      cur.litres += d.litres;
      perDay.set(d.dayKey, cur);
    }
  }
  const st = emptyStats();
  for (const [dayKey, v] of perDay) addDay(st, { dayKey, ...v }, todayKey);
  return st;
}

type TurnWindow = { startMs: number; activeS: number; segs?: [number, number][] | null };

async function fetchTurnWindowsByUser(userIds: string[]): Promise<Map<string, TurnWindow[]>> {
  const byUser = new Map<string, TurnWindow[]>();
  if (!userIds.length) return byUser;
  const [rows] = await getPool().query<RowDataPacket[]>(
    `SELECT
       user_id,
       started_at,
       COALESCE(CASE WHEN JSON_TYPE(JSON_EXTRACT(data, '$.a')) IN ('INTEGER', 'DOUBLE', 'DECIMAL') THEN CAST(JSON_EXTRACT(data, '$.a') AS UNSIGNED) END, 0) AS active_s,
       JSON_EXTRACT(data, '$.g') AS segs
     FROM cw_turn
     WHERE user_id IN (?)
     ORDER BY started_at`,
    [userIds],
  );
  for (const r of rows) {
    const uid = String(r.user_id);
    const startMs = r.started_at instanceof Date ? r.started_at.getTime() : Date.parse(String(r.started_at));
    let segs: [number, number][] | null = null;
    if (r.segs) {
      const parsed = typeof r.segs === "string" ? JSON.parse(r.segs) : r.segs;
      if (Array.isArray(parsed)) segs = parsed;
    }
    const item: TurnWindow = { startMs, activeS: Number(r.active_s ?? 0), segs };
    const list = byUser.get(uid);
    if (list) list.push(item);
    else byUser.set(uid, [item]);
  }
  return byUser;
}

function mergeGroupAgentBreakdown(userIds: string[], byUser: Map<string, Map<string, number>>): AgentCount[] {
  const merged = new Map<string, number>();
  for (const uid of userIds) {
    for (const [src, n] of byUser.get(uid) ?? []) {
      merged.set(src, (merged.get(src) ?? 0) + n);
    }
  }
  return buildAgentBreakdown(merged) as AgentCount[];
}

function groupTimeStats(userIds: string[], windowsByUser: Map<string, TurnWindow[]>) {
  const combined: TurnWindow[] = [];
  for (const uid of userIds) {
    const list = windowsByUser.get(uid);
    if (list) combined.push(...list);
  }
  return {
    streakSeconds: computeMaxStreakSeconds(combined),
    totalActiveSeconds: computeTotalActiveSeconds(combined),
  };
}

function groupBy(rows: DailyUsage[]): Map<string, DailyUsage[]> {
  const m = new Map<string, DailyUsage[]>();
  for (const r of rows) {
    const list = m.get(r.userId);
    if (list) list.push(r);
    else m.set(r.userId, [r]);
  }
  return m;
}

export async function getGroupsOverview(userId: string, tzOffsetMin?: number | null): Promise<GroupsOverview> {
  const tz = clampTzOffset(tzOffsetMin);
  const pool = getPool();

  const [mine] = await pool.query<RowDataPacket[]>(
    `SELECT g.id, g.name, g.description, g.created_at, m.role, cu.name AS creator_name, cu.email AS creator_email
     FROM cw_group_member m
     JOIN cw_group g ON g.id = m.group_id AND g.deleted_at IS NULL
     JOIN cw_user cu ON cu.id = g.created_by
     WHERE m.user_id = ? AND m.status = 'accepted'
     ORDER BY g.created_at DESC`,
    [userId],
  );

  const [inv] = await pool.query<RowDataPacket[]>(
    `SELECT m.id, m.group_id, m.created_at, g.name AS group_name, iu.name AS inviter_name, iu.email AS inviter_email
     FROM cw_group_member m
     JOIN cw_group g ON g.id = m.group_id AND g.deleted_at IS NULL
     JOIN cw_user iu ON iu.id = m.invited_by
     WHERE m.user_id = ? AND m.status = 'pending'
     ORDER BY m.created_at DESC`,
    [userId],
  );
  const incoming: GroupInvite[] = inv.map(r => ({
    id: Number(r.id),
    groupId: Number(r.group_id),
    groupName: String(r.group_name),
    invitedByName: displayName(r.inviter_name, String(r.inviter_email)),
    createdAt: iso(r.created_at),
  }));

  if (!mine.length) return { groups: [], incoming };

  const ids = mine.map(r => Number(r.id));
  const [mem] = await pool.query<RowDataPacket[]>(
    "SELECT group_id, user_id FROM cw_group_member WHERE group_id IN (?) AND status = 'accepted'",
    [ids],
  );
  const membersOf = new Map<number, string[]>();
  for (const r of mem) {
    const gid = Number(r.group_id);
    const list = membersOf.get(gid);
    if (list) list.push(String(r.user_id));
    else membersOf.set(gid, [String(r.user_id)]);
  }

  const allUsers = [...new Set(mem.map(r => String(r.user_id)))];
  const [dailyRows, agentUsage, windowsByUser] = await Promise.all([
    fetchDailyUsage(allUsers, tz),
    fetchAgentUsage(allUsers, tz),
    fetchTurnWindowsByUser(allUsers),
  ]);
  const byUser = groupBy(dailyRows);
  const todayKey = localTodayKey(tz);

  const groups: GroupSummary[] = mine.map(r => {
    const gid = Number(r.id);
    const users = membersOf.get(gid) ?? [];
    const agentBreakdown = mergeGroupAgentBreakdown(users, agentUsage.overallByUser);
    return {
      id: gid,
      name: String(r.name),
      description: r.description ? String(r.description) : null,
      role: r.role === "owner" ? "owner" : "member",
      memberCount: users.length,
      createdByName: displayName(r.creator_name, String(r.creator_email)),
      createdAt: iso(r.created_at),
      ...sumStats(users, byUser, todayKey),
      topAgent: agentBreakdown[0] ?? null,
      agentBreakdown,
      ...groupTimeStats(users, windowsByUser),
    };
  });
  groups.sort((a, b) => b.todayLitres - a.todayLitres || b.totalLitres - a.totalLitres || a.name.localeCompare(b.name));
  return { groups, incoming };
}

/** Detail of a group; null if the group does not exist, is deleted, or `userId` is not an accepted member. */
export async function getGroupDetail(
  userId: string,
  groupId: number,
  tzOffsetMin?: number | null,
): Promise<GroupDetail | null> {
  if (!validId(groupId)) return null;
  const tz = clampTzOffset(tzOffsetMin);
  const pool = getPool();

  const [gr] = await pool.query<RowDataPacket[]>(
    `SELECT g.id, g.name, g.description, g.created_at, m.role, cu.name AS creator_name, cu.email AS creator_email
     FROM cw_group g
     JOIN cw_group_member m ON m.group_id = g.id AND m.user_id = ? AND m.status = 'accepted'
     JOIN cw_user cu ON cu.id = g.created_by
     WHERE g.id = ? AND g.deleted_at IS NULL LIMIT 1`,
    [userId, groupId],
  );
  const g = gr[0];
  if (!g) return null;
  const role: GroupRole = g.role === "owner" ? "owner" : "member";

  const [mr] = await pool.query<RowDataPacket[]>(
    `SELECT m.id, m.user_id, m.role, m.created_at, u.name, u.email
     FROM cw_group_member m JOIN cw_user u ON u.id = m.user_id
     WHERE m.group_id = ? AND m.status = 'accepted'
     ORDER BY (m.role = 'owner') DESC, m.created_at ASC`,
    [groupId],
  );
  const userIds = mr.map(r => String(r.user_id));
  const [dailyRows, agentUsage, windowsByUser] = await Promise.all([
    fetchDailyUsage(userIds, tz),
    fetchAgentUsage(userIds, tz),
    fetchTurnWindowsByUser(userIds),
  ]);
  const byUser = groupBy(dailyRows);
  const todayKey = localTodayKey(tz);

  const members: GroupMemberStats[] = mr.map(r => {
    const uid = String(r.user_id);
    const memberAgents = buildAgentBreakdown(agentUsage.overallByUser.get(uid)) as AgentCount[];
    return {
      memberId: Number(r.id),
      userId: uid,
      name: displayName(r.name, String(r.email)),
      email: String(r.email),
      role: r.role === "owner" ? "owner" : "member",
      joinedAt: iso(r.created_at),
      isMe: uid === userId,
      ...sumStats([uid], byUser, todayKey),
      topAgent: memberAgents[0] ?? null,
      ...groupTimeStats([uid], windowsByUser),
    };
  });
  members.sort((a, b) => b.todayLitres - a.todayLitres || b.totalLitres - a.totalLitres || a.name.localeCompare(b.name));

  let pending: GroupPendingMember[] = [];
  if (role === "owner") {
    const [pr] = await pool.query<RowDataPacket[]>(
      `SELECT m.id, m.user_id, m.created_at, u.name, u.email, iu.name AS inviter_name, iu.email AS inviter_email
       FROM cw_group_member m
       JOIN cw_user u ON u.id = m.user_id
       JOIN cw_user iu ON iu.id = m.invited_by
       WHERE m.group_id = ? AND m.status = 'pending'
       ORDER BY m.created_at DESC`,
      [groupId],
    );
    pending = pr.map(r => ({
      memberId: Number(r.id),
      userId: String(r.user_id),
      name: displayName(r.name, String(r.email)),
      email: String(r.email),
      invitedByName: displayName(r.inviter_name, String(r.inviter_email)),
      createdAt: iso(r.created_at),
    }));
  }

  const [er] = await pool.query<RowDataPacket[]>(
    `SELECT e.id, e.action, e.created_at, a.name AS actor_name, a.email AS actor_email,
            t.name AS target_name, t.email AS target_email
     FROM cw_group_event e
     JOIN cw_user a ON a.id = e.actor_id
     LEFT JOIN cw_user t ON t.id = e.target_user_id
     WHERE e.group_id = ?
     ORDER BY e.created_at DESC, e.id DESC LIMIT 50`,
    [groupId],
  );
  const events: GroupEvent[] = er.map(r => ({
    id: Number(r.id),
    action: String(r.action),
    actorName: displayName(r.actor_name, String(r.actor_email)),
    targetName: r.target_email ? displayName(r.target_name, String(r.target_email)) : null,
    createdAt: iso(r.created_at),
  }));

  const totalsAgents = mergeGroupAgentBreakdown(userIds, agentUsage.overallByUser);
  const totalsTodayAgents = mergeGroupAgentBreakdown(userIds, agentUsage.todayByUser);

  return {
    id: Number(g.id),
    name: String(g.name),
    description: g.description ? String(g.description) : null,
    role,
    createdByName: displayName(g.creator_name, String(g.creator_email)),
    createdAt: iso(g.created_at),
    totals: {
      ...sumStats(userIds, byUser, todayKey),
      topAgent: totalsAgents[0] ?? null,
      agentBreakdown: totalsAgents,
      todayAgentBreakdown: totalsTodayAgents,
      ...groupTimeStats(userIds, windowsByUser),
    },
    members,
    pending,
    events,
  };
}
