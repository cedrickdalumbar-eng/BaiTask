import test from "node:test";
import assert from "node:assert/strict";
import { MaxHeap, makeNode, daysRemaining, compare } from "../src/heap.js";
const today = "2026-12-09";
const n = (id, due, difficulty = 5, importance = 5) =>
  makeNode(
    { id, title: id, folderId: "school", due, difficulty, importance },
    today,
  );
test("deadline is calendar-day difference, clamped to 1–10", () => {
  assert.equal(daysRemaining("2026-12-10", today), 1);
  assert.equal(daysRemaining("2026-12-08", today), -1);
  assert.equal(daysRemaining("2027-01-01", "2026-12-31"), 1);
  assert.equal(n("a", today, 10, 10).score, 10);
  assert.equal(n("b", "2026-12-30", 1, 1).score, 1);
  assert.equal(n("c", "2026-12-10", 8, 10).score, 9.1);
  assert.equal(n("d", "2026-12-08").deadline, 10);
});
test("build, insert, update up and down, remove, extract", () => {
  const h = new MaxHeap([
    n("a", "2026-12-12"),
    n("b", "2026-12-14"),
    n("c", "2026-12-16"),
  ]);
  assert(h.valid());
  assert.equal(h.peek().id, "a");
  h.insert(n("d", today, 10, 10));
  assert.equal(h.peek().id, "d");
  assert(h.steps.some((s) => s.message.startsWith("Swap")));
  h.update(n("d", "2026-12-30", 1, 1));
  assert.equal(h.peek().id, "a");
  h.update(n("c", today, 10, 10));
  assert.equal(h.peek().id, "c");
  assert(h.valid());
  assert.equal(h.remove("b").id, "b");
  assert(h.valid());
  assert.equal(h.extractMax().id, "c");
  assert(h.valid());
  assert.equal(h.remove("missing"), null);
});
test("ties use earlier due then ID, sorted copy preserves live heap", () => {
  const h = new MaxHeap([
    n("z", "2026-12-08"),
    n("b", "2026-12-07"),
    n("a", "2026-12-07"),
  ]);
  const before = h.items.map((x) => x.id);
  assert.deepEqual(
    h.sorted().map((x) => x.id),
    ["a", "b", "z"],
  );
  assert.deepEqual(
    h.items.map((x) => x.id),
    before,
  );
});
test("mixed deterministic operations preserve invariant", () => {
  const h = new MaxHeap([], false);
  for (let i = 0; i < 100; i++) {
    h.insert(
      n(
        "t" + i,
        `2026-12-${String(9 + (i % 20)).padStart(2, "0")}`,
        1 + (i % 10),
        1 + ((i * 7) % 10),
      ),
    );
    assert(h.valid());
  }
  for (let i = 0; i < 100; i += 3) {
    h.update(n("t" + i, today, 10, 10));
    assert(h.valid());
  }
  for (let i = 1; i < 100; i += 4) {
    h.remove("t" + i);
    assert(h.valid());
  }
  let previous = h.extractMax();
  while (h.peek()) {
    const next = h.extractMax();
    assert(compare(previous, next) >= 0);
    assert(h.valid());
    previous = next;
  }
  assert.equal(h.extractMax(), null);
});
