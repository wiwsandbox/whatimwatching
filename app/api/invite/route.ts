import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { createClient as createServerClient } from "@/lib/supabase/server";
import { sendPushToUser } from "@/lib/sendPush";

export async function POST(request: NextRequest) {
  const supabase = await createServerClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { phone } = await request.json();
  if (!phone) return NextResponse.json({ error: "Phone required" }, { status: 400 });

  // Get sender's display name
  const { data: senderProfile } = await supabase
    .from("profiles")
    .select("display_name, username")
    .eq("id", user.id)
    .single();
  const senderName = senderProfile?.display_name || senderProfile?.username || "Someone";

  // Look up recipient by phone number. Clients can't read profiles.phone, so this
  // one query uses the service role; everything else stays on the caller's session.
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceRoleKey) return NextResponse.json({ error: "Not configured" }, { status: 500 });

  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, serviceRoleKey);
  const { data: recipient, error: lookupError } = await admin
    .from("profiles")
    .select("id")
    .eq("phone", phone)
    .maybeSingle();

  // Don't fall through to an SMS invite when the lookup itself failed
  if (lookupError) {
    return NextResponse.json({ error: "Could not look up that number" }, { status: 500 });
  }

  if (recipient) {
    if (recipient.id === user.id) {
      return NextResponse.json({ error: "That's your own number" }, { status: 400 });
    }

    // Check if any friendship already exists in either direction
    const { data: existing } = await supabase
      .from("friendships")
      .select("id, status")
      .or(
        `and(user_id.eq.${user.id},friend_id.eq.${recipient.id}),` +
        `and(user_id.eq.${recipient.id},friend_id.eq.${user.id})`
      )
      .maybeSingle();

    if (existing) {
      const msg = existing.status === "accepted" ? "You're already friends" : "Request already sent";
      return NextResponse.json({ success: false, error: msg });
    }

    // Create pending friendship
    const { error: friendError } = await supabase.from("friendships").insert({
      user_id: user.id,
      friend_id: recipient.id,
      status: "pending",
    });

    if (friendError) {
      return NextResponse.json({ error: friendError.message }, { status: 500 });
    }

    // Push notification (also logs to notifications) — best-effort
    sendPushToUser(
      recipient.id,
      "wiw",
      `${senderName} wants to connect with you on wiw`,
      "/",
      { senderId: user.id, notificationType: "friend_request", metadata: { sender_name: senderName } }
    ).catch(() => {});

    return NextResponse.json({ success: true, found: true });
  }

  // Not a member. The caller texts them a personal link from their own phone.
  return NextResponse.json({ success: true, found: false });
}
