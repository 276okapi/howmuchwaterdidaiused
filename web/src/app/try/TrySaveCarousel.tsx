"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { pick, type Lang, type L as LFn } from "@/lib/i18n";
import VerifyEmailCode from "@/components/VerifyEmailCode";
import { TryDeleteButton } from "./TryActions";

type Provider = { id: string; enabled: boolean };
type Slide = "promo" | "auth" | "verify";
const PROVIDER_LABEL: Record<string, string> = { google: "Google", github: "GitHub" };

export default function TrySaveCarousel({ lang, providers }: { lang: Lang; providers: Provider[] }) {
  const L = pick(lang);
  const router = useRouter();
  const [slide, setSlide] = useState<Slide>("promo");
  const [mode, setMode] = useState<"register" | "login">("register");
  const [verifyEmail, setVerifyEmail] = useState<string | null>(null);
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const register = mode === "register";
  const slideIndex = slide === "promo" ? 0 : slide === "auth" ? 1 : 2;
  const goDashboard = () => {
    router.push("/dashboard");
    router.refresh();
  };

  function openAuth(nextMode: "register" | "login") {
    setError(null);
    setMode(nextMode);
    setSlide("auth");
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email") || "").trim();
    const password = String(f.get("password") || "");
    const res = register
      ? await authClient.signUp.email({ email, password, name: String(f.get("name") || "").trim() || email.split("@")[0] })
      : await authClient.signIn.email({ email, password });
    if (res.error) {
      setBusy(false);
      setError(translate(L, res.error.code, res.error.message));
      return;
    }
    setBusy(false);
    if (register) {
      setVerifyEmail(email);
      setSlide("verify");
      return;
    }
    goDashboard();
  }

  async function social(provider: string) {
    setError(null);
    const res = await authClient.signIn.social({ provider, callbackURL: "/dashboard", errorCallbackURL: "/try" });
    if (res?.error) setError(translate(L, res.error.code, res.error.message));
  }

  return (
    <aside className="try-save">
      <div className="try-carousel-viewport">
        <div className="try-carousel-track" style={{ transform: `translateX(-${slideIndex * 100}%)` }}>
          {/* Slide 0: Benefits & call to action */}
          <section className="try-carousel-slide" inert={slide !== "promo"}>
            <div className="try-promo-body">
              <h2>{L("Odblokuj pełny raport i zachowaj dane", "Unlock the full report & keep your data")}</h2>
              <p>
                {L(
                  "Ten podgląd jest przypisany tylko do ciasteczka w tej przeglądarce. Załóż konto, aby:",
                  "This preview is tied only to a cookie in this browser. Create an account to:",
                )}
              </p>
              <ul>
                <li>{L("dostać więcej raportów z danych, w tym widok dzienny i raport z promptów", "get more reports from your data, including daily and prompt reports")}</li>
                <li>{L("wracać do danych bez ponownej instalacji", "come back without repeating setup")}</li>
                <li>{L("otwierać raport na innym urządzeniu", "open your report on another device")}</li>
                <li>{L("nie stracić historii po wyczyszczeniu ciasteczek", "keep your history if cookies are cleared")}</li>
              </ul>
              <div className="try-save-actions">
                <button type="button" className="btn btn-primary btn-block" onClick={() => openAuth("register")}>
                  {L("Załóż konto", "Create account")}
                </button>
                <button type="button" className="btn btn-ghost btn-block" onClick={() => openAuth("login")}>
                  {L("Mam już konto — zaloguj się", "I already have an account")}
                </button>
              </div>
            </div>
            <div className="try-save-foot">
              <span>
                {L(
                  "Zainstalowany webhook zostanie automatycznie przeniesiony na Twoje konto.",
                  "Your installed webhook transfers to your account automatically.",
                )}
              </span>
              <TryDeleteButton lang={lang} />
            </div>
          </section>

          {/* Slide 1: Inline Sign up / Sign in */}
          <section className="try-carousel-slide" inert={slide !== "auth"}>
            <button type="button" className="try-back" onClick={() => { setError(null); setSlide("promo"); }}>
              ← {L("Wróć", "Back")}
            </button>

            <h2>{register ? L("Załóż konto", "Create account") : L("Zaloguj się", "Sign in")}</h2>
            <p className="try-auth-lead">
              {register
                ? L("Twoje obecne dane i webhook przejdą na nowe konto.", "Your current data and webhook move to the new account.")
                : L("Połączymy obecne dane z Twoim kontem.", "We will merge your current data into your account.")}
            </p>

            {providers.length > 0 && (
              <>
                <div className="try-social">
                  {providers.map(p => (
                    <button
                      key={p.id}
                      type="button"
                      className="btn btn-ghost btn-block"
                      disabled={!p.enabled}
                      title={p.enabled ? undefined : L("Brak konfiguracji OAuth", "OAuth is not configured")}
                      onClick={() => social(p.id)}
                    >
                      {register ? L("Kontynuuj z", "Continue with") : L("Zaloguj przez", "Sign in with")} {PROVIDER_LABEL[p.id] ?? p.id}
                    </button>
                  ))}
                </div>
                <div className="divider try-divider">{L("albo e-mailem", "or with e-mail")}</div>
              </>
            )}

            <form className="stack try-form" onSubmit={onSubmit}>
              {register && (
                <label>
                  {L("Nazwa wyświetlana", "Display name")}
                  <input name="name" autoComplete="nickname" maxLength={60} placeholder={L("np. Kuba", "e.g. Alex")} />
                </label>
              )}
              <label>
                E-mail
                <input name="email" type="email" required autoComplete="email" />
              </label>
              <label>
                {L("Hasło", "Password")}
                <span className="try-pw">
                  <input
                    name="password"
                    type={showPw ? "text" : "password"}
                    required
                    minLength={register ? 10 : undefined}
                    autoComplete={register ? "new-password" : "current-password"}
                  />
                  <button type="button" onClick={() => setShowPw(s => !s)} aria-pressed={showPw}>
                    {showPw ? L("Ukryj", "Hide") : L("Pokaż", "Show")}
                  </button>
                </span>
                {register && <span className="try-hint">{L("Co najmniej 10 znaków.", "At least 10 characters.")}</span>}
                {!register && (
                  <Link className="try-forgot" href="/forgot-password">{L("Nie pamiętasz hasła?", "Forgot your password?")}</Link>
                )}
              </label>
              {error && <p className="error" role="alert">{error}</p>}
              {register && (
                <p className="try-consent">
                  {L("Zakładając konto, akceptujesz", "By creating an account, you accept the")}{" "}
                  <Link href="/privacy" target="_blank">{L("politykę prywatności", "privacy policy")}</Link>.
                </p>
              )}
              <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
                {busy ? L("Chwila…", "One moment…") : register ? L("Załóż konto i zachowaj dane", "Create account & keep data") : L("Zaloguj się i połącz dane", "Sign in & link data")}
              </button>
            </form>
          </section>

          {/* Slide 2: Email verification code after sign-up */}
          <section className="try-carousel-slide" inert={slide !== "verify"} aria-live="polite">
            <span className="try-save-tag">{L("Konto gotowe", "Account ready")}</span>
            <h2>{L("Sprawdź skrzynkę", "Check your inbox")}</h2>
            {verifyEmail && (
              <VerifyEmailCode
                email={verifyEmail}
                lang={lang}
                active={slide === "verify"}
                onDone={goDashboard}
                onLater={goDashboard}
                focusAfter={500}
              />
            )}
          </section>
        </div>
      </div>

      <div className="try-dots" aria-hidden>
        {(["promo", "auth", "verify"] as const).map(s => (
          <span key={s} className={slide === s ? "dot active" : "dot"} />
        ))}
      </div>
    </aside>
  );
}

function translate(L: LFn, code: string | undefined, fallback: string | undefined) {
  switch (code) {
    case "INVALID_EMAIL_OR_PASSWORD": return L("Nieprawidłowy e-mail lub hasło.", "Wrong e-mail or password.");
    case "USER_ALREADY_EXISTS":
    case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL": return L("Konto z tym adresem e-mail już istnieje. Zaloguj się.", "An account with this e-mail already exists. Sign in instead.");
    case "PASSWORD_TOO_SHORT": return L("Hasło musi mieć co najmniej 10 znaków.", "The password needs at least 10 characters.");
    case "PASSWORD_TOO_LONG": return L("Hasło jest za długie.", "The password is too long.");
    case "INVALID_EMAIL": return L("Nieprawidłowy adres e-mail.", "That e-mail address is not valid.");
    default: return fallback || L("Nie udało się. Spróbuj ponownie.", "That did not work. Try again.");
  }
}
