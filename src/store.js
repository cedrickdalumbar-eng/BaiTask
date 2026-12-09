// Local storage layer for workspace records, default settings and uploaded images.
import { localDate } from "./heap.js";
export const uid = () =>
  crypto.randomUUID?.() ||
  `${Date.now()}-${Math.random().toString(36).slice(2)}`;
export const defaults = {
  name: "Student",
  background: "#f6f3ed",
  surface: "#ffffff",
  accent: "#7663a5",
  text: "#302c3a",
  wallpaper: "",
  wallOpacity: 25,
  wallX: 50,
  wallY: 50,
  wallZoom: 100,
  wallRotation: 0,
  wallFlipX: false,
  wallFlipY: false,
  workspaceOpacity: 100,
  stickers: [],
};
export const presets = {
  Lavender: {
    background: "#f6f3ed",
    surface: "#ffffff",
    accent: "#7663a5",
    text: "#302c3a",
  },
  Matcha: {
    background: "#edf2e6",
    surface: "#fbfff7",
    accent: "#426b4c",
    text: "#26372d",
  },
  Peach: {
    background: "#fff0e8",
    surface: "#fffaf5",
    accent: "#b85d58",
    text: "#422e2b",
  },
  Midnight: {
    background: "#232430",
    surface: "#303241",
    accent: "#b4a2ee",
    text: "#f5f1ff",
  },
  Sky: {
    background: "#eaf3ff",
    surface: "#ffffff",
    accent: "#426fa7",
    text: "#23364d",
  },
};
// Seed the first-launch workspace with deadlines relative to today.
export function sample() {
  const date = (n) => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return localDate(d);
  };
  const folders = [
    { id: "school", name: "School", icon: "📚", color: "#e4d9f8", cover: "" },
    {
      id: "personal",
      name: "Personal",
      icon: "🌷",
      color: "#f8ded8",
      cover: "",
    },
    {
      id: "projects",
      name: "Projects",
      icon: "💻",
      color: "#dcebd4",
      cover: "",
    },
  ];
  const rows = [
    ["Submit algorithm proposal", "school", 1, 8, 10, "todo"],
    ["Review for quiz", "school", 3, 6, 8, "progress"],
    ["Build portfolio page", "projects", 5, 7, 7, "todo"],
    ["Organize study notes", "school", 8, 3, 5, "todo"],
    ["Buy art supplies", "personal", 2, 2, 4, "todo"],
    ["Finish reading chapter", "personal", 12, 4, 3, "todo"],
    ["First project brainstorm", "projects", -1, 4, 6, "done"],
  ];
  return {
    version: 1,
    folders,
    memories: [],
    tasks: rows.map((r, i) => ({
      id: `demo-${i}`,
      title: r[0],
      folderId: r[1],
      due: date(r[2]),
      time: "",
      difficulty: r[3],
      importance: r[4],
      status: r[5],
      description:
        i === 0 ? "Prepare the algorithm, examples, and presentation." : "",
      icon: "",
      cover: "",
      photos: [],
      memory: [],
      checklist: [],
      completedAt: r[5] === "done" ? new Date().toISOString() : null,
      createdAt: new Date().toISOString(),
    })),
    settings: { ...defaults, stickers: [] },
  };
}
let dbPromise;
// Reuse the database connection and create the object store on first launch.
function db() {
  return (dbPromise ??= new Promise((resolve, reject) => {
    const r = indexedDB.open("taskbloom-v1", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("state");
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  }));
}
export async function load() {
  const d = await db();
  return new Promise((resolve, reject) => {
    const r = d.transaction("state").objectStore("state").get("main");
    r.onsuccess = () => resolve(r.result || null);
    r.onerror = () => reject(r.error);
  });
}
// Resolve only when the IndexedDB write transaction completes; reject failed or aborted writes.
export async function save(state) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction("state", "readwrite");
    t.objectStore("state").put(state, "main");
    t.oncomplete = resolve;
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}
// Validate uploads and resize to at most 1200 pixels on the longest side before encoding as WebP.
export async function imageData(file) {
  if (!file.type.match(/^image\/(png|jpeg|webp|gif|avif|bmp)$/))
    throw Error("Select a PNG, JPG, WebP, GIF, AVIF or BMP image.");
  if (file.size > 20 * 1024 * 1024) throw Error("Image exceeds 20 MB.");
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/webp", 0.85);
}
