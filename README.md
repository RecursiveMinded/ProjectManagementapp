# Boardenda

Boardenda is a local-first work management app for Windows. It covers what teams use a hosted work OS for: boards, typed columns, several views of the same data, automations, dashboards and reminders. Everything runs on one PC with no account or server, and the data lives in a single SQLite file.

The feature set was mapped from the public help documentation of a leading hosted work management product. The code, names and visual design are original.

## Features

**Task board (Tasks > Board)**
- The one task list as cards in buckets you add, rename, reorder and delete. Drag cards between buckets and within them.
- Cards show labels, progress (not started, in progress, completed), priority, due date, checklist count, notes and who you are waiting on. Completed cards fold away per bucket for 14 days.
- Click a card for its details: bucket, progress, priority, start and due dates, up to 25 shared colored labels, notes and a checklist that can show on the card.
- Group by bucket, progress, due date, priority, person or label; dropping a card in a group sets that value. Filter by words, due, priority, labels, person, source and bucket.
- Charts: status, and progress by bucket, priority and person. Click a bar to open the board filtered to it.

**Boards, groups and items**
- Workspaces hold boards, optionally in folders. Star boards and dashboards to pin them under Favorites.
- A board holds coloured, collapsible groups, and each group holds items.
- Items can have subitems with their own columns.
- Items and groups can be dragged to reorder or move them, and duplicated, archived, restored or deleted.
- Selecting several items brings up bulk actions: set a value, move, duplicate, archive or delete.
- Recurring items: repeat any item every N days, weeks (on chosen weekdays) or months. Each copy gets its dates moved and its status, checkboxes and timers reset.
- Item templates: save an item with its values and subitems, then add copies from the arrow next to New.
- Each item has an updates feed with replies, pins and @mentions, plus a files tab and a full activity log.

**Quick capture (Ctrl+J)**
- Paste or drop rough notes (meeting notes, a to-do list, an email, a Word file, a PDF or a photo of handwriting) and Boardenda proposes the records: calls and meetings, action items with owners and due dates, new items on the right board and group with their columns filled in, and updates on existing items.
- A model reads the notes and places each record using your boards, columns, people and customers. By default it uses a model in Ollama on this PC (the same Llama or Gemma models LOA Command Center uses; nothing leaves the PC), or another local OpenAI-compatible server such as LM Studio. With an Anthropic API key Claude can read them instead, or ChatGPT with an OpenAI API key (Settings > AI > ChatGPT (online) > Connect ChatGPT), both including photos. With no model, a built-in reader works offline.
- Anything it isn't sure about is highlighted with a question, and nothing is created until each one is mapped or confirmed.

**Assistant (g e)**
- Drop Outlook emails (.msg/.eml, with attachments), PDF, Word, Excel, pictures or text, paste an email or a Teams chat, or watch a folder. Each becomes a case with a summary, English translation, priority and due date, customer match, an action plan (me / internal / third party), draft replies, questions when information is missing, and the board and group the tasks belong in (or a proposed board with swim lanes).
- Answer its questions to rebuild the plan, chat about a case, turn steps into tasks, open replies in the email app. Teach it with OneNote .md exports, documents and folders, and describe your role in its settings. Uses the AI in Settings > AI (local Llama by default) with a built-in reader as fallback.

**Ask anything (g k)**
- A chat that answers questions about the business from your boards, items, customers, contacts, devices, calls and the documents in folders you choose on this PC (Word, PDF, Excel, CSV, text, Markdown, HTML and saved emails).
- Folders are indexed on the PC (incrementally, refreshed every few hours) in a separate knowledge file. With an embedding model in Ollama (`ollama pull nomic-embed-text`) search also matches by meaning.
- Answers come from the AI chosen in Settings > AI (by default Llama in Ollama), with numbered sources you can click to open. File passages go to Claude or ChatGPT only if you allow it. With no model, Ask shows the matching passages.

**Customers**
- A customer directory: one profile per account with account number, industry, main phone and email, website, address, owner, tags and rich notes.
- Contacts (name, title, email, phone, mobile, main contact), devices (type, model, serial number, location, status, install date) and files on each profile.
- A **Customer** column assigns a customer to any task; the profile lists every task and call for that customer. New names typed in a Customer column, on a call or in an import join the directory.
- Paste an email, thread or signature and the customer is filled in for review: company, website, address and each contact's name, title, email, phone and mobile. Known companies are matched so contacts are added instead of duplicates. Uses the AI model from Settings when there is one, and a built-in reader otherwise.
- Import customers, contacts and devices from Excel, CSV or vCard with a column-mapping preview, or start from the blank customer import sheet.
- Search finds customers by name, contact, email, phone or device serial number.

**Help and user guide**
- A searchable help center (F1, the sidebar, Settings, or Ctrl+K) with how-to articles for every feature.
- Export the whole user guide as PDF, Word, a web page or Markdown.

