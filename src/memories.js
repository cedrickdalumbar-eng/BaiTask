// Combine visible task memories and standalone entries, newest first.
export function galleryEntries(state) {
  return [
    ...state.tasks
      .filter(
        (t) => !t.memoryHidden && (t.status === "done" || t.memory.length),
      )
      .map((t) => ({
        id: t.id,
        title: t.title,
        photos: t.memory,
        date: t.completedAt || t.createdAt,
        task: true,
      })),
    ...(state.memories || []).map((m) => ({ ...m, task: false })),
  ].sort((a, b) => b.date.localeCompare(a.date));
}
// Removing a task memory hides its gallery entry without deleting the task or its reference photos.
export function removeGalleryEntry(state, id, task) {
  if (task) {
    const t = state.tasks.find((t) => t.id === id);
    if (t) {
      t.memory = [];
      t.memoryHidden = true;
    }
  } else state.memories = (state.memories || []).filter((m) => m.id !== id);
}
// Saving task photos restores the entry if it was previously hidden.
export function saveTaskMemory(state, id, images) {
  const t = state.tasks.find((t) => t.id === id);
  if (t) {
    t.memory = [...images];
    t.memoryHidden = false;
  }
}
