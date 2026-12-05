// Friends & invitations: exact-email search, pending invites, and compact water/prompt summaries.
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { buildAgentBreakdown } from "./agent-stats.mjs";
import { getPool } from "./db.mjs";
import { WATER } from "./water";

export type RelationStatus = "none" | "pending_outgoing" | "pending_incoming" | "accepted";

export type FriendRelation = {
  friendshipId: number | null;
  status: RelationStatus;
};

export type FoundUser = {
  id: string;
  name: string;
  email: string;
};

export type SearchResult =
  | { status: "self" }
  | { status: "not_found" }
  | { status: "found"; user: FoundUser; relation: FriendRelation };

export type PendingInvite = {
  id: number;
  userId: string;
  name: string;
  email: string;
  createdAt: string;
};

export type AgentCount = { src: string; prompts: number; pct: number };

export type FriendSummary = {
  friendshipId: number;
  userId: string;
  name: string;
  todayLitres: number;
  todayPrompts: number;
  bestDayLitres: number;
  totalLitres: number;
  totalPrompts: number;
  topAgent: AgentCount | null;
  todayTopAgent: AgentCount | null;
  agentBreakdown: AgentCount[];
  todayAgentBreakdown: AgentCount[];
};

export type FriendsOverview = {
  friends: FriendSummary[];
  incoming: PendingInvite[];
  outgoing: PendingInvite[];
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return email.length > 3 && email.length <= 254 && EMAIL_RE.test(email);
}

export function clampTzOffset(raw?: number | null): number {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return -60;
  return Math.max(-840, Math.min(840, Math.round(raw)));
}

function canonicalPair(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a];
}

export function displayName(name: string | null | undefined, email: string): string {
  const n = (name || "").trim();
  return n || email.split("@")[0] || email;
}

export type UsageStats = {
  todayLitres: number;
  todayPrompts: number;
  bestDayLitres: number;
  totalLitres: number;
  totalPrompts: number;
};
export type DailyUsage = { userId: string; dayKey: string; prompts: number; litres: number };

export function emptyStats(): UsageStats {
  return { todayLitres: 0, todayPrompts: 0, bestDayLitres: 0, totalLitres: 0, totalPrompts: 0 };
}

/** YYYY-MM-DD of "today" for a client whose getTimezoneOffset() is tzOffsetMin. */
export function localTodayKey(tzOffsetMin: number): string {
  return new Date(Date.now() - tzOffsetMin * 60_000).toISOString().slice(0, 10);
}

/** Folds one day of usage into running stats. */
export function addDay(st: UsageStats, d: { dayKey: string; prompts: number; litres: number }, todayKey: string) {
  st.totalLitres += d.litres;
  st.totalPrompts += d.prompts;
  if (d.litres > st.bestDayLitres) st.bestDayLitres = d.litres;
  if (d.dayKey === todayKey) {
    st.todayLitres += d.litres;
    st.todayPrompts += d.prompts;
  }
}

