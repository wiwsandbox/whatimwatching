import { getInviter, ownAvatarUrl } from "@/lib/inviteServer";

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

// Serves the inviter's photo under the invite link. The real storage URL
// contains their user id, so it never reaches the page.
export async function GET(_request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const url = ownAvatarUrl((await getInviter(code))?.avatarUrl ?? null);
  if (!url) return new Response(null, { status: 404 });

  const res = await fetch(url, { redirect: "error", cache: "no-store" }).catch(() => null);
  const type = res?.headers.get("content-type")?.split(";")[0] ?? "";
  if (!res?.ok || !IMAGE_TYPES.includes(type)) return new Response(null, { status: 404 });

  return new Response(res.body, {
    headers: {
      "Content-Type": type,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=300",
    },
  });
}
