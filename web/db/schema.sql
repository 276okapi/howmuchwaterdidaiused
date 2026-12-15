-- Application tables (Better Auth tables are created by `npm run migrate` from its config).
-- Every table has the cw_ prefix, so the app can live in an existing database.
-- Works on MySQL 5.7+/8.x and MariaDB 10.5+. Create the database as utf8mb4.

-- One row = one prompt ("turn") of one user: metrics only, never the prompt text.
CREATE TABLE IF NOT EXISTS cw_turn (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id     VARCHAR(36)     NOT NULL,
  source      VARCHAR(32)     NOT NULL DEFAULT 'claude-code',
  sid         VARCHAR(64)     NOT NULL,
  started_at  DATETIME(3)     NOT NULL,
  data        JSON            NOT NULL,
  -- 1 = implausible (see water-core.mjs): kept for the user's own report, left out of rankings
  flagged     TINYINT(1)      NOT NULL DEFAULT 0,
  created_at  DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at  DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_cw_turn (user_id, source, sid, started_at),
  KEY ix_cw_turn_user_time (user_id, started_at),
  KEY ix_cw_turn_user_source_time (user_id, source, started_at),
  CONSTRAINT fk_cw_turn_user FOREIGN KEY (user_id) REFERENCES cw_user (id) ON DELETE CASCADE
) ENGINE=InnoDB; -- charset/collation inherited from the database, must match cw_user for the FK

-- The agent key of each user: one API key that the site writes into the installer and the
-- one-file agent. Better Auth keeps only a hash of API keys, so the key itself is kept here
-- encrypted (AES-256-GCM, key derived from BETTER_AUTH_SECRET) to embed it on every download.
-- "Generate a new key" on the Konto page revokes all API keys of the user and makes a new one.
CREATE TABLE IF NOT EXISTS cw_agent_key (
  user_id     VARCHAR(36)   NOT NULL,
  apikey_id   VARCHAR(36)   NOT NULL,
  key_enc     TEXT          NOT NULL,
  created_at  DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (user_id),
  CONSTRAINT fk_cw_agent_key_user FOREIGN KEY (user_id) REFERENCES cw_user (id) ON DELETE CASCADE
) ENGINE=InnoDB; -- charset/collation inherited from the database, must match cw_user for the FK

-- Outgoing e-mail (password reset, e-mail confirmation). One row with id = 1, set directly in the
-- database for now, e.g.:
--   INSERT INTO cw_smtp (id, host, port, secure, username, password, from_address, from_name)
--   VALUES (1, 'mail.example.com', 465, 1, 'no-reply@example.com', 'secret', 'no-reply@example.com', 'howmuchwaterdidaiused')
--   ON DUPLICATE KEY UPDATE host = VALUES(host), port = VALUES(port), secure = VALUES(secure),
--     username = VALUES(username), password = VALUES(password), from_address = VALUES(from_address), from_name = VALUES(from_name);
-- secure = 1 for port 465 (SSL), 0 for 587 (STARTTLS). enabled = 0 turns sending off.
-- Without a row (or with enabled = 0) the site writes the links to the server log instead of sending them.
CREATE TABLE IF NOT EXISTS cw_smtp (
  id            TINYINT UNSIGNED NOT NULL DEFAULT 1,
  enabled       TINYINT(1)       NOT NULL DEFAULT 1,
  host          VARCHAR(255)     NOT NULL,
  port          SMALLINT UNSIGNED NOT NULL DEFAULT 465,
  secure        TINYINT(1)       NOT NULL DEFAULT 1,
  username      VARCHAR(255)     NULL,
  password      VARCHAR(255)     NULL,
  from_address  VARCHAR(255)     NOT NULL,
  from_name     VARCHAR(255)     NULL,
  updated_at    DATETIME(3)      NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id)
) ENGINE=InnoDB;

-- "About you", asked once after the first sign-in (/welcome) and editable on the Account page.
-- Gender and age (a range, not a date of birth) have "prefer not to say"; used only for aggregate stats.
-- age is NULL for people who answered before the question existed. water_unit: how the user sees water,
-- 'l' (litres) or 'gal' (US gallons); amounts are always stored in litres.
CREATE TABLE IF NOT EXISTS cw_profile (
  user_id           VARCHAR(36)  NOT NULL,
  gender            VARCHAR(20)  NOT NULL,
  occupation        VARCHAR(30)  NOT NULL,
  occupation_other  VARCHAR(100) NULL,
  age               VARCHAR(20)  NULL,
  water_unit        VARCHAR(3)   NOT NULL DEFAULT 'l',
  created_at        DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at        DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (user_id),
  CONSTRAINT fk_cw_profile_user FOREIGN KEY (user_id) REFERENCES cw_user (id) ON DELETE CASCADE
) ENGINE=InnoDB; -- charset/collation inherited from the database, must match cw_user for the FK

