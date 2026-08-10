import { getD1 } from "../../../../db";
import {
  authorizeRoom,
  cleanupExpired,
  enforceRateLimit,
  isOwner,
  json,
  jsonError,
  MAX_PROFILES,
  PROFILE_ID_PATTERN,
  readJson,
  ROOM_PATTERN,
  TOKEN_PATTERN,
  tokenHash,
  VALUE_PATTERN,
} from "../security";

type Context = { params: Promise<{ roomId: string }> };

type ProfilePayload = {
  profileId?: string;
  ciphertext?: string;
  iv?: string;
  deleteRoom?: boolean;
};

type StoredProfile = {
  profileId: string;
  ciphertext: string;
  iv: string;
};

function validProfile(payload: ProfilePayload): payload is Required<Pick<ProfilePayload, "profileId" | "ciphertext" | "iv">> {
  return typeof payload.profileId === "string" && PROFILE_ID_PATTERN.test(payload.profileId) &&
    typeof payload.ciphertext === "string" && VALUE_PATTERN.test(payload.ciphertext) && payload.ciphertext.length <= 1024 &&
    typeof payload.iv === "string" && VALUE_PATTERN.test(payload.iv) && payload.iv.length === 16;
}

async function prepare(request: Request, roomId: string) {
  await cleanupExpired();
  if (!ROOM_PATTERN.test(roomId)) return { response: jsonError("Invalid group link.", 400, "invalid_room") } as const;
  return authorizeRoom(request, roomId);
}

export async function GET(request: Request, { params }: Context) {
  const { roomId } = await params;
  const access = await prepare(request, roomId);
  if ("response" in access) return access.response;

  const profiles = await getD1().prepare(
    `SELECT profile_id AS profileId, ciphertext, iv
     FROM group_profiles WHERE room_id = ?1 ORDER BY created_at`,
  ).bind(roomId).all<StoredProfile>();

  return json({ profiles: profiles.results, expiresAt: access.room.expiresAt });
}

export async function POST(request: Request, { params }: Context) {
  const { roomId } = await params;
  const access = await prepare(request, roomId);
  if ("response" in access) return access.response;
  const parsed = await readJson<ProfilePayload>(request);
  if ("response" in parsed) return parsed.response;

  const secret = request.headers.get("x-profile-secret") ?? "";
  if (!validProfile(parsed.data) || !TOKEN_PATTERN.test(secret)) {
    return jsonError("Invalid profile data.", 400, "invalid_profile");
  }

  const limited = await enforceRateLimit(request, "profile-mutation", 120);
  if (limited) return limited;

  const result = await getD1().prepare(
    `INSERT OR IGNORE INTO group_profiles (room_id, profile_id, secret_hash, ciphertext, iv, created_at)
     SELECT ?1, ?2, ?3, ?4, ?5, ?6
     WHERE (SELECT count(*) FROM group_profiles WHERE room_id = ?1) < ?7`,
  ).bind(roomId, parsed.data.profileId, await tokenHash(secret), parsed.data.ciphertext, parsed.data.iv, Date.now(), MAX_PROFILES).run();

  if (!result.meta.changes) {
    const existing = await getD1().prepare(
      "SELECT 1 AS found FROM group_profiles WHERE room_id = ?1 AND profile_id = ?2",
    ).bind(roomId, parsed.data.profileId).first<{ found: number }>();
    return existing
      ? jsonError("That profile already exists.", 409, "profile_exists")
      : jsonError("This group is full.", 409, "room_full");
  }

  return json({ ok: true }, { status: 201 });
}

export async function PUT(request: Request, { params }: Context) {
  const { roomId } = await params;
  const access = await prepare(request, roomId);
  if ("response" in access) return access.response;
  const parsed = await readJson<ProfilePayload>(request);
  if ("response" in parsed) return parsed.response;

  const secret = request.headers.get("x-profile-secret") ?? "";
  if (!validProfile(parsed.data) || !TOKEN_PATTERN.test(secret)) {
    return jsonError("Invalid profile data.", 400, "invalid_profile");
  }

  const limited = await enforceRateLimit(request, "profile-mutation", 120);
  if (limited) return limited;
  const result = await getD1().prepare(
    `UPDATE group_profiles SET ciphertext = ?1, iv = ?2
     WHERE room_id = ?3 AND profile_id = ?4 AND secret_hash = ?5`,
  ).bind(parsed.data.ciphertext, parsed.data.iv, roomId, parsed.data.profileId, await tokenHash(secret)).run();

  if (!result.meta.changes) return jsonError("This profile cannot be edited from this device.", 403, "profile_denied");
  return json({ ok: true });
}

export async function DELETE(request: Request, { params }: Context) {
  const { roomId } = await params;
  const access = await prepare(request, roomId);
  if ("response" in access) return access.response;
  const parsed = await readJson<ProfilePayload>(request);
  if ("response" in parsed) return parsed.response;

  const limited = await enforceRateLimit(request, "profile-mutation", 120);
  if (limited) return limited;

  if (parsed.data.deleteRoom === true) {
    if (!await isOwner(request, access.room)) return jsonError("Only the group creator can delete this group.", 403, "owner_required");
    const db = getD1();
    await db.batch([
      db.prepare("DELETE FROM group_profiles WHERE room_id = ?1").bind(roomId),
      db.prepare("DELETE FROM rooms WHERE room_id = ?1").bind(roomId),
    ]);
    return json({ ok: true });
  }

  const profileId = parsed.data.profileId;
  if (!profileId || !PROFILE_ID_PATTERN.test(profileId)) return jsonError("Invalid profile data.", 400, "invalid_profile");

  let changes: number;
  if (await isOwner(request, access.room)) {
    const result = await getD1().prepare(
      "DELETE FROM group_profiles WHERE room_id = ?1 AND profile_id = ?2",
    ).bind(roomId, profileId).run();
    changes = result.meta.changes;
  } else {
    const secret = request.headers.get("x-profile-secret") ?? "";
    if (!TOKEN_PATTERN.test(secret)) return jsonError("This profile cannot be removed from this device.", 403, "profile_denied");
    const result = await getD1().prepare(
      "DELETE FROM group_profiles WHERE room_id = ?1 AND profile_id = ?2 AND secret_hash = ?3",
    ).bind(roomId, profileId, await tokenHash(secret)).run();
    changes = result.meta.changes;
  }

  if (!changes) return jsonError("This profile cannot be removed from this device.", 403, "profile_denied");
  return json({ ok: true });
}
