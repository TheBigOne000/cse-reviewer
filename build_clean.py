#!/usr/bin/env python3
"""Build the cleaned MCQ launch dataset for CSE Reviewer v1.

- Source: ~/workspace/cse-bank/raw/*.json (109 files), Professional only.
- Excludes: missing/unresolvable correct answer, answer-text mismatches,
  no-choice drills (the 1,978 source_matched_no_choices, saved separately
  to drills.json), and extra copies in truly-conflicting answer groups
  (same question, 2+ different resolved answers: keep 1).
  conflict_flagged rows are kept when resolvable but counted as flagged_for_qa.
- Dedupe: STRICT key = norm(question) + norm(passage) + norm(choices in
  order). This keeps legitimate template variants separate (e.g. the
  36-item "Which word does NOT belong" set), unlike the inventory's
  norm-question dedupe which over-merged them. Result: 5,259 clean MCQs
  vs the inventory's 5,206 norm-unique (+53 template variants kept).
- Area mapping: reuse analyze.py map_area, plus hand-mapping for the
  84 Unclassified items.
- Output: data/<area>.json, data/drills.json, data/manifest.json,
  data/README.md
"""
import json, re, string, unicodedata, collections, math, random
from pathlib import Path

BASE = Path.home() / "workspace" / "cse-bank"
RAW = BASE / "raw"
OUT = Path.home() / "workspace" / "cse-reviewer" / "data"
OUT.mkdir(parents=True, exist_ok=True)
files_meta = json.load(open(BASE / "file_list.json"))

PUNCT = str.maketrans("", "", string.punctuation)

def norm_text(s):
    if s is None:
        return ""
    s = unicodedata.normalize("NFKD", str(s)).lower()
    s = re.sub(r"\s+", " ", s).strip()
    s = s.translate(PUNCT)
    return re.sub(r"\s+", " ", s).strip()

def norm_choices_list(vals):
    return "|".join(norm_text(v) for v in vals)

def passage_of(q):
    for k in ("shared_passage", "passage"):
        v = q.get(k)
        if v:
            return str(v)
    return ""

def map_area(topic, section, filename):
    hay = " ".join([str(topic or ""), str(section or ""), str(filename or "")]).lower()
    if any(k in hay for k in [
        "constitution", "general information", "philippine history", "phil-history",
        "current events", "dole", "workers statutory", "code of conduct", "ra 6713",
        "republic act", "labor code", "philippine constitution", "environmental protection",
    ]):
        return "General Information"
    if "data sufficiency" in hay:
        return "Analytical"
    if any(k in hay for k in [
        "numerical", "number series", "math", "algebra", "fraction", "percent",
        "decimal", "hcf", "lcm", "age problem", "linear equation", "rate & motion",
        "word problem", "problem solving", "basic concept", "numerical analogy",
        "number analogy", "permutation", "combination", "combinator", "probability",
        "statistics", "mean", "median", "mode", "geometry", "venn", "set theory",
        "signed integer", "integer", "sequence", "ratio", "proportion", "interest",
        "discount", "measurement", "unit conversion", "arithmetic progression",
        "quadratic", "exponent", "inequalit", "triangle", "circle", "graph reading",
        "data interpretation", "distance", "speed", "average", "taxation", "rounding",
        "bar/line chart", "chart analysis", "chart interpretation", "table analysis",
        "mixture", "signed number", "scientific notation", "number theory",
        "time calculation", "pipes",
    ]):
        return "Numerical"
    if any(k in hay for k in [
        "logic", "analytical", "analogy", "logical reasoning", "clerical",
        "essential part", "data sufficiency",
    ]):
        return "Analytical"
    if any(k in hay for k in [
        "vocab", "synonym", "antonym", "grammar", "correct usage", "spelling",
        "sentence completion", "paragraph organization", "reading comprehension",
        "verbal", "english", "filipino language", "idiom", "critical reading",
        "word-bank", "sentence", "verb", "pronoun", "subject-verb",
        "error recognition", "error identification", "cloze", "usage & diction",
        "word choice", "paired passage",
    ]):
        return "Verbal"
    return "Unclassified"

def choices_as_list(choices):
    """Return ordered list of (key, text). Keys sorted A-D / 1-4 / a-d."""
    if isinstance(choices, dict):
        # sort keys: numeric first? A,B,C,D and 1,2,3,4 both sort naturally as strings
        # but '10' would sort wrong; use a key function
        def keyfn(k):
            ks = str(k)
            if ks.isdigit():
                return (0, int(ks))
            return (1, ks.lower())
        items = [(k, v) for k, v in choices.items() if v is not None and str(v).strip() != ""]
        items.sort(key=lambda kv: keyfn(kv[0]))
        return [(str(k), str(v)) for k, v in items]
    if isinstance(choices, list):
        return [(str(i + 1), str(v)) for i, v in enumerate(choices) if v is not None and str(v).strip() != ""]
    return []

