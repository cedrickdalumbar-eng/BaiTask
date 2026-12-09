/**
 * heap.js
 * -------
 * The priority engine of BaiTask. It turns every task into a numeric urgency
 * score and keeps all active tasks in an array-backed Max-Heap, so the most
 * urgent task is always at index 0.
 *
 * Contents
 *   1. Urgency scoring  : WEIGHTS, localDate, daysRemaining, urgency, makeNode
 *   2. Ordering rule    : compare
 *   3. MaxHeap class    : build, insert, update, remove, extractMax,
 *                         find, search, peek, sorted, valid
 *
 * Array layout for a node at zero-based index i:
 *   parent = floor((i - 1) / 2)    left child = 2i + 1    right child = 2i + 2
 * A parent always ranks at least as high as its children. Siblings are not
 * sorted relative to each other, which is why searching by title needs a scan.
 *
 * Time complexity (n = number of active tasks):
 *   build        O(n)         peek          O(1)       find(id)      O(1)
 *   insert       O(log n)     update        O(log n)   search(text)  O(n)
 *   remove       O(log n)     extractMax    O(log n)   sorted()      O(n log n)
 */

// ---------------------------------------------------------------------------
// 1. Urgency scoring
// ---------------------------------------------------------------------------

// Scores are integer hundredths internally to avoid floating-point comparison errors.
// The three weights must add up to 100 so the final score stays between 1.00 and 10.00.
export const WEIGHTS = Object.freeze({
  difficulty: 25,
  importance: 35,
  deadline: 40,
});

/** Today's date (or the given date) as YYYY-MM-DD in the user's local timezone. */
export function localDate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Converts a YYYY-MM-DD string to a day number so two dates can be subtracted. */
function ordinal(dateString) {
  return Date.parse(dateString + "T00:00:00Z") / 86400000;
}

/** Whole calendar days from today until the due date. Infinity when there is no due date. */
export function daysRemaining(due, today = localDate()) {
  return due ? ordinal(due) - ordinal(today) : Infinity;
}

/**
 * Computes the urgency of one task.
 *   deadline score L = max(1, 10 - max(0, daysRemaining))   (overdue or due today = 10)
 *   points = 25 * difficulty + 35 * importance + 40 * L      (score = points / 100)
 */
export function urgency(task, today = localDate()) {
  const days = daysRemaining(task.due, today);
  const deadline = Math.max(1, 10 - Math.max(0, days));
  const difficulty = Number(task.difficulty);
  const importance = Number(task.importance);
  const points =
    WEIGHTS.difficulty * difficulty +
    WEIGHTS.importance * importance +
    WEIGHTS.deadline * deadline;
  return {
    days,
    deadline,
    difficulty,
    importance,
    points,
    score: points / 100,
  };
}

/** Builds the heap node for a task: the few fields the heap needs plus its urgency numbers. */
export function makeNode(task, today = localDate()) {
  return {
    id: task.id,
    title: task.title,
    folderId: task.folderId,
    due: task.due || "",
    ...urgency(task, today),
  };
}

// ---------------------------------------------------------------------------
// 2. Ordering rule
// ---------------------------------------------------------------------------

/** Tie-break on due date: the earlier date wins, and no due date counts as the latest. */
function compareDue(a, b) {
  if (a.due === b.due) return 0;
  const dueA = a.due || "9999-12-31";
  const dueB = b.due || "9999-12-31";
  return dueA < dueB ? 1 : -1;
}

/** Tie-break on ID so the order is always the same: the smaller ID wins. */
function compareId(a, b) {
  if (a.id === b.id) return 0;
  return a.id < b.id ? 1 : -1;
}

/**
 * Positive means a has higher priority than b, negative means b is higher.
 * Order of checks: more points, then earlier deadline, then stable ID.
 */
export function compare(a, b) {
  return a.points - b.points || compareDue(a, b) || compareId(a, b);
}

// ---------------------------------------------------------------------------
// 3. The Max-Heap
// ---------------------------------------------------------------------------

