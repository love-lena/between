import { env } from "cloudflare:workers";
import { getD1 } from "../../../db";

export const ROOM_PATTERN = /^[A-Za-z0-9_-]{16}$/;
export const PROFILE_ID_PATTERN = /^[A-Za-z0-9_-]{14}$/;
export const TOKEN_PATTERN = /^[A-Za-z0-9_-]{24,64}$/;
export const PROOF_PATTERN = /^[A-Za-z0-9_-]{43}$/;
export const VALUE_PATTERN = /^[A-Za-z0-9_-]+$/;
export const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;
export const MAX_PROFILES = 24;

const MAX_BODY_BYTES = 4096;
const HOUR = 60 * 60 * 1000;

type Room = {
  roomId: string;
  accessHash: string;
  ownerHash: string;
  expiresAt: number;
};

type ParseResult<T> = { data: T } | { response: Response };

function hex(bytes: ArrayBuffer) {
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function tokenHash(token: string) {
  return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)));
}

function equalHash(left: string, right: string) {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
}

export function jsonError(message: string, status: number, code: string, headers?: HeadersInit) {
  return json({ error: { code, message } }, { status, headers });
}

export function json(data: unknown, init: ResponseInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("Cache-Control", "no-store");
  return Response.json(data, { ...init, headers });
}

export async function readJson<T>(request: Request): Promise<ParseResult<T>> {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return { response: jsonError("Cross-origin requests are not allowed.", 403, "origin_denied") };
  }

  if (request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase() !== "application/json") {
    return { response: jsonError("Send this request as JSON.", 415, "json_required") };
  }

  const declaredLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
    return { response: jsonError("The request is too large.", 413, "body_too_large") };
  }

  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > MAX_BODY_BYTES) {
    return { response: jsonError("The request is too large.", 413, "body_too_large") };
  }

  try {
    return { data: JSON.parse(text) as T };
  } catch {
    return { response: jsonError("The JSON body is malformed.", 400, "invalid_json") };
  }
}

export async function cleanupExpired(now = Date.now()) {
  const db = getD1();
  await db.batch([
    db.prepare("DELETE FROM group_profiles WHERE room_id IN (SELECT room_id FROM rooms WHERE expires_at <= ?1 LIMIT 50)").bind(now),
    db.prepare("DELETE FROM rooms WHERE room_id IN (SELECT room_id FROM rooms WHERE expires_at <= ?1 LIMIT 50)").bind(now),
    db.prepare("DELETE FROM rate_limit_buckets WHERE bucket_key IN (SELECT bucket_key FROM rate_limit_buckets WHERE expires_at <= ?1 LIMIT 100)").bind(now),
  ]);
}

function abuseSecret(request: Request) {
  const secret = (env as unknown as { ABUSE_HASH_KEY?: string }).ABUSE_HASH_KEY;
  if (secret) return secret;
  const hostname = new URL(request.url).hostname;
  return hostname === "localhost" || hostname === "127.0.0.1" ? "between-local-rate-limit-key" : null;
}

async function rateBucket(request: Request, action: string, now: number) {
  const secret = abuseSecret(request);
  if (!secret) return null;
  const requester = request.headers.get("cf-connecting-ip") ?? "unknown";
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const window = Math.floor(now / HOUR);
  return hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${action}:${window}:${requester}`)));
}

export async function enforceRateLimit(request: Request, action: string, limit: number, now = Date.now()) {
  const bucket = await rateBucket(request, action, now);
  if (!bucket) return jsonError("This site is missing its abuse-protection secret.", 503, "service_unconfigured");

  const row = await getD1().prepare(
    `INSERT INTO rate_limit_buckets (bucket_key, count, expires_at)
     VALUES (?1, 1, ?2)
     ON CONFLICT(bucket_key) DO UPDATE SET count = count + 1
     RETURNING count`,
  ).bind(bucket, (Math.floor(now / HOUR) + 1) * HOUR).first<{ count: number }>();

  if ((row?.count ?? limit + 1) <= limit) return null;
  const retryAfter = Math.max(1, Math.ceil((((Math.floor(now / HOUR) + 1) * HOUR) - now) / 1000));
  return jsonError("Too many requests. Try again later.", 429, "rate_limited", { "Retry-After": String(retryAfter) });
}

export async function findRoom(roomId: string): Promise<Room | null> {
  return getD1().prepare(
    `SELECT room_id AS roomId, access_hash AS accessHash, owner_hash AS ownerHash, expires_at AS expiresAt
     FROM rooms WHERE room_id = ?1 AND expires_at > ?2`,
  ).bind(roomId, Date.now()).first<Room>();
}

export async function authorizeRoom(request: Request, roomId: string) {
  const room = await findRoom(roomId);
  if (!room) return { response: jsonError("This group is unavailable.", 404, "room_not_found") } as const;
  const proof = request.headers.get("x-group-access") ?? "";
  if (!PROOF_PATTERN.test(proof) || !equalHash(await tokenHash(proof), room.accessHash)) {
    return { response: jsonError("This group link is incomplete.", 403, "access_denied") } as const;
  }
  return { room } as const;
}

export async function isOwner(request: Request, room: Room) {
  const secret = request.headers.get("x-room-owner") ?? "";
  return TOKEN_PATTERN.test(secret) && equalHash(await tokenHash(secret), room.ownerHash);
}
