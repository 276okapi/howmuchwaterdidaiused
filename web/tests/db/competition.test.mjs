// Integration tests against a real MariaDB/MySQL: anti-cheat ingest, the ranking, group goals and
// sharing, and keeping groups alive when an owner deletes the account.
//
//   TEST_DATABASE_URL=mysql://user:pass@127.0.0.1:3307/db npm run migrate   (once, with DATABASE_URL set to it)
//   TEST_DATABASE_URL=mysql://... node --import ./tests/db/ts-resolve.mjs --test tests/db/
//
// Skipped when TEST_DATABASE_URL is not set. Uses only users whose id starts with "t-".
import "./ts-resolve.mjs";
import test, { after, before } from "node:test";
import assert from "node:assert/strict";

const url = process.env.TEST_DATABASE_URL;
const skip = !url && "TEST_DATABASE_URL not set";
if (url) process.env.DATABASE_URL = url;

let db, turns, board, groups, ownership, share;
const U = { ala: "t-ala", bob: "t-bob", cat: "t-cat", eve: "t-eve" };

const iso = ms => new Date(ms).toISOString();
const NOW = Date.now();
function turn(sid, startMs, extra = {}) {
  return { src: "claude-code", sid, s: iso(startMs), e: iso(startMs + 60_000), ...extra };
}
async function day(userId) {
  const [rows] = await db.query("SELECT day, prompts, litres, flagged_turns, flagged FROM cw_user_day WHERE user_id = ? ORDER BY day", [userId]);
  return rows.map(r => ({ ...r, litres: Number(r.litres) }));
}

before(async () => {
  if (skip) return;
  ({ getPool: db } = await import("../../src/lib/db.mjs"));
  db = db();
  turns = await import("../../src/lib/turns.ts");
  board = await import("../../src/lib/leaderboard.ts");
  groups = await import("../../src/lib/groups.ts");
  ownership = await import("../../src/lib/group-ownership.mjs");
  share = await import("../../src/lib/share.ts");
  await db.query("DELETE FROM cw_group WHERE created_by LIKE 't-%' OR owner_id LIKE 't-%'");
  await db.query("DELETE FROM cw_user WHERE id LIKE 't-%'");
  for (const [name, id] of Object.entries(U)) {
    await db.query(
      "INSERT INTO cw_user (id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, ?, ?, 1, NOW(), NOW())",
      [id, name, `${name}@test.invalid`],
    );
  }
});

after(async () => {
  if (skip) return;
  await db.query("DELETE FROM cw_group WHERE created_by LIKE 't-%' OR owner_id LIKE 't-%'");
  await db.query("DELETE FROM cw_user WHERE id LIKE 't-%'");
  await db.end();
});

test("ingest: limits reject, forged h2o is ignored, big turns are flagged", { skip }, async () => {
  assert.match(turns.sanitizeTurn(turn("x", NOW, { o: 1e12 })), /pole o/);
  const day0 = Date.UTC(2026, 10, 2, 10);
  const ok = [
    turns.sanitizeTurn(turn("a1", day0, { in: 1000, o: 10_000, h2o: 999_999 })), // 1.02 L
    turns.sanitizeTurn(turn("a1", day0 + 3600_000, { o: 5_000_000 })), // 500 L -> flagged
  ];
  const res = await turns.upsertTurns(U.ala, ok);
  assert.deepEqual([res.inserted, res.flagged], [2, 1]);
  assert.deepEqual((await day(U.ala)).map(d => [d.prompts, d.litres, d.flagged_turns, d.flagged]), [[1, 1.02, 1, 0]]);

  const again = await turns.upsertTurns(U.ala, ok);
  assert.deepEqual([again.inserted, again.skipped], [0, 2]);
  // the user's own report still gets every turn, including the flagged one
  assert.equal((await turns.getTurns(U.ala)).length, 2);
});

test("ingest: a day above the daily cap is flagged as a whole", { skip }, async () => {
  const day0 = Date.UTC(2026, 10, 3, 0);
  const list = Array.from({ length: 15 }, (_, i) => turn(`c${i}`, day0 + i * 3600_000, { o: 2_400_000 })); // 15 x 240 L
  const res = await turns.upsertTurns(U.cat, list);
  assert.equal(res.flagged, 0);
  const [d] = await day(U.cat);
  assert.deepEqual([d.prompts, d.litres, d.flagged], [15, 3600, 1]);
});

