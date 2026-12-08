// The share card as an image (1200x630) for social media previews. 404 when sharing is off.
import { ImageResponse } from "next/og";
import { notFound } from "next/navigation";
import { compareToTank, getShareCard, SHARE_DAYS } from "@/lib/share";
import { waterLevels } from "@/lib/water";
import { fmtLitres } from "../../groups/format";

export const alt = "howmuchwaterdidaiused";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const dynamic = "force-dynamic";

export default async function ShareImage({ params }: { params: Promise<{ token: string }> }) {
  const card = await getShareCard((await params).token).catch(() => null);
  if (!card) notFound();
  const en = card.lang === "en";
  const cmp = compareToTank(card.litres, await waterLevels().catch(() => null));
  const who = card.nickname ?? (en ? "Someone" : "Ktoś");
  const lpp = card.litresPerPrompt < 1 ? `${Math.round(card.litresPerPrompt * 1000)} ml` : fmtLitres(card.litresPerPrompt, card.lang);
  const pill = { background: "rgba(255,255,255,0.16)", padding: "10px 22px", borderRadius: "999px" };

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "linear-gradient(180deg, #e9f4f9 0%, #d4ecf7 70%, #1a86c4 70%, #0b4f76 100%)",
          padding: "56px 72px",
          fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif",
          color: "#0b2c40",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "14px", fontSize: "28px", fontWeight: 700 }}>
          <svg width="36" height="36" viewBox="0 0 64 64">
            <path d="M32 4C32 4 12 27.5 12 41a20 20 0 0 0 40 0C52 27.5 32 4 32 4Z" fill="#1a86c4" />
          </svg>
          howmuchwaterdidaiused
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div style={{ fontSize: "34px", color: "#22495f" }}>
            {en ? `${who} · my AI in the last ${SHARE_DAYS} days used` : `${who} · moje AI w ostatnich ${SHARE_DAYS} dniach zużyło`}
          </div>
          <div style={{ fontSize: "96px", fontWeight: 800, letterSpacing: "-0.03em", lineHeight: 1 }}>
            {`${fmtLitres(card.litres, card.lang)} ${en ? "of water" : "wody"}`}
          </div>
          {cmp && (
            <div style={{ fontSize: "36px", color: "#22495f" }}>
              {en
                ? `≈ ${cmp.count.toLocaleString("en-US")} × ${cmp.tank.en.toLowerCase()}`
                : `≈ ${cmp.count.toLocaleString("pl-PL")} × ${cmp.tank.pl.toLowerCase()}`}
            </div>
          )}
        </div>
        <div style={{ display: "flex", gap: "16px", color: "#ffffff", fontSize: "24px", fontWeight: 600 }}>
          <div style={pill}>{`${card.prompts.toLocaleString(en ? "en-US" : "pl-PL")} ${en ? "prompts" : "promptów"}`}</div>
          <div style={pill}>{`${lpp} ${en ? "per prompt" : "na prompt"}`}</div>
          <div style={pill}>{en ? "How much is yours?" : "A ile Ty?"}</div>
        </div>
      </div>
    ),
    { ...size },
  );
}
