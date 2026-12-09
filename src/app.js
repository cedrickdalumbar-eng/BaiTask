/**
 * app.js
 * ------
 * The user interface of BaiTask. It holds the app state, draws every page
 * (Overview, All tasks, My folders, Calendar, Memories, Max-Heap lab, Customize)
 * and connects the task list to the Max-Heap in heap.js.
 *
 * How the pieces fit together
 *   state       folders, tasks, memories and settings, saved in IndexedDB (store.js)
 *   heap        a MaxHeap holding every unfinished task (heap.js)
 *   syncTask()  after any task change, applies the matching heap operation
 *   render()    redraws the sidebar, top bar and the current page
 *   action()    click router for every data-action button
 *
 * Heap searches in the Max-Heap lab (end of this file)
 *   "Search heap" box  -> heap.search(text)  scans the array, O(n)
 *   "Locate" buttons   -> heap.find(id)      one position-map lookup, O(1)
 */
import {
  galleryEntries,
  removeGalleryEntry,
  saveTaskMemory,
} from "./memories.js";
import { calendarTasks } from "./calendar.js";
import {
  createDecor,
  normalizeWallpaper,
  normalizeTransforms,
  normalizeSticker,
} from "./decor.js";
import { MaxHeap, makeNode, urgency, localDate, WEIGHTS } from "./heap.js";
import { uid, presets, sample, load, save, imageData } from "./store.js";
const $ = (s) => document.querySelector(s),
  esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
const attr = esc,
  safeImage = (s) =>
    typeof s === "string" &&
    /^data:image\/(png|jpeg|webp|gif|avif|bmp);base64,[A-Za-z0-9+/=]+$/.test(s)
      ? s
      : "",
  color = (s) => (/^#[0-9a-f]{6}$/i.test(s) ? s : "#e4d9f8");
const fmt = (s) =>
  s
    ? new Date(s + "T00:00:00").toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "No deadline";
const statusNames = {
  todo: "To do",
  progress: "In progress",
  done: "Completed",
};
let state,
  heap,
  heapDate = localDate(),
  view = "home",
  folderFilter = "",
  statusFilter = "active",
  search = "",
  sort = "urgency",
  treeMode = false,
  month = new Date(),
  step = -1,
  playTimer = null,
  toastTimer = null,
  writeQueue = Promise.resolve();
const modal = $("#modal");
let previewOrigin = null;
let heapQuery = ""; // text typed in the Max-Heap lab's "Find in heap" box
function previewPage(v) {
  stopPlay();
  if (!previewOrigin)
    previewOrigin = { view, folderFilter, statusFilter, search };
  view = v;
  folderFilter = "";
  statusFilter = "active";
  search = "";
  sidebar();
  topbar();
  renderContent();
}
function restorePreview() {
  if (previewOrigin) {
    ({ view, folderFilter, statusFilter, search } = previewOrigin);
    previewOrigin = null;
    render();
  }
}
const decor = createDecor({
  below: $("#stickers-below"),
  above: $("#stickers-above"),
  onPreview: previewPage,
  onExit: restorePreview,
  wall: $("#wallpaper"),
  stickers: $("#stickers"),
  shell: $(".shell"),
  editor: $("#decor-editor"),
  onSave: (layout) => {
    Object.assign(state.settings, layout);
    persist();
    render();
    notify("Decoration layout saved.");
  },
});
function notify(msg) {
  $("#toast").textContent = msg;
  $("#toast").classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("#toast").classList.remove("show"), 3200);
}
function persist() {
  const snapshot = structuredClone(state);
  writeQueue = writeQueue.catch(() => {}).then(() => save(snapshot));
  writeQueue.catch((e) => notify("Could not save: " + e.message));
  return writeQueue;
}
// ----- Heap bridge: keeps the heap in step with the task list -----
function stopPlay() {
  if (playTimer) {
    clearInterval(playTimer);
    playTimer = null;
  }
}
function remember() {
  stopPlay();
  step = heap.steps.length - 1;
}
// Rebuilds the heap from every unfinished task (bottom-up heapify, O(n)).
function rebuild() {
  heapDate = localDate();
  heap = new MaxHeap();
  heap.build(
    state.tasks
      .filter((t) => t.status !== "done")
      .map((t) => makeNode(t, heapDate)),
  );
  remember();
}
// Urgency depends on today's date, so the heap is rebuilt when the date changes.
function refreshDate() {
  if (heapDate !== localDate()) rebuild();
}
// After a task changes: creating or reopening inserts it, editing updates it in place,
// and completing or deleting removes it (each O(log n)).
function syncTask(old, t) {
  refreshDate();
  if (!t || t.status === "done") {
    if (old && old.status !== "done") {
      heap.remove(old.id);
      remember();
    }
  } else if (!old || old.status === "done") {
    heap.insert(makeNode(t, heapDate));
    remember();
  } else {
    heap.update(makeNode(t, heapDate));
    remember();
  }
}
function taskBy(id) {
  return state.tasks.find((t) => t.id === id);
}
function folderBy(id) {
  return state.folders.find((f) => f.id === id);
}
function active() {
  return state.tasks.filter((t) => t.status !== "done");
}
function dueText(t) {
  const d = urgency(t, heapDate).days;
  return d === Infinity
    ? "No deadline"
    : d < 0
      ? `${-d}d overdue`
      : d === 0
        ? "Due today"
        : d === 1
          ? "Due tomorrow"
          : `${d} days left`;
}
function applyTheme() {
  const s = state.settings,
    r = document.documentElement;
  for (const [k, v] of Object.entries({
    bg: s.background,
    surface: s.surface,
    accent: s.accent,
    ink: s.text,
  }))
    r.style.setProperty("--" + k, color(v));
  const a = color(s.accent)
    .slice(1)
    .match(/../g)
    .map((x) => parseInt(x, 16));
  r.style.setProperty(
    "--on-accent",
    a[0] * 0.299 + a[1] * 0.587 + a[2] * 0.114 > 150 ? "#22202a" : "#fff",
  );
  r.style.setProperty("--workspace-opacity", `${s.workspaceOpacity}%`);
  decor.render(s, view);
}
const navs = [
  ["home", "⌂", "Overview"],
  ["tasks", "☑", "All tasks"],
  ["folders", "▰", "My folders"],
  ["calendar", "▦", "Calendar"],
  ["memories", "♡", "Memories"],
  ["heap", "", "Max-Heap lab"],
  ["settings", "⚙", "Customize"],
];
function go(v, f = "") {
  stopPlay();
  view = v;
  folderFilter = f;
  statusFilter = v === "tasks" ? "active" : "all";
  search = "";
  render();
  window.scrollTo({ top: 0, behavior: "instant" });
}
function sidebar() {
  const count = active().length;
  $("#sidebar").innerHTML =
    `<div class="brand"><span class="brand-mark" aria-hidden="true"><svg viewBox="0 0 64 64" width="32" height="32" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M16 15h32a5 5 0 0 1 5 5v21a5 5 0 0 1-5 5H30L19 54v-8h-3a5 5 0 0 1-5-5V20a5 5 0 0 1 5-5Z"/><path d="m23 30 7 7 13-14"/></svg></span><strong>BaiTask</strong></div><div class="nav-label">WORKSPACE</div>${navs
      .slice(0, 5)
      .map(
        ([v, i, n]) =>
          `<button class="nav ${view === v && !folderFilter ? "active" : ""}" data-go="${v}"><span class="nicon">${i}</span>${n}${v === "tasks" ? `<span class="count">${count}</span>` : ""}</button>`,
      )
      .join(
        "",
      )}<div class="nav-label">YOUR FOLDERS <button class="plain" data-action="new-folder" aria-label="Add folder">+</button></div>${state.folders.map((f) => `<button class="nav folder-nav ${folderFilter === f.id && view === "tasks" ? "active" : ""}" data-folder="${attr(f.id)}"><span class="nicon">${esc(f.icon)}</span>${esc(f.name)}</button>`).join("")}<div class="nav-label">TOOLS</div>${navs
      .slice(5)
      .map(
        ([v, i, n]) =>
          `<button class="nav ${view === v ? "active" : ""}" data-go="${v}"><span class="nicon">${i}</span>${n}</button>`,
      )
      .join(
        "",
      )}<div class="sidebar-note"><strong>✧ Make today count.</strong> Small steps are still steps.</div>`;
}
function topbar() {
  const label =
    folderFilter && view === "tasks"
      ? folderBy(folderFilter)?.name
      : navs.find((n) => n[0] === view)?.[2];
  $("#topbar").innerHTML =
    `<div class="crumb">Workspace / <strong>${esc(label)}</strong></div><div class="top-actions"><input id="global-search" class="search" placeholder="⌕ Find a task…" aria-label="Search tasks" value="${attr(search)}"><button class="primary" data-action="new-task">＋ New task</button><span class="avatar" title="${attr(state.settings.name)}">${esc((state.settings.name || "S")[0].toUpperCase())}</span></div>`;
}
// ----- Pages and page helpers (one render function per sidebar screen) -----
function heading(title, sub, actions = "") {
  return `<div class="page-head"><div><div class="eyebrow">Your workspace</div><h1>${title}</h1><p class="sub">${sub}</p></div><div class="actions">${actions}</div></div>`;
}
function folderCards() {
  return `<div class="folder-grid">${state.folders.map((f) => `<div class="folder" style="--folder:${color(f.color)}" role="button" tabindex="0" data-folder="${attr(f.id)}">${safeImage(f.cover) ? `<img class="folder-cover" src="${f.cover}" alt="">` : `<span class="folder-emoji">${esc(f.icon)}</span>`}<button class="folder-edit" data-edit-folder="${attr(f.id)}" aria-label="Edit ${attr(f.name)}">•••</button><span class="folder-title">${esc(f.name)}</span><small>${active().filter((t) => t.folderId === f.id).length} active · ${state.tasks.filter((t) => t.folderId === f.id).length} total</small></div>`).join("")}<button class="folder-add" data-action="new-folder">＋ Create a folder</button></div>`;
}
function taskCard(t) {
  const f = folderBy(t.folderId),
    u = urgency(t, heapDate),
    done = t.status === "done";
  return `<article class="task ${done ? "done" : ""}"><button class="check ${done ? "done" : ""}" data-toggle="${attr(t.id)}" aria-label="${done ? "Reopen" : "Complete"} ${attr(t.title)}">${done ? "✓" : ""}</button><div><button class="task-title" data-task="${attr(t.id)}">${esc(t.icon)} ${esc(t.title)}</button><div class="task-meta"><span class="tag">${esc(f?.icon || "▱")} ${esc(f?.name || "Unfiled")}</span><span class="${!done && u.days < 0 ? "warning" : ""}">${esc(done ? "Completed" : dueText(t))}</span>${t.time ? `<span>${esc(t.time)}</span>` : ""}${t.status === "progress" ? "<span>• In progress</span>" : ""}${t.checklist.length ? `<span>☑ ${t.checklist.filter((c) => c.done).length}/${t.checklist.length}</span>` : ""}${t.memory.length ? `<span>♡ ${t.memory.length}</span>` : ""}</div></div><div class="row">${safeImage(t.cover) ? `<img class="task-cover" src="${t.cover}" alt="">` : ""}${done ? `<button class="small" data-memory="${attr(t.id)}">♡ Photos</button>` : `<div class="score ${u.score >= 8 ? "high" : u.score >= 6 ? "mid" : ""}">${u.score.toFixed(2)}<small>urgency</small></div>`}</div></article>`;
}
const taskList = (ts) =>
  ts.length
    ? `<div class="task-list">${ts.map(taskCard).join("")}</div>`
    : '<div class="empty">Nothing here yet. Make a little room for something new ✿</div>';