/** Per user and local day: prompt count and litres of water. */
export async function fetchDailyUsage(userIds: string[], tz: number): Promise<DailyUsage[]> {
  if (!userIds.length) return [];
  const [turnRows] = await getPool().query<RowDataPacket[]>(
    `SELECT
       user_id,
       DATE_FORMAT(DATE_SUB(started_at, INTERVAL ? MINUTE), '%Y-%m-%d') AS day_key,
       COUNT(*) AS prompts,
       SUM(
         CASE
           WHEN JSON_TYPE(JSON_EXTRACT(data, '$.h2o')) IN ('INTEGER', 'DOUBLE', 'DECIMAL')
             THEN CAST(JSON_EXTRACT(data, '$.h2o') AS DECIMAL(20, 6))
           ELSE (
             COALESCE(CASE WHEN JSON_TYPE(JSON_EXTRACT(data, '$.in')) IN ('INTEGER', 'DOUBLE', 'DECIMAL') THEN CAST(JSON_EXTRACT(data, '$.in') AS DECIMAL(20, 6)) END, 0) * ? +
             COALESCE(CASE WHEN JSON_TYPE(JSON_EXTRACT(data, '$.cw')) IN ('INTEGER', 'DOUBLE', 'DECIMAL') THEN CAST(JSON_EXTRACT(data, '$.cw') AS DECIMAL(20, 6)) END, 0) * ? +
             COALESCE(CASE WHEN JSON_TYPE(JSON_EXTRACT(data, '$.cr')) IN ('INTEGER', 'DOUBLE', 'DECIMAL') THEN CAST(JSON_EXTRACT(data, '$.cr') AS DECIMAL(20, 6)) END, 0) * ? +
             COALESCE(CASE WHEN JSON_TYPE(JSON_EXTRACT(data, '$.o'))  IN ('INTEGER', 'DOUBLE', 'DECIMAL') THEN CAST(JSON_EXTRACT(data, '$.o')  AS DECIMAL(20, 6)) END, 0) * ?
           ) / 1000000
         END
       ) AS litres
     FROM cw_turn
     WHERE user_id IN (?)
     GROUP BY user_id, day_key`,
    [tz, WATER.in, WATER.cw, WATER.cr, WATER.out, userIds],
  );
  return turnRows.map(r => ({
    userId: String(r.user_id),
    dayKey: String(r.day_key),
    prompts: Number(r.prompts ?? 0),
    litres: Math.max(0, Number(r.litres ?? 0)),
  }));
}

/** Per user and agent source: total prompts overall and today's prompts. */
export async function fetchAgentUsage(userIds: string[], tz: number) {
  const overallByUser = new Map<string, Map<string, number>>();
  const todayByUser = new Map<string, Map<string, number>>();
  if (!userIds.length) return { overallByUser, todayByUser };

  const todayKey = localTodayKey(tz);
  const [rows] = await getPool().query<RowDataPacket[]>(
    `SELECT
       user_id,
       source,
       COUNT(*) AS total_prompts,
       SUM(CASE WHEN DATE_FORMAT(DATE_SUB(started_at, INTERVAL ? MINUTE), '%Y-%m-%d') = ? THEN 1 ELSE 0 END) AS today_prompts
     FROM cw_turn
     WHERE user_id IN (?)
     GROUP BY user_id, source`,
    [tz, todayKey, userIds],
  );
  const addCount = (map: Map<string, Map<string, number>>, uid: string, src: string, n: number) => {
    if (n <= 0) return;
    let m = map.get(uid);
    if (!m) {
      m = new Map();
      map.set(uid, m);
    }
    m.set(src, (m.get(src) ?? 0) + n);
  };
  for (const r of rows) {
    const uid = String(r.user_id);
    const src = String(r.source || "claude-code");
    addCount(overallByUser, uid, src, Number(r.total_prompts ?? 0));
    addCount(todayByUser, uid, src, Number(r.today_prompts ?? 0));
  }
  return { overallByUser, todayByUser };
}

/** Exact 1-to-1 lookup by the e-mail the user signed up with (never partial/LIKE search). */
export async function findUserByExactEmail(currentUserId: string, rawEmail: string): Promise<SearchResult> {
  const email = normalizeEmail(rawEmail);
  if (!isValidEmail(email)) return { status: "not_found" };

  const pool = getPool();
  const [users] = await pool.query<RowDataPacket[]>(
    "SELECT id, name, email FROM cw_user WHERE LOWER(email) = ? LIMIT 1",
    [email],
  );
  const u = users[0];
  if (!u) return { status: "not_found" };
  if (u.id === currentUserId) return { status: "self" };

  const [ua, ub] = canonicalPair(currentUserId, u.id);
  const [rels] = await pool.query<RowDataPacket[]>(
    "SELECT id, requester, status FROM cw_friend WHERE user_a = ? AND user_b = ? LIMIT 1",
    [ua, ub],
  );
  const rel = rels[0];
  let relation: FriendRelation = { friendshipId: null, status: "none" };
  if (rel) {
    if (rel.status === "accepted") {
      relation = { friendshipId: Number(rel.id), status: "accepted" };
    } else if (rel.requester === currentUserId) {
      relation = { friendshipId: Number(rel.id), status: "pending_outgoing" };
    } else {
      relation = { friendshipId: Number(rel.id), status: "pending_incoming" };
    }
  }

  return {
    status: "found",
    user: { id: String(u.id), name: displayName(u.name, String(u.email)), email: String(u.email) },
    relation,
  };
}

