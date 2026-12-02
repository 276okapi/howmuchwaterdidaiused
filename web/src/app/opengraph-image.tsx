import { ImageResponse } from "next/og";

export const alt = "howmuchwaterdidaiused — How much water did your AI work use?";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "linear-gradient(180deg, #e9f4f9 0%, #d4ecf7 72%, #1a86c4 72%, #0b4f76 100%)",
          padding: "56px 72px",
          fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif",
          color: "#0b2c40",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          <svg width="40" height="40" viewBox="0 0 64 64">
            <path d="M32 4C32 4 12 27.5 12 41a20 20 0 0 0 40 0C52 27.5 32 4 32 4Z" fill="#1a86c4" />
            <path d="M23 36c-1.4 4.8.4 10.2 4.6 13" fill="none" stroke="#ffffff" strokeOpacity="0.6" strokeWidth="4" strokeLinecap="round" />
          </svg>
          <span style={{ fontSize: "30px", fontWeight: 700, letterSpacing: "-0.02em" }}>
            howmuchwaterdidaiused
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px", maxWidth: "900px" }}>
          <div style={{ fontSize: "62px", fontWeight: 800, lineHeight: 1.06, letterSpacing: "-0.03em" }}>
            How much water did your AI work use?
          </div>
          <div style={{ fontSize: "28px", color: "#22495f", lineHeight: 1.35 }}>
            Litres, tokens, active time, and cost of your AI sessions day by day — keeping your prompts private.
          </div>
        </div>

        <div style={{ display: "flex", gap: "16px", color: "#ffffff", fontSize: "22px", fontWeight: 600 }}>
          <div style={{ background: "rgba(255,255,255,0.16)", padding: "10px 20px", borderRadius: "999px" }}>
            Windows · macOS · Linux
          </div>
          <div style={{ background: "rgba(255,255,255,0.16)", padding: "10px 20px", borderRadius: "999px" }}>
            Prompts stay local
          </div>
          <div style={{ background: "rgba(255,255,255,0.16)", padding: "10px 20px", borderRadius: "999px" }}>
            Reports & Friends
          </div>
        </div>
      </div>
    ),
    { ...size },
  );
}
