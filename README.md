# Wall Calendar (Homeboard)

A household dashboard for a wall-mounted Android touchscreen: tasks, groceries, calendar and weather as resizable widgets.

This repo currently holds **design options only**, built on the vdesign kit. Open any file in a browser (double-click works):

- `vdesign/option-a-bento.html`: three columns, weather as the feature block (sage)
- `vdesign/option-b-today.html`: a "now" band, today's timeline, tasks by person, Tesla card (canyon)
- `vdesign/option-c-week.html`: seven day columns with weather per day (tidewater)
- `vdesign/option-c2-rail.html`: full screen, no sidebar; week with big daily weather, month and a Tasks/Groceries tab widget in a side rail
- `vdesign/option-c3-strip.html`: full screen, no sidebar; week across the whole width, Tasks/Groceries and month in a bottom strip

Try: tick a task, move a backlog item to Today, add a grocery, **Edit layout** and drag a corner, **Quick add**, and the **Setup** view.

Rebuild after editing `vdesign/src/`:

```sh
node vdesign/src/build.mjs
```

It needs the vdesign skill (`~/.claude/skills/vdesign`, or `VDESIGN_SKILL=<dir>`). The brief is in `vdesign/brief.md`.