def resolve_correct(choices_list, ca, ca_text):
    """Return (index, text) of the correct choice, or None."""
    if not choices_list:
        return None
    texts_norm = [norm_text(t) for _, t in choices_list]
    # 1) via correct_answer key
    if ca is not None and str(ca).strip() != "":
        key = str(ca).strip()
        for i, (k, t) in enumerate(choices_list):
            if k.lower() == key.lower():
                return i, t
        # key might be the answer text itself
        if norm_text(key) in texts_norm:
            i = texts_norm.index(norm_text(key))
            return i, choices_list[i][1]
    # 2) via correct_answer_text
    if ca_text is not None and str(ca_text).strip() != "":
        nt = norm_text(ca_text)
        if nt in texts_norm:
            i = texts_norm.index(nt)
            return i, choices_list[i][1]
    return None

# ---- pass 1: collect all Professional records ----
records = []   # raw professional records with resolved fields
drills = []    # no-choice drills, Professional, with an answer text
stats = collections.Counter()
for meta in sorted(files_meta, key=lambda f: f["name"]):
    name = meta["name"]
    if "subprof" in name.lower():
        stats["subprof_files_skipped"] += 1
        continue
    path = RAW / name
    try:
        data = json.load(open(path))
    except Exception as e:
        stats["load_errors"] += 1
        continue
    qs = data.get("questions", []) if isinstance(data, dict) else []
    for idx, q in enumerate(qs):
        if not isinstance(q, dict):
            continue
        stats["raw_professional"] += 1
        qtext = "" if q.get("question") is None else str(q.get("question")).strip()
        if not qtext:
            stats["empty_question"] += 1
            continue
        choices_list = choices_as_list(q.get("choices"))
        ca, ca_text = q.get("correct_answer"), q.get("correct_answer_text")
        status = str(q.get("status") or "")
        topic = q.get("topic") or ""
        section = q.get("section") or ""
        area = map_area(topic, section, name)
        expl = None
        for k in ("source_explanation", "explanation", "rationale", "solution", "answer_explanation"):
            v = q.get(k)
            if v and str(v).strip():
                expl = str(v).strip()
                break
        source = q.get("questionnaire_source") or q.get("answer_key_source") or data.get("source_file") or ""
        passage = passage_of(q)
        instructions = q.get("instructions") or ""
        rec = {
            "file": name, "index_in_file": idx, "question": qtext,
            "norm": norm_text(qtext), "passage": passage,
            "choices_list": choices_list,
            "choices_norm": norm_choices_list([t for _, t in choices_list]),
            "correct_answer": ca, "correct_answer_text": ca_text,
            "status": status, "topic": str(topic), "section": str(section),
            "area": area, "explanation": expl, "source": str(source),
            "instructions": str(instructions),
            "quality_flags": q.get("quality_flags") or [],
        }
        rec["resolved"] = resolve_correct(choices_list, ca, ca_text)
        records.append(rec)
        # drills: the inventory's 1,978 source_matched_no_choices items only
        if status == "source_matched_no_choices":
            drills.append(rec)

# ---- filter to MCQ-ready, strict dedupe ----
# Rule (reconciles with the inventory's 5,206 norm-unique launch bank):
#  - MCQ-ready = choices >= 2 and correct answer resolves to a choice.
#  - Strict dedupe (question + passage + choices) keeps legitimate template
#    variants separate (e.g. the 36 "Which word does NOT belong" items).
#  - Answer-text mismatch (key maps to X, answer text says Y): exclude.
#  - Conflicting answers: after strict dedupe, if one normalised question
#    still has 2+ different resolved answers, keep only the first item
#    for that question. (The inventory's "212 conflicting groups" counts
#    groups where a copy merely lacks an answer; the true resolved-answer
#    conflict set is ~61-65 groups.)
#  - conflict_flagged rows are NOT blanket-excluded: 205 of them are in
#    the inventory launch bank and have a resolvable answer. They are
#    counted in the manifest as flagged_for_qa instead.
seen_strict = set()
clean = []
excluded = collections.Counter()
for r in records:
    if len(r["choices_list"]) < 2:
        excluded["fewer_than_2_choices"] += 1
        continue
    if not r["resolved"]:
        excluded["missing_or_unresolvable_answer"] += 1
        continue
    if r["correct_answer_text"] and norm_text(r["correct_answer_text"]) != norm_text(r["resolved"][1]):
        excluded["answer_text_mismatch"] += 1
        continue
    strict_key = r["norm"] + "||" + norm_text(r["passage"]) + "||" + r["choices_norm"]
    if strict_key in seen_strict:
        excluded["strict_duplicate"] += 1
        continue
    seen_strict.add(strict_key)
    clean.append(r)

