"use client";

import { useCallback, useEffect } from "react";
import { useApp } from "@/lib/store";

export type InviteSource =
  | "onboarding"
  | "onboarding_banner"
  | "inbox_friends"
  | "inbox_recommendations"
  | "profile"
  | "add_by_phone";

// Keyed by user so signing into another account never shares the previous link.
const ready = new Map<string, string>();
const loading = new Map<string, Promise<string | null>>();

function loadLink(userId: string): Promise<string | null> {
  const known = ready.get(userId);
  if (known) return Promise.resolve(known);
  const pending = loading.get(userId);
  if (pending) return pending;

  const request = fetch("/api/invite/link")
    .then((res) => (res.ok ? res.json() : null))
    .then((json) => {
      const link: string | null = json?.link ?? null;
      if (link) ready.set(userId, link);
      return link;
    })
    .catch(() => null)
    .finally(() => loading.delete(userId));
  loading.set(userId, request);
  return request;
}

const inviteText = (link: string) =>
  `I'm on wiw, where we share what we're watching. Join me: ${link}`;

/**
 * The one way to invite someone. The link loads when the screen or sheet opens
 * (`active`), because iPhones block the share menu if a tap has to wait for the
 * network. onDone runs once the share menu closes without being cancelled. That
 * doesn't mean anything was sent, so never tell the user it was.
 */
export function useInvite(source: InviteSource, { active = true, onDone }: { active?: boolean; onDone?: () => void } = {}) {
  const { userId, showToast, logEvent } = useApp();

  useEffect(() => {
    if (active && userId) loadLink(userId);
  }, [active, userId]);

  const getText = useCallback(async () => {
    const link = userId ? await loadLink(userId) : null;
    if (!link) showToast("Couldn't load your link. Try again.");
    return link ? inviteText(link) : null;
  }, [userId, showToast]);

  const invite = useCallback(async () => {
    // Read synchronously: any await before navigator.share can lose the tap
    const link = userId ? ready.get(userId) : undefined;
    const text = link ? inviteText(link) : await getText();
    if (!text) return;

    const complete = () => {
      logEvent("invite_share_completed", { source });
      localStorage.setItem("wiw_invited_friend", "true");
      onDone?.();
    };

    logEvent("invite_share_opened", { source });
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ text });
        complete();
        return;
      } catch (err) {
        const name = (err as Error)?.name;
        // Cancelled, or a share menu is already open from a double tap
        if (name === "AbortError" || name === "InvalidStateError") return;
      }
    }

    try {
      await navigator.clipboard.writeText(text);
      showToast("Invite copied. Paste it in a text.");
      complete();
    } catch {
      showToast("Couldn't open sharing. Try again.");
    }
  }, [userId, source, onDone, getText, logEvent, showToast]);

  /** Opens Messages to one number with the invite filled in. */
  const inviteBySms = useCallback(
    async (phone: string) => {
      const link = userId ? ready.get(userId) : undefined;
      const text = link ? inviteText(link) : await getText();
      if (!text) return;
      logEvent("invite_share_opened", { source });
      // Apple's Messages separates the body with "&", Android with "?"
      const isApple = /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent);
      window.location.href = `sms:${phone}${isApple ? "&" : "?"}body=${encodeURIComponent(text)}`;
    },
    [userId, source, getText, logEvent]
  );

  return { invite, inviteBySms };
}
