// Decoration geometry is independent of the task/heap engine.
export const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const bounded = (n, fallback, min, max) =>
  typeof n === "number" && Number.isFinite(n) ? clamp(n, min, max) : fallback;
export function normalizeWallpaper(s) {
  return {
    wallX: bounded(s.wallX, 50, 0, 100),
    wallY: bounded(s.wallY, 50, 0, 100),
    wallZoom: bounded(s.wallZoom, 100, 100, 300),
  };
}
// Scale to cover the viewport while preserving aspect ratio; overflow is available for panning.
export function wallpaperGeometry(w, h, iw, ih, zoom = 100) {
  if (w <= 0 || h <= 0 || iw <= 0 || ih <= 0)
    return { width: w, height: h, overflowX: 0, overflowY: 0 };
  const scale = (Math.max(w / iw, h / ih) * zoom) / 100;
  const width = iw * scale,
    height = ih * scale;
  return {
    width,
    height,
    overflowX: Math.max(0, width - w),
    overflowY: Math.max(0, height - h),
  };
}
// Convert pointer movement into percentages of the available overflow, avoiding division by zero.
export function panWallpaper(x, y, dx, dy, g) {
  return {
    wallX: g.overflowX > 0.01 ? clamp(x - (dx / g.overflowX) * 100, 0, 100) : x,
    wallY: g.overflowY > 0.01 ? clamp(y - (dy / g.overflowY) * 100, 0, 100) : y,
  };
}
// Store sticker centers as canvas percentages so positions adapt to different screen sizes.
export function moveSticker(x, y, dx, dy, w, h) {
  return {
    x: clamp(x + (dx / Math.max(1, w)) * 100, 0, 100),
    y: clamp(y + (dy / Math.max(1, h)) * 100, 0, 100),
  };
}

export const pages = [
  ["home", "Overview"],
  ["tasks", "All tasks / folder tasks"],
  ["folders", "My folders"],
  ["calendar", "Calendar"],
  ["memories", "Memories"],
  ["heap", "Max-Heap lab"],
  ["settings", "Customize"],
];
export function normalizeTransforms(s) {
  return {
    wallRotation: bounded(s.wallRotation, 0, -180, 180),
    wallFlipX: s.wallFlipX === true,
    wallFlipY: s.wallFlipY === true,
    workspaceOpacity: bounded(s.workspaceOpacity, 100, 0, 100),
  };
}
// Supply defaults for older layouts and keep only valid, unique workspace IDs.
export function normalizeSticker(s) {
  return {
    ...s,
    x: bounded(s.x, 50, 0, 100),
    y: bounded(s.y, 50, 0, 100),
    size: bounded(s.size, 115, 30, 300),
    rotation: bounded(s.rotation, 0, -180, 180),
    flipX: s.flipX === true,
    flipY: s.flipY === true,
    layer: s.layer === "below" ? "below" : "above",
    pages: Array.isArray(s.pages)
      ? [...new Set(s.pages.filter((v) => pages.some(([id]) => id === v)))]
      : pages.map(([id]) => id),
  };
}
export const stickerVisible = (s, page) =>
  normalizeSticker(s).pages.includes(page);