**Activity and meeting recaps (g y)**
- Off until you turn it on. Notes the app and window in front every 30 seconds (not while idle or locked) and, if you also turn on screen text, reads your screens with OCR on this PC every minute (every 20 seconds in a meeting).
- Shows time per app, what you worked on, a timeline, and the meetings it saw (Teams, Zoom, Webex, Meet, or one you start by hand). Summarize the day there, or ask in Chat "what did I do today?".
- Recap a meeting: add the Teams transcript (.vtt/.docx) or your notes, and the screen text from the meeting is added. The assistant writes the summary, decisions, tasks and a follow-up email, and the tasks join the task list. A notification offers the recap when a meeting ends; "recap my last meeting" works in Chat.
- Private by design: kept in the data folder under Activity and deleted after 7 days (adjustable), windows with private words (passwords, banking, private browsing) are never captured, a red dot on the tray icon shows it is on, pause or stop it from the tray. An online AI gets screen text only if you allow it.

**Customer calls and meetings**
- Log customer calls and plan meetings with date, time, length, where (phone, link or room), the customer, and the deal or item they are about.
- Our team (people in Boardenda) and their side (outside contacts with company, email and phone).
- Each call keeps its own agenda, notes, recap and files, and Copy summary puts the whole record on the clipboard for an email.
- Action items with an owner and due date. Add one to any board and it becomes an item there with the owner and date filled in, so it shows in that person's My work; ticking it off, or finishing the item, closes it.
- The next action shows on the item the call is about (a phone tag in the table, and a Calls tab in the item panel).
- Recurring meetings (daily, weekdays, weekly, every 2 weeks, monthly) are scheduled about two months ahead; every meeting in the series keeps its own notes, recap, actions and files. Change the set-up for later meetings, or stop repeating, at any time.
- Calls and meetings appear on the Calendar (drag to move) and in the .ics export.

**Workdocs**
- Rich notes in any workspace: headings, lists, checklists, quotes, code, links and highlights, saved as you type.
- Markdown-style shortcuts (`#`, `-`, `[]`), pasting keeps formatting, and Print or PDF.
- A **Doc** column gives each item its own doc, opened beside the board.
- Docs are searchable, and deleted docs go to the trash.

**37 column types**
- Basic values: text, long text, numbers (with unit and summary), checkbox, rating, vote.
- Labels, people and teams: status, priority, dropdown, tags, people, team.
- Dates and time: date, timeline, week, hour, world clock, time tracking.
- Contact and place: link, email, phone, location, country, colour.
- Docs: a rich doc per item.
- Files and links between items: files, connect boards, mirror (list, sum, average, min, max, count, earliest or latest), dependency.
- Calculated values: formula, progress, auto number, item ID, creation log, last updated, subitem count.
- Button, which runs an automation when clicked.

**Formulas**
- Spreadsheet-style syntax with `{Column}` references and `{Timeline#Start}` / `{Timeline#End}`.
- About 50 functions: logic, maths, text, and dates including `WORKDAYS`, `ADD_DAYS` and `FORMAT_DATE`.
- Errors are reported as you type.

**Dependencies**
- Teams: group people into teams, and add teams outside Boardenda (other departments, vendors). A **Team** column records which team owns an item, or which teams it is waiting on.
- The **Dependencies** page shows who is waiting on whom across every board. It has a team-by-team matrix and a list marked blocked, at risk, waiting or on track. It is a record only: nobody is contacted.
- Link types: finish to start, start to start, finish to finish and start to finish, with optional lag.
- Flexible mode pushes dependent items later only when they would overlap. Strict mode keeps the gap. "None" turns shifting off.

**Views**
- Table: group summaries, column resize and reorder, filters with AND/OR, multi-level sort, hidden columns, group by any column.
- Kanban: lanes by status, people or dropdown.
- Gantt timeline: day, week or month zoom, drag to move or resize, and dependency arrows.
  - Critical path: highlights the chain of linked items that sets the finish date, and shows each item's slack.
  - Baselines: save a snapshot of the plan, then see the original dates under each bar and how many days each item has slipped.
  - Milestones: mark items with a checkbox column and they show as diamonds.
- Conditional colouring: rules such as "Status is Stuck" colour rows, kanban cards and Gantt bars.
- Calendar, chart (bars, columns, pie or donut), and workload by person and week against capacity.
- Form: submissions become items.
- Files gallery.
- Each board can save any number of views.

**Automations**
- Built as "When … if … then …" recipes, either from a gallery or a custom builder.
- 13 triggers, including:
  - status or column changes, item created, person assigned;
  - a date arrives, with an offset;
  - every day, weekday, week or month;
  - a button is clicked, an update is posted, all subitems are done.
