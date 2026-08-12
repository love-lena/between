"use client";

import { useCallback, useEffect, useState } from "react";
import {
  accessProof,
  decodeProfiles,
  encryptProfile,
  randomToken,
  type EncryptedProfile,
  type GroupProfile,
  type RoomReference,
} from "./group-profile-codec";
import { GroupRadar } from "./GroupRadar";
import { ProfileBird, profileColor } from "./ProfileBird";

export type { RoomReference } from "./group-profile-codec";

class GroupRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

type StoredCredential = {
  profileId: string;
  secret: string;
  ownerSecret?: string;
};

type GroupComparisonProps = {
  labels: string[];
  axes: { left: string; right: string }[];
  values: number[];
  initialRoom: RoomReference | null;
  baseUrl: string;
  onShareLink: (link: string) => void;
  onInspectProfile: (profile: GroupProfile | null) => void;
};

async function groupHeaders(reference: RoomReference, extra?: HeadersInit) {
  const headers = new Headers(extra);
  headers.set("X-Group-Access", await accessProof(reference));
  return headers;
}

async function responseMessage(response: Response, fallback: string) {
  const body = await response.json().catch(() => null) as { error?: { message?: string } } | null;
  return body?.error?.message ?? fallback;
}

async function requestProfiles(reference: RoomReference) {
  const response = await fetch(`/api/groups/${reference.roomId}`, {
    headers: await groupHeaders(reference),
  });
  if (!response.ok) throw new GroupRequestError(await responseMessage(response, "Could not load this group."), response.status);
  const body = await response.json() as { profiles: EncryptedProfile[] };
  return decodeProfiles(reference, body.profiles);
}

function credentialKey(roomId: string) {
  return `between-group-v2-${roomId}`;
}

function storedCredential(roomId: string) {
  const stored = localStorage.getItem(credentialKey(roomId));
  if (!stored) return null;
  try {
    const parsed = JSON.parse(stored) as StoredCredential;
    return typeof parsed.profileId === "string" && typeof parsed.secret === "string" ? parsed : null;
  } catch {
    return null;
  }
}

export async function rememberedProfile(reference: RoomReference) {
  const credential = storedCredential(reference.roomId);
  if (!credential) return null;
  const { profiles } = await requestProfiles(reference);
  return profiles.find((profile) => profile.profileId === credential.profileId) ?? null;
}