export class MaxHeap {
  /**
   * @param {object[]} nodes  optional starting nodes (built into a heap in O(n))
   * @param {boolean} record  when true, every comparison and swap is saved in
   *                          this.steps so the Max-Heap lab can replay it
   */
  constructor(nodes = [], record = true) {
    this.items = []; // the heap itself, stored level by level
    this.positions = new Map(); // task ID -> current array index (kept up to date by swap)
    this.steps = []; // replay log of the latest operation
    this.record = record;
    if (nodes.length) this.build(nodes);
  }

  // ----- Replay recording (teaching aid, does not change the heap) ---------

  /** Saves one replay step: a message, the highlighted indexes and a copy of the array. */
  snapshot(message, active = []) {
    if (!this.record) return;
    this.steps.push({
      message,
      active,
      items: this.items.map((node) => ({ ...node })),
    });
  }

  /** Starts a new operation: clears the old replay log and records the first step. */
  begin(message) {
    this.steps = [];
    this.snapshot(message);
  }

  // ----- Repair operations --------------------------------------------------

  /** Exchanges two nodes and keeps the position map in sync. */
  swap(i, j) {
    const items = this.items;
    [items[i], items[j]] = [items[j], items[i]];
    this.positions.set(items[i].id, i);
    this.positions.set(items[j].id, j);
    this.snapshot(
      `Swap index ${i} (${items[j].title}) with ${j} (${items[i].title}).`,
      [i, j],
    );
  }

  /** Sift up: while the node outranks its parent, swap with the parent. At most log n swaps. */
  up(i) {
    while (i > 0) {
      const parent = Math.floor((i - 1) / 2);
      this.snapshot(`Compare child ${i} with parent ${parent}.`, [i, parent]);
      if (compare(this.items[i], this.items[parent]) <= 0) break; // already in place
      this.swap(i, parent);
      i = parent;
    }
  }

  /** Sift down: swap the node with its higher-ranked child until neither child outranks it. */
  down(i) {
    const items = this.items;
    while (i < items.length) {
      const left = 2 * i + 1;
      const right = left + 1;
      let best = i; // index of the highest-ranked among node, left child and right child

      if (left < items.length) {
        this.snapshot(`Compare index ${best} with left child ${left}.`, [
          best,
          left,
        ]);
        if (compare(items[left], items[best]) > 0) best = left;
      }
      if (right < items.length) {
        this.snapshot(`Compare index ${best} with right child ${right}.`, [
          best,
          right,
        ]);
        if (compare(items[right], items[best]) > 0) best = right;
      }

      if (best === i) break; // heap rule restored
      this.swap(i, best);
      i = best;
    }
  }

  // ----- Main operations ----------------------------------------------------

  /** Bottom-up heapify: copies the nodes, then sifts down every parent from the last to the root. O(n). */
  build(nodes) {
    this.begin("Build heap from active tasks.");
    this.items = nodes.map((node) => ({ ...node }));
    this.positions = new Map(this.items.map((node, i) => [node.id, i]));
    this.snapshot("Place nodes in a complete binary tree.");
    for (let i = Math.floor(this.items.length / 2) - 1; i >= 0; i--)
      this.down(i);
    this.snapshot("Heap ready: the maximum is at index 0.");
    return this;
  }

  /** Adds a node at the end of the array, then sifts it up. O(log n). */
  insert(node) {
    if (this.positions.has(node.id)) throw Error("Duplicate task ID");
    this.begin(`Insert ${node.title} (${node.score.toFixed(2)}).`);
    const i = this.items.length;
    this.items.push({ ...node });
    this.positions.set(node.id, i);
    this.snapshot(`Append node at index ${i}.`, [i]);
    this.up(i);
    this.snapshot("Insertion complete.");
    return this.peek();
  }

