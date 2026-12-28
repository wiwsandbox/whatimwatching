import { ImageResponse } from "next/og";

export const alt = "wiw";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Same for every invite: the inviter's name is in the link preview's title.
export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "#ff5757",
          color: "white",
        }}
      >
        <div style={{ display: "flex", fontSize: 260, fontWeight: 900, lineHeight: 1, letterSpacing: "-10px" }}>
          wiw
        </div>
        <div style={{ display: "flex", marginTop: 48, fontSize: 44 }}>
          See what your friends are watching
        </div>
      </div>
    ),
    { ...size }
  );
}