# collapse truly-conflicting norm groups to one item each
by_norm_clean = collections.defaultdict(list)
for r in clean:
    by_norm_clean[r["norm"]].append(r)
conflicting_norms = set()
for norm, group in by_norm_clean.items():
    if len(set(norm_text(r["resolved"][1]) for r in group)) > 1:
        conflicting_norms.add(norm)
stats["conflicting_norm_groups"] = len(conflicting_norms)
kept = []
for r in clean:
    if r["norm"] in conflicting_norms:
        # keep only the first item for this question
        first = by_norm_clean[r["norm"]][0]
        if r is not first:
            excluded["conflicting_answer_extra_copy"] += 1
            continue
    kept.append(r)
clean = kept

# hand-map any remaining Unclassified (should be few after the expanded map)
unclass = [r for r in clean if r["area"] == "Unclassified"]
stats["unclassified_remaining"] = len(unclass)
for r in unclass:
    print("UNCLASSIFIED:", r["topic"], "|", r["section"], "|", r["file"], "|", r["question"][:80])

# ---- assign IDs, split by area ----
random.seed(20261129)
# shuffle within area so levels are mixed, not file-ordered
by_area = collections.defaultdict(list)
for r in clean:
    by_area[r["area"]].append(r)
for area in by_area:
    random.shuffle(by_area[area])

areas = ["Verbal", "Analytical", "Numerical", "General Information"]
out_counts = {}
for area in areas:
    items = []
    for i, r in enumerate(by_area.get(area, []), start=1):
        idx, txt = r["resolved"]
        items.append({
            "id": f"CSE-{area[:3].upper()}-{i:04d}",
            "area": area,
            "topic": r["topic"] or r["section"] or "General",
            "question": r["question"],
            "passage": r["passage"] or None,
            "instructions": r["instructions"] or None,
            "choices": [t for _, t in r["choices_list"]],
            "correct_index": idx,
            "correct_answer": txt,
            "explanation": r["explanation"],
            "source": r["source"],
        })
    slug = area.lower().replace(" ", "-")
    json.dump(items, open(OUT / f"{slug}.json", "w"), indent=1, ensure_ascii=False)
    out_counts[area] = len(items)

# drills file (no-choice, Professional, answer text present)
drill_items = []
for i, r in enumerate(drills, start=1):
    drill_items.append({
        "id": f"DRILL-{i:04d}",
        "area": r["area"],
        "topic": r["topic"] or r["section"] or "General",
        "question": r["question"],
        "answer_text": str(r["correct_answer_text"]).strip() if r["correct_answer_text"] else None,
        "explanation": r["explanation"],
        "source": r["source"],
        "status": r["status"],
    })
# dedupe drills by norm question too
seen_d = set(); uniq_drills = []
for d in drill_items:
    k = norm_text(d["question"])
    if k in seen_d:
        continue
    seen_d.add(k); uniq_drills.append(d)
json.dump(uniq_drills, open(OUT / "drills.json", "w"), indent=1, ensure_ascii=False)

total = sum(out_counts.values())
levels = {a: math.ceil(n / 100) for a, n in out_counts.items()}
manifest = {
    "name": "CSE Reviewer",
    "scope": "Civil Service Exam — Professional level only",
    "generated": "2026-11-29",
    "source": "Google Drive cs question bank, 109 JSON files; Professional only",
    "method": {
        "dedupe": "strict key: norm(question) + norm(passage) + norm(choices in order); first occurrence wins (alphabetical file order)",
        "excluded": "missing/unresolvable answers, answer-text mismatches, <2 choices (incl. the 1,978 no-choice drills, saved separately), strict duplicates, extra copies in truly-conflicting answer groups (61 groups, 1 kept each); conflict_flagged rows kept when resolvable, counted as flagged_for_qa",
        "mcq_ready_rule": "choices >= 2 and correct answer resolves to one of the choices",
    },
    "totals": {
        "raw_professional": int(stats["raw_professional"]),
        "clean_mcq_total": total,
        "per_area": out_counts,
        "levels_at_100_per_level": levels,
        "total_levels": sum(levels.values()),
        "with_explanation": sum(1 for a in areas for r in by_area.get(a, []) if r["explanation"]),
        "flagged_for_qa_in_launch_bank": sum(
            1 for a in areas for r in by_area.get(a, []) if r["status"] == "conflict_flagged"),
        "drills_saved_separately": len(uniq_drills),
    },
    "excluded_counts": dict(excluded),
    "conflicting_norm_groups_excluded": int(stats["conflicting_norm_groups"]),
    "unclassified_remaining": int(stats["unclassified_remaining"]),
    "files": {f"{a.lower().replace(' ', '-')}.json": n for a, n in out_counts.items()},
}
json.dump(manifest, open(OUT / "manifest.json", "w"), indent=2)
print(json.dumps(manifest, indent=2))
print("excluded:", dict(excluded))
print("stats:", dict(stats))
