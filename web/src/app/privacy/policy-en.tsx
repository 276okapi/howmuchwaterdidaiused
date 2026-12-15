// English privacy policy. Mirrors policy-pl.tsx; keep the two in step.
import Link from "next/link";
import { Fill } from "./fill";

const SECTIONS = [
  ["admin", "Who is responsible for your data"],
  ["dane", "What data we collect"],
  ["cele", "Why, and on what legal basis"],
  ["agent", "The webhook on your computer"],
  ["inni", "What other users see"],
  ["cookies", "Cookies and browser storage"],
  ["odbiorcy", "Who we share data with"],
  ["czas", "How long we keep data"],
  ["prawa", "Your rights"],
  ["bezpieczenstwo", "Security"],
  ["zmiany", "Changes to this policy"],
];

export default function PolicyEn() {
  return (
    <article className="policy">
      <h1>Privacy policy</h1>
      <p className="updated">Last updated: 15 December 2026</p>
      <p className="lead">
        howmuchwaterdidaiused shows how much you work with AI assistants, what it costs and how much water the servers
        use for it. We collect only what that takes. Your prompt text and project names reach us only if you allow it.
      </p>

      <nav className="policy-toc" aria-label="Contents">
        <ol>{SECTIONS.map(([id, t]) => <li key={id}><a href={`#${id}`}>{t}</a></li>)}</ol>
      </nav>

      <h2 id="admin">1. Who is responsible for your data</h2>
      <p>
        Your personal data is controlled jointly by the creators of the site, Jakub Sikora and Piotr Sokolski (joint
        controllers, Art. 26 GDPR). We are responsible together for all the processing described below, and you can
        turn to either of us. For anything about your data, write to{" "}
        <a href="mailto:info@howmuchwaterdidaiused.com">info@howmuchwaterdidaiused.com</a>.
      </p>

      <h2 id="dane">2. What data we collect</h2>
      <p><b>Account.</b></p>
      <ul>
        <li>your e-mail address and display name,</li>
        <li>your password, stored only as a cryptographic hash (we never know your password).</li>
      </ul>
      <p><b>A little about you.</b> After the first sign-in we ask for your gender and age range
        (both with “Prefer not to say”), what you do, and whether to show water in litres or gallons. You can change it any time on the Account page.</p>
      <p><b>Sessions and security.</b></p>
      <ul>
        <li>session ID, IP address, browser information (user agent) and session expiry time,</li>
        <li>a count of sign-in attempts linked to an IP address, used to block abuse,</li>
        <li>
          the webhook key: a cryptographic hash and an encrypted copy, so the installer and the webhook code come with the
          key already filled in.
        </li>
      </ul>
      <p><b>Stats sent by the webhook</b>, for each prompt:</p>
      <ul>
        <li>the tool the prompt came from (Claude Code, OpenAI Codex CLI, Cursor or Antigravity),</li>
        <li>when the prompt was sent and last answered, AI assistant working time, the assistant's session ID,</li>
        <li>the model used, token counts, number of tools used, estimated cost and estimated water use,</li>
        <li>the prompt's character and word count, and whether it had a question, pasted text or an image,</li>
        <li>whether the prompt was interrupted, ended in an error or was corrected in the next prompt,</li>
        <li>the name of the project (folder) you work in, or a stand-in such as “project 1”, “project 2”…,</li>
        <li><b>only if you switch it on:</b> the prompt text (first 200 characters) and real project names.</li>
      </ul>
      <p><b>We do not collect</b> the assistant's answers, the contents of your files, your code or folder paths.</p>
      <p><b>Friends, groups and the ranking</b> (only if you use them):</p>
      <ul>
        <li>friend and group invitations: who invited whom and when, and whether the invitation was accepted,</li>
        <li>
          the groups you belong to (name, description, your role, whether you hide your stats there) and each group's
          event log: who joined, left, was removed or changed settings,
        </li>
        <li>whether you take part in the ranking, and the nickname you chose for it.</li>
      </ul>
      <p>
        <b>Server technical data.</b> The server running the site keeps standard access logs: IP address, time and
        address of the request, browser information and the page the request came from. The hosting company keeps them
        (section 7) in monthly archives.
      </p>

      <h2 id="cele">3. Why, and on what legal basis</h2>
      <ul>
        <li><b>Running your account and showing your report</b>: the service you use (Art. 6(1)(b) GDPR).</li>
        <li>
          <b>Prompt text and real project names</b>: your consent (Art. 6(1)(a) GDPR), which you give by switching
          these options on in the installer or the webhook settings. You can withdraw it at any time (section 4).
        </li>
        <li>
          <b>Gender, age and occupation</b>: your consent (Art. 6(1)(a) GDPR), for aggregate stats and comparisons with
          people in similar work. We don't show them to other users. You don't have to give your gender or age.
        </li>
        <li>
          <b>Friends and groups</b>: part of the service you use once you send or accept an invitation
          (Art. 6(1)(b) GDPR).
        </li>
        <li>
          <b>The ranking under a nickname</b>: your consent (Art. 6(1)(a) GDPR), which you give by joining the ranking.
          You can leave it at any time.
        </li>
        <li>
          <b>Fair comparisons</b>: days with results impossible in real work are marked automatically by the server and
          left out of the ranking, group goals and community totals. Your own report does not change. This is our
          legitimate interest in reliable comparisons (Art. 6(1)(f) GDPR).
        </li>
        <li>
          <b>Security</b>, such as sign-in limits and server logs: our legitimate interest in protecting the site and
          accounts (Art. 6(1)(f) GDPR).
        </li>
      </ul>
      <p>We do not sell data, show ads or profile you for marketing.</p>

      <h2 id="agent">4. The webhook on your computer</h2>
      <p>
        The webhook reads the local logs of your conversations with an AI assistant (Claude Code, OpenAI Codex CLI, Cursor or
        Antigravity: the ones you choose when installing it), counts stats
        from them and sends them to your account. Anonymising happens on your computer before anything is sent: with
        prompt text switched off, it never leaves your computer, and project names are replaced with numbers.
      </p>
      <p>
        When you switch off sharing prompt text or project names, the webhook sends your history again at the next sync
        without that data and replaces the entries stored earlier. You can uninstall the webhook at any time; data sent
        before stays in your account until it is deleted.
      </p>

      <h2 id="inni">5. What other users see</h2>
      <ul>
        <li>
          <b>finding friends</b>: someone who types your exact e-mail address sees your name and can send you an invitation;
          addresses cannot be searched by a part of them,
        </li>
        <li>
          <b>friends</b> (once you accept): your name and totals: water and prompts today, on your best day and overall,
          and the AI tool you use most. They do not see prompt text or project names,
        </li>
        <li>
          <b>members of your groups</b>: your name and e-mail address and your stats in the group, unless you hide them in
          that group,
        </li>
        <li>
          <b>the ranking</b>: only your nickname, water used and number of prompts, and only if you join it; it is visible
          to signed-in users only. Your name and e-mail address are never shown there,
        </li>
        <li>
          <b>everyone signed in</b>: site-wide totals (such as total water and number of users), where your numbers are
          only part of the sum.
        </li>
      </ul>

      <h2 id="cookies">6. Cookies and browser storage</h2>
      <ul>
        <li>we use one essential session cookie to keep you signed in, and one that remembers your language,</li>
        <li>
          your browser's storage keeps your theme (light, dark, system), your language and which containers on the Bucket
          page you have already seen (to mark new ones),
        </li>
        <li>we use no advertising cookies and no third-party analytics.</li>
      </ul>

      <h2 id="odbiorcy">7. Who we share data with</h2>
      <ul>
        <li>
          the hosting company VH.PL Prociv Sp. z o.o., ul. Czerniawska 2A/27, 50-576 Wrocław, Poland, whose servers in
          Poland run the site and its database. The same company runs the mailbox we send address-confirmation codes and
          password-reset links from (your e-mail address and the message).
        </li>
      </ul>
      <p>Your data does not leave the European Economic Area.</p>
      <p>Otherwise we share your data with no one, unless the law requires it.</p>

      <h2 id="czas">8. How long we keep data</h2>
      <ul>
        <li>
          account data and stats: until your account is deleted. Deleting the account also deletes your friendships,
          group memberships, and deletes or anonymises your entries in group event logs. Groups you own pass to the longest-standing member,
          and their name and description stay,
        </li>
        <li>sessions: until they expire or you sign out,</li>
        <li>server logs: <Fill>[period, to confirm with VH.PL]</Fill>.</li>
      </ul>

      <h2 id="prawa">9. Your rights</h2>
      <p>
        You have the right to access, correct and delete your data, to restrict its processing, to data portability and
        to object to processing based on legitimate interest. You can withdraw consent at any time; this does not affect
        processing done before. You can delete your account with all its data yourself on the Account page (“Delete account”).
        To use any other right, write to <a href="mailto:info@howmuchwaterdidaiused.com">info@howmuchwaterdidaiused.com</a>.
      </p>
      <p>
        You can also complain to a data protection authority, in Poland the President of the Personal Data Protection
        Office (UODO), ul. Stawki 2, 00-193 Warsaw.
      </p>

      <h2 id="bezpieczenstwo">10. Security</h2>
      <ul>
        <li>connections to the site and data sent by the webhook are encrypted (HTTPS),</li>
        <li>passwords and API keys are stored as cryptographic hashes, and the copy of the webhook key is encrypted,</li>
        <li>if your webhook key may have leaked, generate a new one on the Account page; the old one stops working at once.</li>
      </ul>

      <h2 id="zmiany">11. Changes to this policy</h2>
      <p>
        If we change how we process data, we will update this page and the date at the top. We will tell signed-in users
        about significant changes.
      </p>

      <p style={{ marginTop: 32 }}>
        <Link href="/about">What you get after signing in</Link>
      </p>
    </article>
  );
}
