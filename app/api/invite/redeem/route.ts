import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, isInviteCode } from "@/lib/inviteServer";
import { sendPushToUser } from "@/lib/sendPush";

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const code = body?.code;
  if (!isInviteCode(code)) return NextResponse.json({ connected: false });

  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "Not configured" }, { status: 500 });

  const { data: me } = await admin
    .from("profiles")
    .select("display_name, username")
    .eq("id", user.id)
    .maybeSingle();
  // Mid-signup: the client keeps the code and tries again once there's a profile
  if (!me?.username) return NextResponse.json({ error: "Profile not ready" }, { status: 409 });

  const { data, error } = await admin.rpc("redeem_invite", { p_code: code, p_user_id: user.id });
  if (error) {
    console.error("redeem_invite failed:", error.code);
    return NextResponse.json({ error: "Could not redeem invite" }, { status: 500 });
  }

  // Unknown code or the caller's own
  const result = (data as { inviter_id: string; new_connection: boolean }[] | null)?.[0];
  if (!result) return NextResponse.json({ connected: false });

  const { inviter_id: inviterId, new_connection: newConnection } = result;
  const myName = me.display_name || me.username;

  const [{ data: inviter }] = await Promise.all([
    admin.from("profiles").select("display_name, username").eq("id", inviterId).maybeSingle(),
    admin.from("events").insert({
      user_id: user.id,
      event_type: "invite_redeemed",
      metadata: { inviter_id: inviterId, new_connection: newConnection },
    }),
    // Awaited so the serverless function isn't frozen before it goes out
    newConnection
      ? sendPushToUser(inviterId, "wiw", `${myName} joined wiw. You're now connected.`, "/", {
          senderId: user.id,
          notificationType: "invite_redeemed",
          metadata: { sender_name: myName },
        }).catch(() => {})
      : null,
  ]);

  return NextResponse.json({
    connected: true,
    inviterName: inviter?.display_name || inviter?.username || null,
    newConnection,
  });
}
