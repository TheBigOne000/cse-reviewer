/* CSE Reviewer v1 — static prototype, localStorage progress only.
   No auth, no Supabase yet. Data: data/*.json (see data/manifest.json).
   Bayaw fixes applied here:
   - Countdown renders its final value immediately (set once, no count-up
     animation from 0).
   - Rating buttons stay disabled until an answer is chosen, and XP is
     only awarded for answered questions (no XP farming).
   - Stats are rendered from the real dataset; while data loads the page
     shows the pre-rendered numbers from the HTML, never 0.
*/
const EXAM_DATE = "2027-03-14"; // CSC CSE-PPT Professional, Exam. Announcement No. 06, s. 2026
const EXAM_LABEL = "14 March 2027";
const PASS_MARK = 80; // CSC Professional passing mark, %
const DATA_FILES = {
  "Verbal": "data/verbal.json",
  "Analytical": "data/analytical.json",
  "Numerical": "data/numerical.json",
  "General Information": "data/general-information.json",
};
const AREAS = ["Verbal", "Analytical", "Numerical", "General Information"];
const MOCK_SIZES = { "10": 12, "20": 25, "50": 60, "170": 190 }; // minutes
const FULL_MOCK_MIX = { "Verbal": 82, "Numerical": 55, "Analytical": 24, "General Information": 9 }; // = 170

const $ = (s, el) => (el || document).querySelector(s);
const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const shuffle = (a) => { const x = a.slice(); for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };
const todayStr = () => new Date().toISOString().slice(0, 10);

// ---------- state (localStorage) ----------
const LS_KEY = "cse-reviewer-v1";
let store = { xp: 0, goal: 50, answered: {}, mockHistory: [], streak: 0, lastDate: null, daily: { date: todayStr(), count: 0 } };
try { const raw = localStorage.getItem(LS_KEY); if (raw) store = { ...store, ...JSON.parse(raw) }; } catch (e) {}
if (store.daily.date !== todayStr()) { store.daily = { date: todayStr(), count: 0 }; }
function save() { try { localStorage.setItem(LS_KEY, JSON.stringify(store)); } catch (e) {} }
function touchStreak() {
  const today = todayStr();
  if (store.lastDate === today) return;
  const y = new Date(); y.setDate(y.getDate() - 1);
  const yesterday = y.toISOString().slice(0, 10);
  store.streak = (store.lastDate === yesterday) ? store.streak + 1 : 1;
  store.lastDate = today; save();
}
function recordAnswer(q, correct) {
  touchStreak();
  store.daily.count += 1;
  store.xp += correct ? 10 : 5; // XP only for answered questions
  store.answered[q.id] = { correct, area: q.area, topic: q.topic, ts: Date.now() };
  save();
}
function areaProgress(area, total) {
  const done = Object.values(store.answered).filter(a => a.area === area).length;
  return { done, total, pct: total ? Math.round(100 * done / total) : 0 };
}

// ---------- data ----------
let DATA = {};       // area -> questions[]
let MANIFEST = null;
let ALL = [];
async function loadData() {
  try {
    const m = await fetch("data/manifest.json").then(r => r.json());
    MANIFEST = m;
    for (const area of AREAS) {
      DATA[area] = await fetch(DATA_FILES[area]).then(r => r.json());
    }
    ALL = AREAS.flatMap(a => DATA[a]);
    renderStatsFromManifest();
  } catch (e) {
    // Served over file:// or fetch failed: stats already in the HTML stay as-is.
    $("#data-note").textContent = "Question data could not be loaded from this page. Serve this folder over HTTP (for example: python3 -m http.server) and reload.";
    $("#data-note").classList.remove("hidden");
  }
}
function renderStatsFromManifest() {
  if (!MANIFEST) return;
  const t = MANIFEST.totals;
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v.toLocaleString("en-PH"); };
  set("stat-questions", t.clean_mcq_total);
  set("stat-levels", t.total_levels);
  set("stat-areas", 4);
  set("stat-explained", t.with_explanation);
  set("dash-total-q", t.clean_mcq_total);
  // per-area counts on dashboard + study pickers
  AREAS.forEach(area => {
    const n = t.per_area[area];
    const el = document.querySelector(`[data-area-count="${area}"]`);
    if (el) el.textContent = n.toLocaleString("en-PH") + " questions";
    const lvl = document.querySelector(`[data-area-levels="${area}"]`);
    if (lvl) lvl.textContent = t.levels_at_100_per_level[area] + " levels";
  });
}

