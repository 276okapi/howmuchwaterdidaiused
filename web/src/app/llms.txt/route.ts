// /llms.txt: a short Markdown guide to the site for AI assistants and LLM crawlers (llmstxt.org): what it
// is, how the water estimate works (rates read live from water-core, so it never goes stale) and where
// the public pages are, in both languages.
import { APP_NAME } from "@/lib/brand.mjs";
import { siteUrl } from "@/lib/seo";
import { WATER } from "@/lib/water";

export const dynamic = "force-dynamic";

export function GET() {
  const o = siteUrl().origin;
  const page = (path: string, title: string, desc: string) =>
    `- [${title}](${o}${path}): ${desc} Polish: ${o}${path}${path.includes("?") ? "&" : "?"}lang=pl`;
  const body = `# ${APP_NAME}

> A free, non-commercial tracker of the water footprint of AI coding assistants. It turns the token counts of Claude Code, OpenAI Codex CLI, Cursor and Antigravity into estimated litres of water, cost and assistant time, day by day. Prompt text stays on the user's computer: only numbers are sent.

Key facts:

- Who it is for: developers who work with AI coding assistants and want to see what that work costs in water, money and time.
- How it works: a small webhook (Windows installer, macOS/Linux app or one terminal command, no admin rights) reads the assistant's local logs, counts tokens per prompt and sends only the numbers to the user's account.
- Water estimate: ${WATER.out} l per million output tokens, ${WATER.in} l per million input tokens, ${WATER.cw} l per million cache-write tokens and ${WATER.cr} l per million cache-read tokens. The reference is the life-cycle assessment published by Mistral AI in 2025 (about 45 ml per 400-token answer, about 110 l per million output tokens). It is an order-of-magnitude estimate, not a measurement.
- A typical prompt with a 400 to 1,200-token answer is about 0.04 to 0.12 l of water.
- Fair comparisons: the server computes litres from token counts with one conversion for everybody; implausible days are left out of rankings.
- Features after signing in: daily report (prompts, tokens, cost, water, time), a 3D "bucket" ladder of containers from a glass to an Olympic pool, friends, groups with shared goals, and an opt-in ranking under a nickname.
- Try without an account: users can click "Try without an account" to start an anonymous cookie-backed session, install the webhook and view the overview dashboard; creating an account later transfers the data and webhook automatically and unlocks daily and prompt reports plus cross-device access.
- Privacy: no prompt text or project names unless the user opts in; no ads, no selling data; data stays in the EU (servers in Poland). Accounts can be deleted with all data at any time.
- Languages: English (default) and Polish (add ?lang=pl to any public page).
- Made by Jakub Sikora (https://sikorajakub.pl/) and Piotr Sokolski (https://asujamuto.pl/).

## Pages

${page("/start", "About the project", "what the tracker is, how it works, FAQ and who makes it.")}
${page("/methodology", "How we estimate water use", "the conversion per kind of token, its source, how uncertain it is and how the ranking stays fair.")}
${page("/about", "What is inside", "what users get after signing in: report, bucket, ranking, groups, account.")}
${page("/privacy", "Privacy policy", "what data is collected, why, who sees it and how long it is kept.")}
${page("/support", "Support us", "how the free, ad-free project is funded.")}
${page("/register", "Create an account", "free sign-up with e-mail.")}
${page("/", "Sign in", "the home page is the sign-in screen.")}

## Optional

- [Sitemap](${o}/sitemap.xml): every public page in both languages.
`;
  return new Response(body, {
    headers: { "content-type": "text/markdown; charset=utf-8", "cache-control": "public, max-age=3600" },
  });
}
