import type { Metadata } from "next";
import { Suspense } from "react";
import AuthShell from "../AuthShell";
import PasswordReset from "../PasswordReset";
import { getL } from "@/lib/lang";
import { NO_INDEX } from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { L } = await getL();
  return { title: L("Ustaw nowe hasło", "Set a new password"), robots: NO_INDEX };
}

export default async function Page() {
  const { lang } = await getL();
  return (
    <AuthShell mobileFormFirst>
      <Suspense>
        <PasswordReset mode="reset" lang={lang} />
      </Suspense>
    </AuthShell>
  );
}
