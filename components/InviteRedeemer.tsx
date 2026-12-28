"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/authContext";
import { useApp } from "@/lib/store";

const KEY = "wiw_invite_code";

/**
 * Connects the signed-in user with whoever's invite link they opened. Waits for
 * a finished profile, so it covers new members, returning members, and people
 * who quit halfway through signup. Re-checks on navigation because this never
 * unmounts and the code is often stored after the user has loaded.
 */
export default function InviteRedeemer() {
  const { user, profile } = useAuth();
  const { showToast, refreshFriendRequests } = useApp();
  const pathname = usePathname();
  const inFlight = useRef(false);

  const ready = !!user && profile?.id === user.id && !!profile.username;

  useEffect(() => {
    if (!ready || inFlight.current) return;
    const code = localStorage.getItem(KEY);
    if (!code) return;

    inFlight.current = true;
    (async () => {
      try {
        const res = await fetch("/api/invite/redeem", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code }),
        });
        if (!res.ok) return; // keep the code and retry later
        const json = await res.json();
        if (localStorage.getItem(KEY) === code) localStorage.removeItem(KEY);
        if (json.connected) {
          showToast(json.inviterName ? `You're connected with ${json.inviterName}` : "You're connected");
          refreshFriendRequests();
        }
      } catch {
        // Offline: keep the code and retry later
      } finally {
        inFlight.current = false;
      }
    })();
  }, [ready, pathname, showToast, refreshFriendRequests]);

  return null;
}
