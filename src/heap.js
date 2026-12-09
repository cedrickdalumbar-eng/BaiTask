/**
 * BaiTask priority engine: calculates task urgency and maintains a Max-Heap.
 * The array stores a complete binary tree in level order: parent = floor((i - 1)/2),
 * left = 2i + 1, right = 2i + 2. Every parent ranks at least as high as its children.
 * Complexity notes describe the heap algorithm with replay recording disabled;
 * recording copies the array at each step, adding time and memory overhead.
 */
// Integer hundredths avoid rounding errors when comparing priorities; weights sum to 100.
export const WEIGHTS = Object.freeze({
  difficulty: 25,
  importance: 35,
  deadline: 40,
});

export function localDate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// Convert calendar dates to UTC day numbers to avoid daylight-saving offsets.
function ordinal(dateString) {
  return Date.parse(dateString + "T00:00:00Z") / 86400000;
}

// No deadline is treated as infinitely far away.
export function daysRemaining(due, today = localDate()) {
  return due ? ordinal(due) - ordinal(today) : Infinity;
}

/**
 * Urgency = 0.25 × difficulty + 0.35 × importance + 0.40 × deadline score.
 * Deadline score = max(1, 10 - max(0, days remaining)); overdue and due-today tasks score 10.
 * For ratings from 1 to 10, the weighted result is also between 1 and 10.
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

// Store the task identity and calculated priority in a heap node.
export function makeNode(task, today = localDate()) {
  return {
    id: task.id,
    title: task.title,
    folderId: task.folderId,
    due: task.due || "",
    ...urgency(task, today),
  };
}

// Earlier deadlines win ties; a missing deadline is treated as the latest.
function compareDue(a, b) {
  if (a.due === b.due) return 0;
  const dueA = a.due || "9999-12-31";
  const dueB = b.due || "9999-12-31";
  return dueA < dueB ? 1 : -1;
}

function compareId(a, b) {
  if (a.id === b.id) return 0;
  return a.id < b.id ? 1 : -1;
}

// Positive means a outranks b: higher points, then earlier due date, then smaller ID.
export function compare(a, b) {
  return a.points - b.points || compareDue(a, b) || compareId(a, b);
}

export class MaxHeap {
  // The position map tracks task IDs for direct lookup; swaps keep it in sync.
  constructor(nodes = [], record = true) {
    this.items = [];
    this.positions = new Map();
    this.steps = [];
    this.record = record;
    if (nodes.length) this.build(nodes);
  }

  // Copy the array so the lab can replay past states without mutating the live heap.
  snapshot(message, active = []) {
    if (!this.record) return;
    this.steps.push({
      message,
      active,
      items: this.items.map((node) => ({ ...node })),
    });
  }

  begin(message) {
    this.steps = [];
    this.snapshot(message);
  }

  // Update both array entries and their position-map indexes together.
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

  // Sift up until the parent ranks at least as high as the node. O(log n).
  up(i) {
    while (i > 0) {
      const parent = Math.floor((i - 1) / 2);
      this.snapshot(`Compare child ${i} with parent ${parent}.`, [i, parent]);
      if (compare(this.items[i], this.items[parent]) <= 0) break;
      this.swap(i, parent);
      i = parent;
    }
  }

  // Sift down by swapping with the higher-ranked child until heap order is restored. O(log n).
  down(i) {
    const items = this.items;
    while (i < items.length) {
      const left = 2 * i + 1;
      const right = left + 1;
      let best = i;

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

      if (best === i) break;
      this.swap(i, best);
      i = best;
    }
  }

  // Bottom-up heapify starts at the last parent; leaves already satisfy heap order. O(n).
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

  // Append to preserve the complete tree shape, then sift up. O(log n).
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

  // Replace by ID, then repair upward for a priority increase or downward otherwise. O(log n).
  update(node) {
    const i = this.positions.get(node.id);
    if (i === undefined) return this.insert(node);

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
   * Remove by ID using the position map. Fill the gap with the last node to keep the tree complete,
   * then choose the repair direction by comparing with its parent. O(log n); null if absent.
   */
  remove(id) {
    const i = this.positions.get(id);
    if (i === undefined) return null;

    const removed = this.items[i];
    this.begin(`Remove ${removed.title} at index ${i}.`);
    const last = this.items.pop();
    this.positions.delete(id);

    if (i < this.items.length) {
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

  // The highest-priority task is always at index 0. O(1).
  peek() {
    return this.items[0] || null;
  }

  // Remove the root using the same removal logic. O(log n).
  extractMax() {
    return this.peek() ? this.remove(this.peek().id) : null;
  }

  // ID lookup uses the map rather than scanning the heap; returns an index or -1. Expected O(1).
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

  // Titles are not ordered by the heap, so scan all nodes for case-insensitive matches.
  // Returns matching array indexes in O(n) node checks.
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

  // Repeatedly extract the maximum from a copy, leaving the live heap intact. O(n log n).
  sorted() {
    const copy = new MaxHeap([], false);
    copy.items = this.items.map((node) => ({ ...node }));
    copy.positions = new Map(copy.items.map((node, i) => [node.id, i]));
    const ranked = [];
    while (copy.items.length) ranked.push(copy.extractMax());
    return ranked;
  }

  // Verify each node’s recorded index and parent-child priority rule.
  valid() {
    return this.items.every((node, i) => {
      const positionOk = this.positions.get(node.id) === i;
      const parentOk =
        i === 0 || compare(this.items[Math.floor((i - 1) / 2)], node) >= 0;
      return positionOk && parentOk;
    });
  }
}
