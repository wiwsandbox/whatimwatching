import { cache } from "react";
import { createClient } from "@supabase/supabase-js";

// Server-only helpers for invite links. Uses the service role: never import
// this from a client component.

export function createAdminClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return null;
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function isInviteCode(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{10,64}$/.test(value);
}

/** The only two things an invite page may know about the inviter. */
export const getInviter = cache(
  async (code: string): Promise<{ name: string | null; avatarUrl: string | null } | null> => {
    if (!isInviteCode(code)) return null;
    const admin = createAdminClient();
    if (!admin) return null;
    const { data } = await admin
      .from("invite_links")
      .select("owner:user_id(display_name, avatar_url)")
      .eq("code", code)
      .maybeSingle();
    const owner = (Array.isArray(data?.owner) ? data.owner[0] : data?.owner) as
      | { display_name: string | null; avatar_url: string | null }
      | null
      | undefined;
    if (!owner) return null;
    return { name: owner.display_name?.trim() || null, avatarUrl: owner.avatar_url };
  }
);

/**
 * The avatar's storage URL, or null if it isn't a photo in our own bucket.
 * avatar_url is user-editable, so the server must not fetch it unchecked, and it
 * contains the member's user id, so it must not be sent to the invite page.
 */
export function ownAvatarUrl(avatarUrl: string | null): string | null {
  if (!avatarUrl) return null;
  try {
    const url = new URL(avatarUrl);
    const base = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!);
    return url.origin === base.origin && url.pathname.startsWith("/storage/v1/object/public/avatars/")
      ? url.href
      : null;
  } catch {
    return null;
  }
}