  /** Replaces a node in place, then sifts it up or down depending on whether it now ranks higher or lower. O(log n). */
  update(node) {
    const i = this.positions.get(node.id);
    if (i === undefined) return this.insert(node); // not in the heap yet

    this.begin(
      `Update ${node.title}: ${this.items[i].score.toFixed(2)} → ${node.score.toFixed(2)}.`,
    );
    const old = this.items[i];
    this.items[i] = { ...node };
    this.snapshot(`Replace value at index ${i}.`, [i]);
    if (compare(node, old) > 0) this.up(i);
    else this.down(i);
    this.snapshot("Priority update complete.");
  }

  /**
   * Removes any node by ID. The last node fills the gap, then sifts up or down.
   * Finding the node is O(1) thanks to the position map, so the whole removal is O(log n).
   * Returns the removed node, or null if the ID is not in the heap.
   */
  remove(id) {
    const i = this.positions.get(id);
    if (i === undefined) return null;

    const removed = this.items[i];
    this.begin(`Remove ${removed.title} at index ${i}.`);
    const last = this.items.pop();
    this.positions.delete(id);

    if (i < this.items.length) {
      // The removed node was not the last one: move the last node into its place.
      this.items[i] = last;
      this.positions.set(last.id, i);
      this.snapshot(`Move last node ${last.title} into index ${i}.`, [i]);
      const parent = Math.floor((i - 1) / 2);
      if (i > 0 && compare(this.items[i], this.items[parent]) > 0) this.up(i);
      else this.down(i);
    } else {
      this.snapshot("Remove last node.");
    }

    this.snapshot("Removal complete.");
    return removed;
  }

  /** The highest-priority node (always index 0), or null when the heap is empty. O(1). */
  peek() {
    return this.items[0] || null;
  }

  /** Removes and returns the highest-priority node. O(log n). */
  extractMax() {
    return this.peek() ? this.remove(this.peek().id) : null;
  }

  // ----- Searching ----------------------------------------------------------

  /**
   * Search by ID using the position map. One lookup, no scanning: O(1).
   * Returns the node's array index, or -1 if the task is not in the heap.
   * The lookup is saved as the latest operation so the lab can replay it.
   */
  find(id) {
    const i = this.positions.get(id);
    if (i === undefined) {
      this.begin("Look up the task ID in the position map.");
      this.snapshot("Not found: this ID is not in the heap.");
      return -1;
    }
    this.begin(
      `Look up ${this.items[i].title} in the position map (one lookup, no scanning).`,
    );
    this.snapshot(`Found at index ${i}.`, [i]);
    return i;
  }

  /**
   * Search by title. A heap does not order its siblings, so the only way to
   * find text is to scan the whole array from index 0: O(n).
   * Returns the array indexes of every title containing the text (case-insensitive).
   * Each check is saved as a replay step.
   */
  search(text) {
    const wanted = String(text ?? "").trim();
    const query = wanted.toLowerCase();
    this.begin(`Scan the array for titles containing "${wanted}".`);

    const matches = [];
    for (let i = 0; i < this.items.length; i++) {
      const isMatch =
        query !== "" && this.items[i].title.toLowerCase().includes(query);
      if (isMatch) matches.push(i);
      this.snapshot(
        `Check index ${i} (${this.items[i].title}): ${isMatch ? "match" : "no match"}.`,
        [i],
      );
    }

    this.snapshot(
      `Search done: ${matches.length} match(es) after ${this.items.length} check(s).`,
      matches,
    );
    return matches;
  }

  // ----- Read-only helpers --------------------------------------------------

  /** All nodes from highest to lowest priority. Works on a copy, so the live heap is untouched. O(n log n). */
  sorted() {
    const copy = new MaxHeap([], false);
    copy.items = this.items.map((node) => ({ ...node }));
    copy.positions = new Map(copy.items.map((node, i) => [node.id, i]));
    const ranked = [];
    while (copy.items.length) ranked.push(copy.extractMax());
    return ranked;
  }

  /** Self-check used by the lab: the position map matches the array and every parent outranks its children. */
  valid() {
    return this.items.every((node, i) => {
      const positionOk = this.positions.get(node.id) === i;
      const parentOk =
        i === 0 || compare(this.items[Math.floor((i - 1) / 2)], node) >= 0;
      return positionOk && parentOk;
    });
  }
}
