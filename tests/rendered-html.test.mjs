import assert from "node:assert/strict";
import { access, readFile, stat } from "node:fs/promises";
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

test("server-renders the complete Temple Escape shell", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /<html lang="es">/i);
  assert.match(html, /<title>Temple Escape — Aventura 3D<\/title>/i);
  assert.match(html, /id="game-shell"/);
  assert.match(html, /id="viewport"/);
  assert.match(html, /ENTRAR AL TEMPLO/);
  assert.match(html, /PUNTUACIÓN/);
  assert.match(html, /NO PUDIMOS ABRIR EL TEMPLO/);
  assert.match(html, /aria-label="Controles táctiles"/);
  assert.match(html, /temple-escape\.js/);
  assert.doesNotMatch(html, /codex-preview|Your site is taking shape|react-loading-skeleton/i);
});

test("ships the required 3D, audio and safety systems", async () => {
  const [gameScript, page, layout, packageJson, socialCard] = await Promise.all([
    readFile(new URL("../public/temple-escape.js", import.meta.url), "utf8"),
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
    stat(new URL("../public/og.png", import.meta.url)),
  ]);

  assert.match(gameScript, /three@0\.180\.0\/build\/three\.module\.js/);
  assert.match(gameScript, /new THREE\.WebGLRenderer/);
  assert.match(gameScript, /new THREE\.Fog/);
  assert.match(gameScript, /new THREE\.PointLight/);
  assert.match(gameScript, /requestAnimationFrame\(animate\)/);
  assert.match(gameScript, /window\.onerror\s*=/);
  assert.match(gameScript, /getContext\("webgl2"/);
  assert.match(gameScript, /window\.AudioContext/);
  assert.match(gameScript, /ArrowLeft/);
  assert.match(gameScript, /ArrowRight/);
  assert.match(gameScript, /ArrowUp/);
  assert.match(gameScript, /ArrowDown/);
  assert.match(page, /id="game-over-screen"/);
  assert.match(layout, /new URL\("\/og\.png", baseUrl\)/);
  assert.doesNotMatch(packageJson, /react-loading-skeleton/);
  assert.ok(socialCard.isFile() && socialCard.size > 100_000);
  await assert.rejects(access(new URL("../app/_sites-preview/SkeletonPreview.tsx", import.meta.url)));
});