export function GroupComparison({ labels, axes, values, initialRoom, baseUrl, onShareLink, onInspectProfile }: GroupComparisonProps) {
  const [room, setRoom] = useState(initialRoom);
  const [profiles, setProfiles] = useState<GroupProfile[]>([]);
  const [invalidProfileIds, setInvalidProfileIds] = useState<string[]>([]);
  const [credential, setCredential] = useState<StoredCredential | null>(() => (
    typeof window !== "undefined" && initialRoom ? storedCredential(initialRoom.roomId) : null
  ));
  const [loadingProfiles, setLoadingProfiles] = useState(Boolean(initialRoom && credential));
  const [nickname, setNickname] = useState("");
  const [hidden, setHidden] = useState<Set<string>>(() => new Set());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [roomUnavailable, setRoomUnavailable] = useState(false);

  const applyProfiles = useCallback((next: Awaited<ReturnType<typeof requestProfiles>>) => {
    setProfiles(next.profiles);
    setInvalidProfileIds(next.invalidProfileIds);
  }, []);

  useEffect(() => {
    if (!room) return;
    onShareLink(`${baseUrl}#group=${room.roomId}.${room.key}`);
  }, [baseUrl, onShareLink, room]);

  useEffect(() => {
    if (!room || !credential) return;
    let active = true;
    const refresh = async () => {
      try {
        const next = await requestProfiles(room);
        if (active) {
          applyProfiles(next);
          setError("");
          setRoomUnavailable(false);
          setLoadingProfiles(false);
        }
      } catch (caught) {
        if (active) {
          const unavailable = caught instanceof GroupRequestError && caught.status === 404;
          setError(caught instanceof Error ? caught.message : "This group is unavailable.");
          if (unavailable) {
            setRoomUnavailable(true);
            setProfiles([]);
            setInvalidProfileIds([]);
            onShareLink("");
          }
          setLoadingProfiles(false);
        }
      }
    };
    void refresh();
    const timer = window.setInterval(refresh, 15000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [applyProfiles, credential, onShareLink, room]);

  const localProfile = credential ? profiles.find((profile) => profile.profileId === credential.profileId) : null;
  const canViewGroup = Boolean(localProfile);

  const saveProfile = async () => {
    if (roomUnavailable) return;
    const name = nickname.trim() || localProfile?.nickname || "";
    if (!name) {
      setError("Add a nickname first.");
      return;
    }
    setBusy(true);
    setError("");

    try {
      const reference = room ?? { roomId: randomToken(12), key: randomToken(32) };
      const profileCredential = credential ?? { profileId: randomToken(10), secret: randomToken(18) };
      const savedCredential = room
        ? profileCredential
        : { ...profileCredential, ownerSecret: randomToken(32) };

      if (!room) {
        const response = await fetch("/api/groups", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            roomId: reference.roomId,
            accessProof: await accessProof(reference),
            ownerSecret: savedCredential.ownerSecret,
          }),
        });
        if (!response.ok) throw new Error(await responseMessage(response, "Could not start this group."));
        localStorage.setItem(credentialKey(reference.roomId), JSON.stringify(savedCredential));
        history.replaceState(null, "", `#group=${reference.roomId}.${reference.key}`);
        window.dispatchEvent(new HashChangeEvent("hashchange"));
        setRoom(reference);
        setCredential(savedCredential);
      }

      const encrypted = await encryptProfile(reference, savedCredential.profileId, name.slice(0, 24), values);
      const headers = await groupHeaders(reference, {
        "content-type": "application/json",
        "X-Profile-Secret": savedCredential.secret,
      });
      const response = await fetch(`/api/groups/${reference.roomId}`, {
        method: localProfile ? "PUT" : "POST",
        headers,
        body: JSON.stringify({ profileId: savedCredential.profileId, ...encrypted }),
      });

      if (!response.ok) throw new Error(await responseMessage(response, "Could not save this profile."));
      localStorage.setItem(credentialKey(reference.roomId), JSON.stringify(savedCredential));
      setCredential(savedCredential);
      applyProfiles(await requestProfiles(reference));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not reach the group. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const deleteProfile = async (profileId: string, owner = false) => {
    if (!room || !credential) return;
    const headers = await groupHeaders(room, {
      "content-type": "application/json",
      [owner ? "X-Room-Owner" : "X-Profile-Secret"]: owner ? credential.ownerSecret ?? "" : credential.secret,
    });
    const response = await fetch(`/api/groups/${room.roomId}`, {
      method: "DELETE",
      headers,
      body: JSON.stringify({ profileId }),
    });
    if (!response.ok) throw new Error(await responseMessage(response, "Could not remove this profile."));
  };

  const removeMine = async () => {
    if (!room || !credential) return;
    setBusy(true);
    setError("");
    try {
      await deleteProfile(credential.profileId);
      const ownerSecret = credential.ownerSecret;
      if (ownerSecret) {
        const nextCredential = { profileId: randomToken(10), secret: randomToken(18), ownerSecret };
        localStorage.setItem(credentialKey(room.roomId), JSON.stringify(nextCredential));
        setCredential(nextCredential);
      } else {
        localStorage.removeItem(credentialKey(room.roomId));
        setCredential(null);
      }
      setNickname("");
      applyProfiles(await requestProfiles(room));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not remove this profile.");
    } finally {
      setBusy(false);
    }
  };

  const removeAsOwner = async (profileId: string) => {
    if (!room || !credential?.ownerSecret) return;
    setBusy(true);
    setError("");
    try {
      await deleteProfile(profileId, true);
      applyProfiles(await requestProfiles(room));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not remove this profile.");
    } finally {
      setBusy(false);
    }
  };

  const removeInvalid = async () => {
    if (!room || !credential?.ownerSecret) return;
    setBusy(true);
    setError("");
    try {
      for (const profileId of invalidProfileIds) await deleteProfile(profileId, true);
      applyProfiles(await requestProfiles(room));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not remove invalid entries.");
    } finally {
      setBusy(false);
    }
  };

  const deleteRoom = async () => {
    if (!room || !credential?.ownerSecret || !window.confirm("Delete this group for everyone?")) return;
    setBusy(true);
    setError("");
    try {
      const headers = await groupHeaders(room, {
        "content-type": "application/json",
        "X-Room-Owner": credential.ownerSecret,
      });
      const response = await fetch(`/api/groups/${room.roomId}`, {
        method: "DELETE",
        headers,
        body: JSON.stringify({ deleteRoom: true }),
      });
      if (!response.ok) throw new Error(await responseMessage(response, "Could not delete this group."));
      localStorage.removeItem(credentialKey(room.roomId));
      history.replaceState(null, "", `${location.pathname}${location.search}`);
      window.dispatchEvent(new HashChangeEvent("hashchange"));
      setRoom(null);
      setRoomUnavailable(false);
      setCredential(null);
      setProfiles([]);
      setInvalidProfileIds([]);
      setNickname("");
      onShareLink("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not delete this group.");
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

  const inspectProfile = (profile: GroupProfile) => {
    const nextId = selectedId === profile.profileId ? null : profile.profileId;
    setSelectedId(nextId);
    if (nextId) {
      setHidden((current) => {
        const next = new Set(current);
        next.delete(nextId);
        return next;
      });
    }
    onInspectProfile(nextId ? profile : null);
  };

  const forgetDevice = () => {
    if (!room || !credential) return;
    const ownerWarning = credential.ownerSecret ? " You will also lose group moderation controls." : "";
    if (!window.confirm(`This browser will stop recognizing you. Your profile stays in the group.${ownerWarning}`)) return;
    localStorage.removeItem(credentialKey(room.roomId));
    setCredential(null);
    setNickname("");
    setProfiles([]);
    setInvalidProfileIds([]);
  };

  return (
    <section className="group-section" aria-labelledby="group-title">
      <div className="group-copy">
        <h2 id="group-title">Friend group</h2>
        <p>{roomUnavailable ? "This group has expired or was deleted." : loadingProfiles ? "Finding your profile…" : room && !canViewGroup ? "Add your name to join before seeing the flock." : room ? "Everyone with this link can add a profile bird and see the flock together." : "Start a private group link, then pass it around."}</p>

        <div className="group-form">
          <label htmlFor="group-nickname">Nickname</label>
          <div>
            <input
              id="group-nickname"
              value={nickname}
              required
              maxLength={24}
              placeholder={localProfile?.nickname ?? "Your name here"}
              onChange={(event) => setNickname(event.target.value)}
              onKeyDown={(event) => { if (event.key === "Enter") void saveProfile(); }}
            />
            <button type="button" disabled={busy || roomUnavailable || (!localProfile && !nickname.trim())} onClick={saveProfile}>
              {busy ? "Saving…" : localProfile ? "Update mine" : room ? "Add me" : "Start group"}
            </button>
          </div>
          <span className="group-error" role="status">{error}</span>
        </div>

        {room && !roomUnavailable && canViewGroup ? (
          <>
            <div className="group-members" role="group" aria-label="Group members">
              {profiles.length ? profiles.map((profile, index) => {
                const isYou = profile.profileId === credential?.profileId;
                return <span className="group-member" key={profile.profileId}>
                  <button
                    className={hidden.has(profile.profileId) ? "muted" : ""}
                    type="button"
                    onClick={() => toggleProfile(profile.profileId)}
                    aria-pressed={!hidden.has(profile.profileId)}
                    aria-label={`${profile.nickname}${isYou ? ", you" : ""}`}
                  >
                    <i style={{ background: profileColor(index) }} />
                    {profile.nickname}
                    {isYou ? <b className="group-you">You</b> : null}
                  </button>
                  {credential?.ownerSecret && profile.profileId !== credential.profileId ? (
                    <button
                      className="owner-remove"
                      type="button"
                      disabled={busy}
                      onClick={() => void removeAsOwner(profile.profileId)}
                      aria-label={`Remove ${profile.nickname} from the group`}
                    >×</button>
                  ) : null}
                </span>;
              }) : <span className="empty-group">No profiles yet.</span>}
            </div>
            {credential?.ownerSecret && invalidProfileIds.length ? (
              <p className="invalid-profiles">
                {invalidProfileIds.length} invalid {invalidProfileIds.length === 1 ? "entry" : "entries"} hidden.
                <button type="button" disabled={busy} onClick={() => void removeInvalid()}>Remove</button>
              </p>
            ) : null}
            <div className="group-meta">
              <span>Unavailable after 30 days · encrypted records removed during routine cleanup</span>
              <span className="group-controls">
                {localProfile ? <button type="button" onClick={forgetDevice}>Forget this device</button> : null}
                {localProfile ? <button type="button" disabled={busy} onClick={() => void removeMine()}>Remove mine</button> : null}
                {credential?.ownerSecret ? <button type="button" disabled={busy} onClick={() => void deleteRoom()}>Delete group</button> : null}
              </span>
            </div>
          </>
        ) : null}
      </div>

      {room && !roomUnavailable && canViewGroup && profiles.length ? (
        <div className="group-visuals">
          <div className="comparison-chart bird-chart">
            <div className="profile-birds" aria-label={`${profiles.length} seven-dimensional profile birds`} role="group">
              {profiles.map((profile, index) => (
                <ProfileBird
                  key={profile.profileId}
                  profile={profile}
                  color={profileColor(index)}
                  muted={hidden.has(profile.profileId)}
                  selected={selectedId === profile.profileId}
                  onSelect={() => inspectProfile(profile)}
                />
              ))}
            </div>
          </div>
          <div className="comparison-chart radar-chart">
            <GroupRadar labels={labels} profiles={profiles} hidden={hidden} selectedId={selectedId} />
            <div className="radar-key" aria-label="Radar chart axis meanings" role="list">
              {labels.map((label, index) => (
                <div key={label} role="listitem">
                  <b>{label}</b>
                  <span>{axes[index].left} ↔ {axes[index].right}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
