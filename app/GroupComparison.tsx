"use client";

import { useEffect, useRef, useState } from "react";

const CANVAS_SIZE = 620;
const CENTER = CANVAS_SIZE / 2;
const INNER_RADIUS = 42;
const OUTER_RADIUS = 205;
const COLORS = ["#ff5d73", "#5b4dff", "#d96800", "#11866f", "#9a3eaa", "#0072a8", "#a25b00", "#cf3974"];

export type RoomReference = {
  roomId: string;
  key: string;
};

type GroupProfile = {
  profileId: string;
  nickname: string;
  values: number[];
  expiresAt: number;
};

type StoredCredential = {
  profileId: string;
  secret: string;
};

type GroupComparisonProps = {
  labels: string[];
  values: number[];
  initialRoom: RoomReference | null;
  baseUrl: string;
  onShareLink: (link: string) => void;
};

function point(index: number, radius: number) {
  const angle = -Math.PI / 2 + (index * Math.PI * 2) / 7;
  return {
    x: CENTER + Math.cos(angle) * radius,
    y: CENTER + Math.sin(angle) * radius,
  };
}

function drawPolygon(context: CanvasRenderingContext2D, values: number[], color: string) {
  context.beginPath();
  values.forEach((value, index) => {
    const position = point(index, INNER_RADIUS + ((value - 1) / 6) * OUTER_RADIUS);
    if (index === 0) context.moveTo(position.x, position.y);
    else context.lineTo(position.x, position.y);
  });
  context.closePath();
  context.globalAlpha = .1;
  context.fillStyle = color;
  context.fill();
  context.globalAlpha = .9;
  context.strokeStyle = color;
  context.lineWidth = 3;
  context.stroke();
  context.globalAlpha = 1;
}

function toToken(bytes: Uint8Array) {
  let binary = "";
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function fromToken(token: string) {
  const base64 = token.replaceAll("-", "+").replaceAll("_", "/");
  const binary = atob(base64 + "=".repeat((4 - base64.length % 4) % 4));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function randomToken(length: number) {
  return toToken(crypto.getRandomValues(new Uint8Array(length)));
}

async function roomKey(reference: RoomReference, usage: KeyUsage) {
  return crypto.subtle.importKey("raw", fromToken(reference.key), "AES-GCM", false, [usage]);
}

async function encrypt(reference: RoomReference, nickname: string, values: number[]) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plaintext = new TextEncoder().encode(JSON.stringify({ nickname, values }));
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await roomKey(reference, "encrypt"), plaintext);
  return { ciphertext: toToken(new Uint8Array(ciphertext)), iv: toToken(iv) };
}

async function decrypt(reference: RoomReference, record: { profileId: string; ciphertext: string; iv: string; expiresAt: number }) {
  const plaintext = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: fromToken(record.iv) },
    await roomKey(reference, "decrypt"),
    fromToken(record.ciphertext),
  );
  const profile = JSON.parse(new TextDecoder().decode(plaintext)) as { nickname: string; values: number[] };
  return { ...record, nickname: profile.nickname, values: profile.values };
}

async function requestProfiles(reference: RoomReference) {
  const response = await fetch(`/api/groups/${reference.roomId}`);
  if (!response.ok) throw new Error("Could not load this group.");
  const body = await response.json() as { profiles: Array<{ profileId: string; ciphertext: string; iv: string; expiresAt: number }> };
  return Promise.all(body.profiles.map((profile) => decrypt(reference, profile)));
}

function credentialKey(roomId: string) {
  return `between-group-${roomId}`;
}

