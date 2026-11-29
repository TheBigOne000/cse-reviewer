# CSE Reviewer — Cleaned Question Bank (v1)

**Scope:** Civil Service Exam — Professional level only.
**Source:** Google Drive `cs question bank`, 109 JSON files, 10,429 Professional raw questions.
**Generated:** 2026-11-29 by `../build_clean.py` (re-runnable).

## Totals

| Area | Questions | Levels (100/level) |
|---|---|---|
| Verbal | 2,536 | 26 |
| Analytical | 749 | 8 |
| Numerical | 1,711 | 18 |
| General Information | 263 | 3 |
| **Total** | **5,259** | **55** |

- With explanation: 2,797 (53.2%). The rest show "No explanation yet for this item."
- Flagged for QA in the launch bank: 218 (`status = conflict_flagged` but with a
  resolvable answer — adjudicate before a paid launch).
- Drills saved separately: 1,961 unique no-choice items in `drills.json`
  (1,978 raw `source_matched_no_choices`).

## How the 5,259 was reached

The inventory's norm-question dedupe gave 5,206 MCQ-ready unique. This build
uses the **strict** dedupe (question + passage + choices), which keeps
legitimate template variants separate — e.g. the 36 "Which word does NOT
belong" items are 36 different word sets, not copies. That adds 53 items
(5,259 vs 5,206). Per-area levels still total 55.

Excluded, in order:
- 3,201 with fewer than 2 choices — includes the 1,978 no-choice drills
  (saved to `drills.json`) and other open-ended items.
- 1,074 with a missing or unresolvable correct answer (inventory: 1,094
  missing; 20 were recovered via `correct_answer_text` matching a choice).
- 676 strict duplicates.
- 19 where the answer key and the answer text disagree.
- 200 extra copies in 61 norm-question groups with 2+ different resolved
  answers — 1 item kept per question, the rest excluded (the inventory's
  "212 conflicting groups" counts groups where a copy merely lacks an
  answer; the true resolved-answer conflict set is 61 groups).

## Files

| File | Contents |
|---|---|
| `verbal.json` | 2,536 questions |
| `analytical.json` | 749 questions |
| `numerical.json` | 1,711 questions |
| `general-information.json` | 263 questions |
| `drills.json` | 1,961 no-choice drill items (later drill mode) |
| `manifest.json` | Machine-readable totals, levels, method |
| `README.md` | This file |

## Record format

```json
{
  "id": "CSE-VER-0001",
  "area": "Verbal",
  "topic": "Word Analogy",
  "question": "Hot : Cold :: Day : ?",
  "passage": null,
  "instructions": null,
  "choices": ["Sun", "Night", "Heat", "Light"],
  "correct_index": 1,
  "correct_answer": "Night",
  "explanation": "Hot is the opposite of Cold; similarly, Day is the opposite of Night.",
  "source": "…"
}
```

`correct_answer` always equals `choices[correct_index]`. `explanation` may be
`null`. `passage` is set for the 409 shared-passage items (reading
comprehension); `instructions` for the 3,117 items that carry one.

## Exam format used by the app

- Mock exams: 10 / 20 / 50 items (12 / 25 / 60 min) and a full mock of
  **170 items in 3h 10m**, sampled proportionally from the four areas
  (Verbal 82, Numerical 55, Analytical 24, General Information 9).
- CSC Professional passing mark shown in the app: 80%.
- Next exam date in the app: **7 March 2027** — confirm against the CSC
  schedule before launch; it is a single constant (`EXAM_DATE`) in `app.js`.
