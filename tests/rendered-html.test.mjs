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

test("server-renders the complete seven-cell questionnaire", async () => {
  const response = await render();
  assert.equal(response.status, 200);

  const html = await response.text();
  assert.match(html, /<title>Between — A spectrum exercise<\/title>/i);
  assert.match(html, /Discrete choices avoid the false precision of sliders/);
  assert.equal((html.match(/type="radio"/g) ?? []).length, 42);
  assert.equal((html.match(/role="radiogroup"/g) ?? []).length, 6);
  assert.match(html, /aria-label="Strongly A: Broad agreement"/);
  assert.match(html, /aria-label="Neutral: Neutral"/);
  assert.match(html, /aria-label="Strongly B: A clear decider"/);
  assert.doesNotMatch(html, /type="range"/);
  assert.doesNotMatch(html, /codex-preview|react-loading-skeleton/);
});

test("source includes the editable, copyable result flow", async () => {
  const [page, layout] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
  ]);

  assert.match(page, /navigator\.clipboard\.writeText\(shareText\)/);
  assert.match(page, /LIVE COPY PREVIEW/);
  assert.match(page, /Revise answers/);
  assert.match(page, /Five bands show direction, not individual answers\./);
  assert.match(page, /SHARE THE SHAPE, NOT THE DETAIL/);
  assert.match(page, /role="status" aria-live="polite"/);
  assert.match(layout, /title: "Between — A spectrum exercise"/);
});
