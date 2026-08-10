import { getD1 } from "../../../db";
import {
  cleanupExpired,
  enforceRateLimit,
  json,
  jsonError,
  PROOF_PATTERN,
  readJson,
  ROOM_PATTERN,
  THIRTY_DAYS,
  TOKEN_PATTERN,
  tokenHash,
} from "./security";

type CreateRoomPayload = {
  roomId?: string;
  accessProof?: string;
  ownerSecret?: string;
};

export async function POST(request: Request) {
  await cleanupExpired();
  const parsed = await readJson<CreateRoomPayload>(request);
  if ("response" in parsed) return parsed.response;

  const { roomId, accessProof, ownerSecret } = parsed.data;
  if (!roomId || !ROOM_PATTERN.test(roomId) || !accessProof || !PROOF_PATTERN.test(accessProof) || !ownerSecret || !TOKEN_PATTERN.test(ownerSecret)) {
    return jsonError("Invalid group data.", 400, "invalid_room");
  }

  const limited = await enforceRateLimit(request, "create-room", 5);
  if (limited) return limited;

  const now = Date.now();
  try {
    await getD1().prepare(
      `INSERT INTO rooms (room_id, access_hash, owner_hash, created_at, expires_at)
       VALUES (?1, ?2, ?3, ?4, ?5)`,
    ).bind(roomId, await tokenHash(accessProof), await tokenHash(ownerSecret), now, now + THIRTY_DAYS).run();
  } catch (caught) {
    if (caught instanceof Error && caught.message.includes("UNIQUE")) {
      return jsonError("That group already exists.", 409, "room_exists");
    }
    return jsonError("The group could not be created.", 503, "storage_unavailable");
  }

  return json({ expiresAt: now + THIRTY_DAYS }, { status: 201 });
}
