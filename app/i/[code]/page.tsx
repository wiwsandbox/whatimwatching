import type { Metadata } from "next";
import Avatar from "@/components/Avatar";
import InviteJoinButton from "@/components/InviteJoinButton";
import { getInviter, ownAvatarUrl } from "@/lib/inviteServer";
import { createClient } from "@/lib/supabase/server";

const TAGLINE = "See what your friends are watching, and share what you love.";

type Props = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params;
  const name = (await getInviter(code))?.name;
  const title = name ? `${name} invited you to wiw` : "You're invited to wiw";
  return {
    metadataBase: new URL("https://getwiwapp.com"),
    title,
    description: TAGLINE,
    openGraph: { title, description: TAGLINE, siteName: "wiw", type: "website" },
    twitter: { card: "summary_large_image", title, description: TAGLINE },
    robots: { index: false },
    referrer: "no-referrer",
  };
}

export default async function InvitePage({ params }: Props) {
  const { code } = await params;
  const supabase = await createClient();
  const [inviter, { data: { user } }] = await Promise.all([getInviter(code), supabase.auth.getUser()]);
  const name = inviter?.name ?? null;

  // Only the name and photo go to the browser. Photo URLs contain the member's
  // user id, so the photo is served through this link instead.
  const color = inviter?.avatarUrl?.match(/^color:#[0-9a-fA-F]{3,8}$/)?.[0] ?? null;
  const avatarUrl = ownAvatarUrl(inviter?.avatarUrl ?? null)
    ? `/i/${encodeURIComponent(code)}/photo`
    : color;

  return (
    <main
      className="fixed inset-0 mx-auto w-full max-w-[390px] flex flex-col px-6 text-center"
      style={{
        background: "var(--bg)",
        paddingTop: "max(48px, env(safe-area-inset-top))",
        paddingBottom: "max(32px, env(safe-area-inset-bottom))",
      }}
    >
      <span
        style={{
          fontFamily: "var(--font-playfair)",
          fontWeight: 900,
          fontSize: 40,
          lineHeight: 1,
          color: "#ff5757",
          letterSpacing: "-1px",
        }}
      >
        wiw
      </span>

      <div className="flex-1 min-h-0 flex flex-col items-center justify-center gap-6">
        {name && <Avatar avatarUrl={avatarUrl} displayName={name} size={112} />}
        <div className="space-y-3 w-full">
          <h1
            className="text-2xl font-bold leading-tight line-clamp-3 break-words"
            style={{ color: "var(--text-primary)" }}
          >
            {name ? `${name} invited you to wiw` : "You're invited to wiw"}
          </h1>
          <p className="text-base leading-relaxed" style={{ color: "var(--text-secondary)" }}>
            {TAGLINE}
          </p>
        </div>
      </div>

      <InviteJoinButton code={code} name={name} signedIn={!!user} />
    </main>
  );
}
