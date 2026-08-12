import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

async function render() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request("http://localhost/", { headers: { accept: "text/html" } }),
    { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );
}

test("server-renders all seven gender and sexuality dimensions", async () => {
  const response = await render();
  assert.equal(response.status, 200);

  const html = await response.text();
  assert.match(html, /<title>Between — Gender and sexuality profile<\/title>/i);
  assert.match(html, /Identity, attraction, desire, and behavior can differ/);
  assert.equal((html.match(/type="radio"/g) ?? []).length, 49);
  assert.equal((html.match(/role="radiogroup"/g) ?? []).length, 7);
  assert.match(html, /Gender identity/);
  assert.match(html, /Sexual orientation/);
  assert.match(html, /Relationship attitude/);
  assert.match(html, /Vanilla \/ familiar/);
  assert.match(html, /Kinky \/ exploratory/);
  assert.match(html, /aria-label="Strongly Masculine-aligned"/);
  assert.match(html, /aria-label="Neither \/ mixed"/);
  assert.match(html, /aria-label="Strongly Feminine-aligned"/);
  assert.doesNotMatch(html, /type="range"/);
  assert.doesNotMatch(html, /codex-preview|react-loading-skeleton/);
});

test("source includes encrypted friend groups and the copyable result flow", async () => {
  const [page, comparison, birds, radar, route, layout] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/GroupComparison.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/ProfileBird.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/GroupRadar.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/api/groups/[roomId]/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
  ]);

  assert.match(page, /navigator\.clipboard\.writeText\(shareText\)/);
  assert.match(page, /between-profile-v1/);
  assert.match(page, /sessionStorage\.setItem/);
  assert.match(page, /rememberedProfile\(sharedRoom\)/);
  assert.match(page, /This group link is incomplete or invalid/);
  assert.match(page, /LIVE COPY PREVIEW/);
  assert.match(page, /Revise answers/);
  assert.doesNotMatch(page, /ShareFormat|SHARE_FORMATS|name="share-format"/);
  assert.match(page, /\$\{question\.leftEmoji\}[ ]{2}\$\{marker\}[ ]{2}\$\{question\.rightEmoji\}/);
  assert.match(page, /👨/);
  assert.match(page, /👩/);
  assert.match(page, /💤/);
  assert.match(page, /1️⃣/);
  assert.match(page, /🏠/);
  assert.match(page, /😈/);
  assert.doesNotMatch(page, /🧭/);
  assert.match(page, /BETWEEN · PROFILE/);
  assert.match(page, /return \[\s+\.\.\.\(shareLink[\s\S]+?"BETWEEN · PROFILE"/);
  assert.match(page, /Join my Between group:/);
  assert.doesNotMatch(page, /SHARE_NUMBERS|① identity|② expression/);
  assert.match(page, /#group=/);
  assert.match(page, /Friend group ready/);
  assert.match(page, /index === position \? "◆" : "◇"/);
  assert.match(page, /Copy & share/);
  assert.doesNotMatch(page, /onClick=\{copyResults\} disabled=/);
  assert.doesNotMatch(page, /Seven dimensions\.<br \/>No single label/);
  assert.doesNotMatch(page, /One profile\.<br \/>Seven dimensions/);
  assert.doesNotMatch(page, /Made to copy/);
  assert.match(page, /role="status" aria-live="polite"/);
  assert.match(page, /<GroupComparison/);
  assert.match(comparison, /group-profile-codec/);
  assert.match(comparison, /Start group/);
  assert.match(comparison, /Unavailable after 30 days/);
  assert.match(comparison, /encrypted records removed during routine cleanup/i);
  assert.match(comparison, /X-Room-Owner/);
  assert.match(comparison, /invalidProfileIds/);
  assert.match(comparison, /roomUnavailable/);
  assert.match(comparison, /Forget this device/);
  assert.match(comparison, /group-you/);
  assert.match(comparison, /setProfiles\(\[\]\)/);
  assert.match(birds, /BIRD_STRETCH = 2\.4/);
  assert.match(birds, /window\.devicePixelRatio/);
  assert.match(birds, /ResizeObserver/);
  assert.match(comparison, /profileColor\(index\)/);
  assert.match(comparison, /ProfileBird/);
  assert.match(birds, /CanvasRenderingContext2D/);
  assert.match(comparison, /seven-dimensional profile birds/);
  assert.match(comparison, /canViewGroup/);
  assert.match(comparison, /Add your name to join before seeing the flock/);
  assert.match(radar, /overlaid seven-dimensional profiles/);
  assert.match(radar, /window\.devicePixelRatio/);
  assert.match(route, /MAX_PROFILES/);
  assert.match(layout, /title: "Between — Gender and sexuality profile"/);
});

test("group birds inspect profiles and explain radar axes", async () => {
  const [comparison, radar, bird] = await Promise.all([
    readFile(new URL("../app/GroupComparison.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/GroupRadar.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/ProfileBird.tsx", import.meta.url), "utf8"),
  ]);

  assert.match(comparison, /onInspectProfile/);
  assert.match(comparison, /Radar chart axis meanings/);
  assert.match(radar, /profile\.profileId === selectedId/);
  assert.match(bird, /aria-pressed=\{selected\}/);
});

test("source contains the launch-blocker protections", async () => {
  const [createRoute, roomRoute, security, codec, schema, worker, pkg] = await Promise.all([
    readFile(new URL("../app/api/groups/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/groups/[roomId]/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/groups/security.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/group-profile-codec.ts", import.meta.url), "utf8"),
    readFile(new URL("../db/schema.ts", import.meta.url), "utf8"),
    readFile(new URL("../worker/index.ts", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
  ]);

  assert.match(createRoute, /POST\(request/);
  assert.match(createRoute, /accessProof/);
  assert.match(roomRoute, /x-profile-secret/);
  assert.match(roomRoute, /MAX_PROFILES/);
  assert.match(security, /MAX_BODY_BYTES = 4096/);
  assert.match(createRoute, /"create-room", 5/);
  assert.match(roomRoute, /"profile-mutation", 120/);
  assert.match(security, /cf-connecting-ip/);
  assert.doesNotMatch(security, /INSERT[^\n]+(?:ip|requester)/i);
  assert.match(codec, /additionalData/);
  assert.match(codec, /Promise\.allSettled/);
  assert.match(schema, /rate_limit_buckets/);
  assert.match(schema, /references\(\(\) => rooms\.roomId/);
  assert.match(worker, /Content-Security-Policy/);
  assert.match(worker, /X-Frame-Options/);
  assert.match(pkg, /"react-server-dom-webpack": "19\.2\.8"/);
  assert.doesNotMatch(pkg, /19\.2\.6/);
});