-- Pairing the desktop app with an account without copying a key: the app asks for a code
-- (POST /api/agent/pair), the user confirms it on /agent/connect while signed in, and the app
-- collects the agent key once with its secret. Rows expire after 15 minutes.
CREATE TABLE IF NOT EXISTS cw_agent_pair (
  id           VARCHAR(36)  NOT NULL,
  code         VARCHAR(9)   NOT NULL,
  secret_hash  CHAR(64)     NOT NULL,
  device       VARCHAR(100) NULL,
  user_id      VARCHAR(36)  NULL,
  created_at   DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  expires_at   DATETIME(3)  NOT NULL,
  approved_at  DATETIME(3)  NULL,
  collected_at DATETIME(3)  NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_cw_agent_pair_code (code),
  CONSTRAINT fk_cw_agent_pair_user FOREIGN KEY (user_id) REFERENCES cw_user (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Friends & invitations: one row per user pair (user_a < user_b prevents duplicate A->B / B->A rows).
-- status = 'pending' while waiting for the other user to accept; 'accepted' once accepted.
-- Declining or removing deletes the row so a new invitation can be sent later.
CREATE TABLE IF NOT EXISTS cw_friend (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_a      VARCHAR(36)     NOT NULL,
  user_b      VARCHAR(36)     NOT NULL,
  requester   VARCHAR(36)     NOT NULL,
  status      ENUM('pending', 'accepted') NOT NULL DEFAULT 'pending',
  created_at  DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at  DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_cw_friend_pair (user_a, user_b),
  KEY ix_cw_friend_a_status (user_a, status),
  KEY ix_cw_friend_b_status (user_b, status),
  CONSTRAINT fk_cw_friend_a FOREIGN KEY (user_a) REFERENCES cw_user (id) ON DELETE CASCADE,
  CONSTRAINT fk_cw_friend_b FOREIGN KEY (user_b) REFERENCES cw_user (id) ON DELETE CASCADE,
  CONSTRAINT fk_cw_friend_req FOREIGN KEY (requester) REFERENCES cw_user (id) ON DELETE CASCADE
) ENGINE=InnoDB; -- charset/collation inherited from the database, must match cw_user for the FK

-- Groups: shared indicator across multiple accounts/devices of one person or a team.
-- Soft-deleted via deleted_at / deleted_by; full trace kept in cw_group_event.
CREATE TABLE IF NOT EXISTS cw_group (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name        VARCHAR(80)     NOT NULL,
  description VARCHAR(240)    NULL,
  owner_id    VARCHAR(36)     NOT NULL,
  created_by  VARCHAR(36)     NOT NULL,
  created_at  DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at  DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  deleted_at  DATETIME(3)     NULL,
  deleted_by  VARCHAR(36)     NULL,
  -- goal: fill `goal_litres` together, counted from goal_started_at (owner sets it)
  goal_litres        DECIMAL(20, 3) NULL,
  goal_tank          VARCHAR(32)    NULL,
  goal_started_at    DATETIME(3)    NULL,
  goal_deadline      DATE           NULL,
  goal_reached_at    DATETIME(3)    NULL,
  -- owner's choice: members see each other's stats (each member can still hide their own)
  share_member_stats TINYINT(1)     NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  KEY ix_cw_group_owner (owner_id),
  KEY ix_cw_group_deleted (deleted_at),
  CONSTRAINT fk_cw_group_owner FOREIGN KEY (owner_id) REFERENCES cw_user (id) ON DELETE CASCADE,
  CONSTRAINT fk_cw_group_creator FOREIGN KEY (created_by) REFERENCES cw_user (id) ON DELETE CASCADE,
  CONSTRAINT fk_cw_group_deleter FOREIGN KEY (deleted_by) REFERENCES cw_user (id) ON DELETE SET NULL
) ENGINE=InnoDB; -- charset/collation inherited from the database, must match cw_user for the FK

-- Group memberships & invitations (independent of cw_friend, soft-deleted via status + deleted_at/deleted_by).
CREATE TABLE IF NOT EXISTS cw_group_member (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  group_id    BIGINT UNSIGNED NOT NULL,
  user_id     VARCHAR(36)     NOT NULL,
  invited_by  VARCHAR(36)     NOT NULL,
  role        ENUM('owner', 'member') NOT NULL DEFAULT 'member',
  status      ENUM('pending', 'accepted', 'declined', 'removed', 'left', 'cancelled') NOT NULL DEFAULT 'pending',
  created_at  DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at  DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  deleted_at  DATETIME(3)     NULL,
  deleted_by  VARCHAR(36)     NULL,
  -- the member's own choice: hide my stats from the other members even when sharing is on
  hide_stats  TINYINT(1)      NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uq_cw_group_member (group_id, user_id),
  KEY ix_cw_group_member_user_status (user_id, status, deleted_at),
  CONSTRAINT fk_cw_group_member_group FOREIGN KEY (group_id) REFERENCES cw_group (id) ON DELETE CASCADE,
  CONSTRAINT fk_cw_group_member_user FOREIGN KEY (user_id) REFERENCES cw_user (id) ON DELETE CASCADE,
  CONSTRAINT fk_cw_group_member_inviter FOREIGN KEY (invited_by) REFERENCES cw_user (id) ON DELETE CASCADE,
  CONSTRAINT fk_cw_group_member_deleter FOREIGN KEY (deleted_by) REFERENCES cw_user (id) ON DELETE SET NULL
) ENGINE=InnoDB; -- charset/collation inherited from the database, must match cw_user for the FK

-- Audit trail for group actions (created, invited, accepted, declined, cancelled, kicked, left, deleted).
CREATE TABLE IF NOT EXISTS cw_group_event (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  group_id       BIGINT UNSIGNED NOT NULL,
  actor_id       VARCHAR(36)     NOT NULL,
  target_user_id VARCHAR(36)     NULL,
  action         VARCHAR(32)     NOT NULL,
  meta           VARCHAR(255)    NULL,
  created_at     DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY ix_cw_group_event_group_time (group_id, created_at),
  CONSTRAINT fk_cw_group_event_group FOREIGN KEY (group_id) REFERENCES cw_group (id) ON DELETE CASCADE,
  CONSTRAINT fk_cw_group_event_actor FOREIGN KEY (actor_id) REFERENCES cw_user (id) ON DELETE CASCADE,
  CONSTRAINT fk_cw_group_event_target FOREIGN KEY (target_user_id) REFERENCES cw_user (id) ON DELETE SET NULL
) ENGINE=InnoDB; -- charset/collation inherited from the database, must match cw_user for the FK

-- Daily sums per user and UTC day, kept up to date on every /api/ingest. The ranking, group goals and
-- community totals read this instead of the JSON in cw_turn. flagged = the day is implausible.
CREATE TABLE IF NOT EXISTS cw_user_day (
  user_id        VARCHAR(36)    NOT NULL,
  day            DATE           NOT NULL,
  prompts        INT UNSIGNED   NOT NULL DEFAULT 0,
  litres         DECIMAL(20, 6) NOT NULL DEFAULT 0,
  flagged_turns  INT UNSIGNED   NOT NULL DEFAULT 0,
  flagged        TINYINT(1)     NOT NULL DEFAULT 0,
  updated_at     DATETIME(3)    NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (user_id, day),
  KEY ix_cw_user_day_day (day, flagged),
  CONSTRAINT fk_cw_user_day_user FOREIGN KEY (user_id) REFERENCES cw_user (id) ON DELETE CASCADE
) ENGINE=InnoDB; -- charset/collation inherited from the database, must match cw_user for the FK

-- Ranking ("our shared sea"): only users who opted in, shown under a nickname, never the e-mail.
CREATE TABLE IF NOT EXISTS cw_ranking (
  user_id     VARCHAR(36)  NOT NULL,
  nickname    VARCHAR(32)  NOT NULL,
  opt_in      TINYINT(1)   NOT NULL DEFAULT 0,
  created_at  DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at  DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (user_id),
  UNIQUE KEY uq_cw_ranking_nickname (nickname),
  CONSTRAINT fk_cw_ranking_user FOREIGN KEY (user_id) REFERENCES cw_user (id) ON DELETE CASCADE
) ENGINE=InnoDB; -- charset/collation inherited from the database, must match cw_user for the FK

-- Public share card ("my AI used 2 bathtubs of water this month"): exists only while the user keeps
-- sharing on. The card shows the ranking nickname (or "Someone"), never the name or e-mail.
CREATE TABLE IF NOT EXISTS cw_share (
  user_id     VARCHAR(36)  NOT NULL,
  token       CHAR(22)     NOT NULL,
  lang        CHAR(2)      NOT NULL DEFAULT 'pl',
  created_at  DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (user_id),
  UNIQUE KEY uq_cw_share_token (token),
  CONSTRAINT fk_cw_share_user FOREIGN KEY (user_id) REFERENCES cw_user (id) ON DELETE CASCADE
) ENGINE=InnoDB; -- charset/collation inherited from the database, must match cw_user for the FK
