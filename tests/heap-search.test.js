// Tests for the heap's two search operations: find(id) and search(text).
// Run with: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { MaxHeap, makeNode } from '../src/heap.js';

const today = '2026-12-09';

// Small helper: a task node with a given id, title, deadline and ratings.
function node(id, title, due, difficulty = 5, importance = 5) {
  return makeNode({ id, title, folderId: 'school', due, difficulty, importance }, today);
}

// Four tasks with clearly different urgency, so the heap order is easy to predict.
function sampleHeap() {
  return new MaxHeap([
    node('a', 'Submit algorithm proposal', '2026-12-10', 8, 10),   // highest score, becomes the root
    node('b', 'Review for quiz',           '2026-12-12', 6, 8),
    node('c', 'Buy art supplies',          '2026-12-11', 2, 4),
    node('d', 'Review reading chapter',    '2026-12-30', 4, 3),
  ]);
}

test('find(id) returns the array index from the position map', () => {
  const heap = sampleHeap();
  assert.equal(heap.find('a'), 0);                       // the root
  for (const id of ['a', 'b', 'c', 'd']) {
    const index = heap.find(id);
    assert.equal(heap.items[index].id, id);              // the index really holds that task
  }
});

test('find(id) returns -1 for an ID that is not in the heap', () => {
  const heap = sampleHeap();
  assert.equal(heap.find('missing'), -1);
  assert.match(heap.steps.at(-1).message, /Not found/);
});

test('find(id) records a replay with the found node highlighted', () => {
  const heap = sampleHeap();
  const index = heap.find('c');
  const lastStep = heap.steps.at(-1);
  assert.deepEqual(lastStep.active, [index]);
  assert.match(lastStep.message, /Found at index/);
});

test('search(text) finds every matching title, ignoring case and spaces around the text', () => {
  const heap = sampleHeap();
  const matches = heap.search('  REVIEW ');
  const titles = matches.map(i => heap.items[i].title).sort();
  assert.deepEqual(titles, ['Review for quiz', 'Review reading chapter']);
});

test('search(text) checks every index once and highlights the matches at the end', () => {
  const heap = sampleHeap();
  const matches = heap.search('review');
  // One start step, one check per array index, one summary step.
  assert.equal(heap.steps.length, 1 + heap.items.length + 1);
  assert.deepEqual(heap.steps.at(-1).active, matches);
  assert.match(heap.steps.at(-1).message, /2 match\(es\) after 4 check\(s\)/);
});

test('search(text) returns no matches for unknown or empty text', () => {
  const heap = sampleHeap();
  assert.deepEqual(heap.search('zebra'), []);
  assert.deepEqual(heap.search(''), []);
  assert.deepEqual(heap.search('   '), []);
});

test('searching never changes the heap', () => {
  const heap = sampleHeap();
  const before = heap.items.map(n => n.id);
  heap.find('b');
  heap.search('review');
  heap.find('missing');
  assert.deepEqual(heap.items.map(n => n.id), before);
  assert(heap.valid());
});

test('find(id) stays correct after inserts, updates and removals move nodes around', () => {
  const heap = sampleHeap();
  heap.insert(node('e', 'Emergency project', today, 10, 10));   // jumps to the root
  assert.equal(heap.find('e'), 0);
  heap.remove('a');                                              // removing a node shifts others
  heap.update(node('d', 'Review reading chapter', today, 10, 10));
  for (const id of ['b', 'c', 'd', 'e']) {
    assert.equal(heap.items[heap.find(id)].id, id);
  }
  assert.equal(heap.find('a'), -1);                              // removed task is gone
  assert(heap.valid());
});
