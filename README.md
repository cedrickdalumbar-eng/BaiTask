# BaiTask — Scheduling & Task Management

A standalone, Folderly-inspired scheduling and task management app for a data structures project. The design is original, with pastel folder cards, customizable colors, and memory galleries. The underlying priority queue is a real array-backed binary Max-Heap, not a sorted list disguised as a tree.

## Run in VS Code (Windows, macOS or Linux)

1. Extract the ZIP completely.
2. Install Node.js 18 or newer (https://nodejs.org/). Open VS Code, choose File > Open Folder, and select BaiTask.
3. Open Terminal > New Terminal. Run `node --version` to confirm Node is installed.
4. Run `npm.cmd start` in Windows PowerShell (or `node server.js` on any platform). There are no npm packages to install. No XAMPP, external API or database server is needed.
5. Open http://localhost:5173 in a recent Chrome or Edge browser. If necessary, use http://127.0.0.1:5173 instead. Stick to the same address and port because browser storage is origin-specific. Do not double-click index.html; ES modules and storage should be served over HTTP.
6. Keep the terminal running. Ctrl+C stops the server. On Windows, START_WINDOWS.bat is another way to launch it. F5 in VS Code also launches the server.

If the port is occupied, use PowerShell `$env:PORT=5174; npm start` and open http://localhost:5174. On macOS/Linux use `PORT=5174 npm start`. A different port has separate local data.

## What is included

- Overview dashboard, highest-priority task, counts and completion progress.
- Create/edit/delete/reopen tasks, to-do/in-progress/completed statuses, deadlines and optional times, notes, checklists, search, folder/status filtering and sorting.
- Create/edit/delete folders, choose an icon, color and cover image. Deleting a folder keeps its tasks in Unfiled.
- Monthly calendar showing unfinished tasks only; click a date to create a task for that date.
- Optional task cover and reference images; post-completion photo gallery, with preview and removal of photos.
- Custom name, five theme presets, independent colors for background, cards, text and accent, wallpaper with opacity, transparent stickers with position and size controls.
- Max-Heap Lab, optional priority tree in My folders and All tasks, level-order backing array, step-by-step replay with comparison/swap logs, live invariant, score breakdown and compact urgency formula.
- Browser IndexedDB persistence. The Data & Backups section (export/import and workspace reset) was removed in version 1.3.

## Computing problem

Given a collection of active tasks with a difficulty rating, importance rating, and deadline, calculate a comparable urgency score and efficiently determine the next task to prioritize as tasks are created, modified, completed or removed. A Max-Heap maintains the highest-priority task at the root, so the application does not need to sort all tasks just to identify the next task.

### Urgency formula

Difficulty D and importance I are integer user ratings from 1 (lowest) to 10 (highest). Deadline is computed from calendar dates in the user's local timezone, not manually rated.

```
Days remaining = Due date - Today's date
L = max(1, 10 - max(0, Days remaining))
Urgency = 0.25 × D + 0.35 × I + 0.40 × L
```

|      Days remaining | Deadline score L |
| ------------------: | ---------------: |
| Overdue / due today |               10 |
|                   1 |                9 |
|                   2 |                8 |
|                   3 |                7 |
|                   4 |                6 |
|                   5 |                5 |
|                   6 |                4 |
|                   7 |                3 |
|                   8 |                2 |
|           9 or more |                1 |

Example: Difficulty 8, Importance 10, Due tomorrow (L = 9) gives 2.00 + 3.50 + 3.60 = 9.10. The score stays between 1.00 and 10.00. Deadline is weighted most heavily; difficulty and importance still influence which task comes first. The weights and nine-day window are design assumptions, not a validated scientific model. Overdue tasks receive maximum deadline score. An optional due time is shown for scheduling, but does not change the urgency score. If two total scores tie, the earlier date wins; if dates tie, the stable task ID decides. The app recalculates at date rollover (30-second check and when returning to the tab), and when operations/rendering require it.

### Data structure implementation

Every active task is a node (task ID, title, folder ID, deadline, scores). Folders organize tasks but are not heap nodes. The app has one global heap; optional tree mode labels nodes with folder names. Completed tasks remain in persistent storage but are removed from the heap. A Map tracks each task ID's current array position. Zero-based parent = floor((i-1)/2), left child = 2i+1, right child = 2i+2. A parent outranks its children; siblings do not need to be sorted.

| Operation                 | When used                             | Core time  |
| ------------------------- | ------------------------------------- | ---------- |
| Build / bottom-up heapify | Launch, date change, explicit rebuild | O(n)       |
| Peek                      | Dashboard focus-first                 | O(1)       |
| Insert / sift up          | Create or reopen active task          | O(log n)   |
| Update / sift up or down  | Edit active task                      | O(log n)   |
| Remove / restore heap     | Complete or delete any active task    | O(log n)   |
| Extract max / sift down   | Complete highest in the lab           | O(log n)   |
| Ranked list               | Repeated extract-max from a copy      | O(n log n) |

These are core algorithm complexities excluding UI rendering, full-array visualization snapshots, persistence, and other application work. Snapshot recording copies the array for each recorded step and adds time/space overhead; it is deliberately included for teaching. The replay is historical and does not change the live heap. Latest operation is replayable; recent operation summaries are session-only. The heap is rebuilt from stored active tasks when reopening the app.

## Suggested classroom demo (5–8 minutes)

1. Launch the sample workspace. Show the overview and explain the urgency score and why prioritization is the computing problem.
2. Open Max-Heap lab. Show the root, array, live invariant and breakdown; click Build heap, then Replay to see comparisons.
3. Add a new task called Emergency project, choose today's deadline, difficulty 10, importance 10. Save. Return to Max-Heap lab: its score is 10.00 and it becomes the root. Replay the last operation to show the node appended and moved upward.
4. Click the new root and reduce difficulty/importance to 1 and move its deadline at least 10 days ahead. Save. Replay the update to show sift-down.
5. Click Complete highest in the lab. The current root leaves the heap and the last node moves into its position before heapify-down. Close or save the optional memory dialog, then replay the removal.
6. Open Memories and attach your own photo to the completed task. Check the calendar and the optional tree view in All tasks or My folders.
7. Open Customize, pick your own colors, wallpaper, sticker and profile name. Reload and check persistence.

## Files to edit

```
BaiTask/
  index.html              Main HTML shell
  src/
    app.js                Views, interactions, forms, heap integration
    calendar.js           Unfinished-task calendar filtering
    heap.js               Urgency calculation and genuine MaxHeap class
    store.js              IndexedDB, sample data, image processing, themes
    style.css             Responsive UI and custom theme styles
  tests/                   Heap, decoration and calendar unit tests
  server.js               Dependency-free local static server
  package.json            Start and test commands
  .vscode/                VS Code launch and task configuration
  START_WINDOWS.bat       Optional Windows launcher
  README.md               This guide
  TESTING.md              Verification results and manual checks
```

Change WEIGHTS and deadline calculation in src/heap.js to experiment. The weights must sum to 100 to preserve the score range. Also update the explanatory formula in src/app.js and corresponding unit tests. Add/remove screens by editing the navs array, view functions, renderContent and action handlers in src/app.js. The theme defaults and sample folders/tasks are in src/store.js.

## Scope / limitations

This is a local, single-user web application, not a native mobile app. No account login, cloud sync, push notifications, repeating tasks or shared calendars are implemented. Browser storage can be cleared or evicted; do not clear site data if you want to retain tasks and photos. Images are resized to a maximum side of 1200px and encoded as WebP (animation not preserved). Upload limit is 20 MB per source image; browser quota still applies. Use a single tab to avoid conflicting writes. The starter has been algorithm-tested and server-smoke-tested; browser UI testing was blocked by the execution environment, so verify the UI with the manual checklist before presenting.

Design inspiration: Folderly (https://folderly.top/), especially the concept of colorful course folders and customizable student organization. This is an independent student project, not a copy or affiliated application.

## Version 1.1 — Drag & arrange decorations

In **Customize**, upload a wallpaper and/or transparent PNG stickers, then select **Drag & arrange decorations**. The full-screen editor uses the same viewport as the normal workspace.

- **Stickers:** drag any image directly with a mouse or touch, select a sticker using the dropdown (especially if images overlap), and adjust its size. The original position sliders are still available in Customize.
- **Background:** choose Background, then drag the wallpaper to reposition it. Zoom from 100% to 300% and adjust opacity. At 100% the image covers the viewport; if it exactly fits one axis, there is no extra image to pan on that axis. Zoom in to enable movement in both directions without exposing blank edges.
- **Show workspace:** preview decorations over the actual task interface; uncheck to see the background and stickers unobstructed. **Move toolbar** switches the control panel between top and bottom so it does not obstruct the area being edited.
- **Save layout** commits the changes to IndexedDB; **Cancel** or Escape discards the changes made in the layout editor. Existing uploaded pictures are not deleted on cancel. Arrow keys move a focused sticker or background; Shift+arrow takes larger steps.
- Decorations never intercept task clicks outside edit mode. Positions are stored as percentages of the viewport; the same layout may look slightly different at other screen sizes.

### Updating an existing installation on Windows

1. Stop the running server using Ctrl+C.
2. Extract the updated ZIP. Open the inner `BaiTask` folder containing `package.json` in VS Code. If you modified the source, merge changes before replacing files.
3. In PowerShell run `npm.cmd start` (or `node server.js`). Using `npm.cmd` avoids the PowerShell `npm.ps1` execution-policy restriction without changing security settings.
4. Open the same browser/profile and address as before (`http://localhost:5173` by default). IndexedDB is tied to the exact origin (protocol, hostname, port), so using the same origin should retain existing tasks, pictures and themes. Older saved settings receive compatible defaults.

The max-heap implementation is unchanged. Run `npm.cmd test` to execute the heap and decoration geometry tests. Browser end-to-end verification was not possible in the build environment (local navigation blocked by administrator policy); use TESTING.md for manual verification.

## BaiTask branding update

The existing IndexedDB name `taskbloom-v1` is intentionally retained to preserve tasks, photos, and settings on the same browser profile and localhost origin. All visible branding uses BaiTask.

## Version 1.2 — Clean interface and active calendar

Removed the marked greeting decorations, dashboard stat captions, global footer, Max-Heap navigation symbol, selected lab captions and explanatory paragraphs, and the session summary panel content below the urgency formula. The binary tree, urgency formula, table, underlying array, live invariant and latest operation replay log are retained. Save errors still appear as notifications.

The calendar now shows only unfinished tasks (To do and In progress). Completing a task hides it from the calendar without removing its record or photos; reopening it makes it visible again on its original due date. No data migration is needed. Use the same browser profile and localhost origin to retain existing data.

## Version 1.3 — Memories and decoration studio

BaiTask combines the Bisaya word “Bai” (friend or fellow) with “Task.” The new speech-bubble/checkmark icon represents a friendly task companion; the subtitle below the name is removed.

- Memories → Add memory: create a personal gallery with title, date and photos, or pick a completed task. Edit gallery adds or removes individual photos. Remove memory asks for confirmation; a task-linked removal deletes only its memory photos and hides its gallery card, not the task or its reference photos. Add photos to that completed task again to restore its gallery card.
- Customize → Workspace opacity: 0–100% controls panel, folder, card and sidebar background transparency, without dimming text or disabling buttons. At 100%, panels are solid.
- Customize → Drag & arrange decorations: stickers and wallpaper support rotation (-180° to 180°) and horizontal/vertical flips. The wallpaper cover geometry accounts for rotation.
- Each sticker has an independent layer (above workspace, or below workspace but above wallpaper) and page checkboxes. Multiple pages are supported. All tasks includes task lists opened from individual folders. The preview page selector lets you inspect each page directly inside the editor. An unchecked page hides the sticker normally; a selected hidden sticker has a faint editing-only preview. Stickers remain click-through after editing.
- Save layout persists decoration settings. Cancel restores previous settings. The previous page is restored after exiting the editor.
- Old IndexedDB records are migrated in memory to centered, unrotated/unflipped decorations, all-page stickers above the workspace and 100% workspace opacity when those properties are absent. Existing sticker positions and images are preserved. The database name and origin are unchanged.
- Data & Backups is removed, including import/export and reset actions. Data still saves locally; clearing browser data can permanently erase it.
