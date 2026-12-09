// Calendar is a view of unfinished tasks; completion never deletes task history.
export function calendarTasks(tasks, date) {
  return tasks
    .filter((task) => task.status !== "done" && task.due === date)
    .sort((a, b) => (a.time || "").localeCompare(b.time || ""));
}
