import { and, eq, gt, lte, sql } from "drizzle-orm";
import { getDb } from "../../../../db";
import { groupProfiles } from "../../../../db/schema";

const ROOM_PATTERN = /^[A-Za-z0-9_-]{16}$/;
const ID_PATTERN = /^[A-Za-z0-9_-]{14}$/;
const VALUE_PATTERN = /^[A-Za-z0-9_-]+$/;
const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;
const MAX_PROFILES = 24;

type Context = { params: Promise<{ roomId: string }> };

type ProfilePayload = {
  profileId?: string;
  secret?: string;
  ciphertext?: string;
  iv?: string;
};

function validPayload(payload: ProfilePayload): payload is Required<ProfilePayload> {
  return typeof payload.profileId === "string" && ID_PATTERN.test(payload.profileId) &&
    typeof payload.secret === "string" && VALUE_PATTERN.test(payload.secret) && payload.secret.length >= 20 && payload.secret.length <= 64 &&
    typeof payload.ciphertext === "string" && VALUE_PATTERN.test(payload.ciphertext) && payload.ciphertext.length <= 1024 &&
    typeof payload.iv === "string" && VALUE_PATTERN.test(payload.iv) && payload.iv.length <= 32;
}

async function secretHash(secret: string) {
  const bytes = new TextEncoder().encode(secret);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function GET(_request: Request, { params }: Context) {
  const { roomId } = await params;
  if (!ROOM_PATTERN.test(roomId)) return Response.json({ error: "Invalid group link." }, { status: 400 });

  const now = Date.now();
  const db = getDb();
  await db.delete(groupProfiles).where(and(eq(groupProfiles.roomId, roomId), lte(groupProfiles.expiresAt, now)));
  const profiles = await db
    .select({
      profileId: groupProfiles.profileId,
      ciphertext: groupProfiles.ciphertext,
      iv: groupProfiles.iv,
      expiresAt: groupProfiles.expiresAt,
    })
    .from(groupProfiles)
    .where(and(eq(groupProfiles.roomId, roomId), gt(groupProfiles.expiresAt, now)))
    .orderBy(groupProfiles.createdAt);

  return Response.json({ profiles });
}

export async function POST(request: Request, { params }: Context) {
  const { roomId } = await params;
  const payload = await request.json() as ProfilePayload;
  if (!ROOM_PATTERN.test(roomId) || !validPayload(payload)) {
    return Response.json({ error: "Invalid profile data." }, { status: 400 });
  }

  const db = getDb();
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)` })
    .from(groupProfiles)
    .where(and(eq(groupProfiles.roomId, roomId), gt(groupProfiles.expiresAt, Date.now())));
  if (count >= MAX_PROFILES) return Response.json({ error: "This group is full." }, { status: 409 });

  const now = Date.now();
  await db.insert(groupProfiles).values({
    roomId,
    profileId: payload.profileId,
    secretHash: await secretHash(payload.secret),
    ciphertext: payload.ciphertext,
    iv: payload.iv,
    createdAt: now,
    expiresAt: now + THIRTY_DAYS,
  });

  return Response.json({ ok: true }, { status: 201 });
}

export async function PUT(request: Request, { params }: Context) {
  const { roomId } = await params;
  const payload = await request.json() as ProfilePayload;
  if (!ROOM_PATTERN.test(roomId) || !validPayload(payload)) {
    return Response.json({ error: "Invalid profile data." }, { status: 400 });
  }

  const updated = await getDb()
    .update(groupProfiles)
    .set({ ciphertext: payload.ciphertext, iv: payload.iv })
    .where(and(
      eq(groupProfiles.roomId, roomId),
      eq(groupProfiles.profileId, payload.profileId),
      eq(groupProfiles.secretHash, await secretHash(payload.secret)),
      gt(groupProfiles.expiresAt, Date.now()),
    ))
    .returning({ profileId: groupProfiles.profileId });

  if (!updated.length) return Response.json({ error: "This profile cannot be edited from this device." }, { status: 403 });
  return Response.json({ ok: true });
}

export async function DELETE(request: Request, { params }: Context) {
  const { roomId } = await params;
  const payload = await request.json() as ProfilePayload;
  if (!ROOM_PATTERN.test(roomId) || !payload.profileId?.match(ID_PATTERN) || !payload.secret?.match(VALUE_PATTERN)) {
    return Response.json({ error: "Invalid profile data." }, { status: 400 });
  }

  const removed = await getDb()
    .delete(groupProfiles)
    .where(and(
      eq(groupProfiles.roomId, roomId),
      eq(groupProfiles.profileId, payload.profileId),
      eq(groupProfiles.secretHash, await secretHash(payload.secret)),
    ))
    .returning({ profileId: groupProfiles.profileId });

  if (!removed.length) return Response.json({ error: "This profile cannot be removed from this device." }, { status: 403 });
  return Response.json({ ok: true });
}
