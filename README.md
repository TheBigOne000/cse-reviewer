# CSE Reviewer v1 — Prototype

A working Bayaw-style reviewer for the **Civil Service Exam — Professional
level**, built from the cleaned question bank in `data/`.

## Preview it

The app loads its question files with `fetch`, so it must be served over
HTTP (opening `index.html` directly from disk will show the landing page
but the study/mock/vault views will report that the data could not load):

```bash
cd ~/workspace/cse-reviewer
python3 -m http.server 8123
# then open http://localhost:8123/
```

No build step, no dependencies, no account. Progress is saved in the
browser's localStorage on that device only.

## What's in the bank

| Area | Questions | Levels |
|---|---|---|
| Verbal | 2,536 | 26 |
| Analytical | 749 | 8 |
| Numerical | 1,711 | 18 |
| General Information | 263 | 3 |
| **Total** | **5,259** | **55** |

- 2,797 questions (53.2%) carry an explanation; the rest show
  "No explanation yet for this item."
- 218 items in the launch bank are flagged for QA (`conflict_flagged`
  with a resolvable answer) — adjudicate before a paid launch.
- 1,961 unique no-choice drill items are saved in `data/drills.json`
  for a future drill mode; they are **not** part of the 5,259.
- Method: strict dedupe (question + passage + choices), first occurrence
  wins; missing/unresolvable answers, answer-text mismatches and extra
  copies in truly-conflicting answer groups excluded. See
  `data/README.md` and `build_clean.py` (re-runnable).

The inventory's norm-question dedupe gave 5,206 MCQ-ready unique; this
build has 5,259 because the strict dedupe keeps legitimate template
variants separate (e.g. the 36 "Which word does NOT belong" items are 36
different word sets). Per-area levels still total 55.

## Features (all working in v1)

- **Landing page** — branding, headline, stats that match the dataset
  exactly (5,259 / 55 / 4 areas), a working sample question, FAQ.
- **Dashboard** — countdown to the exam (14 March 2027, per CSC
  Examination Announcement No. 06, s. 2026; it is one constant,
  `EXAM_DATE`, in `app.js`),
  daily goal (20/30/50/100), streak, XP, progress by area, weak spots,
  next best move, recent mock history.
- **Study session** — pick an area/topic and 10/20/50 questions; answer,
  see the correct answer + explanation, then rate Again/Hard/Good/Easy.
  **Ratings stay disabled until an answer is chosen, and XP is only
  awarded for answered questions** — the Bayaw XP-farming bug is fixed.
- **Mock exam** — 10 / 20 / 50 items (12 / 25 / 60 min) and a full
  **170-item mock in 3h 10m** sampled proportionally (Verbal 82,
  Numerical 55, Analytical 24, General Information 9), with a countdown
  timer, question navigator, flagging, unanswered-warning on submit,
  results page (score, 80% pass mark, time used, breakdown by area) and
  a solution review with Missed / Flagged / All filters.
- **Question vault** — full-text search across all 5,259 questions with
  area filter, pagination and show/hide answer.
- **Dark mode** — toggle in the header, persisted.
- **Bayaw fixes applied** — the countdown is set once to its final value
  (never animates up from 0); no bare "0" states while data loads (the
  page ships with the real numbers pre-rendered and shows
  "Loading questions…" / "Not started yet" instead); all counts on the
  page come from the same dataset.

## Files

```
cse-reviewer/
├── index.html          # all views (landing, dashboard, study, mock, vault)
├── styles.css          # light + dark theme
├── app.js              # routing, study, mock, vault, dashboard, progress
├── build_clean.py      # dataset builder (re-runnable)
├── data/
│   ├── verbal.json             # 2,536
│   ├── analytical.json         # 749
│   ├── numerical.json          # 1,711
│   ├── general-information.json# 263
│   ├── drills.json             # 1,961 no-choice drills (future mode)
│   ├── manifest.json           # totals, levels, method
│   └── README.md               # dataset method + counts
└── README.md           # this file
```

## Verified

- `node --check app.js` passes; all 9 files serve HTTP 200.
- Every data file is valid JSON; every `correct_index` points at
  `correct_answer`; all 5,259 IDs are unique.
- Numbers on the landing page and dashboard match `manifest.json`
  exactly (checked by script).
- Flow logic simulated against the real data in Node: study sampling,
  full-mock 170 mix (82/55/24/9, 170 unique IDs), 80% pass boundary
  (136/170), timers, 105-day countdown, vault search.
- One real bug found and fixed during verification: `renderDashboard`
  could throw on a direct `#/dashboard` load before the manifest
  arrived (`MANIFEST.totals` unguarded).

## Not verified (no headless browser available in this environment)

- Clicking through the views in a real browser (landing → study →
  mock → results), dark-mode rendering, and mobile layout. The code
  paths are the ones simulated above, but a live browser pass is
  still needed before showing this to users.

## Still missing for a production GitHub + Supabase version

- GitHub repo + GitHub Pages (or other) hosting and a domain.
- Supabase: auth (the Bayaw model is username + password, no email),
  `profiles` / `progress` / `srs_cards` / `mock_results` /
  `leaderboard` tables, RLS policies, and a sync layer replacing the
  localStorage progress in `app.js`.
- Leaderboards, 1v1 battles, study groups and global chat (present in
  Bayaw, not in this v1).
- QA adjudication of the 218 flagged items and the 61 conflicting
  groups (1 item kept per group), plus recovering keys for the 1,074
  unresolvable-answer items if they are ever to be added.
- The 1,961 no-choice drills as a typed-answer drill mode.
- Adding a pricing / post-trial explainer — a gap found in the
  Bayaw audit. (Exam date confirmed 29 Nov 2026: 14 March 2027,
  CSC Examination Announcement No. 06, s. 2026; filing from
  2 Nov 2026 until the 350,000 slots are filled; results target
  11 May 2027.)
- Mobile-layout pass and a live-browser test of every flow.
