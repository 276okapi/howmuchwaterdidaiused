// Frame for every page after sign-in: top bar with the menu button, slide-out menu, content.
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import SideMenu from "./SideMenu";
import UnitProvider from "./UnitProvider";
import { getLang } from "@/lib/lang";
import { getProfile } from "@/lib/profile";
import { getPendingInviteCount } from "@/lib/friends";
import { getPendingGroupInviteCount } from "@/lib/groups";
import "./app.css";

export default async function AppShell({
  children,
  path,
  full = false,
  wide = false,
}: {
  children: React.ReactNode;
  /** current path, used to come back here after signing in */
  path: string;
  /** content fills the whole area (the report frame) instead of a centered column */
  full?: boolean;
  /** a wider centered column (pages laid out in columns) */
  wide?: boolean;
}) {
  const session = await getSession();
  if (!session) redirect(`/login?next=${encodeURIComponent(path)}`);
  // guest sessions stay inside /try until they create a full account
  if ((session.user as { isAnonymous?: boolean | null }).isAnonymous) redirect("/try");
  // the first time: "A little about you" before anything else
  const profile = await getProfile(session.user.id);
  if (!profile) redirect(`/welcome?next=${encodeURIComponent(path)}`);
  const [pendingInvites, pendingGroupInvites] = await Promise.all([
    getPendingInviteCount(session.user.id).catch(() => 0),
    getPendingGroupInviteCount(session.user.id).catch(() => 0),
  ]);
  return (
    <div className="app">
      <SideMenu
        name={session.user.name || session.user.email}
        email={session.user.email}
        lang={await getLang()}
        pendingInvites={pendingInvites}
        pendingGroupInvites={pendingGroupInvites}
      />
      <main className={full ? "app-main full" : wide ? "app-main wide" : "app-main"}><UnitProvider unit={profile.unit}>{children}</UnitProvider></main>
    </div>
  );
}