// Compute the viewport bounds in rotated image coordinates so the wallpaper still covers it.
export function rotatedGeometry(w, h, iw, ih, zoom, angle) {
  const a = (angle * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a);
  return {
    ...wallpaperGeometry(
      Math.abs(c) * w + Math.abs(s) * h,
      Math.abs(s) * w + Math.abs(c) * h,
      iw,
      ih,
      zoom,
    ),
    c,
    s,
  };
}
// Convert screen-space drag movement into the rotated image axes.
export function rotatedPan(x, y, dx, dy, g) {
  return panWallpaper(x, y, g.c * dx + g.s * dy, -g.s * dx + g.c * dy, g);
}
// Convert the image-space pan offset back to screen coordinates for rendering.
export function wallCenter(x, y, g) {
  const dx = ((50 - x) / 100) * g.overflowX,
    dy = ((50 - y) / 100) * g.overflowY;
  return { x: g.c * dx - g.s * dy, y: g.s * dx + g.c * dy };
}
// Manage decoration rendering and a temporary editing draft independent of task scheduling.
export function createDecor({
  wall,
  stickers,
  below,
  above,
  shell,
  editor,
  onSave,
  onPreview,
  onExit,
}) {
  const q = (s) => editor.querySelector(s),
    surface = q(".decor-drag-surface"),
    toolbar = q(".decor-toolbar");
  let current,
    draft = null,
    mode = "sticker",
    selected = 0,
    drag = null,
    previousFocus = null,
    source = "",
    iw = 0,
    ih = 0,
    page = "home",
    preview = "home";
  const photo = document.createElement("img");
  photo.alt = "";
  photo.draggable = false;
  wall.append(photo);
  photo.onload = () => {
    iw = photo.naturalWidth;
    ih = photo.naturalHeight;
    paintWall();
  };
  photo.onerror = () => {
    iw = ih = 0;
    paintWall();
  };
  const data = () => draft || current;
  const geometry = () =>
    rotatedGeometry(
      wall.clientWidth,
      wall.clientHeight,
      iw,
      ih,
      data()?.wallZoom ?? 100,
      data()?.wallRotation ?? 0,
    );
  function paintWall() {
    const s = data();
    if (!s) return;
    const pos = normalizeWallpaper(s),
      g = geometry(),
      center = wallCenter(pos.wallX, pos.wallY, g);
    wall.style.opacity = String((s.wallOpacity ?? 25) / 100);
    photo.hidden = !s.wallpaper;
    photo.style.width = `${g.width}px`;
    photo.style.height = `${g.height}px`;
    photo.style.left = `calc(50% + ${center.x}px)`;
    photo.style.top = `calc(50% + ${center.y}px)`;
    photo.style.transform = `translate(-50%, -50%) rotate(${s.wallRotation || 0}deg) scale(${s.wallFlipX ? -1 : 1},${s.wallFlipY ? -1 : 1})`;
  }
  function syncSource() {
    const next = data()?.wallpaper || "";
    if (next !== source) {
      source = next;
      iw = ih = 0;
      if (next) photo.src = next;
      else photo.removeAttribute("src");
    }
    paintWall();
  }
  // Render actual images in their chosen layers; editing uses separate drag handles.
  function drawStickers() {
    for (const layer of [below, above, stickers]) layer.replaceChildren();
    (data()?.stickers || []).forEach((s, i) => {
      const img = document.createElement("img");
      img.src = s.src;
      img.alt = "";
      img.draggable = false;
      img.dataset.decorSticker = i;
      (s.layer === "below" ? below : above).append(img);
      if (draft) {
        const handle = img.cloneNode();
        handle.alt = `Sticker ${i + 1}`;
        handle.className = "decor-hit";
        stickers.append(handle);
      }
    });
    paintStickers();
  }
  // Apply page visibility and transforms; a hidden selected sticker can still be edited by its handle.
  function paintStickers() {
    for (const layer of [below, above, stickers])
      for (const el of layer.children) {
        const i = Number(el.dataset.decorSticker),
          s = data()?.stickers[i];
        if (!s) continue;
        const visible = stickerVisible(s, draft ? preview : page),
          isHandle = layer === stickers;
        el.hidden =
          !visible &&
          !(draft && mode === "sticker" && i === selected && isHandle);
        el.style.left = `${s.x}%`;
        el.style.top = `${s.y}%`;
        el.style.width = `${s.size}px`;
        el.style.transform = `translate(-50%, -50%) rotate(${s.rotation}deg) scale(${s.flipX ? -1 : 1},${s.flipY ? -1 : 1})`;
        el.classList.toggle(
          "decor-selected",
          isHandle && !!draft && mode === "sticker" && i === selected,
        );
        el.classList.toggle("decor-hidden-preview", isHandle && !visible);
        el.tabIndex =
          isHandle && draft && mode === "sticker" && !el.hidden ? 0 : -1;
        if (isHandle)
          el.setAttribute(
            "aria-label",
            `Move sticker ${i + 1} with arrow keys`,
          );
      }
  }
  function paintControls() {
    if (!draft) return;
    editor.dataset.mode = mode;
    stickers.dataset.mode = mode;
    stickers.classList.add("decor-editing");
    q("#decor-wall-mode").setAttribute("aria-pressed", String(mode === "wall"));
    q("#decor-sticker-mode").setAttribute(
      "aria-pressed",
      String(mode === "sticker"),
    );
    q("#decor-wall-mode").disabled = !draft.wallpaper;
    q("#decor-sticker-mode").disabled = !draft.stickers.length;
    q("#decor-wall-controls").hidden = mode !== "wall";
    q("#decor-sticker-controls").hidden = mode !== "sticker";
    q("#decor-zoom").value = draft.wallZoom;
    q("#decor-zoom-value").textContent = `${draft.wallZoom}%`;
    q("#decor-opacity").value = draft.wallOpacity;
    q("#decor-opacity-value").textContent = `${draft.wallOpacity}%`;
    q("#decor-wall-rotation").value = draft.wallRotation;
    q("#decor-wall-rotation-value").textContent = `${draft.wallRotation}°`;
    q("#decor-wall-flip-x").setAttribute(
      "aria-pressed",
      String(draft.wallFlipX),
    );
    q("#decor-wall-flip-y").setAttribute(
      "aria-pressed",
      String(draft.wallFlipY),
    );
    const picker = q("#decor-picker");
    if (picker.options.length !== draft.stickers.length)
      picker.replaceChildren(
        ...draft.stickers.map((_, i) => new Option(`Sticker ${i + 1}`, i)),
      );
    picker.value = String(selected);
    const s = draft.stickers[selected];
    q("#decor-size").disabled = !s;
    q("#decor-size").value = s?.size ?? 115;
    q("#decor-size-value").textContent = s ? `${s.size}px` : "—";
    q("#decor-sticker-rotation").value = s?.rotation ?? 0;
    q("#decor-sticker-rotation-value").textContent = `${s?.rotation ?? 0}°`;
    q("#decor-sticker-flip-x").setAttribute("aria-pressed", String(!!s?.flipX));
    q("#decor-sticker-flip-y").setAttribute("aria-pressed", String(!!s?.flipY));
    q("#decor-layer").value = s?.layer ?? "above";
    for (const cb of q("#decor-pages").querySelectorAll("input"))
      cb.checked = !!s?.pages.includes(cb.value);
    q("#decor-position").textContent =
      mode === "wall"
        ? `Background position: ${Math.round(draft.wallX)}%, ${Math.round(draft.wallY)}%`
        : s
          ? `Sticker position: ${Math.round(s.x)}%, ${Math.round(s.y)}%${stickerVisible(s, preview) ? "" : " · Hidden on this page (editing outline only)"}`
          : "Upload a sticker in Customize first.";
    surface.tabIndex = mode === "wall" ? 0 : -1;
    surface.setAttribute(
      "aria-label",
      mode === "wall"
        ? "Drag background or use arrow keys to pan"
        : "Decoration canvas",
    );
    paintStickers();
  }
  function render(s, v = "home") {
    current = s;
    page = v;
    if (!draft) {
      syncSource();
      drawStickers();
    }
  }
  // Copy the saved layout into a draft so canceling does not change stored settings.
  function open(s, preferred = "sticker") {
    if (draft) return;
    current = s;
    draft = {
      ...normalizeWallpaper(s),
      ...normalizeTransforms(s),
      wallpaper: s.wallpaper,
      wallOpacity: s.wallOpacity,
      stickers: s.stickers.map(normalizeSticker),
    };
    if (!draft.wallpaper && !draft.stickers.length) {
      draft = null;
      return false;
    }
    mode =
      preferred === "wall" && draft.wallpaper
        ? "wall"
        : draft.stickers.length
          ? "sticker"
          : "wall";
    selected = 0;
    preview = "home";
    q("#decor-preview-page").value = preview;
    toolbar.classList.toggle("decor-top", mode === "sticker");
    q("#decor-move-toolbar").textContent =
      mode === "sticker" ? "Move toolbar ↓" : "Move toolbar ↑";
    previousFocus = document.activeElement;
    editor.hidden = false;
    document.body.classList.add("decor-active");
    shell.inert = true;
    shell.classList.remove("decor-ghost");
    q("#decor-preview").checked = true;
    stickers.removeAttribute("aria-hidden");
    onPreview(preview);
    syncSource();
    drawStickers();
    paintControls();
    q("#decor-save").focus();
    return true;
  }
  // Commit only on Save; otherwise discard the draft and restore the workspace.
  function close(commit) {
    if (!draft) return;
    finishDrag();
    const result = draft;
    draft = null;
    editor.hidden = true;
    document.body.classList.remove("decor-active");
    shell.inert = false;
    shell.classList.remove("decor-ghost");
    stickers.classList.remove("decor-editing");
    delete stickers.dataset.mode;
    stickers.setAttribute("aria-hidden", "true");
    onExit();
    if (commit) {
      const { wallpaper, ...layout } = result;
      onSave(layout);
    } else render(current, page);
    if (previousFocus?.isConnected) previousFocus.focus();
    else document.querySelector('[data-action="edit-decor"]')?.focus();
  }
  function finishDrag() {
    if (!drag) return;
    const { el, id } = drag;
    drag = null;
    el.classList.remove("decor-dragging");
    if (el.hasPointerCapture(id)) el.releasePointerCapture(id);
  }
  // Capture starting coordinates and geometry so movement is relative to the initial pointer position.
  function startDrag(e) {
    if (!draft || drag || e.button !== 0) return;
    const img = e.target.closest("[data-decor-sticker]");
    if (
      (mode === "sticker" && !img) ||
      (mode === "wall" && e.currentTarget !== surface)
    )
      return;
    e.preventDefault();
    const el = mode === "wall" ? surface : img;
    if (mode === "sticker") {
      selected = Number(img.dataset.decorSticker);
      paintControls();
    }
    const s = draft.stickers[selected];
    drag = {
      el,
      id: e.pointerId,
      mode,
      x: e.clientX,
      y: e.clientY,
      wallX: draft.wallX,
      wallY: draft.wallY,
      sx: s?.x,
      sy: s?.y,
      g: geometry(),
      w: stickers.clientWidth,
      h: stickers.clientHeight,
    };
    el.setPointerCapture(e.pointerId);
    el.classList.add("decor-dragging");
    el.focus({ preventScroll: true });
  }
  function move(e) {
    if (!drag || e.pointerId !== drag.id || !draft) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (drag.mode === "wall") {
      Object.assign(draft, rotatedPan(drag.wallX, drag.wallY, dx, dy, drag.g));
      paintWall();
    } else
      Object.assign(
        draft.stickers[selected],
        moveSticker(drag.sx, drag.sy, dx, dy, drag.w, drag.h),
      );
    paintControls();
  }
  function end(e) {
    if (drag && e.pointerId === drag.id) finishDrag();
  }
  // Release captured pointers on completion or cancellation to avoid a stuck drag.
  for (const el of [surface, stickers]) {
    el.addEventListener("pointerdown", startDrag);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
    el.addEventListener("lostpointercapture", end);
  }
  q("#decor-wall-mode").onclick = () => {
    finishDrag();
    mode = "wall";
    paintControls();
  };
  q("#decor-sticker-mode").onclick = () => {
    finishDrag();
    mode = "sticker";
    paintControls();
  };
  q("#decor-picker").onchange = (e) => {
    finishDrag();
    selected = Number(e.target.value);
    paintControls();
  };
  q("#decor-zoom").oninput = (e) => {
    draft.wallZoom = Number(e.target.value);
    paintWall();
    paintControls();
  };
  q("#decor-opacity").oninput = (e) => {
    draft.wallOpacity = Number(e.target.value);
    paintWall();
    paintControls();
  };
  q("#decor-size").oninput = (e) => {
    if (draft.stickers[selected])
      draft.stickers[selected].size = Number(e.target.value);
    paintControls();
  };
  q("#decor-wall-rotation").oninput = (e) => {
    draft.wallRotation = Number(e.target.value);
    paintWall();
    paintControls();
  };
  q("#decor-sticker-rotation").oninput = (e) => {
    draft.stickers[selected].rotation = Number(e.target.value);
    paintControls();
  };
  for (const axis of ["x", "y"]) {
    const k = "Flip" + axis.toUpperCase();
    q("#decor-wall-flip-" + axis).onclick = () => {
      draft["wall" + k] = !draft["wall" + k];
      paintWall();
      paintControls();
    };
    q("#decor-sticker-flip-" + axis).onclick = () => {
      const s = draft.stickers[selected];
      s["flip" + axis.toUpperCase()] = !s["flip" + axis.toUpperCase()];
      paintControls();
    };
  }
  q("#decor-layer").onchange = (e) => {
    finishDrag();
    draft.stickers[selected].layer = e.target.value;
    drawStickers();
    paintControls();
  };
  q("#decor-pages").onchange = () => {
    draft.stickers[selected].pages = [
      ...q("#decor-pages").querySelectorAll("input:checked"),
    ].map((x) => x.value);
    paintControls();
  };
  q("#decor-all-pages").onclick = () => {
    draft.stickers[selected].pages = pages.map(([v]) => v);
    paintControls();
  };
  q("#decor-preview-page").onchange = (e) => {
    finishDrag();
    preview = e.target.value;
    onPreview(preview);
    paintControls();
  };
  q("#decor-center").onclick = () => {
    if (mode === "wall") {
      draft.wallX = draft.wallY = 50;
      paintWall();
    } else if (draft.stickers[selected])
      draft.stickers[selected].x = draft.stickers[selected].y = 50;
    paintControls();
  };
  q("#decor-preview").onchange = (e) =>
    shell.classList.toggle("decor-ghost", !e.target.checked);
  q("#decor-move-toolbar").onclick = (e) => {
    const top = toolbar.classList.toggle("decor-top");
    e.target.textContent = top ? "Move toolbar ↓" : "Move toolbar ↑";
  };
  q("#decor-save").onclick = () => close(true);
  q("#decor-cancel").onclick = () => close(false);
  // Support keyboard editing and keep focus within the editor while it is open.
  document.addEventListener("keydown", (e) => {
    if (!draft) return;
    if (e.key === "Escape") {
      e.preventDefault();
      close(false);
      return;
    }
    if (e.key === "Tab") {
      const list = [
        ...editor.querySelectorAll('button,select,input,[tabindex="0"]'),
        ...stickers.querySelectorAll('[tabindex="0"]'),
      ].filter(
        (el) => !el.disabled && el.tabIndex >= 0 && el.getClientRects().length,
      );
      const i = list.indexOf(document.activeElement);
      if (
        list.length &&
        (i === -1 ||
          (!e.shiftKey && i === list.length - 1) ||
          (e.shiftKey && i === 0))
      ) {
        e.preventDefault();
        list[e.shiftKey ? list.length - 1 : 0].focus();
      }
      return;
    }
    const dirs = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
      },
      dir = dirs[e.key];
    if (!dir) return;
    const img = e.target.closest("[data-decor-sticker]");
    if (
      (mode === "wall" && e.target !== surface) ||
      (mode === "sticker" && !img)
    )
      return;
    e.preventDefault();
    const n = e.shiftKey ? 30 : 8;
    if (mode === "wall") {
      Object.assign(
        draft,
        rotatedPan(
          draft.wallX,
          draft.wallY,
          dir[0] * n,
          dir[1] * n,
          geometry(),
        ),
      );
      paintWall();
    } else {
      selected = Number(img.dataset.decorSticker);
      const s = draft.stickers[selected];
      Object.assign(
        s,
        moveSticker(
          s.x,
          s.y,
          dir[0] * n,
          dir[1] * n,
          stickers.clientWidth,
          stickers.clientHeight,
        ),
      );
    }
    paintControls();
  });
  window.addEventListener("resize", () => {
    finishDrag();
    paintWall();
  });
  return { render, open };
}
