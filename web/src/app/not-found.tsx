import Link from "next/link";
import PublicShell from "@/components/PublicShell";
import { getSession } from "@/lib/auth";
import { getL } from "@/lib/lang";

export const dynamic = "force-dynamic";

export default async function NotFound() {
  const [session, { L }] = await Promise.all([getSession().catch(() => null), getL()]);
  const href = session ? "/dashboard" : "/login";

  return (
    <PublicShell>
      <section className="not-found">
        <div className="not-found-badge" aria-hidden="true">
          <span className="not-found-drop" />
          <span>404</span>
        </div>
        <h1>{L("Nie ma takiej strony", "Page not found")}</h1>
        <p>
          {L(
            "Ten adres nie istnieje albo strona została przeniesiona.",
            "This address does not exist or the page has been moved.",
          )}
        </p>
        <div className="not-found-actions">
          <Link href={href} className="btn btn-primary">
            {session ? L("Wróć do pulpitu", "Back to dashboard") : L("Przejdź do logowania", "Go to sign in")}
          </Link>
        </div>
      </section>
    </PublicShell>
  );
}