- 18 actions, including:
  - set or clear values, move to a group or board, assign;
  - create items or subitems, notify, post an update;
  - start or stop timers, push dates.
- Time-based automations run from the tray and catch up on one missed day.

**Reports (g r)**
- Executive summary, weekly progress report, status overview, customer report and detailed status report, for all boards, a workspace, a folder, one board or one person, over any period, compared with the period before.
- Written summary drafted by the AI in Settings > AI (local Llama by default) and editable; export to PDF, Word, web page or Markdown, or copy as text.
- Snapshots: frozen copies with notes, compared with the next report, plus an automatic weekly progress snapshot every Monday with a weekly trend chart.

**Dashboards**
- Combine widgets across boards: numbers, battery (status mix), chart, workload, item list, table, calendar, timeline, team ownership (who owns what and who is waited on), countdown and notes.

**Personal**
- Home page.
- My work: overdue, today, this week and later, across all boards.
- Calendar: dated work from every board in month, week or agenda form, with drag to reschedule, person and board filters, quick add, and export to `.ics` for Outlook or Google Calendar.
- Inbox for mentions, assignments and automation notices.
- Portfolio: every board on one page with owner, progress, dates, overdue and blocked counts, and health (worked out automatically or set by hand) plus a status note.
- Timesheets: time from every Time tracking column by person and week, time logged by hand, and CSV export.
- Ctrl+K search and command palette. Press `?` for keyboard shortcuts (`g h` Home, `g c` Calendar, `n` new item, `/` search the board, Ctrl+P print).
- Windows notifications and an optional daily digest.

**Data**
- Import from Excel, CSV, Word, PDF, plain text or a picture. Pictures and photos of printed lists are read with OCR on this PC; Word tables are used directly, and Word lists become items with headings as groups.
- Every import opens a preview: fix any cell, rename columns, choose each column's type (or which column holds names, groups or parent items), and leave rows out before anything is created.
- A blank Excel import sheet (New board, or the arrow next to New on a board) has the right headers, drop-down lists and EXAMPLE rows; EXAMPLE rows are skipped on import. A "Subitem of" column makes subitems.
- Templates can be saved as a file and imported on another PC, and a template can also be made from a board file or an Excel sheet.
- Export to Excel or CSV, and to a portable `.board.json` board file.
- Print or save any board view or doc as PDF.
- Daily automatic backups with one-click restore, and a movable data folder.
- Archive and restore, plus a 30-day trash for deleted boards, groups, columns and items.
- Undo: Ctrl+Z, or the Undo button on the notice after a delete, reverses recent changes made in the session.

**Templates**
- Blank, project plan, team tasks, sales pipeline, bug tracker and content calendar.
- Save any board as your own template, with or without its items, and start new boards from it.
- A sample workspace and dashboard you can explore on first launch.

## Install

Download `Boardenda-Setup-<version>.exe` from [Releases](../../releases) and run it. Installed copies update themselves from GitHub releases.

A portable exe is also published. It does not auto-update.

Data is kept in `%LOCALAPPDATA%\Boardenda`. You can change this in Settings → Data & backups.

## Develop

```bash
npm ci
npm start            # build the UI and run the desktop app
npm run dev:web      # same UI and API in a browser at http://127.0.0.1:5179
npm test             # core engine tests (node:test)
npm run test:ui      # Playwright smoke test of every screen (needs playwright + chromium)
npm run dist         # Windows installer and portable exe in release/
npm run icons        # redraw build/icon.png and build/icon.ico (needs Python + Pillow)
```

### Layout

| Path | What it holds |
| --- | --- |
| `src/core/` | Engine, shared by the desktop app and the dev server: `db.js` (sql.js SQLite, atomic saves), `store.js` (boards, items, values, dependencies, notifications), `columns.js` (column type registry), `formula.js` (parser and evaluator), `automations.js`, `dashboards.js`, `templates.js`, `io.js` (import and export), `extract.js` (Word, PDF and OCR readers), `meetings.js` (calls, series and action items), `customers.js` (customer directory), `customer-intake.js` (paste reader and customer import), `capture.js` (Quick capture), `knowledge.js` (Ask: folder index and answers), `briefs.js` (Reports and snapshots), `assistant.js` and `mail.js` (Assistant cases and email reading), `api.js` (the API the UI calls) |
| `src/ui/` | Preact + htm interface, bundled by esbuild into `dist/ui` |
| `electron/` | Window, tray, scheduler, Windows notifications, native file dialogs, auto-update |
| `dev/server.js` | The same API over HTTP, for browser testing |
| `.github/workflows/build.yml` | Tests, builds the Windows installer, smoke-tests the packaged exe, and publishes a release when the version in `package.json` changes |

### Releasing

Bump `version` in `package.json` and push to `main`. CI builds, tests and publishes `v<version>`, and installed copies pick it up.