/** Sends a friend invitation; if the target already invited us, accepts it right away. */
export async function sendFriendInvite(
  fromUserId: string,
  targetUserId: string,
): Promise<{ ok: true; relation: FriendRelation } | { ok: false; error: string }> {
  if (!targetUserId || targetUserId === fromUserId) {
    return { ok: false, error: "Nieprawidłowy użytkownik." };
  }
  const pool = getPool();
  const [targets] = await pool.query<RowDataPacket[]>(
    "SELECT id FROM cw_user WHERE id = ? LIMIT 1",
    [targetUserId],
  );
  if (!targets[0]) return { ok: false, error: "Nie znaleziono użytkownika." };

  const [ua, ub] = canonicalPair(fromUserId, targetUserId);
  const [existingRows] = await pool.query<RowDataPacket[]>(
    "SELECT id, requester, status FROM cw_friend WHERE user_a = ? AND user_b = ? LIMIT 1",
    [ua, ub],
  );
  const existing = existingRows[0];
  if (existing) {
    const id = Number(existing.id);
    if (existing.status === "accepted") {
      return { ok: true, relation: { friendshipId: id, status: "accepted" } };
    }
    if (existing.requester === fromUserId) {
      return { ok: true, relation: { friendshipId: id, status: "pending_outgoing" } };
    }
    // Mutual invite: the other person already invited us, so accept immediately.
    await pool.query(
      "UPDATE cw_friend SET status = 'accepted', updated_at = CURRENT_TIMESTAMP(3) WHERE id = ?",
      [id],
    );
    return { ok: true, relation: { friendshipId: id, status: "accepted" } };
  }

  try {
    const [res] = await pool.query<ResultSetHeader>(
      "INSERT INTO cw_friend (user_a, user_b, requester, status) VALUES (?, ?, ?, 'pending')",
      [ua, ub, fromUserId],
    );
    return { ok: true, relation: { friendshipId: Number(res.insertId), status: "pending_outgoing" } };
  } catch {
    // Handle concurrent insert race gracefully
    const [retry] = await pool.query<RowDataPacket[]>(
      "SELECT id, requester, status FROM cw_friend WHERE user_a = ? AND user_b = ? LIMIT 1",
      [ua, ub],
    );
    const r = retry[0];
    if (!r) return { ok: false, error: "Nie udało się wysłać zaproszenia." };
    const status: RelationStatus =
      r.status === "accepted" ? "accepted" : r.requester === fromUserId ? "pending_outgoing" : "pending_incoming";
    return { ok: true, relation: { friendshipId: Number(r.id), status } };
  }
}

/** Accepts or declines an incoming pending invitation belonging to userId. */
export async function respondToInvite(
  userId: string,
  friendshipId: number,
  action: "accept" | "decline",
): Promise<boolean> {
  if (!Number.isInteger(friendshipId) || friendshipId <= 0) return false;
  const pool = getPool();
  if (action === "accept") {
    const [res] = await pool.query<ResultSetHeader>(
      `UPDATE cw_friend
       SET status = 'accepted', updated_at = CURRENT_TIMESTAMP(3)
       WHERE id = ? AND status = 'pending' AND requester <> ? AND (user_a = ? OR user_b = ?)`,
      [friendshipId, userId, userId, userId],
    );
    return res.affectedRows > 0;
  }
  const [res] = await pool.query<ResultSetHeader>(
    `DELETE FROM cw_friend
     WHERE id = ? AND status = 'pending' AND requester <> ? AND (user_a = ? OR user_b = ?)`,
    [friendshipId, userId, userId, userId],
  );
  return res.affectedRows > 0;
}

