import assert from "node:assert/strict";
import {existsSync} from "node:fs";
import {test} from "node:test";
import {onRequestGet} from "../functions/api/gallery.js";

function verifyCover(images) {
  const cover = images.find(item => item.path === "images/image.png");
  assert.equal(cover?.name, "image.png");
  assert.equal(cover?.url, "/images/image.png");
  assert.equal(cover?.thumbnail_url, "/images/medlife-gallery-cover.webp");
  assert.ok(existsSync(new URL(".." + cover.url, import.meta.url)));
  assert.ok(existsSync(new URL(".." + cover.thumbnail_url, import.meta.url)));
  assert.ok(images.every(item => item === cover || !("thumbnail_url" in item)));
}

test("the gallery lists the original and optional cover preview", async t => {
  t.mock.method(globalThis, "fetch", async () => Response.json({
    tree: [
      {type: "blob", path: "images/image.png"},
      {type: "blob", path: "images/medlife-gallery-cover.webp"},
      {type: "blob", path: "images/photo_104@25-11-2024_18-50-27_thumb.jpg"}
    ]
  }));
  const response = await onRequestGet();
  const {images} = await response.json();
  assert.equal(response.status, 200);
  assert.equal(images.length, 2);
  verifyCover(images);
});

test("the fallback gallery uses the same original and preview", async t => {
  t.mock.method(globalThis, "fetch", async () => new Response(null, {status: 503}));
  t.mock.method(console, "error", () => {});
  const response = await onRequestGet();
  const {images} = await response.json();
  assert.equal(response.status, 200);
  assert.equal(images.length, 6);
  verifyCover(images);
});
