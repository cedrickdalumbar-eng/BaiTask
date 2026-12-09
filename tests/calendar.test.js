import test from "node:test";
import assert from "node:assert/strict";
import { calendarTasks } from "../src/calendar.js";
const due = "2026-12-09";
test("calendar shows unfinished tasks on the selected date in time order", () => {
  const tasks = [
    { id: "b", due, time: "15:00", status: "progress" },
    { id: "a", due, time: "09:00", status: "todo" },
    { id: "c", due, time: "08:00", status: "done" },
    { id: "d", due: "2026-12-10", time: "07:00", status: "todo" },
  ];
  assert.deepEqual(
    calendarTasks(tasks, due).map((t) => t.id),
    ["a", "b"],
  );
  assert.deepEqual(
    tasks.map((t) => t.id),
    ["b", "a", "c", "d"],
  );
});
test("completion hides a task and reopening restores it without deleting memories", () => {
  const task = { id: "a", due, time: "", status: "todo", memory: ["photo"] };
  const tasks = [task];
  assert.equal(calendarTasks(tasks, due).length, 1);
  task.status = "done";
  assert.equal(calendarTasks(tasks, due).length, 0);
  assert.equal(tasks.length, 1);
  assert.deepEqual(task.memory, ["photo"]);
  task.status = "todo";
  assert.equal(calendarTasks(tasks, due)[0], task);
});