/** Removes an accepted friendship or cancels an outgoing pending invitation. */
export async function removeFriendship(userId: string, friendshipId: number): Promise<boolean> {
  if (!Number.isInteger(friendshipId) || friendshipId <= 0) return false;
  const [res] = await getPool().query<ResultSetHeader>(
    "DELETE FROM cw_friend WHERE id = ? AND (user_a = ? OR user_b = ?)",
    [friendshipId, userId, userId],
  );
  return res.affectedRows > 0;
}

export async function getPendingInviteCount(userId: string): Promise<number> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    `SELECT COUNT(*) AS n FROM cw_friend
     WHERE status = 'pending' AND requester <> ? AND (user_a = ? OR user_b = ?)`,
    [userId, userId, userId],
  );
  return Number(rows[0]?.n ?? 0);
}

/** Returns accepted friends (with today's water, today's prompts, best day & total water) plus pending invites. */
export async function getFriendsOverview(userId: string, tzOffsetMin?: number | null): Promise<FriendsOverview> {
  const tz = clampTzOffset(tzOffsetMin);
  const pool = getPool();

  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT f.id, f.requester, f.status, f.created_at,
            u.id AS peer_id, u.name AS peer_name, u.email AS peer_email
     FROM cw_friend f
     JOIN cw_user u ON u.id = IF(f.user_a = ?, f.user_b, f.user_a)
     WHERE f.user_a = ? OR f.user_b = ?
     ORDER BY f.created_at DESC`,
    [userId, userId, userId],
  );

  const incoming: PendingInvite[] = [];
  const outgoing: PendingInvite[] = [];
  const acceptedPeers: { friendshipId: number; userId: string; name: string }[] = [];

  for (const r of rows) {
    const id = Number(r.id);
    const peerId = String(r.peer_id);
    const peerEmail = String(r.peer_email);
    const peerName = displayName(r.peer_name, peerEmail);

    if (r.status === "accepted") {
      acceptedPeers.push({ friendshipId: id, userId: peerId, name: peerName });
    } else if (r.requester === userId) {
      outgoing.push({
        id,
        userId: peerId,
        name: peerName,
        email: peerEmail,
        createdAt: new Date(r.created_at).toISOString(),
      });
    } else {
      incoming.push({
        id,
        userId: peerId,
        name: peerName,
        email: peerEmail,
        createdAt: new Date(r.created_at).toISOString(),
      });
    }
  }

  if (!acceptedPeers.length) {
    return { friends: [], incoming, outgoing };
  }

  const peerIds = acceptedPeers.map(p => p.userId);
  const todayKey = localTodayKey(tz);
  const statsMap = new Map<string, UsageStats>();
  const [dailyRows, agentUsage] = await Promise.all([
    fetchDailyUsage(peerIds, tz),
    fetchAgentUsage(peerIds, tz),
  ]);
  for (const r of dailyRows) {
    let st = statsMap.get(r.userId);
    if (!st) {
      st = emptyStats();
      statsMap.set(r.userId, st);
    }
    addDay(st, r, todayKey);
  }

  const friends: FriendSummary[] = acceptedPeers
    .map(p => {
      const st = statsMap.get(p.userId);
      const agentBreakdown = buildAgentBreakdown(agentUsage.overallByUser.get(p.userId)) as AgentCount[];
      const todayAgentBreakdown = buildAgentBreakdown(agentUsage.todayByUser.get(p.userId)) as AgentCount[];
      return {
        friendshipId: p.friendshipId,
        userId: p.userId,
        name: p.name,
        todayLitres: st?.todayLitres ?? 0,
        todayPrompts: st?.todayPrompts ?? 0,
        bestDayLitres: st?.bestDayLitres ?? 0,
        totalLitres: st?.totalLitres ?? 0,
        totalPrompts: st?.totalPrompts ?? 0,
        topAgent: agentBreakdown[0] ?? null,
        todayTopAgent: todayAgentBreakdown[0] ?? null,
        agentBreakdown,
        todayAgentBreakdown,
      };
    })
    .sort((a, b) => b.todayLitres - a.todayLitres || b.totalLitres - a.totalLitres || a.name.localeCompare(b.name));

  return { friends, incoming, outgoing };
}