test("ranking: nicknames are checked, only opted-in users are listed", { skip }, async () => {
  assert.equal(board.checkNickname("principal").ok, true);
  assert.equal(board.checkNickname("Bad Admin").ok, false);
  assert.equal(board.checkNickname("x").ok, false);
  assert.equal(board.checkNickname("<script>").ok, false);
  assert.equal((await board.saveRankingSettings(U.ala, true, "")).ok, false); // nickname needed

  await turns.upsertTurns(U.bob, [turns.sanitizeTurn(turn("b1", NOW - 3600_000, { cr: 1_000_000, o: 20_000 }))]); // 4 L
  assert.equal((await board.saveRankingSettings(U.ala, true, "Wodnik Ala")).ok, true);
  assert.equal((await board.saveRankingSettings(U.cat, true, "Kotek")).ok, true);
  const dup = await board.saveRankingSettings(U.bob, true, "wodnik ala");
  assert.equal(dup.ok, false);
  assert.match(dup.pl, /zajęty/);

  const all = await board.getLeaderboard(U.bob, "all");
  // ala: 1.02 L (flagged turn left out); cat's flagged day left out; bob did not opt in
  assert.deepEqual(all.rows.map(r => [r.nickname, r.litres]), [["Wodnik Ala", 1.02]]);
  assert.deepEqual([all.me.litres, all.me.rank, all.me.optIn], [4, null, false]);
  assert.ok(all.sea.filledLitres >= 5.02);

  assert.equal((await board.saveRankingSettings(U.bob, true, "Bob")).ok, true);
  const week = await board.getLeaderboard(U.bob, "week");
  assert.deepEqual(week.rows.map(r => [r.nickname, r.rank, r.isMe]), [["Bob", 1, true]]);
  assert.equal(week.me.rank, 1);

  // opting out keeps the nickname but hides the user
  assert.equal((await board.saveRankingSettings(U.bob, false, "")).ok, true);
  assert.deepEqual((await board.getRankingSettings(U.bob)), { optIn: false, nickname: "Bob" });
  assert.equal((await board.getLeaderboard(U.ala, "week")).rows.length, 0);
});

test("ranking: efficiency = fewest litres per prompt, at least 50 prompts", { skip }, async () => {
  const people = [
    ["t-eff-a", "Oszczedny", 60, 1_000], // 60 prompts x 0.1 L
    ["t-eff-b", "Rozrzutny", 60, 20_000], // 60 prompts x 2 L
    ["t-eff-c", "Malo", 10, 100], // too few prompts
    ["t-eff-d", "Ukryty", 60, 500], // best, but not opted in
  ];
  const base = Date.now() - 2 * 86_400_000;
  for (const [id, nick, n, o] of people) {
    await db.query(
      "INSERT INTO cw_user (id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, ?, ?, 1, NOW(), NOW())",
      [id, nick, `${id}@test.invalid`],
    );
    const list = Array.from({ length: n }, (_, i) => turns.sanitizeTurn(turn(`e${i}`, base + i * 60_000, { o })));
    await turns.upsertTurns(id, list);
    if (id !== "t-eff-d") assert.equal((await board.saveRankingSettings(id, true, nick)).ok, true);
  }
  const eff = await board.getLeaderboard("t-eff-c", "week", "efficiency");
  const names = eff.rows.map(r => r.nickname);
  assert.ok(names.indexOf("Oszczedny") < names.indexOf("Rozrzutny"));
  assert.ok(!names.includes("Malo") && !names.includes("Ukryty"));
  assert.equal(eff.rows.find(r => r.nickname === "Oszczedny").litresPerPrompt, 0.1);
  assert.deepEqual([eff.me.rank, eff.me.prompts], [null, 10]);
  // the "most water" view still lists the opted-in user with few prompts
  assert.ok((await board.getLeaderboard("t-eff-c", "week", "litres")).rows.some(r => r.nickname === "Malo"));
});

test("share card: opt-in token, nickname only, gone when switched off", { skip }, async () => {
  assert.equal(await share.getShareCard("not-a-token"), null);
  const token = await share.enableShare("t-eff-a", "pl");
  assert.match(token, /^[A-Za-z0-9_-]{22}$/);
  assert.equal(await share.enableShare("t-eff-a", "en"), token); // idempotent

  const card = await share.getShareCard(token);
  assert.deepEqual([card.nickname, card.prompts, card.lang], ["Oszczedny", 60, "pl"]);
  assert.ok(Math.abs(card.litres - 6) < 1e-9);
  assert.ok(!JSON.stringify(card).includes("@"));

  // no nickname -> no name either
  const t2 = await share.enableShare(U.eve, "en");
  assert.equal((await share.getShareCard(t2)).nickname, null);

  await share.disableShare("t-eff-a");
  assert.equal(await share.getShareCard(token), null);
  assert.equal(await share.getShareToken("t-eff-a"), null);

  const levels = [{ litry: 10, pl: "Wiadro", en: "Bucket" }, { litry: 150, pl: "Wanna", en: "Bathtub" }];
  assert.deepEqual(share.compareToTank(372, levels), { tank: { litres: 150, pl: "Wanna", en: "Bathtub", plD: undefined }, count: 2.4 });
  assert.equal(share.compareToTank(3, levels), null);
});

