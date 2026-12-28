import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/inviteServer";

export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "Not configured" }, { status: 500 });

  const readCode = async () => {
    const { data } = await admin
      .from("invite_links")
      .select("code")
      .eq("user_id", user.id)
      .maybeSingle();
    return data?.code as string | undefined;
  };

  let code = await readCode();
  if (!code) {
    // user_id is unique, so if two calls race only one insert lands. Re-read
    // instead of trusting our own code, so both return the same link.
    await admin
      .from("invite_links")
      .upsert(
        { code: randomBytes(12).toString("base64url"), user_id: user.id },
        { onConflict: "user_id", ignoreDuplicates: true }
      );
    code = await readCode();
  }
  if (!code) return NextResponse.json({ error: "Could not create invite link" }, { status: 500 });

  return NextResponse.json(
    { link: `https://getwiwapp.com/i/${code}` },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