export function GroupComparison({ labels, values, initialRoom, baseUrl, onShareLink }: GroupComparisonProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [room, setRoom] = useState(initialRoom);
  const [profiles, setProfiles] = useState<GroupProfile[]>([]);
  const [credential, setCredential] = useState<StoredCredential | null>(null);
  const [nickname, setNickname] = useState("");
  const [hidden, setHidden] = useState<Set<string>>(() => new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!room) return;
    const stored = localStorage.getItem(credentialKey(room.roomId));
    if (stored) setCredential(JSON.parse(stored) as StoredCredential);
    onShareLink(`${baseUrl}#group=${room.roomId}.${room.key}`);
  }, [baseUrl, onShareLink, room]);

  useEffect(() => {
    if (!room) return;
    let active = true;
    const refresh = async () => {
      try {
        const nextProfiles = await requestProfiles(room);
        if (active) {
          setProfiles(nextProfiles);
          setError("");
        }
      } catch {
        if (active) setError("This group link is incomplete or unavailable.");
      }
    };
    void refresh();
    const timer = window.setInterval(refresh, 15000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [room]);

  useEffect(() => {
    if (!credential || nickname) return;
    const savedProfile = profiles.find((profile) => profile.profileId === credential.profileId);
    if (savedProfile) setNickname(savedProfile.nickname);
  }, [credential, nickname, profiles]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;

    context.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    context.lineJoin = "round";
    context.font = '700 11px "Trebuchet MS", Arial';
    context.textAlign = "center";
    context.textBaseline = "middle";

    for (let ring = 1; ring <= 4; ring += 1) {
      const radius = INNER_RADIUS + (ring / 4) * OUTER_RADIUS;
      context.beginPath();
      for (let index = 0; index < 7; index += 1) {
        const position = point(index, radius);
        if (index === 0) context.moveTo(position.x, position.y);
        else context.lineTo(position.x, position.y);
      }
      context.closePath();
      context.strokeStyle = ring === 4 ? "#665d78" : "#a899de";
      context.lineWidth = 1;
      context.stroke();
    }

    labels.forEach((label, index) => {
      const axisEnd = point(index, INNER_RADIUS + OUTER_RADIUS);
      const labelPosition = point(index, INNER_RADIUS + OUTER_RADIUS + 36);
      context.beginPath();
      context.moveTo(CENTER, CENTER);
      context.lineTo(axisEnd.x, axisEnd.y);
      context.strokeStyle = "#a899de";
      context.lineWidth = 1;
      context.stroke();
      context.fillStyle = "#28213d";
      context.textAlign = labelPosition.x > CENTER + 20 ? "right" : labelPosition.x < CENTER - 20 ? "left" : "center";
      context.fillText(label.toUpperCase(), labelPosition.x, labelPosition.y);
    });

    profiles.forEach((profile, index) => {
      if (!hidden.has(profile.profileId)) drawPolygon(context, profile.values, COLORS[index % COLORS.length]);
    });
  }, [hidden, labels, profiles]);

  const saveProfile = async () => {
    const name = nickname.trim();
    if (!name) {
      setError("Add a nickname first.");
      return;
    }
    setBusy(true);
    setError("");

    try {
      const reference = room ?? { roomId: randomToken(12), key: randomToken(32) };
      const savedCredential = credential ?? { profileId: randomToken(10), secret: randomToken(18) };
      const encrypted = await encrypt(reference, name.slice(0, 24), values);
      const response = await fetch(`/api/groups/${reference.roomId}`, {
        method: credential ? "PUT" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...savedCredential, ...encrypted }),
      });

      if (!response.ok) {
        const body = await response.json() as { error?: string };
        setError(body.error ?? "Could not save this profile.");
        return;
      }

      localStorage.setItem(credentialKey(reference.roomId), JSON.stringify(savedCredential));
      history.replaceState(null, "", `#group=${reference.roomId}.${reference.key}`);
      setRoom(reference);
      setCredential(savedCredential);
      setProfiles(await requestProfiles(reference));
    } catch {
      setError("Could not reach the group. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const removeProfile = async () => {
    if (!room || !credential) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/groups/${room.roomId}`, {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(credential),
      });
      if (!response.ok) throw new Error();
      localStorage.removeItem(credentialKey(room.roomId));
      setCredential(null);
      setNickname("");
      setProfiles(await requestProfiles(room));
    } catch {
      setError("Could not remove this profile.");
    } finally {
      setBusy(false);
    }
  };

  const toggleProfile = (profileId: string) => {
    setHidden((current) => {
      const next = new Set(current);
      if (next.has(profileId)) next.delete(profileId);
      else next.add(profileId);
      return next;
    });
  };

  const localProfile = credential ? profiles.find((profile) => profile.profileId === credential.profileId) : null;

  return (
    <section className="group-section" aria-labelledby="group-title">
      <div className="group-copy">
        <h2 id="group-title">Friend group</h2>
        <p>{room ? "Everyone with this link can add a profile and see the shapes together." : "Start a private group link, then pass it around."}</p>

        <div className="group-form">
          <label htmlFor="group-nickname">Nickname</label>
          <div>
            <input
              id="group-nickname"
              value={nickname}
              maxLength={24}
              placeholder={localProfile?.nickname ?? "Your name here"}
              onChange={(event) => setNickname(event.target.value)}
              onKeyDown={(event) => { if (event.key === "Enter") void saveProfile(); }}
            />
            <button type="button" disabled={busy} onClick={saveProfile}>
              {busy ? "Saving…" : credential ? "Update mine" : room ? "Add me" : "Start group"}
            </button>
          </div>
          <span className="group-error" role="status">{error}</span>
        </div>

        {room ? (
          <>
            <div className="group-members" aria-label="Group members">
              {profiles.length ? profiles.map((profile, index) => (
                <button
                  className={hidden.has(profile.profileId) ? "muted" : ""}
                  type="button"
                  key={profile.profileId}
                  onClick={() => toggleProfile(profile.profileId)}
                  aria-pressed={!hidden.has(profile.profileId)}
                >
                  <i style={{ background: COLORS[index % COLORS.length] }} />
                  {profile.nickname}
                </button>
              )) : <span className="empty-group">No profiles yet.</span>}
            </div>
            <div className="group-meta">
              <span>Encrypted · expires in 30 days</span>
              {credential ? <button type="button" disabled={busy} onClick={removeProfile}>Remove mine</button> : null}
            </div>
          </>
        ) : null}
      </div>

      {room && profiles.length ? (
        <div className="comparison-chart group-chart">
          <canvas
            ref={canvasRef}
            width={CANVAS_SIZE}
            height={CANVAS_SIZE}
            aria-label={`${profiles.length} overlaid seven-dimensional profiles`}
            role="img"
          />
        </div>
      ) : null}
    </section>
  );
}
