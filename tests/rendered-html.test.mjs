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
  assert.match(html, /aria-label="Strongly Masculine-aligned"/);
  assert.match(html, /aria-label="Neither \/ mixed"/);
  assert.match(html, /aria-label="Strongly Feminine-aligned"/);
  assert.doesNotMatch(html, /type="range"/);
  assert.doesNotMatch(html, /codex-preview|react-loading-skeleton/);
});

test("source includes the editable, copyable, and comparable result flow", async () => {
  const [page, comparison, layout] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/ProfileComparison.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
  ]);

  assert.match(page, /navigator\.clipboard\.writeText\(shareText\)/);
  assert.match(page, /LIVE COPY PREVIEW/);
  assert.match(page, /Revise answers/);
  assert.doesNotMatch(page, /ShareFormat|SHARE_FORMATS|name="share-format"/);
  assert.match(page, /\$\{question\.leftEmoji\}  \$\{marker\}  \$\{question\.rightEmoji\}/);
  assert.match(page, /👨/);
  assert.match(page, /👩/);
  assert.match(page, /💤/);
  assert.match(page, /1️⃣/);
  assert.match(page, /🏠/);
  assert.match(page, /😈/);
  assert.doesNotMatch(page, /🧭/);
  assert.match(page, /BETWEEN · PROFILE/);
  assert.match(page, /return \[\s+\.\.\.\(shareLink[\s\S]+?"BETWEEN · PROFILE"/);
  assert.doesNotMatch(page, /SHARE_NUMBERS|① identity|② expression/);
  assert.match(page, /Compare profiles:/);
  assert.match(page, /#profile=\$\{profileCode\}/);
  assert.match(page, /Shared profile ready/);
  assert.match(page, /index === position \? "◆" : "◇"/);
  assert.match(page, /Copy & share/);
  assert.doesNotMatch(page, /Seven dimensions\.<br \/>No single label/);
  assert.doesNotMatch(page, /One profile\.<br \/>Seven dimensions/);
  assert.doesNotMatch(page, /Made to copy/);
  assert.match(page, /role="status" aria-live="polite"/);
  assert.match(page, /<ProfileComparison/);
  assert.match(comparison, /CODE_PATTERN = \/\^B7-/);
  assert.match(comparison, /CanvasRenderingContext2D/);
  assert.match(comparison, /Profile comparison/);
  assert.match(comparison, /geometric similarity/);
  assert.match(comparison, /not a compatibility score/);
  assert.match(comparison, /useState\(initialCode\)/);
  assert.match(layout, /title: "Between — Gender and sexuality profile"/);
});
