// Better Auth configuration shared by the Next.js app (src/lib/auth.ts) and by
// scripts/migrate.mjs. Plain JS on purpose, so the migration script can import it
// with bare Node (no TypeScript build step on the hosting).
import { apiKey } from "@better-auth/api-key";
import { anonymous, emailOTP } from "better-auth/plugins";
import { linkAnonymousAccount } from "./anonymous-link.mjs";
import { transferGroupsBeforeDelete } from "./group-ownership.mjs";
import { getPool } from "./db.mjs";
import { APP_NAME } from "./brand.mjs";
import { langOf, sendMail } from "./mail.mjs";

/** Prefix for every table of this project, so it can share an existing database. */
export const TABLE_PREFIX = "cw_";

/** OAuth providers are enabled only when their credentials are set in .env. */
function socialProviders() {
  const p = {};
  if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
    p.google = {
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    };
  }
  if (process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET) {
    p.github = {
      clientId: process.env.GITHUB_CLIENT_ID,
      clientSecret: process.env.GITHUB_CLIENT_SECRET,
    };
  }
  return p;
}

/** Sign-in providers for the login page; `enabled` = credentials are set in .env.
 *  In development all are listed (unconfigured ones greyed out), in production only working ones. */
export const SOCIAL_PROVIDERS = ["google", "github"];
export const socialProviderStatus = () => {
  const on = Object.keys(socialProviders());
  const all = SOCIAL_PROVIDERS.map(id => ({ id, enabled: on.includes(id) }));
  return process.env.NODE_ENV === "production" ? all.filter(p => p.enabled) : all;
};

/** Personal API keys for the local agent (x-api-key header -> user).
 *  Better Auth stores only a hash of the key, never the key itself. */
export function apiKeyPlugin() {
  return apiKey({
    defaultPrefix: "cw_",
    apiKeyHeaders: ["x-api-key"],
    enableMetadata: true,
    schema: { apikey: { modelName: `${TABLE_PREFIX}apikey` } },
    rateLimit: { enabled: true, timeWindow: 60 * 1000, maxRequests: 60 },
  });
}

/** E-mail confirmation with a 6-digit code typed on the site (instead of a link): sent on sign-up
 *  and from the Account page. Codes are valid for 10 minutes, 3 tries each. */
export function emailOtpPlugin() {
  return emailOTP({
    otpLength: 6,
    expiresIn: 10 * 60,
    allowedAttempts: 3,
    overrideDefaultEmailVerification: true,
    sendVerificationOTP: ({ email, otp }, ctx) =>
      sendMail("code", { to: email, code: otp, lang: langOf(ctx?.request ?? ctx) }),
  });
}

/** Everything except plugins (plugins are added where their types are needed).
 * @returns {import("better-auth").BetterAuthOptions} */
export function baseOptions() {
  return {
    appName: APP_NAME,
    baseURL: process.env.BETTER_AUTH_URL,
    secret: process.env.BETTER_AUTH_SECRET,
    database: getPool(),

    user: {
      modelName: `${TABLE_PREFIX}user`,
      // "Delete account" on the Account page: password (or a fresh sign-in for Google/GitHub accounts)
      deleteUser: {
        enabled: true,
        // sessions, sign-in accounts, prompts and the agent key go by ON DELETE CASCADE; API keys have no FK
        beforeDelete: async user => {
          // groups the user owns go to the longest-standing member instead of disappearing with the account
          await transferGroupsBeforeDelete(getPool(), user.id);
          await getPool().query(`DELETE FROM ${TABLE_PREFIX}apikey WHERE referenceId = ?`, [user.id]);
          await getPool().query(`DELETE FROM ${TABLE_PREFIX}verification WHERE identifier LIKE ?`, [`%${user.email}%`]).catch(() => {});
        },
      },
    },
    session: { modelName: `${TABLE_PREFIX}session` },
    account: {
      modelName: `${TABLE_PREFIX}account`,
      // one person = one account, whichever way they sign in (same verified e-mail)
      accountLinking: { enabled: true, trustedProviders: ["google", "github"] },
    },
    verification: { modelName: `${TABLE_PREFIX}verification` },

    emailAndPassword: {
      enabled: true,
      minPasswordLength: 10,
      // not required: an unconfirmed address can still sign in (the Account page asks to confirm it)
      requireEmailVerification: false,
      resetPasswordTokenExpiresIn: 60 * 60,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: ({ user, url }, request) => sendMail("reset", { to: user.email, url, lang: langOf(request) }),
    },
    // the code itself is sent by emailOtpPlugin(), which replaces the link
    emailVerification: { sendOnSignUp: true, autoSignInAfterVerification: true },
    socialProviders: socialProviders(),

    rateLimit: { enabled: true, storage: "database", modelName: `${TABLE_PREFIX}rate_limit` },

  };
}

/** Guest ("try without account") sessions: creates a real user row marked isAnonymous = true
 *  with a normal session cookie, so installers, pairing and reports work unchanged. When the guest
 *  signs up or signs in, onLinkAccount moves their turns and agent key onto the full account. */
export function anonymousPlugin() {
  return anonymous({
    generateName: () => "Guest",
    onLinkAccount: async ({ anonymousUser, newUser }) => {
      await linkAnonymousAccount(getPool(), anonymousUser.user.id, newUser.user.id);
    },
  });
}

/** Full options, used by scripts/migrate.mjs. Keep the plugin list in sync with src/lib/auth.ts. */
export function authOptions() {
  return { ...baseOptions(), plugins: [anonymousPlugin(), apiKeyPlugin(), emailOtpPlugin()] };
}
