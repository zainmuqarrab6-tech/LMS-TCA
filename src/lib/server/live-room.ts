import { createHash, createHmac, createPrivateKey, createSign, type KeyObject } from "node:crypto";

/**
 * The video room inside the LMS runs on "Jitsi as a Service" (jaas.8x8.vc). Two settings turn it on:
 * LIVE_KEY_ID ("vpaas-magic-cookie-.../abc123") and LIVE_PRIVATE_KEY (the text of the downloaded key file).
 */
function settings(): { keyId: string; appId: string; key: KeyObject } | null {
  const keyId = (process.env["LIVE_KEY_ID"] || "").trim();
  const appId = keyId.split("/")[0]!;
  const raw = process.env["LIVE_PRIVATE_KEY"] || "";
  if (!keyId.includes("/") || !raw) return null;
  // Hosting panels often put the file on one line, or write the line ends as \n
  const body = raw.replace(/\\n/g, "\n").replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = Buffer.from(body, "base64");
  for (const type of ["pkcs8", "pkcs1"] as const) {
    try {
      return { keyId, appId, key: createPrivateKey({ key: der, format: "der", type }) };
    } catch {
      // try the other form
    }
  }
  console.error("LIVE_PRIVATE_KEY is not a private key: the video room stays off.");
  return null;
}

export const liveRoomReady = () => settings() !== null;

export interface LiveRoom {
  appId: string;
  room: string;
  jwt: string;
}

/** A pass for one person and one class, valid until the class is over. */
export function liveRoom(
  classId: number,
  person: { id: number; name: string; moderator: boolean },
  endsAt: Date,
): LiveRoom | null {
  const s = settings();
  if (!s) return null;
  const secret = process.env["JWT_SECRET"] || "";
  // Not guessable, and the video company learns neither our numbers nor an e-mail address
  const room = `class-${createHmac("sha256", secret).update(`live-${classId}`).digest("hex").slice(0, 24)}`;
  const id = createHash("sha256").update(`${secret}-${person.id}`).digest("hex").slice(0, 24);
  const now = Math.floor(Date.now() / 1000);
  const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const text = `${part({ alg: "RS256", kid: s.keyId, typ: "JWT" })}.${part({
    aud: "jitsi",
    iss: "chat",
    sub: s.appId,
    room,
    nbf: now - 60,
    // At least two hours: a teacher may open the room early or run late
    exp: Math.max(Math.floor(endsAt.getTime() / 1000) + 1800, now + 7200),
    context: {
      user: { id, name: person.name, moderator: person.moderator ? "true" : "false" },
      // These cost extra at the video company
      features: { livestreaming: "false", recording: "false", transcription: "false", "outbound-call": "false" },
    },
  })}`;
  const jwt = `${text}.${createSign("RSA-SHA256").update(text).sign(s.key).toString("base64url")}`;
  return { appId: s.appId, room, jwt };
}