test("groups: e-mails for the owner only, stats shared by the owner, hidden by the member", { skip }, async () => {
  const { id } = await groups.createGroup(U.ala, "Zespół testowy", "");
  for (const who of [U.bob, U.eve]) {
    assert.equal((await groups.inviteToGroup(U.ala, id, who)).ok, true);
    const [[m]] = await db.query("SELECT id FROM cw_group_member WHERE group_id = ? AND user_id = ?", [id, who]);
    assert.equal(await groups.respondToGroupInvite(who, Number(m.id), "accept"), true);
  }

  let asBob = await groups.getGroupDetail(U.bob, id);
  const alaSeenByBob = () => asBob.members.find(m => m.userId === U.ala);
  assert.equal(alaSeenByBob().email, "");
  assert.equal(asBob.members.find(m => m.isMe).email, "bob@test.invalid");
  assert.deepEqual([alaSeenByBob().statsHidden, alaSeenByBob().totalLitres], [true, 0]);
  assert.equal(asBob.members.find(m => m.isMe).totalLitres, 4);
  assert.ok(asBob.totals.totalLitres >= 5.02); // the group total always counts everybody
  const asAla = await groups.getGroupDetail(U.ala, id);
  assert.equal(asAla.members.find(m => m.userId === U.bob).email, "bob@test.invalid");

  assert.equal((await groups.updateGroupSettings(U.bob, id, { shareMemberStats: true })).ok, false);
  assert.equal((await groups.updateGroupSettings(U.ala, id, { shareMemberStats: true })).ok, true);
  asBob = await groups.getGroupDetail(U.bob, id);
  assert.deepEqual([alaSeenByBob().statsHidden, alaSeenByBob().totalLitres], [false, 1.02]);

  assert.equal(await groups.setMyHideStats(U.ala, id, true), true);
  assert.equal(await groups.setMyHideStats(U.ala, id, true), true); // same value again is fine
  asBob = await groups.getGroupDetail(U.bob, id);
  assert.equal(alaSeenByBob().statsHidden, true);
  assert.equal(asBob.shareMemberStats, true);
  assert.equal((await groups.getGroupDetail(U.ala, id)).myHideStats, true);
});

test("groups: a goal counts litres from when it was set and is reached once", { skip }, async () => {
  const [[g]] = await db.query("SELECT id FROM cw_group WHERE owner_id = ? AND deleted_at IS NULL", [U.ala]);
  const id = Number(g.id);
  assert.equal((await groups.updateGroupSettings(U.ala, id, { goal: { litres: -1 } })).ok, false);
  assert.equal((await groups.updateGroupSettings(U.ala, id, { goal: { litres: 2, tank: "bottle", deadline: "2000-01-01" } })).ok, false);
  assert.equal((await groups.updateGroupSettings(U.ala, id, { goal: { litres: 2, tank: "bottle" } })).ok, true);

  let d = await groups.getGroupDetail(U.bob, id);
  assert.deepEqual([d.goal.litres, d.goal.tank, d.goal.progressLitres, d.goal.reachedAt], [2, "bottle", 0, null]);

  const later = Date.now() + 1000;
  await turns.upsertTurns(U.eve, [turns.sanitizeTurn(turn("e1", later, { o: 30_000 }))]); // 3 L
  d = await groups.getGroupDetail(U.bob, id);
  assert.equal(d.goal.progressLitres, 3);
  assert.ok(d.goal.reachedAt);
  await groups.getGroupDetail(U.ala, id);
  const [[ev]] = await db.query("SELECT COUNT(*) AS n FROM cw_group_event WHERE group_id = ? AND action = 'goal_reached'", [id]);
  assert.equal(Number(ev.n), 1);

  assert.equal((await groups.updateGroupSettings(U.ala, id, { goal: null })).ok, true);
  assert.equal((await groups.getGroupDetail(U.ala, id)).goal, null);
});

test("account deletion: the group goes to the longest-standing member, invites survive", { skip }, async () => {
  const [[g]] = await db.query("SELECT id FROM cw_group WHERE owner_id = ? AND deleted_at IS NULL", [U.ala]);
  const id = Number(g.id);
  const { id: lonely } = await groups.createGroup(U.ala, "Tylko ja", "");

  assert.equal(await ownership.transferGroupsBeforeDelete(db, U.ala), 1);
  await db.query("DELETE FROM cw_user WHERE id = ?", [U.ala]);

  const d = await groups.getGroupDetail(U.bob, id);
  assert.equal(d.role, "owner");
  assert.deepEqual(d.members.map(m => [m.userId, m.role]).sort(), [[U.bob, "owner"], [U.eve, "member"]]);
  assert.ok(d.events.some(e => e.action === "owner_transferred"));
  const [left] = await db.query("SELECT id FROM cw_group WHERE id = ?", [lonely]);
  assert.equal(left.length, 0); // nobody else was in it: it went with the account
});
