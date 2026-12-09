// Select unfinished tasks for the requested date and order them by scheduled time.
export function calendarTasks(tasks, date) {
  return tasks
    .filter((task) => task.status !== "done" && task.due === date)
    .sort((a, b) => (a.time || "").localeCompare(b.time || ""));
}