// ---------- countdown: final value rendered immediately, no animation ----------
function renderCountdown() {
  const exam = new Date(EXAM_DATE + "T00:00:00");
  const now = new Date();
  const days = Math.max(0, Math.ceil((exam - now) / 86400000));
  $$(".countdown-days").forEach(el => { el.textContent = days; });
  $$(".countdown-date").forEach(el => { el.textContent = EXAM_LABEL; });
}

// ---------- routing ----------
const VIEWS = ["landing", "dashboard", "study", "mock", "vault"];
function route() {
  const hash = (location.hash || "#/").replace("#/", "");
  const view = VIEWS.includes(hash) ? hash : "landing";
  $$(".view").forEach(v => v.classList.toggle("active", v.id === "view-" + view));
  $$("nav.main a").forEach(a => a.classList.toggle("active", a.dataset.view === view));
  if (view === "dashboard") renderDashboard();
  if (view === "vault") renderVault();
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", route);

// ---------- theme ----------
function applyTheme() {
  const t = localStorage.getItem("cse-reviewer-theme") || "light";
  document.documentElement.setAttribute("data-theme", t);
  $("#theme-toggle").textContent = t === "dark" ? "☀️ Light mode" : "🌙 Dark mode";
}
$("#theme-toggle").addEventListener("click", () => {
  const t = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
  localStorage.setItem("cse-reviewer-theme", t); applyTheme();
});

// ---------- landing sample question ----------
const SAMPLE = {
  question: "Hot : Cold :: Day : ?",
  choices: ["Sun", "Night", "Heat", "Light"],
  correct: 1,
  explanation: "Hot is the opposite of Cold; similarly, Day is the opposite of Night.",
};
function renderSample() {
  const box = $("#sample-box");
  box.innerHTML = `<p style="font-size:18px;font-weight:650">${esc(SAMPLE.question)}</p>` +
    SAMPLE.choices.map((c, i) =>
      `<button class="choice" data-i="${i}"><span class="key">${"ABCD"[i]}</span>${esc(c)}</button>`).join("") +
    `<div id="sample-feedback"></div>`;
  $$(".choice", box).forEach(btn => btn.addEventListener("click", () => {
    const i = +btn.dataset.i;
    $$(".choice", box).forEach(b => {
      b.disabled = true;
      if (+b.dataset.i === SAMPLE.correct) b.classList.add("correct");
      else if (b === btn) b.classList.add("wrong");
    });
    $("#sample-feedback").innerHTML = `<div class="feedback ${i === SAMPLE.correct ? "good" : "bad"}">
      <div class="answer">${i === SAMPLE.correct ? "Correct." : "Not quite — the answer is Night."}</div>
      <div>${esc(SAMPLE.explanation)}</div></div>`;
  }));
}

// ---------- dashboard ----------
function renderDashboard() {
  $("#dash-xp").textContent = store.xp.toLocaleString("en-PH");
  $("#dash-streak").textContent = store.streak + (store.streak === 1 ? " day" : " days");
  $("#dash-goal-count").textContent = `${store.daily.count} / ${store.goal}`;
  $("#dash-goal-bar").style.width = Math.min(100, 100 * store.daily.count / store.goal) + "%";
  $("#goal-select").value = String(store.goal);
  const total = MANIFEST ? MANIFEST.totals.clean_mcq_total : 5259;
  const answered = Object.keys(store.answered).length;
  $("#dash-answered").textContent = answered ? `${answered.toLocaleString("en-PH")} answered` : "Not started yet";
  $("#dash-answered-bar").style.width = Math.min(100, 100 * answered / total) + "%";
  // progress by area
  const wrap = $("#area-progress");
  wrap.innerHTML = AREAS.map(area => {
    const tot = MANIFEST ? MANIFEST.totals.per_area[area] : (DATA[area] || []).length;
    const p = areaProgress(area, tot);
    return `<div class="card"><h3>${area}</h3>
      <div class="progress-line"><span>${p.done.toLocaleString("en-PH")} answered</span><span>${tot.toLocaleString("en-PH")} questions</span></div>
      <div class="bar"><div style="width:${p.pct}%"></div></div>
      <p class="small muted">${p.done === 0 ? "Not started yet" : p.pct + "% complete"}</p>
      <a class="btn small" href="#/study" data-study-area="${area}">Study ${area}</a></div>`;
  }).join("");
  $$("[data-study-area]", wrap).forEach(a => a.addEventListener("click", () => {
    $("#study-area").value = a.dataset.studyArea; buildTopicOptions();
  }));
  // weak spots: topics with >=3 answered and <50% correct
  const byTopic = {};
  Object.values(store.answered).forEach(a => {
    byTopic[a.topic] = byTopic[a.topic] || { n: 0, ok: 0, area: a.area };
    byTopic[a.topic].n += 1; if (a.correct) byTopic[a.topic].ok += 1;
  });
  const weak = Object.entries(byTopic).filter(([, v]) => v.n >= 3 && v.ok / v.n < 0.5)
    .sort((a, b) => (a[1].ok / a[1].n) - (b[1].ok / b[1].n)).slice(0, 5);
  $("#weak-spots").innerHTML = weak.length ? weak.map(([t, v]) =>
    `<div class="vault-item"><strong>${esc(t)}</strong> <span class="muted">— ${v.ok} of ${v.n} correct (${Math.round(100 * v.ok / v.n)}%) · ${esc(v.area)}</span></div>`).join("")
    : `<p class="muted">No weak spots yet. Answer at least 3 questions in a topic and your weakest topics will show up here.</p>`;
  // next best move: lowest-accuracy area with questions left, else first unstarted
  let best = null, bestScore = Infinity;
  AREAS.forEach(area => {
    const tot = MANIFEST ? MANIFEST.totals.per_area[area] : 0;
    const p = areaProgress(area, tot);
    const acc = Object.values(store.answered).filter(a => a.area === area);
    const rate = acc.length ? acc.filter(a => a.correct).length / acc.length : 0.5;
    const score = p.done >= tot ? Infinity : (rate + p.pct / 500);
    if (score < bestScore) { bestScore = score; best = area; }
  });
  $("#next-move").innerHTML = best
    ? `<strong>${esc(best)}</strong> — ${areaProgress(best, MANIFEST ? MANIFEST.totals.per_area[best] : 0).done} answered so far. <a href="#/study">Start a session</a>`
    : `<p class="muted">All areas complete — try a full 170-item mock exam.</p>`;
  // mock history
  $("#mock-history").innerHTML = store.mockHistory.length ? store.mockHistory.slice(-5).reverse().map(m =>
    `<tr><td>${esc(m.date)}</td><td>${m.size} items</td><td>${m.score}%</td><td>${m.pass ? "Passed" : "Below 80%"}</td></tr>`).join("")
    : `<tr><td colspan="4" class="muted">No mock exams yet.</td></tr>`;
}
$("#goal-select").addEventListener("change", (e) => { store.goal = +e.target.value; save(); renderDashboard(); });

// ---------- study session ----------
let study = null; // {queue, idx, answered:boolean, picked:number|null, correctCount}
function buildTopicOptions() {
  const area = $("#study-area").value;
  const sel = $("#study-topic");
  const qs = DATA[area] || [];
  const counts = {};
  qs.forEach(q => { counts[q.topic] = (counts[q.topic] || 0) + 1; });
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  sel.innerHTML = `<option value="">All topics in ${esc(area)}</option>` +
    top.map(([t, n]) => `<option value="${esc(t)}">${esc(t)} (${n})</option>`).join("");
}
$("#study-area").addEventListener("change", buildTopicOptions);
$("#start-study").addEventListener("click", () => {
  const area = $("#study-area").value;
  const topic = $("#study-topic").value;
  const size = +$("#study-size").value;
  let pool = (DATA[area] || []).filter(q => !topic || q.topic === topic);
  if (!pool.length) { alert("No questions for that topic yet."); return; }
  study = { queue: shuffle(pool).slice(0, size), idx: 0, answered: false, picked: null, correctCount: 0, total: Math.min(size, pool.length) };
  $("#study-setup").classList.add("hidden");
  $("#study-player").classList.remove("hidden");
  renderStudyCard();
});
function renderStudyCard() {
  const q = study.queue[study.idx];
  study.answered = false; study.picked = null;
  $("#study-progress").textContent = `Question ${study.idx + 1} of ${study.queue.length}`;
  $("#study-bar").style.width = (100 * study.idx / study.queue.length) + "%";
  $("#study-q").innerHTML =
    `<div class="qmeta"><span class="tag">${esc(q.area)}</span><span class="tag">${esc(q.topic)}</span></div>` +
    (q.passage ? `<div class="passage">${esc(q.passage)}</div>` : "") +
    (q.instructions ? `<p class="instructions">${esc(q.instructions)}</p>` : "") +
    `<p style="font-size:18px;font-weight:650">${esc(q.question)}</p>` +
    q.choices.map((c, i) => `<button class="choice" data-i="${i}"><span class="key">${"ABCD"[i] || (i + 1)}</span>${esc(c)}</button>`).join("") +
    `<div id="study-feedback"></div>
     <div class="rating-row" id="rating-row">
       <button class="btn" data-rate="again" disabled>Again</button>
       <button class="btn" data-rate="hard" disabled>Hard</button>
       <button class="btn" data-rate="good" disabled>Good</button>
       <button class="btn" data-rate="easy" disabled>Easy</button>
     </div>
     <p class="small muted">Rate the card after you answer — ratings stay locked until you pick an answer, and they never add XP on their own.</p>
     <button class="btn ghost" id="end-study">End session</button>`;
  $$("#study-q .choice").forEach(btn => btn.addEventListener("click", () => {
    if (study.answered) return;
    study.answered = true; study.picked = +btn.dataset.i;
    const correct = study.picked === q.correct_index;
    if (correct) study.correctCount += 1;
    recordAnswer(q, correct);
    $$("#study-q .choice").forEach(b => {
      b.disabled = true;
      if (+b.dataset.i === q.correct_index) b.classList.add("correct");
      else if (b === btn) b.classList.add("wrong");
    });
    $("#study-feedback").innerHTML = `<div class="feedback ${correct ? "good" : "bad"}">
      <div class="answer">${correct ? "Correct." : "Not quite — the answer is " + esc(q.correct_answer) + "."}</div>
      <div>${q.explanation ? esc(q.explanation) : "No explanation yet for this item."}</div></div>`;
    // Now, and only now, enable the ratings.
    $$("#rating-row .btn").forEach(b => { b.disabled = false; });
  }));
  $$("#rating-row .btn").forEach(btn => btn.addEventListener("click", () => {
    if (!study.answered) return; // ratings never advance an unanswered card
    nextStudy();
  }));
  $("#end-study").addEventListener("click", endStudy);
}
function nextStudy() {
  study.idx += 1;
  if (study.idx >= study.queue.length) endStudy();
  else renderStudyCard();
}
function endStudy() {
  const done = Math.min(study.idx + (study.answered ? 1 : 0), study.queue.length);
  $("#study-player").classList.add("hidden");
  $("#study-setup").classList.remove("hidden");
  $("#study-summary").innerHTML = `<div class="card"><h3>Session done</h3>
    <p>You answered ${done} question${done === 1 ? "" : "s"} and got <strong>${study.correctCount} right</strong>.</p>
    <p class="muted small">XP is awarded only for answered questions. Your progress, streak and daily goal are saved on this device.</p></div>`;
  renderDashboard();
}

// ---------- mock exam ----------
let mock = null; // {qs, idx, answers:{}, flags:Set, secondsLeft, timerId, startedAt, size}
$("#start-mock").addEventListener("click", () => {
  const size = +$("#mock-size").value;
  let qs;
  if (size === 170) {
    qs = [];
    AREAS.forEach(area => { qs.push(...shuffle(DATA[area] || []).slice(0, FULL_MOCK_MIX[area])); });
    qs = shuffle(qs);
  } else {
    qs = shuffle(ALL).slice(0, size);
  }
  if (qs.length < size) { alert("Not enough questions loaded yet — wait for the data to load and try again."); return; }
  mock = { qs, idx: 0, answers: {}, flags: new Set(), secondsLeft: MOCK_SIZES[String(size)] * 60, size, startedAt: Date.now(), timerId: null };
  $("#mock-setup").classList.add("hidden");
  $("#mock-player").classList.remove("hidden");
  $("#mock-results").classList.add("hidden");
  mock.timerId = setInterval(() => {
    mock.secondsLeft -= 1;
    if (mock.secondsLeft <= 0) { submitMock(true); return; }
    renderTimer();
  }, 1000);
  renderMockCard();
});
function renderTimer() {
  const s = Math.max(0, mock.secondsLeft);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const el = $("#mock-timer");
  el.textContent = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  el.classList.toggle("low", s < 300);
}
function renderMockCard() {
  const q = mock.qs[mock.idx];
  renderTimer();
  $("#mock-progress").textContent = `Question ${mock.idx + 1} of ${mock.qs.length}`;
  $("#mock-bar").style.width = (100 * Object.keys(mock.answers).length / mock.qs.length) + "%";
  $("#mock-q").innerHTML =
    `<div class="qmeta"><span class="tag">${esc(q.area)}</span><span class="tag">${esc(q.topic)}</span>
     <button class="btn small" id="flag-btn">${mock.flags.has(mock.idx) ? "★ Flagged" : "☆ Flag"}</button></div>` +
    (q.passage ? `<div class="passage">${esc(q.passage)}</div>` : "") +
    (q.instructions ? `<p class="instructions">${esc(q.instructions)}</p>` : "") +
    `<p style="font-size:18px;font-weight:650">${esc(q.question)}</p>` +
    q.choices.map((c, i) => `<button class="choice ${mock.answers[mock.idx] === i ? "selected" : ""}" data-i="${i}"><span class="key">${"ABCD"[i] || (i + 1)}</span>${esc(c)}</button>`).join("");
  $$("#mock-q .choice").forEach(btn => btn.addEventListener("click", () => {
    mock.answers[mock.idx] = +btn.dataset.i;
    $$("#mock-q .choice").forEach(b => b.classList.toggle("selected", +b.dataset.i === mock.answers[mock.idx]));
    renderMockNav(); renderMockCardProgress();
  }));
  $("#flag-btn").addEventListener("click", () => {
    if (mock.flags.has(mock.idx)) mock.flags.delete(mock.idx); else mock.flags.add(mock.idx);
    renderMockCard(); renderMockNav();
  });
  $("#mock-prev").disabled = mock.idx === 0;
  $("#mock-next").textContent = mock.idx === mock.qs.length - 1 ? "Review & submit" : "Next";
  renderMockNav();
}
function renderMockCardProgress() {
  $("#mock-bar").style.width = (100 * Object.keys(mock.answers).length / mock.qs.length) + "%";
}
function renderMockNav() {
  $("#mock-nav").innerHTML = mock.qs.map((_, i) =>
    `<button data-i="${i}" class="${mock.answers[i] !== undefined ? "answered" : ""} ${mock.flags.has(i) ? "flagged" : ""} ${i === mock.idx ? "current" : ""}">${i + 1}</button>`).join("");
  $$("#mock-nav button").forEach(b => b.addEventListener("click", () => { mock.idx = +b.dataset.i; renderMockCard(); }));
}
$("#mock-prev").addEventListener("click", () => { if (mock.idx > 0) { mock.idx -= 1; renderMockCard(); } });
$("#mock-next").addEventListener("click", () => {
  if (mock.idx < mock.qs.length - 1) { mock.idx += 1; renderMockCard(); }
  else submitMock(false);
});
$("#mock-submit").addEventListener("click", () => submitMock(false));
function fmtTime(ms) {
  const s = Math.floor(ms / 1000);
  return `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}
function submitMock(auto) {
  if (!mock) return;
  clearInterval(mock.timerId);
  const unanswered = mock.qs.length - Object.keys(mock.answers).length;
  if (!auto && unanswered > 0 && !confirm(`${unanswered} question${unanswered === 1 ? " is" : "s are"} unanswered and will count as wrong. Submit anyway?`)) {
    mock.timerId = setInterval(() => { mock.secondsLeft -= 1; if (mock.secondsLeft <= 0) { submitMock(true); return; } renderTimer(); }, 1000);
    return;
  }
  let correct = 0;
  const byArea = {};
  mock.qs.forEach((q, i) => {
    const ok = mock.answers[i] === q.correct_index;
    if (ok) correct += 1;
    byArea[q.area] = byArea[q.area] || { n: 0, ok: 0 };
    byArea[q.area].n += 1; if (ok) byArea[q.area].ok += 1;
  });
  const score = Math.round(1000 * correct / mock.qs.length) / 10;
  const pass = score >= PASS_MARK;
  const used = Date.now() - mock.startedAt;
  store.mockHistory.push({ date: todayStr(), size: mock.qs.length, score, pass });
  store.xp += correct * 2; save();
  $("#mock-player").classList.add("hidden");
  const res = $("#mock-results");
  res.classList.remove("hidden");
  res.innerHTML = `<div class="card"><h2>${auto ? "Time up — " : ""}Mock exam results</h2>
    <p class="stat-num">${score}%</p>
    <p>${correct} of ${mock.qs.length} correct · ${pass ? "Passed" : "Below the " + PASS_MARK + "% passing mark"} · Time used ${fmtTime(used)}</p>
    <h3>Breakdown by area</h3>
    <table><tr><th>Area</th><th>Correct</th><th>Score</th></tr>
    ${AREAS.filter(a => byArea[a]).map(a => `<tr><td>${a}</td><td>${byArea[a].ok} / ${byArea[a].n}</td><td>${Math.round(100 * byArea[a].ok / byArea[a].n)}%</td></tr>`).join("")}
    </table>
    <h3>Solution review</h3>
    <div class="field-row"><div><label class="field">Show</label>
      <select id="review-filter"><option value="all">All questions</option><option value="missed">Missed only</option><option value="flagged">Flagged only</option></select></div></div>
    <div id="review-list"></div>
    <p style="margin-top:16px"><button class="btn primary" id="mock-again">Take another mock</button>
    <a class="btn" href="#/dashboard">Back to dashboard</a></p></div>`;
  const drawReview = () => {
    const f = $("#review-filter").value;
    const list = mock.qs.map((q, i) => ({ q, i })).filter(({ q, i }) => {
      if (f === "missed") return mock.answers[i] !== q.correct_index;
      if (f === "flagged") return mock.flags.has(i);
      return true;
    });
    $("#review-list").innerHTML = list.length ? list.map(({ q, i }) => {
      const mine = mock.answers[i];
      const ok = mine === q.correct_index;
      return `<div class="vault-item"><div class="qmeta"><span class="tag">${esc(q.area)}</span><span class="tag">${esc(q.topic)}</span>
        <span class="pill" style="background:${ok ? "var(--good-soft)" : "var(--bad-soft)"};color:${ok ? "var(--good)" : "var(--bad)"}">${ok ? "Correct" : "Missed"}</span></div>
        <p><strong>Q${i + 1}.</strong> ${esc(q.question)}</p>
        <p class="small">Your answer: <strong>${mine === undefined ? "No answer" : esc(q.choices[mine])}</strong> · Correct answer: <strong>${esc(q.correct_answer)}</strong></p>
        <p class="small muted">${q.explanation ? esc(q.explanation) : "No explanation yet for this item."}</p></div>`;
    }).join("") : `<p class="muted">Nothing to show for this filter.</p>`;
  };
  $("#review-filter").addEventListener("change", drawReview);
  drawReview();
  $("#mock-again").addEventListener("click", () => {
    res.classList.add("hidden");
    $("#mock-setup").classList.remove("hidden");
    mock = null;
  });
  renderDashboard();
}

// ---------- vault / search ----------
let vaultPage = 0;
function renderVault() {
  const q = ($("#vault-search").value || "").trim().toLowerCase();
  const area = $("#vault-area").value;
  const pool = ALL.filter(item =>
    (!area || item.area === area) &&
    (!q || (item.question + " " + item.topic + " " + (item.passage || "")).toLowerCase().includes(q)));
  const perPage = 20;
  const pages = Math.max(1, Math.ceil(pool.length / perPage));
  vaultPage = Math.min(vaultPage, pages - 1);
  const slice = pool.slice(vaultPage * perPage, (vaultPage + 1) * perPage);
  $("#vault-count").textContent = ALL.length
    ? `${pool.length.toLocaleString("en-PH")} of ${ALL.length.toLocaleString("en-PH")} questions`
    : "Loading questions…";
  $("#vault-list").innerHTML = slice.map(item => `
    <div class="vault-item"><div class="qmeta"><span class="tag">${esc(item.area)}</span><span class="tag">${esc(item.topic)}</span></div>
    ${item.passage ? `<div class="passage">${esc(item.passage)}</div>` : ""}
    <p><strong>${esc(item.question)}</strong></p>
    <button class="btn small vault-show">Show answer</button>
    <div class="vault-answer hidden"><p>Answer: <strong>${esc(item.correct_answer)}</strong></p>
    <p class="small muted">${item.explanation ? esc(item.explanation) : "No explanation yet for this item."}</p></div></div>`).join("")
    || `<p class="muted">No questions match that search.</p>`;
  $$("#vault-list .vault-show").forEach(b => b.addEventListener("click", () => {
    const ans = b.nextElementSibling;
    ans.classList.toggle("hidden");
    b.textContent = ans.classList.contains("hidden") ? "Show answer" : "Hide answer";
  }));
  $("#vault-prev").disabled = vaultPage === 0;
  $("#vault-next").disabled = vaultPage >= pages - 1;
  $("#vault-page").textContent = `Page ${vaultPage + 1} of ${pages}`;
}
$("#vault-search").addEventListener("input", () => { vaultPage = 0; renderVault(); });
$("#vault-area").addEventListener("change", () => { vaultPage = 0; renderVault(); });
$("#vault-prev").addEventListener("click", () => { if (vaultPage > 0) { vaultPage -= 1; renderVault(); } });
$("#vault-next").addEventListener("click", () => { vaultPage += 1; renderVault(); });

// ---------- boot ----------
applyTheme();
renderCountdown();
renderSample();
buildTopicOptions();
loadData().then(() => { buildTopicOptions(); renderDashboard(); });
route();
