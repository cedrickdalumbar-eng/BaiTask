import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeWallpaper,
  wallpaperGeometry,
  panWallpaper,
  moveSticker,
} from "../src/decor.js";
test("older layouts retain centered cover and new values are clamped", () => {
  assert.deepEqual(normalizeWallpaper({}), {
    wallX: 50,
    wallY: 50,
    wallZoom: 100,
  });
  assert.deepEqual(
    normalizeWallpaper({ wallX: -5, wallY: 200, wallZoom: 450 }),
    { wallX: 0, wallY: 100, wallZoom: 300 },
  );
});
test("cover and zoom preserve coverage and aspect ratio", () => {
  assert.deepEqual(wallpaperGeometry(1000, 500, 1000, 500), {
    width: 1000,
    height: 500,
    overflowX: 0,
    overflowY: 0,
  });
  assert.deepEqual(wallpaperGeometry(1000, 500, 1000, 1000, 150), {
    width: 1500,
    height: 1500,
    overflowX: 500,
    overflowY: 1000,
  });
});
test("wallpaper follows pointer, stays within cover and avoids division by zero", () => {
  const g = wallpaperGeometry(1000, 500, 1000, 500, 200);
  assert.deepEqual(panWallpaper(50, 50, 100, -100, g), {
    wallX: 40,
    wallY: 70,
  });
  assert.deepEqual(panWallpaper(50, 50, 9999, -9999, g), {
    wallX: 0,
    wallY: 100,
  });
  assert.deepEqual(
    panWallpaper(50, 50, 100, 100, wallpaperGeometry(1000, 500, 1000, 500)),
    { wallX: 50, wallY: 50 },
  );
});
test("sticker position tracks pointer and remains on canvas", () => {
  assert.deepEqual(moveSticker(50, 50, 100, -100, 1000, 500), { x: 60, y: 30 });
  assert.deepEqual(moveSticker(50, 50, 9999, -9999, 1000, 500), {
    x: 100,
    y: 0,
  });
});

import {
  normalizeSticker,
  normalizeTransforms,
  stickerVisible,
  rotatedGeometry,
  rotatedPan,
  wallCenter,
} from "../src/decor.js";
test("legacy settings default to fully opaque workspace and untransformed images", () => {
  assert.deepEqual(normalizeTransforms({}), {
    wallRotation: 0,
    wallFlipX: false,
    wallFlipY: false,
    workspaceOpacity: 100,
  });
  const old = normalizeSticker({ x: 25, y: 75, size: 80, src: "old" });
  assert.equal(old.layer, "above");
  assert.equal(old.rotation, 0);
  assert.equal(old.flipX, false);
  assert.equal(old.x, 25);
  assert.ok(stickerVisible(old, "home"));
  assert.ok(stickerVisible(old, "memories"));
});
test("sticker visibility is page-specific, multiple pages and no pages are supported", () => {
  const s = normalizeSticker({
    pages: ["home", "memories", "home", "invalid"],
    layer: "below",
    rotation: 90,
    flipX: true,
  });
  assert.deepEqual(s.pages, ["home", "memories"]);
  assert.equal(s.layer, "below");
  assert.equal(s.flipX, true);
  assert.equal(s.rotation, 90);
  assert.ok(stickerVisible(s, "home"));
  assert.ok(!stickerVisible(s, "tasks"));
  assert.ok(!stickerVisible({ pages: [] }, "home"));
});
test("rotated wallpaper covers the viewport at arbitrary angles and pan tracks screen coordinates", () => {
  for (const angle of [-180, -90, -45, 0, 45, 90, 180]) {
    const g = rotatedGeometry(1000, 500, 1200, 800, 100, angle);
    assert.ok(g.width + 1e-7 >= Math.abs(g.c) * 1000 + Math.abs(g.s) * 500);
    assert.ok(g.height + 1e-7 >= Math.abs(g.s) * 1000 + Math.abs(g.c) * 500);
  }
  const g = rotatedGeometry(1000, 500, 1000, 500, 200, 90),
    p = rotatedPan(50, 50, 40, 20, g),
    c = wallCenter(p.wallX, p.wallY, g);
  assert.ok(Math.abs(c.x - 40) < 1e-6);
  assert.ok(Math.abs(c.y - 20) < 1e-6);
});
