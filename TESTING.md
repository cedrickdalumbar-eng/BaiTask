# Test results

Run `npm test` in the project directory. The included Node tests cover:

- Deadline calculation, score bounds, overdue, date rollover and sample score: PASS.
- Heap build, insertion, update upward/downward, arbitrary deletion, extraction: PASS.
- Deterministic tie-breaking, non-destructive ranked copy: PASS.
- 100 mixed insertions, updates and deletions with invariant checks and extraction order: PASS.

JavaScript syntax checks: PASS. Local server HTTP smoke check: PASS. Browser UI automation could not navigate to localhost because the execution environment blocked browser navigation. No claim is made that the browser interactions were end-to-end tested.

## Manual UI acceptance checklist

- [ ] Start server and open the overview. Six active sample tasks and one completed sample task appear.
- [ ] Create a folder; set its color/icon/cover; reopen and edit. Delete it and confirm its tasks become Unfiled.
- [ ] Create an active task with date today and D=I=10; confirm score 10 and root after insertion.
- [ ] Open lab, replay the insertion, compare visible nodes against the array. Edit the task to D=I=1 and date 10+ days ahead; confirm the root changes and update log records comparisons/swaps.
- [ ] Click Complete highest; dismiss memory prompt and verify root was removed, active count decreased, and heap invariant remains valid.
- [ ] Open completed task and upload a memory photo. Reopen gallery and inspect/remove image. Reopen completed task and confirm it re-enters heap.
- [ ] Add subtasks, check one, save. Verify counts and status filter. Delete a test task and confirm it disappears from the heap.
- [ ] Open calendar and click a date; verify new task's deadline. Test previous/next month and Today.
- [ ] Toggle heap tree in All tasks and My folders; verify root and folder labels match the lab.
- [ ] Set all four theme colors, add wallpaper, change opacity and place a transparent PNG sticker. Reload the page; confirm settings, folders, images and tasks persist.
- [ ] Confirm Data & Backups and reset/import/export buttons are no longer present.
- [ ] Try on a narrow viewport. Verify navigation, scrollable heap tree, task form and calendar are usable.

## Version 1.1 — Decoration editor manual checks

| Check                                              | Expected result                                                                                |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Upload a wallpaper and two PNG stickers            | Images display; new stickers start at staggered positions.                                     |
| Customize → Drag & arrange decorations → Stickers  | Dragging one sticker updates only that sticker; choose another in dropdown if they overlap.    |
| Adjust size, select Center selected                | Selected sticker changes size and centers.                                                     |
| Switch Background, zoom to 150%, drag in both axes | Image pans with pointer, remains covering viewport.                                            |
| Set zoom to 100%                                   | Axis without overflow cannot pan; zoom in again.                                               |
| Toggle Show workspace; move toolbar                | Real workspace preview appears; toolbar can move between top and bottom.                       |
| Save layout and reload                             | Positions, zoom, size, opacity persist.                                                        |
| Reopen, move images, then Cancel or Escape         | Last saved arrangement is restored.                                                            |
| Exit editor, click a task underneath a sticker     | Task opens normally.                                                                           |
| Upgrade an older saved workspace                   | Existing stickers retain positions; missing wallpaper settings default to center at 100% zoom. |
| Drag with touch or keyboard arrows                 | Pointer and focused-image movement work; Shift+arrow moves farther.                            |

Automated: four decoration geometry/compatibility tests plus four heap tests passed. Actual browser navigation was blocked by the environment; manual interface checks remain to be performed on a normal browser.

## Version 1.2 verification

- All ten Node unit tests passed (four heap, four decoration, two calendar).
- JavaScript syntax checks passed.
- Manual checks: confirm the marked labels and footer are absent on every page; complete a task and check that it vanishes from Calendar while remaining in All tasks → Completed and Memories; reopen it and confirm that its due-date entry reappears. Check that the heap replay, custom themes, and drag editor still work. Full browser interaction testing for this release has not been performed.

## Version 1.3 manual checks

- [ ] Add a personal memory with title/date, upload two photos, edit it, remove one photo, save, reload, and delete the memory.
- [ ] Remove a completed task’s memory from the gallery; verify the completed task and reference pictures still exist. Use Add memory to choose that task and restore its gallery.
- [ ] Add two stickers. Rotate one, flip both horizontally and vertically, resize and drag. Choose Below workspace for one and Above workspace for the other; preview an overlapping card. Lower workspace opacity to reveal the lower sticker through cards.
- [ ] Assign a sticker to Overview and Memories only, preview each page and All tasks, save and navigate normally. Reload to confirm. Check that no sticker blocks normal buttons.
- [ ] Upload wallpaper, rotate at 45 and 90 degrees, flip horizontally/vertically, zoom and pan. Verify the viewport remains covered. Cancel a changed layout and confirm the previous layout returns.
- [ ] Confirm new logo, no subtitle, and no backup/reset section. Complete/reopen a task and check the calendar and heap are correct.

Browser navigation was attempted for this release but blocked by administrator policy. Manual interaction testing is still required.

Version 1.3 automated results: 16 Node tests passed (including heap, calendar, rotation geometry, sticker visibility, legacy compatibility and memory removal). All JavaScript syntax checks and local HTTP smoke checks passed.