function home() {
  const max = heap.peek(),
    done = state.tasks.filter((t) => t.status === "done").length,
    total = state.tasks.length,
    ranked = heap.sorted().map((n) => taskBy(n.id));
  return `<section class="hero"><div><div class="eyebrow">${esc(new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }))}</div><h1>Hello, ${esc(state.settings.name)}!</h1><p>Plan gently, prioritize wisely, and make memories along the way.</p></div></section><div class="stats"><div class="stat"><small>✧ Active tasks</small><div class="value">${active().length}</div></div><div class="stat"><small>◷ Due today / overdue</small><div class="value">${active().filter((t) => urgency(t, heapDate).days <= 0).length}</div></div><div class="stat"><small>♡ Completed</small><div class="value">${done}</div></div></div><section class="section"><div class="section-head"><h2>My folders</h2><button class="plain" data-go="folders">View all →</button></div>${folderCards()}</section><div class="columns section"><section><div class="section-head"><h2>Up next · priority order</h2><button class="plain" data-go="tasks">All tasks →</button></div>${taskList(ranked.slice(0, 6))}</section><section><div class="section-head"><h2>Focus first</h2></div><div class="priority-box"><span class="eyebrow">Max-Heap root</span>${max ? `<div class="big">${max.score.toFixed(2)} <small>/ 10</small></div><h3>${esc(max.title)}</h3><p class="muted">${esc(dueText(taskBy(max.id)))} · highest urgency</p><button class="primary" data-task="${attr(max.id)}">Open task</button>` : "<p>No active tasks. Time to rest!</p>"}<button class="small" data-go="heap">Explore heap ↗</button></div><div class="panel section"><h3>Your progress</h3><div class="progress-track"><i style="width:${total ? (done / total) * 100 : 0}%"></i></div><small>${done} of ${total} tasks completed</small></div></section></div>`;
}
function filteredTasks() {
  let list = state.tasks.filter(
    (t) =>
      (!folderFilter || t.folderId === folderFilter) &&
      (statusFilter === "all" ||
        (statusFilter === "active"
          ? t.status !== "done"
          : t.status === statusFilter)) &&
      (!search ||
        `${t.title} ${t.description} ${folderBy(t.folderId)?.name || ""}`
          .toLowerCase()
          .includes(search.toLowerCase())),
  );
  if (sort === "urgency") {
    const rank = new Map(heap.sorted().map((n, i) => [n.id, i]));
    list.sort((a, b) => (rank.get(a.id) ?? 1e9) - (rank.get(b.id) ?? 1e9));
  } else if (sort === "due")
    list.sort(
      (a, b) =>
        (a.due || "9999").localeCompare(b.due || "9999") ||
        a.time.localeCompare(b.time),
    );
  else list.sort((a, b) => a.title.localeCompare(b.title));
  return list;
}
function tasks() {
  const f = folderBy(folderFilter),
    list = filteredTasks();
  return (
    heading(
      f ? `${esc(f.icon)} ${esc(f.name)}` : "All tasks",
      "Your tasks, in a way that feels right for you.",
      f ? `<button data-edit-folder="${attr(f.id)}">Edit folder</button>` : "",
    ) +
    `<div class="toolbar"><select id="filter-status" aria-label="Filter status">${[
      ["active", "Active tasks"],
      ["all", "All statuses"],
      ["todo", "To do"],
      ["progress", "In progress"],
      ["done", "Completed"],
    ]
      .map(
        ([v, n]) =>
          `<option value="${v}" ${statusFilter === v ? "selected" : ""}>${n}</option>`,
      )
      .join(
        "",
      )}</select><select id="filter-folder" aria-label="Filter folder"><option value="">All folders</option>${state.folders.map((f) => `<option value="${attr(f.id)}" ${folderFilter === f.id ? "selected" : ""}>${esc(f.name)}</option>`).join("")}</select><select id="sort-tasks" aria-label="Sort tasks"><option value="urgency" ${sort === "urgency" ? "selected" : ""}>Highest urgency</option><option value="due" ${sort === "due" ? "selected" : ""}>Deadline</option><option value="title" ${sort === "title" ? "selected" : ""}>Name A–Z</option></select><button data-action="tree-toggle" class="${treeMode ? "primary" : ""}">${treeMode ? "☰ List view" : "♧ Heap tree view"}</button><span class="muted">${list.length} task(s)</span></div>${treeMode ? `<div class="panel"><h3>Optional heap view · all active tasks</h3>${tree(heap.items)}<button class="small" data-go="heap">Open algorithm lab →</button></div><div class="section">${taskList(list)}</div>` : taskList(list)}`
  );
}
function calendar() {
  const y = month.getFullYear(),
    m = month.getMonth(),
    first = new Date(y, m, 1),
    start = new Date(y, m, 1 - first.getDay()),
    today = localDate();
  let cells = "";
  for (let i = 0; i < 42; i++) {
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    const ds = localDate(d),
      ts = calendarTasks(state.tasks, ds);
    cells += `<div class="day ${d.getMonth() !== m ? "out" : ""} ${ds === today ? "today" : ""}"><button class="day-num" data-date="${ds}" aria-label="Add task on ${ds}">${d.getDate()}</button>${ts.map((t) => `<button class="cal-task" data-task="${attr(t.id)}" title="${attr(t.title)}">${t.time ? esc(t.time) + " " : ""}${esc(t.title)}</button>`).join("")}</div>`;
  }
  return (
    heading(
      "Calendar",
      "See upcoming and unfinished tasks by due date. Click a date to add a task.",
    ) +
    `<div class="panel"><div class="section-head"><h2>${esc(month.toLocaleDateString(undefined, { month: "long", year: "numeric" }))}</h2><div class="actions"><button class="small" data-action="prev-month">‹</button><button class="small" data-action="today-month">Today</button><button class="small" data-action="next-month">›</button></div></div><div class="calendar">${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => `<div class="weekday">${d}</div>`).join("")}${cells}</div></div>`
  );
}
function memories() {
  const items = galleryEntries(state);
  return (
    heading(
      "Memories",
      "Keep photos of your accomplishments and favorite moments.",
      `<button class="primary" data-action="new-memory">＋ Add memory</button>`,
    ) +
    (items.length
      ? `<div class="memory-grid">${items.map((m) => `<article class="memory-card">${safeImage(m.photos[0]) ? `<img class="cover" src="${m.photos[0]}" alt="Memory from ${attr(m.title)}">` : '<div class="placeholder">♡</div>'}<h3>${esc(m.title)}</h3><p>${esc(new Date(m.date).toLocaleDateString())} · ${m.photos.length} photo(s)</p><div class="actions"><button class="small" ${m.task ? "data-memory" : "data-standalone-memory"}="${attr(m.id)}">${m.photos.length ? "Edit gallery" : "＋ Add photos"}</button><button class="small danger" ${m.task ? "data-remove-task-memory" : "data-remove-memory"}="${attr(m.id)}">Remove memory</button></div></article>`).join("")}</div>`
      : '<div class="empty">Add a memory or complete a task to start your gallery.</div>')
  );
}
function chooseMemory() {
  const done = state.tasks.filter(
    (t) => t.status === "done" || t.memory.length,
  );
  showModal(
    `<div class="modal-head"><h2>Add memory</h2><button class="plain" data-action="close">✕</button></div><div class="fields"><button id="new-standalone" class="primary">Create a personal memory</button>${done.length ? `<label>Or choose a completed task<select id="memory-task">${done.map((t) => `<option value="${attr(t.id)}">${esc(t.title)}</option>`).join("")}</select></label><button id="choose-task-memory">Add photos to task</button>` : ""}</div>`,
  );
  $("#new-standalone").onclick = () => memoryModal(null);
  if (done.length)
    $("#choose-task-memory").onclick = () =>
      memoryModal(taskBy($("#memory-task").value));
}
function removeMemory(id, task) {
  if (
    !confirm(
      task
        ? "Remove this memory and its documentation photos? The task itself will be kept."
        : "Delete this memory and its photos?",
    )
  )
    return;
  removeGalleryEntry(state, id, task);
  persist();
  render();
  notify("Memory removed.");
}
// ----- Max-Heap lab -----
// Draws heap nodes as an SVG binary tree. highlight = array indexes to outline.
function tree(nodes, highlight = []) {
  if (!nodes.length)
    return '<div class="empty">Heap is empty — no active tasks.</div>';
  const levels = Math.floor(Math.log2(nodes.length)) + 1,
    bottom = 2 ** (levels - 1),
    w = Math.max(650, bottom * 122),
    h = levels * 115 + 14;
  const pos = (i) => {
    const l = Math.floor(Math.log2(i + 1)),
      offset = i - (2 ** l - 1);
    return [(w * (offset + 0.5)) / 2 ** l, l * 115 + 48];
  };
  let lines = "",
    boxes = "";
  nodes.forEach((n, i) => {
    const [x, y] = pos(i);
    if (i) {
      const [px, py] = pos(Math.floor((i - 1) / 2));
      lines += `<line class="edge" x1="${px}" y1="${py + 36}" x2="${x}" y2="${y - 36}"/>`;
    }
    const f = folderBy(n.folderId),
      title = n.title.length > 16 ? n.title.slice(0, 14) + "…" : n.title;
    boxes += `<g data-task="${attr(n.id)}" tabindex="0" role="button" aria-label="${attr(n.title)} urgency ${n.score.toFixed(2)}"><title>${esc(n.title)} · ${n.score.toFixed(2)}</title><rect class="node ${i === 0 ? "root" : ""} ${highlight.includes(i) ? "active" : ""}" x="${x - 55}" y="${y - 36}" width="110" height="72" rx="12"/><text x="${x}" y="${y - 17}" text-anchor="middle" font-size="10">${i === 0 ? "ROOT · 0" : "INDEX " + i}</text><text x="${x}" y="${y + 5}" text-anchor="middle" font-size="20" font-weight="800">${n.score.toFixed(2)}</text><text x="${x}" y="${y + 19}" text-anchor="middle" font-size="10">${esc(title)}</text><text x="${x}" y="${y + 31}" text-anchor="middle" font-size="9">${esc((f?.name || "Unfiled").slice(0, 17))}</text></g>`;
  });
  return `<div class="tree-scroll"><svg class="heap-svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="Max-Heap binary tree">${lines}${boxes}</svg></div>`;
}
// Builds the lab page: live stats, find box, replay controls, tree, array, operation log and urgency table.
function heapLab() {
  const snaps = heap.steps,
    s = snaps[step] || {
      items: heap.items,
      active: [],
      message: "Heap ready.",
    },
    root = heap.peek();
  return (
    heading(
      "Max-Heap lab",
      "See the real data structure behind your task priorities.",
      `<button data-action="rebuild">↻ Build heap</button><button class="primary" data-action="extract" ${root ? "" : "disabled"}>✓ Complete highest</button>`,
    ) +
    `<div class="stats"><div class="stat"><small>Live root · maximum</small><div class="value">${root ? root.score.toFixed(2) : "—"}</div></div><div class="stat"><small>Active nodes</small><div class="value">${heap.items.length}</div></div><div class="stat"><small>Live invariant</small><div class="value">${heap.valid() ? "✓ Valid" : "Invalid"}</div><small>Parent ≥ children (with tie rule)</small></div></div><section class="panel section"><div class="section-head"><h2>Binary tree · operation replay</h2><span class="pill">Step ${Math.max(0, step + 1)} / ${snaps.length}</span></div><div class="toolbar"><button class="small" data-action="first-step">|‹</button><button class="small" data-action="prev-step">‹ Prev</button><button class="small primary" data-action="play">${playTimer ? "❚❚ Pause" : "▶ Replay"}</button><button class="small" data-action="next-step">Next ›</button><button class="small" data-action="last-step">Live / last</button></div><div class="toolbar"><input id="heap-query" class="search" placeholder="Find in heap by title…" aria-label="Find a task in the heap" value="${attr(heapQuery)}"><button class="small primary" data-action="heap-search">Search heap</button></div><div class="score-preview" id="step-message">${esc(s.message)}</div>${tree(s.items, s.active)}<div class="section-head" style="margin-top:14px"><h3>Underlying array (level order)</h3></div><div class="array">${s.items.map((n, i) => `<div class="array-cell ${s.active.includes(i) ? "highlight" : ""}"><small>[${i}]</small><strong>${n.score.toFixed(2)}</strong><span>${esc(n.title)}</span></div>`).join("") || "<small>Empty array</small>"}</div><details open><summary>Operation log · comparisons and swaps</summary><ol class="log">${snaps.map((x, i) => `<li class="${i === step ? "current" : ""}" data-step="${i}">${i + 1}. ${esc(x.message)}</li>`).join("")}</ol></details></section><div class="columns"><section class="panel"><h2>Urgency breakdown · live</h2><p class="form-hint">D = difficulty, I = importance, L = deadline score. Ranked by extracting from a copy of the heap.</p><div class="table-wrap"><table class="heap-table"><thead><tr><th>Task</th><th>D</th><th>I</th><th>Days</th><th>L</th><th>U</th><th>Find</th></tr></thead><tbody>${heap
      .sorted()
      .map(
        (n) =>
          `<tr><td><button class="plain" data-task="${attr(n.id)}">${esc(n.title)}</button></td><td>${n.difficulty}</td><td>${n.importance}</td><td>${Number.isFinite(n.days) ? n.days : "—"}</td><td>${n.deadline}</td><td><strong>${n.score.toFixed(2)}</strong></td><td><button class="small" data-locate="${attr(n.id)}">Locate</button></td></tr>`,
      )
      .join(
        "",
      )}</tbody></table></div></section><section class="panel"><h2>How it works</h2><p><strong>U = ${(WEIGHTS.difficulty / 100).toFixed(2)}D + ${(WEIGHTS.importance / 100).toFixed(2)}I + ${(WEIGHTS.deadline / 100).toFixed(2)}L</strong></p></section></div>`
  );
}
function settings() {
  const s = state.settings;
  return (
    heading(
      "Make it yours ✧",
      "A little personality for your everyday workspace.",
      `<button class="primary" data-action="edit-decor">✧ Drag & arrange decorations</button>`,
    ) +
    `<div class="settings-layout"><div><section class="panel"><div class="setting-title"><h2>Your profile</h2><p>Change the name on your dashboard.</p></div><label for="profile-name">Display name</label><input id="profile-name" maxlength="40" value="${attr(s.name)}"></section><section class="panel"><div class="setting-title"><h2>Color studio</h2><p>Pick a palette or mix your own colors.</p></div><div class="theme-grid">${Object.entries(
      presets,
    )
      .map(
        ([name, p]) =>
          `<button class="theme-tile" data-preset="${name}"><span class="swatches">${Object.values(
            p,
          )
            .map((c) => `<i style="background:${c}"></i>`)
            .join("")}</span>${name}</button>`,
      )
      .join("")}</div><div class="fields section">${[
      ["background", "Page background"],
      ["surface", "Cards and panels"],
      ["accent", "Accent and buttons"],
      ["text", "Text color"],
    ]
      .map(
        ([k, n]) =>
          `<div class="color-field"><input type="color" id="theme-${k}" data-theme="${k}" value="${color(s[k])}"><label for="theme-${k}">${n}</label><small>${esc(s[k])}</small></div>`,
      )
      .join(
        "",
      )}</div><button class="small" data-action="reset-colors">Reset colors</button></section><section class="panel"><div class="setting-title"><h2>Workspace opacity</h2><p>Adjust the visibility of cards, panels and the sidebar. Text stays readable.</p></div><label for="workspace-opacity">Opacity · <span id="workspace-opacity-value">${s.workspaceOpacity}%</span></label><input type="range" id="workspace-opacity" min="0" max="100" value="${s.workspaceOpacity}"></section></div><div><section class="panel"><div class="setting-title"><h2>Background image</h2><p>Upload a photo, pattern, or illustration. Adjust visibility, zoom, rotation, flips and position in the layout editor.</p></div>${safeImage(s.wallpaper) ? `<img src="${s.wallpaper}" alt="Current wallpaper" style="width:100%;height:115px;object-fit:cover;object-position:${normalizeWallpaper(s).wallX}% ${normalizeWallpaper(s).wallY}%;border-radius:12px">` : ""}<input type="file" id="wall-upload" accept="image/*"><label for="wall-opacity" style="margin-top:12px">Opacity · <span id="opacity-value">${s.wallOpacity}%</span></label><input type="range" id="wall-opacity" min="0" max="100" value="${s.wallOpacity}"><div class="actions section"><button class="small" data-action="edit-wall" ${s.wallpaper ? "" : "disabled"}>↔ Drag background</button><button class="small" data-action="remove-wall">Remove wallpaper</button></div></section><section class="panel"><div class="setting-title"><h2>Sticker corner</h2><p>Use transparent PNG cutouts to decorate your screen. Drag, rotate, flip, set a layer and choose which pages show each sticker.</p></div><input id="sticker-upload" type="file" accept="image/*" multiple>${s.stickers
      .map(
        (x, i) =>
          `<div class="sticker-setting"><img src="${safeImage(x.src)}" alt="Sticker ${i + 1}"><div>${[
            ["x", "Horizontal", 0, 100],
            ["y", "Vertical", 0, 100],
            ["size", "Size", 30, 300],
          ]
            .map(
              ([k, n, min, max]) =>
                `<label>${n} · <span data-sticker-label="${i}-${k}">${x[k]}</span><input type="range" aria-label="Sticker ${i + 1} ${n}" data-sticker="${i}" data-prop="${k}" min="${min}" max="${max}" value="${x[k]}"></label>`,
            )
            .join(
              "",
            )}</div><button class="small" data-remove-sticker="${i}" aria-label="Remove sticker ${i + 1}">×</button></div>`,
      )
      .join(
        "",
      )}<button class="small" data-action="edit-stickers" ${s.stickers.length ? "" : "disabled"}>↔ Drag stickers</button><p class="form-hint">Stickers only capture clicks in the layout editor. Use the layout editor to preview individual pages. Images are resized on upload.</p></section></div></div>`
  );
}
function foldersPage() {
  return (
    heading(
      "My folders",
      "Create colorful spaces for your subjects, work, or life.",
      `<button data-action="tree-toggle">${treeMode ? "▰ Folder cards" : "♧ Priority tree"}</button><button data-action="new-folder" class="primary">＋ Folder</button>`,
    ) +
    (treeMode
      ? `<section class="panel"><h2>Priority tree across folders</h2><p class="form-hint">Each node is an active task with its folder name. The most urgent task is at the root. This is the actual heap, not a sorted folder hierarchy.</p>${tree(heap.items)}<button class="small" data-go="heap">Open Max-Heap lab →</button></section><div class="section">${folderCards()}</div>`
      : folderCards())
  );
}
// ----- Rendering and modals -----
// Draws the page for the current view into #content.
function renderContent() {
  refreshDate();
  decor.render(state.settings, view);
  $("#content").innerHTML = (
    {
      home,
      tasks,
      folders: foldersPage,
      calendar,
      memories,
      heap: heapLab,
      settings,
    }[view] || home
  )();
}
function render() {
  refreshDate();
  applyTheme();
  sidebar();
  topbar();
  renderContent();
}
function showModal(html) {
  modal.innerHTML = html;
  if (!modal.open) modal.showModal();
}
function closeModal() {
  modal.close();
}
function imgChips(arr, type) {
  return `<div class="images">${arr.map((s, i) => (safeImage(s) ? `<div class="image-chip"><img src="${s}" alt="${type} photo ${i + 1}"><button type="button" data-rm-img="${type}:${i}" aria-label="Remove photo">×</button></div>` : "")).join("")}</div>`;
}
function formFolder(f) {
  const editing = !!f;
  let cover = f?.cover || "";
  showModal(
    `<div class="modal-head"><h2>${editing ? "Edit folder" : "New folder"}</h2><button data-action="close" class="plain" aria-label="Close">✕</button></div><form id="folder-form"><div class="fields"><div><label>Folder name<input name="name" required maxlength="60" value="${attr(f?.name || "")}"></label></div><div class="two"><label>Icon / emoji<input name="icon" maxlength="12" value="${attr(f?.icon || "📁")}"></label><label>Folder color<input name="color" type="color" value="${color(f?.color || "#e4d9f8")}"></label></div><div><label>Cover picture (optional)<input type="file" id="folder-cover" accept="image/*"></label><div id="folder-cover-preview">${imgChips(cover ? [cover] : [], "folder")}</div></div></div><div class="modal-foot">${editing ? '<button type="button" class="danger" id="delete-folder">Delete folder</button>' : ""}<button type="button" data-action="close">Cancel</button><button class="primary" type="submit">Save folder</button></div></form>`,
  );
  const preview = () =>
    ($("#folder-cover-preview").innerHTML = imgChips(
      cover ? [cover] : [],
      "folder",
    ));
  $("#folder-cover").onchange = async (e) => {
    const btn = $("#folder-form [type=submit]");
    btn.disabled = true;
    try {
      if (e.target.files[0]) {
        cover = await imageData(e.target.files[0]);
        if (btn.isConnected) preview();
      }
    } catch (e) {
      notify(e.message);
    } finally {
      btn.disabled = false;
    }
  };
  $("#folder-cover-preview").onclick = (e) => {
    if (e.target.closest("[data-rm-img]")) {
      cover = "";
      preview();
    }
  };
  $("#folder-form").onsubmit = (e) => {
    e.preventDefault();
    const v = new FormData(e.target),
      name = v.get("name").trim();
    if (!name) return notify("Enter a folder name.");
    const next = {
      id: f?.id || uid(),
      name,
      icon: v.get("icon").trim() || "📁",
      color: v.get("color"),
      cover,
    };
    if (editing)
      state.folders = state.folders.map((x) => (x.id === f.id ? next : x));
    else state.folders.push(next);
    persist();
    closeModal();
    render();
    notify("Folder saved.");
  };
  if (editing)
    $("#delete-folder").onclick = () => {
      if (!confirm("Delete this folder? Its tasks will be kept as Unfiled."))
        return;
      state.folders = state.folders.filter((x) => x.id !== f.id);
      state.tasks.forEach((t) => {
        if (t.folderId === f.id) t.folderId = "";
      });
      if (folderFilter === f.id) folderFilter = "";
      rebuild();
      persist();
      closeModal();
      render();
      notify("Folder deleted; tasks kept.");
    };
}
function formTask(t = null, date = "") {
  const editing = !!t,
    base = t || {
      id: uid(),
      title: "",
      folderId: folderFilter,
      due: date || localDate(),
      time: "",
      difficulty: 5,
      importance: 5,
      status: "todo",
      description: "",
      icon: "",
      cover: "",
      photos: [],
      memory: [],
      checklist: [],
      completedAt: null,
      createdAt: new Date().toISOString(),
    };
  let cover = base.cover,
    photos = [...base.photos],
    checks = structuredClone(base.checklist);
  showModal(
    `<div class="modal-head"><h2>${editing ? "Task details" : "Plant a new task ✿"}</h2><button data-action="close" class="plain" aria-label="Close">✕</button></div><form id="task-form"><div class="fields"><label>Task name<input name="title" required maxlength="120" value="${attr(base.title)}" placeholder="What needs doing?"></label><div class="two"><label>Folder<select name="folderId"><option value="">Unfiled</option>${state.folders.map((f) => `<option value="${attr(f.id)}" ${base.folderId === f.id ? "selected" : ""}>${esc(f.icon + " " + f.name)}</option>`).join("")}</select></label><label>Icon / emoji (optional)<input name="icon" maxlength="12" value="${attr(base.icon)}"></label></div><div class="two"><label>Deadline<input name="due" type="date" required value="${attr(base.due)}"></label><label>Time (optional)<input name="time" type="time" value="${attr(base.time)}"></label></div><label>Status<select name="status">${Object.entries(
      statusNames,
    )
      .map(
        ([k, v]) =>
          `<option value="${k}" ${base.status === k ? "selected" : ""}>${v}</option>`,
      )
      .join(
        "",
      )}</select></label><div><label for="difficulty">Difficulty · how much effort?</label><div class="range-line"><input name="difficulty" id="difficulty" type="range" min="1" max="10" value="${base.difficulty}"><output id="difficulty-v">${base.difficulty}</output></div></div><div><label for="importance">Importance · how much does it matter?</label><div class="range-line"><input name="importance" id="importance" type="range" min="1" max="10" value="${base.importance}"><output id="importance-v">${base.importance}</output></div></div><div class="score-preview" id="urgency-preview"></div><label>Notes / description<textarea name="description" maxlength="5000" placeholder="Add a little context…">${esc(base.description)}</textarea></label><div><div class="section-head"><label>Subtasks / checklist</label><button class="small" id="add-check" type="button">＋ Add item</button></div><div id="checklist"></div></div><div><label>Task cover (optional)<input type="file" id="task-cover" accept="image/*"></label><div id="cover-preview"></div></div><div><label>Reference / planning photos<input type="file" id="task-photos" accept="image/*" multiple></label><div id="photos-preview"></div></div></div><div class="modal-foot">${editing ? '<button type="button" class="danger" id="delete-task">Delete</button>' : ""}${editing && (base.status === "done" || base.memory.length) ? `<button type="button" id="open-mem">♡ Memories</button>` : ""}<button type="button" data-action="close">Cancel</button><button type="submit" class="primary">Save task</button></div></form>`,
  );
  const form = $("#task-form");
  function preview() {
    const v = new FormData(form);
    $("#difficulty-v").textContent = v.get("difficulty");
    $("#importance-v").textContent = v.get("importance");
    if (!v.get("due")) {
      $("#urgency-preview").textContent =
        "Choose a deadline to calculate urgency.";
      return;
    }
    const u = urgency({
      difficulty: v.get("difficulty"),
      importance: v.get("importance"),
      due: v.get("due"),
    });
    $("#urgency-preview").innerHTML =
      `<strong>Urgency: ${u.score.toFixed(2)} / 10</strong><div class="form-hint">${u.days < 0 ? `${-u.days} days overdue` : `${u.days} days remaining`} · Deadline score ${u.deadline}/10 · 25% difficulty + 35% importance + 40% deadline</div>`;
  }
  function drawChecks() {
    $("#checklist").innerHTML = checks
      .map(
        (c, i) =>
          `<div class="checklist-row"><input type="checkbox" aria-label="Subtask done" data-check-done="${i}" ${c.done ? "checked" : ""}><input type="text" aria-label="Subtask text" data-check-text="${i}" maxlength="160" value="${attr(c.text)}" placeholder="Subtask"><button type="button" data-rm-check="${i}">×</button></div>`,
      )
      .join("");
  }
  const drawImages = () => {
    $("#cover-preview").innerHTML = imgChips(cover ? [cover] : [], "cover");
    $("#photos-preview").innerHTML = imgChips(photos, "photos");
  };
  preview();
  drawChecks();
  drawImages();
  form.addEventListener("input", (e) => {
    if (
      e.target.name === "difficulty" ||
      e.target.name === "importance" ||
      e.target.name === "due"
    )
      preview();
    if (e.target.dataset.checkText !== undefined)
      checks[Number(e.target.dataset.checkText)].text = e.target.value;
    if (e.target.dataset.checkDone !== undefined)
      checks[Number(e.target.dataset.checkDone)].done = e.target.checked;
  });
  $("#add-check").onclick = () => {
    checks.push({ text: "", done: false });
    drawChecks();
    $("#checklist input[type=text]:last-of-type")?.focus();
  };
  $("#checklist").onclick = (e) => {
    const b = e.target.closest("[data-rm-check]");
    if (b) {
      checks.splice(Number(b.dataset.rmCheck), 1);
      drawChecks();
    }
  };
  for (const [id, type] of [
    ["task-cover", "cover"],
    ["task-photos", "photos"],
  ])
    $(`#${id}`).onchange = async (e) => {
      const btn = form.querySelector("[type=submit]");
      btn.disabled = true;
      try {
        for (const file of e.target.files) {
          const d = await imageData(file);
          if (type === "cover") cover = d;
          else photos.push(d);
        }
        if (form.isConnected) drawImages();
      } catch (err) {
        notify(err.message);
      } finally {
        btn.disabled = false;
      }
    };
  for (const id of ["cover-preview", "photos-preview"])
    $(`#${id}`).onclick = (e) => {
      const b = e.target.closest("[data-rm-img]");
      if (b) {
        const [type, i] = b.dataset.rmImg.split(":");
        if (type === "cover") cover = "";
        else photos.splice(Number(i), 1);
        drawImages();
      }
    };
  form.onsubmit = (e) => {
    e.preventDefault();
    const v = new FormData(form),
      title = v.get("title").trim();
    if (!title) return notify("Enter a task name.");
    const status = v.get("status"),
      next = {
        ...base,
        title,
        folderId: v.get("folderId"),
        icon: v.get("icon").trim(),
        due: v.get("due"),
        time: v.get("time"),
        difficulty: Number(v.get("difficulty")),
        importance: Number(v.get("importance")),
        status,
        description: v.get("description"),
        cover,
        photos,
        checklist: checks.filter((c) => c.text.trim()),
        completedAt:
          status === "done"
            ? base.completedAt || new Date().toISOString()
            : null,
      };
    syncTask(t, next);
    if (editing)
      state.tasks = state.tasks.map((x) => (x.id === t.id ? next : x));
    else state.tasks.push(next);
    persist();
    closeModal();
    render();
    notify("Task saved.");
    if (status === "done" && base.status !== "done") memoryModal(next);
  };
  if (editing)
    $("#delete-task").onclick = () => {
      if (!confirm("Delete task and all its photos?")) return;
      syncTask(t, null);
      state.tasks = state.tasks.filter((x) => x.id !== t.id);
      persist();
      closeModal();
      render();
      notify("Task deleted.");
    };
  if ($("#open-mem")) $("#open-mem").onclick = () => memoryModal(t);
}
function memoryModal(t, standalone = null) {
  let images = [...(t?.memory || standalone?.photos || [])];
  showModal(
    `<div class="modal-head"><h2>${t ? "Task memories" : standalone ? "Edit memory" : "New memory"}</h2><button data-action="close" class="plain" aria-label="Close">✕</button></div>${t ? `<h3>${esc(t.title)}</h3>` : `<label>Memory title<input id="memory-title" maxlength="120" value="${attr(standalone?.title || "")}" placeholder="A moment to remember"></label><label>Date<input type="date" id="memory-date" value="${attr(standalone?.date?.slice(0, 10) || localDate())}"></label>`}<div id="memory-preview"></div><label>Add photos<input type="file" id="memory-upload" accept="image/*" multiple></label><div class="modal-foot"><button data-action="close">Cancel</button><button class="primary" id="save-memory">Save memory</button></div>`,
  );
  const draw = () =>
    ($("#memory-preview").innerHTML = imgChips(images, "memory"));
  draw();
  $("#memory-upload").onchange = async (e) => {
    const btn = $("#save-memory");
    btn.disabled = true;
    try {
      for (const f of e.target.files) images.push(await imageData(f));
      if (btn.isConnected && modal.open) draw();
    } catch (err) {
      notify(err.message);
    } finally {
      btn.disabled = false;
      e.target.value = "";
    }
  };
  $("#memory-preview").onclick = (e) => {
    const b = e.target.closest("[data-rm-img]");
    if (b) {
      images.splice(Number(b.dataset.rmImg.split(":")[1]), 1);
      draw();
    } else if (e.target.tagName === "IMG") {
      const overlay = document.createElement("div");
      overlay.style =
        "position:fixed;inset:0;background:#000c;display:grid;place-items:center;z-index:99;cursor:zoom-out";
      const el = document.createElement("img");
      el.src = e.target.src;
      el.className = "lightbox";
      overlay.append(el);
      overlay.onclick = () => overlay.remove();
      modal.append(overlay);
    }
  };
  $("#save-memory").onclick = () => {
    if (t) {
      saveTaskMemory(state, t.id, images);
    } else {
      const title = $("#memory-title").value.trim(),
        date = $("#memory-date").value;
      if (!title || !date) return notify("Enter a memory title and date.");
      const next = {
        id: standalone?.id || uid(),
        title,
        date: date + "T12:00:00",
        photos: images,
      };
      if (standalone)
        state.memories = state.memories.map((m) =>
          m.id === next.id ? next : m,
        );
      else state.memories.push(next);
    }
    persist();
    closeModal();
    render();
    notify("Memory saved.");
  };
}
// Completes or reopens a task. extract=true is the lab's "Complete highest" button (heap.extractMax()).
function toggleTask(t, extract = false) {
  if (!t) return;
  const done = t.status === "done",
    next = {
      ...t,
      status: done ? "todo" : "done",
      completedAt: done ? null : new Date().toISOString(),
    };
  if (extract) {
    refreshDate();
    heap.extractMax();
    remember();
  } else syncTask(t, next);
  state.tasks = state.tasks.map((x) => (x.id === t.id ? next : x));
  persist();
  render();
  notify(done ? "Task reopened." : "Task completed!");
  if (!done) memoryModal(next);
}
// Moves the replay to a step (kept inside the log) and redraws the lab.
function moveStep(n) {
  step = Math.max(0, Math.min(heap.steps.length - 1, n));
  if (view === "heap") renderContent();
}
// Click router: runs the code behind every data-action button.
function action(a) {
  switch (a) {
    case "close":
      closeModal();
      break;
    case "new-memory":
      chooseMemory();
      break;
    case "new-task":
      formTask();
      break;
    case "new-folder":
      formFolder();
      break;
    case "tree-toggle":
      treeMode = !treeMode;
      renderContent();
      break;
    case "prev-month":
      month = new Date(month.getFullYear(), month.getMonth() - 1, 1);
      renderContent();
      break;
    case "next-month":
      month = new Date(month.getFullYear(), month.getMonth() + 1, 1);
      renderContent();
      break;
    case "today-month":
      month = new Date();
      renderContent();
      break;
    case "rebuild":
      rebuild();
      render();
      notify("Heap rebuilt.");
      break;
    case "heap-search":
      runHeapSearch();
      break;
    case "extract":
      refreshDate();
      if (heap.peek()) toggleTask(taskBy(heap.peek().id), true);
      break;
    case "first-step":
      stopPlay();
      moveStep(0);
      break;
    case "prev-step":
      stopPlay();
      moveStep(step - 1);
      break;
    case "next-step":
      stopPlay();
      moveStep(step + 1);
      break;
    case "last-step":
      stopPlay();
      moveStep(heap.steps.length - 1);
      break;
    case "play":
      if (playTimer) {
        stopPlay();
        renderContent();
      } else {
        if (step >= heap.steps.length - 1) step = 0;
        playTimer = setInterval(() => {
          if (step >= heap.steps.length - 1) {
            stopPlay();
            renderContent();
          } else moveStep(step + 1);
        }, 650);
        renderContent();
      }
      break;
    case "reset-colors":
      Object.assign(state.settings, presets.Lavender);
      persist();
      render();
      break;
    case "edit-decor":
    case "edit-wall":
    case "edit-stickers":
      if (!decor.open(state.settings, a === "edit-wall" ? "wall" : "sticker"))
        notify("Upload a wallpaper or sticker first.");
      break;
    case "remove-wall":
      state.settings.wallpaper = "";
      Object.assign(state.settings, {
        wallX: 50,
        wallY: 50,
        wallZoom: 100,
        wallRotation: 0,
        wallFlipX: false,
        wallFlipY: false,
      });
      persist();
      render();
      break;
  }
}
document.addEventListener("click", (e) => {
  const b = e.target.closest(
    "[data-action],[data-go],[data-edit-folder],[data-folder],[data-task],[data-toggle],[data-memory],[data-standalone-memory],[data-remove-task-memory],[data-remove-memory],[data-date],[data-step],[data-preset],[data-remove-sticker],[data-locate]",
  );
  if (!b || !state) return;
  const d = b.dataset;
  if (d.action !== undefined) action(d.action);
  else if (d.locate !== undefined) locateInHeap(d.locate);
  else if (d.go !== undefined) go(d.go);
  else if (d.editFolder !== undefined) formFolder(folderBy(d.editFolder));
  else if (d.folder !== undefined) go("tasks", d.folder);
  else if (d.task !== undefined) {
    const t = taskBy(d.task);
    if (t) formTask(t);
    else notify("This historical node no longer exists.");
  } else if (d.toggle !== undefined) toggleTask(taskBy(d.toggle));
  else if (d.memory !== undefined) {
    const t = taskBy(d.memory);
    if (t) memoryModal(t);
  } else if (d.standaloneMemory !== undefined) {
    const m = state.memories.find((x) => x.id === d.standaloneMemory);
    if (m) memoryModal(null, m);
  } else if (d.removeTaskMemory !== undefined)
    removeMemory(d.removeTaskMemory, true);
  else if (d.removeMemory !== undefined) removeMemory(d.removeMemory, false);
  else if (d.date !== undefined) formTask(null, d.date);
  else if (d.step !== undefined) {
    stopPlay();
    moveStep(Number(d.step));
  } else if (d.preset !== undefined) {
    Object.assign(state.settings, presets[d.preset]);
    persist();
    render();
  } else if (d.removeSticker !== undefined) {
    state.settings.stickers.splice(Number(d.removeSticker), 1);
    persist();
    render();
  }
});
document.addEventListener("keydown", (e) => {
  if (
    (e.key === "Enter" || e.key === " ") &&
    e.target.matches("[role=button][data-folder],[role=button][data-task]")
  ) {
    e.preventDefault();
    e.target.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  }
});
document.addEventListener("input", (e) => {
  const t = e.target;
  if (!state) return;
  if (t.id === "global-search") {
    search = t.value;
    if (view !== "tasks") {
      view = "tasks";
      folderFilter = "";
      statusFilter = "all";
      sidebar();
      const crumb = $(".crumb");
      if (crumb) crumb.innerHTML = "Workspace / <strong>All tasks</strong>";
    }
    renderContent();
  } else if (t.dataset.theme) {
    state.settings[t.dataset.theme] = t.value;
    applyTheme();
    t.parentElement.querySelector("small").textContent = t.value;
  } else if (t.id === "workspace-opacity") {
    state.settings.workspaceOpacity = Number(t.value);
    $("#workspace-opacity-value").textContent = t.value + "%";
    applyTheme();
  } else if (t.id === "wall-opacity") {
    state.settings.wallOpacity = Number(t.value);
    $("#opacity-value").textContent = t.value + "%";
    applyTheme();
  } else if (t.dataset.sticker !== undefined) {
    state.settings.stickers[Number(t.dataset.sticker)][t.dataset.prop] = Number(
      t.value,
    );
    $(
      `[data-sticker-label="${t.dataset.sticker}-${t.dataset.prop}"]`,
    ).textContent = t.value;
    applyTheme();
  }
});
document.addEventListener("change", async (e) => {
  const t = e.target;
  if (!state) return;
  try {
    if (t.id === "filter-status") {
      statusFilter = t.value;
      renderContent();
    } else if (t.id === "filter-folder") {
      folderFilter = t.value;
      sidebar();
      topbar();
      renderContent();
    } else if (t.id === "sort-tasks") {
      sort = t.value;
      renderContent();
    } else if (t.id === "profile-name") {
      state.settings.name = t.value.trim() || "Student";
      persist();
      render();
    } else if (
      t.dataset.theme ||
      t.id === "wall-opacity" ||
      t.id === "workspace-opacity" ||
      t.dataset.sticker !== undefined
    ) {
      persist();
    } else if (t.id === "wall-upload" && t.files[0]) {
      state.settings.wallpaper = await imageData(t.files[0]);
      Object.assign(state.settings, {
        wallX: 50,
        wallY: 50,
        wallZoom: 100,
        wallRotation: 0,
        wallFlipX: false,
        wallFlipY: false,
      });
      persist();
      render();
    } else if (t.id === "sticker-upload") {
      for (const f of t.files) {
        const i = state.settings.stickers.length;
        state.settings.stickers.push(
          normalizeSticker({
            src: await imageData(f),
            x: 88 - (i % 5) * 12,
            y: 78 - (Math.floor(i / 5) % 4) * 14,
            size: 115,
          }),
        );
      }
      persist();
      render();
    }
  } catch (err) {
    notify(err.message);
  }
});
modal.addEventListener("click", (e) => {
  if (e.target === modal) {
    const r = modal.getBoundingClientRect();
    if (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    )
      closeModal();
  }
});
try {
  state = await load();
  if (!state) {
    state = sample();
    await save(state);
  }
  Object.assign(
    state.settings,
    normalizeWallpaper(state.settings),
    normalizeTransforms(state.settings),
  );
  state.settings.stickers = state.settings.stickers.map(normalizeSticker);
  state.memories ??= [];
  rebuild();
  render();
  setInterval(() => {
    if (heapDate !== localDate()) {
      rebuild();
      render();
    }
  }, 30000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && heapDate !== localDate()) {
      rebuild();
      render();
    }
  });
} catch (e) {
  $("#content").textContent =
    "Could not open local storage. Use a normal browser window and reload. " +
    e.message;
}

// ---------------------------------------------------------------------------
// Max-Heap lab: "Find in heap"
// Both searches are saved as the heap's latest operation, so the Replay buttons
// step through them exactly like an insertion or a removal.
// ---------------------------------------------------------------------------

/** "Search heap" button: scans the array for titles containing the typed text. O(n). */
function runHeapSearch() {
  const box = $("#heap-query");
  heapQuery = box ? box.value : heapQuery;
  if (!heapQuery.trim()) {
    notify("Type part of a task title to search the heap.");
    return;
  }
  stopPlay();
  const matches = heap.search(heapQuery);
  step = heap.steps.length - 1; // show the final step: matches highlighted in the tree and array
  renderContent();
  notify(
    matches.length
      ? `Found ${matches.length} match(es), highlighted in the tree and array.`
      : "No task in the heap matches that text.",
  );
}

/** "Locate" buttons: finds a task by ID with one lookup in the position map. O(1). */
function locateInHeap(id) {
  stopPlay();
  heap.find(id);
  step = heap.steps.length - 1;
  renderContent();
}

// Pressing Enter in the search box works like clicking "Search heap".
document.addEventListener("keydown", (e) => {
  if (e.target.id === "heap-query" && e.key === "Enter") runHeapSearch();
});
