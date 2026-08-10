export type RoomReference = {
  roomId: string;
  key: string;
};

export type GroupProfile = {
  profileId: string;
  nickname: string;
  values: number[];
};

export type EncryptedProfile = {
  profileId: string;
  ciphertext: string;
  iv: string;
};

export function toToken(bytes: Uint8Array) {
  let binary = "";
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function fromToken(token: string) {
  const base64 = token.replaceAll("-", "+").replaceAll("_", "/");
  const binary = atob(base64 + "=".repeat((4 - base64.length % 4) % 4));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

export function randomToken(length: number) {
  return toToken(crypto.getRandomValues(new Uint8Array(length)));
}

function joinedBytes(label: string, bytes: Uint8Array) {
  const prefix = new TextEncoder().encode(label);
  const joined = new Uint8Array(prefix.length + bytes.length);
  joined.set(prefix);
  joined.set(bytes, prefix.length);
  return joined;
}

export async function accessProof(reference: RoomReference) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    joinedBytes("between-room-access-v2:", fromToken(reference.key)),
  );
  return toToken(new Uint8Array(digest));
}

function associatedData(reference: RoomReference, profileId: string) {
  return new TextEncoder().encode(`between:v2:${reference.roomId}:${profileId}`);
}

async function roomKey(reference: RoomReference, usage: "encrypt" | "decrypt") {
  return crypto.subtle.importKey("raw", fromToken(reference.key), "AES-GCM", false, [usage]);
}

export async function encryptProfile(reference: RoomReference, profileId: string, nickname: string, values: number[]) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plaintext = new TextEncoder().encode(JSON.stringify({ nickname, values }));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: associatedData(reference, profileId) },
    await roomKey(reference, "encrypt"),
    plaintext,
  );
  return { ciphertext: toToken(new Uint8Array(ciphertext)), iv: toToken(iv) };
}

export function validPlaintext(value: unknown): value is { nickname: string; values: number[] } {
  if (!value || typeof value !== "object") return false;
  const profile = value as { nickname?: unknown; values?: unknown };
  return typeof profile.nickname === "string" &&
    profile.nickname === profile.nickname.trim() &&
    profile.nickname.length >= 1 && profile.nickname.length <= 24 &&
    Array.isArray(profile.values) && profile.values.length === 7 &&
    profile.values.every((answer) => Number.isInteger(answer) && answer >= 1 && answer <= 7);
}

async function decryptProfile(reference: RoomReference, record: EncryptedProfile) {
  const plaintext = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: fromToken(record.iv), additionalData: associatedData(reference, record.profileId) },
    await roomKey(reference, "decrypt"),
    fromToken(record.ciphertext),
  );
  const parsed: unknown = JSON.parse(new TextDecoder().decode(plaintext));
  if (!validPlaintext(parsed)) throw new Error("Invalid encrypted profile");
  return { profileId: record.profileId, nickname: parsed.nickname, values: parsed.values };
}

export async function decodeProfiles(reference: RoomReference, records: EncryptedProfile[]) {
  const decrypted = await Promise.allSettled(records.map((profile) => decryptProfile(reference, profile)));
  const profiles: GroupProfile[] = [];
  const invalidProfileIds: string[] = [];

  decrypted.forEach((result, index) => {
    if (result.status === "fulfilled") profiles.push(result.value);
    else invalidProfileIds.push(records[index].profileId);
  });

  return { profiles, invalidProfileIds };
}
