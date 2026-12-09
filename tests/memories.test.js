import test from "node:test";
import assert from "node:assert/strict";
import {
  galleryEntries,
  removeGalleryEntry,
  saveTaskMemory,
} from "../src/memories.js";
const fixture = () => ({
  tasks: [
    {
      id: "t",
      title: "Task",
      status: "done",
      memory: ["photo"],
      photos: ["reference"],
      completedAt: "2026-01-01",
      createdAt: "2025-12-30",
    },
  ],
  memories: [
    { id: "m", title: "Personal", date: "2026-01-02", photos: ["personal"] },
  ],
});
test("gallery includes personal and completed task memories in date order", () => {
  assert.deepEqual(
    galleryEntries(fixture()).map((m) => m.id),
    ["m", "t"],
  );
});
test("remove task memory retains completed task and reference photos; saving restores gallery", () => {
  const s = fixture();
  removeGalleryEntry(s, "t", true);
  assert.equal(s.tasks.length, 1);
  assert.equal(s.tasks[0].status, "done");
  assert.deepEqual(s.tasks[0].photos, ["reference"]);
  assert.deepEqual(s.tasks[0].memory, []);
  assert.deepEqual(
    galleryEntries(s).map((m) => m.id),
    ["m"],
  );
  saveTaskMemory(s, "t", ["new"]);
  assert.deepEqual(
    galleryEntries(s).map((m) => m.id),
    ["m", "t"],
  );
});
test("remove personal memory does not change task or its photos", () => {
  const s = fixture(),
    before = structuredClone(s.tasks);
  removeGalleryEntry(s, "m", false);
  assert.deepEqual(s.tasks, before);
  assert.deepEqual(
    galleryEntries(s).map((m) => m.id),
    ["t"],
  );
});
