# Week planner

Open the **calendar icon** in Dash's home header. Drag a Todo onto a day's **Untimed** shelf to commit to the day, or into the timeline to give it a time. Scheduling copies the Todo and hides it from the planner's To Do while it's on a day. The original stays in Dash, where you can still tick it. Renaming or deleting a scheduled block does the same to its Todo, and the block editor's tick marks the Todo done while the block stays on the day. Open the planner and it scrolls to the current time.

Click a block to rename it, or change its length, goal, **Day** and **Starts**. A new day or time is placed like a drop and stays unpinned unless 📌 is on; **To do (no day)** sends it back to the To Do tray, which is the same in every week. The editor's **+15m**, **Later today**, **Tomorrow** (that day's To do shelf) and **To do** buttons reschedule in one tap, and Undo reverses them. On desktop, the 📌 left of the To do lists keeps them in view while the timeline scrolls; turn it off to let them scroll away. Kind and Copy to sit under **More**. When adding an item, type a time and/or length in its title (`gym 5pm 1h`, `call mom 30m`, `study 454 9-11`); a hint shows what will be used.

Pinned blocks have a hatched stripe, finished blocks fade, and each day's workouts show on the line under the day's name (`Upper, Bike`; on a phone, under the day's tab). The names come from `WORKOUT_NAMES` in `plan-engine.js`. The week's line under the goals adds up the week's workouts, including ones still on a day's To do shelf, as Zone 2, Hard and Strength (`TRAINING_GROUPS`).

Click a day's name to open its menu: **Template…** adds the template's blocks at their usual times and **Woke at…** restacks it. Template blocks aren't pinned, so other blocks can push them; tick **Pinned event** on a block in **Edit template** to pin it. Use **Routine** in the planner's ☰ menu (top right, with Dash, Paste, Undo, sync and hard refresh) to pick a template for each remaining day of the week in one window: tap a day on the left, then its template on the right (every day starts as Weekday). After a late night, pick **Recovery / social** for the next day: up by 09:40, a morning walk, a nap of at most 25 minutes and the usual bedtime.

Click a **Working on** goal to set its weekly hours.

- Deleting, shrinking, or renaming a block leaves the surrounding schedule in place. A pin stays attached when you drag its block to another time or day. Clear **Pin** in the editor to release it. For timeline drops, see [Rescheduling a block](#rescheduling-a-block).
- Days with at least ten parked AI tutor ideas show a drift badge.
- Each block's editor has **Start** (the first action), **Done when** (what counts as finished) and **Next** (the first step for the next block). The block on now shows them under it on Dash's home schedule. They're saved with the day's schedule text: `(done = …)` on the title line, then a `Start: …` line, then the Next lines.
- A project block's **Next** also renames that goal's next upcoming block.
- On a phone or Boox (under 700px wide) the planner shows the tray beside one day; an empty To Do shrinks to a strip. Switch days with the tabs or by swiping sideways on the day (past Monday or Sunday goes to the next week), or drop a block on a tab to move it to that day. Tap the open day's tab for its Template and Woke at menu. Normal swipes scroll; hold a block for about a third of a second (it lifts and the phone buzzes) to drag or resize it. Tap an empty spot to add an item there, or hold an empty spot or the hour labels and drag to draw one. Tap **Goals** to show the goal chips.
- The planner saves itself a second after each change, writing changed days as normal Schedule notes (no save button). Log in on both devices to see the plan on your phone or Boox.
- Items added in the planner (the To Do tray, a To do shelf, or drawing on a timeline) are also added to Todo, unless their kind is Free, Buffer, Meal or Routine; an existing Todo with the same text is linked instead.
- The circle on an item in the week's To Do or a day's To do marks it done: it leaves the planner, and so does its Todo. **Undo** brings both back.
- On a computer, Ctrl+Z undoes in the planner and Ctrl+Shift+Z or Ctrl+Y redoes (Cmd on a Mac); there is no Redo button.
- When adding a timed item, the gray **Buffer** link next to Cancel saves that time as a Buffer in one tap.

## Rescheduling a block

Drop an event just above **Shower and read** to finish when the routine begins. For a 45-minute event before a 10 PM shower, the preview shows **9:15–10:00 PM**.

| Neighboring blocks | Break between them |
| --- | --- |
| Either block is a routine, meal, exercise, buffer or walk | 0 minutes |
| Other blocks, earlier session under 35 minutes | 5 minutes |
| Other blocks, earlier session 35 minutes or longer | 10 minutes |

**Shower and read** and **Morning wash up and walk** count as routines. Names like gym, upper, legs, bike, walk, run, intramurals, scrim, prac or throw count as exercise, and travel, commute, TTC, Uber or go count as travel. You can also set a block's kind in the editor. The break uses the actual scheduled length of the earlier session.

- **Resize in place.** Drag the bottom edge or change **Length** in the editor. Pinned and unpinned blocks use the free time below first. Once the end reaches the next block or midnight, extra minutes move the start earlier. Neighboring blocks stay put, and a pin follows the new start. For example, a 70-minute Buffer before a 10 PM shower can run from 8:50 to 10 PM. When both sides are full, the drag stops and the editor tells you how many minutes fit.
- **Watch the drop.** Once a drag starts, a small copy of the card follows the pointer (above your finger on touch). The day shows the result: the block where it lands, other blocks at their new times, and a solid blue line when it's inserted before or after a block. Release applies exactly that; Esc or a cancelled touch puts everything back.
- **Place it before or after.** With the pointer over a block, its upper half means before it and its lower half means after it, wherever you grabbed the card. Halves are judged against the day as it was when the drag began, so they don't flip as previews slide. After a block means after its break: if Study 454 ends at 7:30 PM after 75 minutes, another study task lands at 7:40 PM. Before a block uses the space above it if there's room, otherwise it takes that spot and shifts flexible work later. For example, with Upload travel photos 1:30–2:15 PM, Workout 2:15–3:15 PM and a 90-minute deer project, before Workout gives deer project 2:25–3:55 PM and Workout 4:05 PM; after Workout gives 3:25 PM. Dropping in open time keeps the gap you chose, apart from snapping out of a break or just clear of the next block.
- **Fit the session.** The planner tries the original duration and shifts flexible work later when necessary. Pinned blocks and recorded times hold their positions. When one limits the opening, the preview can shorten the dragged session if at least 70% of the original duration fits, rounded up to the next whole minute. Dragging a shortened block again uses its original estimate. An explicit resize sets a new estimate.
- **Choose another slot.** A refused drop leaves the task in place. The planner highlights up to three full-length openings across the drop day and later days in the displayed week, with at most one per day. Click a suggested time, click its grid highlight, or drag the task onto it. Highlights pulse between 45% and 72% opacity for three seconds, then settle at 72%. Reduced motion keeps them steady.
- **Skip one break.** If skipping the dragged session's outgoing break makes it fit, choose **Skip break this time**. For example, Dinner ends at 6:05 PM and Workout starts at 6:30 PM. A 35-minute practice needs at least 25 minutes. Keeping its five-minute break leaves only 20 minutes. Skipping the break schedules practice from 6:05 to 6:30.
- **Keep the remainder.** After a squeeze, **Keep remaining minutes in To do** puts the leftover time on that day's shelf and makes the two portions independently sized sessions. Otherwise the original estimate stays available for a future move. **Undo** reverses the latest change.

## Training calendar

Choose **Review in Dash** in Stride, or open **Menu > Training plan** here and choose the local plan JSON. Pick a Monday and check the sessions to add. You can reopen Training plan in this tab to add another week. Reloading clears the unconfirmed draft. Use Undo to reverse an import while the week is open.

Dash keeps the booked time after import. Changes in Dash and Stride do not propagate back and forth. Existing session IDs are skipped even after a move. Matching names on the same day are also skipped. An overlapping or unscheduled workout goes on the day's untimed shelf. The planner never moves another appointment to fit it.

For runs without a duration, Dash reserves seven minutes per kilometre rounded up to five minutes. Other missing durations default to 45 minutes. The preview marks estimates with ~. Adjust the block length in Dash as needed. Planned distance comes from the imported target, independent of the booked time and subsequent title edits.

The Stride button sends the dates, start times, session IDs, titles, sports, distances and minutes of unfinished sessions to the Dash preview. Only approved blocks enter the normal planner save and sync flow. The existing schedule API gives Summon the same titles and times or untimed items. Training notes, recorded activities and watch access stay out of the import.
