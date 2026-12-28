"use client";

import { useRouter } from "next/navigation";

export default function InviteJoinButton({
  code,
  name,
  signedIn,
}: {
  code: string;
  name: string | null;
  signedIn: boolean;
}) {
  const router = useRouter();

  const handleClick = () => {
    // InviteRedeemer picks the code up once there's a signed-in user with a profile
    try {
      localStorage.setItem("wiw_invite_code", code);
      localStorage.setItem("wiw_signup_source", "invite");
    } catch {
      // Storage blocked: they can still join, just not auto-connect
    }
    router.push(signedIn ? "/" : "/auth");
  };

  const label = signedIn
    ? name ? `Connect with ${name}` : "Open wiw"
    : `Join ${name ?? "wiw"}`;

  return (
    <button
      onClick={handleClick}
      className="w-full min-h-[52px] px-5 rounded-2xl font-semibold text-base transition-all active:scale-[0.98]"
      style={{ background: "#ff5757", color: "white" }}
    >
      <span className="block truncate">{label}</span>
    </button>
  );
}
