// Outgoing e-mail. The SMTP settings live in the cw_smtp table (one row, id = 1), set directly in
// the database for now (see db/schema.sql). Without settings the links go to the server log, so
// password reset and e-mail confirmation can still be tested locally.
import nodemailer from "nodemailer";
import { getPool } from "./db.mjs";
import { APP_NAME } from "./brand.mjs";

const CACHE_MS = 60 * 1000;
let cached = null; // { at, settings }

async function ensureTable() {
  await getPool().query(`CREATE TABLE IF NOT EXISTS cw_smtp (
    id TINYINT UNSIGNED NOT NULL DEFAULT 1, enabled TINYINT(1) NOT NULL DEFAULT 1,
    host VARCHAR(255) NOT NULL, port SMALLINT UNSIGNED NOT NULL DEFAULT 465, secure TINYINT(1) NOT NULL DEFAULT 1,
    username VARCHAR(255) NULL, password VARCHAR(255) NULL, from_address VARCHAR(255) NOT NULL, from_name VARCHAR(255) NULL,
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3), PRIMARY KEY (id)
  ) ENGINE=InnoDB`);
}

/** SMTP settings from the database, or null when none are set (or sending is off). Cached for a minute. */
export async function smtpSettings() {
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.settings;
  await ensureTable();
  const [rows] = await getPool().query("SELECT * FROM cw_smtp WHERE id = 1 AND enabled = 1");
  const settings = rows[0] || null;
  cached = { at: Date.now(), settings };
  return settings;
}

/** Language of the person who triggered the e-mail: the site's "lang" cookie, else the browser. */
export function langOf(request) {
  const h = request?.headers?.get ? request.headers : request?.get ? request : null; // a Request, or Headers
  const cookie = h?.get?.("cookie") || "";
  const m = /(?:^|;\s*)lang=(pl|en)\b/.exec(cookie);
  if (m) return m[1];
  const first = (h?.get?.("accept-language") || "").split(",")[0].trim().toLowerCase();
  return first.startsWith("pl") ? "pl" : "en";
}

const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** Simple branded message: a heading, a line of text, one button (or a code) and a note. */
function layout({ heading, text, button, url, code, note }) {
  const action = code
    ? `<div style="font:700 34px/1 Consolas,Menlo,monospace;letter-spacing:10px;color:#0f6fa6;background:#eef6fb;border-radius:10px;padding:16px 0 16px 10px;text-align:center">${esc(code)}</div>`
    : `<a href="${esc(url)}" style="display:inline-block;background:#0f6fa6;color:#fff;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:9px">${esc(button)}</a>`;
  const noteHtml = code ? esc(note) : `${esc(note)}<br><a href="${esc(url)}" style="color:#0f6fa6;word-break:break-all">${esc(url)}</a>`;
  const html = `<!doctype html><html><body style="margin:0;background:#f3f6f8;font-family:Segoe UI,Arial,sans-serif;color:#16232e">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#fff;border-radius:14px;border:1px solid #dde5eb">
<tr><td style="padding:28px 32px 8px;font-weight:700;font-size:15px;color:#0f6fa6">💧 ${esc(APP_NAME)}</td></tr>
<tr><td style="padding:4px 32px 0"><h1 style="margin:0 0 10px;font-size:22px;line-height:1.25">${esc(heading)}</h1>
<p style="margin:0 0 22px;font-size:15px;line-height:1.55;color:#3a4a57">${esc(text)}</p>
${action}
<p style="margin:22px 0 0;font-size:12.5px;line-height:1.5;color:#6b7b88">${noteHtml}</p>
</td></tr><tr><td style="padding:24px 32px 28px"></td></tr></table></td></tr></table></body></html>`;
  const plain = code ? `${heading}\n\n${text}\n\n${code}\n\n${note}` : `${heading}\n\n${text}\n\n${button}: ${url}\n\n${note}`;
  return { html, text: plain };
}

const MESSAGES = {
  reset: {
    pl: { subject: "Ustaw nowe hasło", heading: "Ustaw nowe hasło", text: "Ktoś poprosił o zmianę hasła do Twojego konta. Jeśli to Ty, kliknij przycisk. Link działa przez godzinę.", button: "Ustaw nowe hasło", note: "Jeśli to nie Ty, zignoruj tę wiadomość. Twoje hasło się nie zmieni." },
    en: { subject: "Set a new password", heading: "Set a new password", text: "Someone asked to change the password of your account. If it was you, click the button. The link works for one hour.", button: "Set a new password", note: "If it wasn't you, ignore this message. Your password stays the same." },
  },
  code: {
    pl: { subject: "Twój kod potwierdzający", heading: "Potwierdź adres e-mail", text: "Wpisz ten kod na stronie, żeby potwierdzić, że adres należy do Ciebie. Kod działa przez 10 minut.", note: "Jeśli nie zakładałeś konta, zignoruj tę wiadomość." },
    en: { subject: "Your confirmation code", heading: "Confirm your e-mail address", text: "Enter this code on the site to confirm the address is yours. The code works for 10 minutes.", note: "If you didn't create an account, ignore this message." },
  },
  verify: {
    pl: { subject: "Potwierdź adres e-mail", heading: "Potwierdź adres e-mail", text: "Kliknij przycisk, żeby potwierdzić, że ten adres należy do Ciebie. Dzięki temu odzyskasz konto, gdy zapomnisz hasła.", button: "Potwierdź adres", note: "Jeśli nie zakładałeś konta, zignoruj tę wiadomość." },
    en: { subject: "Confirm your e-mail address", heading: "Confirm your e-mail address", text: "Click the button to confirm this address is yours. This lets you recover your account if you forget your password.", button: "Confirm address", note: "If you didn't create an account, ignore this message." },
  },
};

/** Sends one of the messages above. Without SMTP settings the link is written to the server log. */
export async function sendMail(kind, { to, url, code, lang }) {
  const m = MESSAGES[kind][lang === "en" ? "en" : "pl"];
  const s = await smtpSettings().catch(err => { console.error("[mail] cannot read cw_smtp:", err.message); return null; });
  if (!s) {
    console.warn(`[mail] SMTP is not set (table cw_smtp) - not sent. ${kind} for ${to}: ${code ?? url}`);
    return;
  }
  const transport = nodemailer.createTransport({
    host: s.host, port: s.port, secure: !!s.secure,
    auth: s.username ? { user: s.username, pass: s.password || "" } : undefined,
  });
  const body = layout({ ...m, url, code });
  await transport.sendMail({
    from: s.from_name ? { name: s.from_name, address: s.from_address } : s.from_address,
    to, subject: code ? `${m.subject}: ${code} · ${APP_NAME}` : `${m.subject} · ${APP_NAME}`, html: body.html, text: body.text,
  });
}
