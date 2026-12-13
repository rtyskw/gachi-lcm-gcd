"use strict";
const TIMES = [30, 60, 90], DEFAULT_TIME = 60;
const LEVELS = { easy: "かんたん", normal: "ノーマル", hard: "ハード", hardcore: "ハードコア" };
const KINDS = { gcd: "最大公約数", lcm: "最小公倍数" };
const RANK_KEY = "gls-rank-v2", NAME_KEY = "gls-name", KIND_KEY = "gls-kind", TIME_KEY = "gls-time";
const rankKey = (kind, level, sec) => kind + ":" + level + ":" + sec;
const timeLabel = (sec) => (sec === 60 ? "1分" : sec + "秒");
let sec = (() => { try { const v = +localStorage.getItem(TIME_KEY); return TIMES.includes(v) ? v : DEFAULT_TIME; } catch { return DEFAULT_TIME; } })();
let kind = (() => { try { return localStorage.getItem(KIND_KEY) === "lcm" ? "lcm" : "gcd"; } catch { return "gcd"; } })();

const $ = (id) => document.getElementById(id);
const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const lcm = (a, b) => (a / gcd(a, b)) * b;
const gcdN = (xs) => xs.reduce(gcd);
const lcmN = (xs) => xs.reduce(lcm);

// ---- 問題生成 ----
// レベルごとの範囲。big = たまに出す大きい数（確率 bigRate）
const SPEC = {
  easy:     { n: [2],       min: 2,  max: 30, cap: 120 },
  normal:   { n: [2],       min: 3,  max: 80, cap: 400, lcmCap: 150 },
  hard:     { n: [2, 2, 3], min: 6,  max: 99, cap: 2500,  bigRate: 0.1, bigMax: 200, bigCap: 5000 },
  hardcore: { n: [3],       min: 10, max: 99, cap: 6000,  bigRate: 0.1, bigMax: 300, bigCap: 20000 },
};
// 「共通の約数が1だけ」（互いに素）の問題を出す割合
const COPRIME_RATE = { gcd: 0.015, lcm: 0.25 };

function makeNums(level, kind) {
  const sp = SPEC[level];
  const big = Math.random() < (sp.bigRate || 0);
  const max = big ? sp.bigMax : sp.max;
  const cap = big ? sp.bigCap : (kind === "lcm" && sp.lcmCap) || sp.cap;
  const coprime = Math.random() < COPRIME_RATE[kind];
  const n = pick(sp.n);
  for (let t = 0; t < 2000; t++) {
    let xs;
    if (coprime) {
      xs = Array.from({ length: n }, () => rnd(sp.min, max));
      if (gcdN(xs) !== 1) continue;
    } else {
      const g = rnd(2, Math.floor(max / 2));
      const top = Math.floor(max / g);
      xs = Array.from({ length: n }, () => g * rnd(1, top));
      if (Math.min(...xs) < sp.min) continue;
    }
    if (xs.includes(1)) continue;                     // 1は出さない
    if (new Set(xs).size !== xs.length) continue;     // 同じ数は並べない
    if (lcmN(xs) > cap) continue;
    return xs.sort((a, b) => a - b);
  }
  return kind === "lcm" ? [7, 17] : [12, 18];
}

function makeQuestion(level, kind, prevKey) {
  let nums;
  for (let t = 0; t < 50; t++) {                      // 直前と同じ問題は出さない
    nums = makeNums(level, kind);
    if (nums.join() !== prevKey) break;
  }
  return { nums, type: kind, key: nums.join(), answer: kind === "gcd" ? gcdN(nums) : lcmN(nums) };
}

// ---- 画面 ----
const screens = ["home", "play", "result", "rank"];
function show(id) {
  screens.forEach((s) => ($(s).hidden = s !== id));
  document.body.classList.toggle("lock", id === "home" || id === "play");
  window.scrollTo(0, 0);
}

// ---- ゲーム ----
let game = null;

function start(level) {
  game = {
    level, kind, sec, score: 0, misses: [], input: "",
    endAt: performance.now() + sec * 1000, q: null, lock: false, timer: null, paused: false, left: 0,
  };
  $("hudLevel").textContent = `${LEVELS[level]}・${timeLabel(sec)}`;
  $("hudScore").textContent = "0";
  $("feedback").textContent = " ";
  $("feedback").className = "feedback";
  show("play");
  nextQ();
  game.timer = setInterval(tick, 100);
  tick();
}

function nextQ() {
  game.q = makeQuestion(game.level, game.kind, game.q && game.q.key);
  game.input = "";
  $("qNums").innerHTML = game.q.nums.join("<i>と</i>");
  $("qType").textContent = game.q.type === "gcd" ? "の 最大公約数 は？" : "の 最小公倍数 は？";
  $("qType").className = "qtype " + game.q.type;
  renderInput();
}

function renderInput() { $("answer").textContent = game.input || " "; }

function tick() {
  if (!game || game.paused) return;
  const left = Math.max(0, (game.endAt - performance.now()) / 1000);
  $("hudTime").textContent = left.toFixed(1);
  const bar = $("bar");
  bar.style.width = (left / game.sec) * 100 + "%";
  bar.classList.toggle("low", left < 5);
  if (left <= 0) finish();
}

function submit() {
  if (!game || game.lock || game.paused || !game.input) return;
  const v = parseInt(game.input, 10);
  const fb = $("feedback");
  if (v === game.q.answer) {
    game.score++;
    $("hudScore").textContent = game.score;
    fb.textContent = "○ せいかい";
    fb.className = "feedback good";
    nextQ();
  } else {
    game.misses.push({ ...game.q, given: v });
    fb.textContent = `✕ こたえは ${game.q.answer}`;
    fb.className = "feedback bad";
    const a = $("answer");
    a.classList.remove("shake"); void a.offsetWidth; a.classList.add("shake");
    game.lock = true; // まちがいは0.8秒止まる（時間は進む）
    setTimeout(() => { if (game) { game.lock = false; nextQ(); } }, 800);
  }
}

function press(k) {
  if (!game || game.lock || game.paused) return;
  if (k === "del") game.input = game.input.slice(0, -1);
  else if (k === "ok") return submit();
  else if (game.input.length < 6) game.input = (game.input + k).replace(/^0+(?=\d)/, "");
  renderInput();
}

$("pad").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (b) press(b.dataset.k || b.textContent);
});
document.addEventListener("keydown", (e) => {
  if ($("play").hidden || !$("confirm").hidden) return;
  if (/^\d$/.test(e.key)) press(e.key);
  else if (e.key === "Backspace") press("del");
  else if (e.key === "Enter") press("ok");
});

// ---- やめる（確認中はタイマーを止める） ----
$("quit").onclick = () => {
  if (!game || game.paused) return;
  game.paused = true;
  game.left = game.endAt - performance.now();
  $("confirm").hidden = false;
  $("quitNo").focus();
};
$("quitNo").onclick = () => {
  if (!game) return;
  game.endAt = performance.now() + game.left;
  game.paused = false;
  $("confirm").hidden = true;
};
$("quitYes").onclick = () => {
  if (game) clearInterval(game.timer);
  game = null;
  $("confirm").hidden = true;
  show("home");
};

let last = null;
function finish() {
  clearInterval(game.timer);
  last = { level: game.level, kind: game.kind, sec: game.sec, score: game.score, miss: game.misses.length, saved: false };
  const misses = game.misses;
  game = null;
  $("resScore").textContent = last.score;
  $("resDetail").textContent = `${KINDS[last.kind]}・${LEVELS[last.level]}・${timeLabel(last.sec)}・まちがい ${last.miss}`;
  const best = (loadRank()[rankKey(last.kind, last.level, last.sec)] || [])[0];
  $("resBest").textContent = !best ? "はじめての記録！" : last.score > best.score ? `🎉 1位を更新！（これまで ${best.score}問）` : `1位は ${best.name} の ${best.score}問`;
  $("misses").innerHTML = misses.length
    ? "まちがえた問題:<br>" + misses.map((m) =>
        `${m.nums.join("・")} の${m.type === "gcd" ? "最大公約数" : "最小公倍数"} → <b>${m.answer}</b>（${m.given}）`).join("<br>")
    : "";
  $("nameForm").hidden = last.score === 0;
  $("name").value = localStorage.getItem(NAME_KEY) || "";
  show("result");
}

// ---- ランキング（端末内保存） ----
function loadRank() {
  try { return JSON.parse(localStorage.getItem(RANK_KEY)) || {}; } catch { return {}; }
}
function saveRank(r) { try { localStorage.setItem(RANK_KEY, JSON.stringify(r)); } catch {} }

$("nameForm").addEventListener("submit", (e) => {
  e.preventDefault();
  if (!last || last.saved) return;
  const name = $("name").value.trim() || "ななし";
  try { localStorage.setItem(NAME_KEY, name); } catch {}
  const r = loadRank();
  const key = rankKey(last.kind, last.level, last.sec);
  const list = r[key] || [];
  const entry = { name, score: last.score, miss: last.miss, at: new Date().toISOString(), id: Math.random().toString(36).slice(2) };
  list.push(entry);
  list.sort((a, b) => b.score - a.score || a.miss - b.miss || a.at.localeCompare(b.at));
  r[key] = list.slice(0, 20);
  saveRank(r);
  last.saved = true;
  openRank(last.level, entry.id, last.kind, last.sec);
});

let rankLevel = "easy", rankKind = kind, rankSec = sec;
function openRank(level, highlightId, k, t) {
  rankLevel = level || rankLevel;
  rankKind = k || rankKind;
  rankSec = t || rankSec;
  [...$("rankTimes").children].forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.sec === rankSec)));
  [...$("rankTabs").children].forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.level === rankLevel)));
  [...$("rankModes").children].forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.kind === rankKind)));
  const list = loadRank()[rankKey(rankKind, rankLevel, rankSec)] || [];
  $("rankList").innerHTML = list.length
    ? list.map((x, i) => {
        const d = new Date(x.at);
        return `<li class="${x.id === highlightId ? "me" : ""}"><span>${i + 1}</span><span>${esc(x.name)}</span><span class="s">${x.score}問</span>
          <span class="d">${d.getMonth() + 1}/${d.getDate()}・まちがい${x.miss}</span></li>`;
      }).join("")
    : "<li><span></span><span>まだ記録がありません</span></li>";
  show("rank");
}
const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// ---- ボタン ----
$("levels").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) start(b.dataset.level); });
$("again").onclick = () => { setTime(last.sec); start(last.level); };
$("toHome").onclick = () => show("home");
$("openRank").onclick = () => openRank(null, null, kind, sec);
$("rankBack").onclick = () => show("home");
$("rankTabs").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) openRank(b.dataset.level); });

$("rankModes").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) openRank(null, null, b.dataset.kind); });
function setKind(k) {
  kind = k;
  try { localStorage.setItem(KIND_KEY, k); } catch {}
  [...$("modes").children].forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.kind === k)));
}
$("modes").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) setKind(b.dataset.kind); });
setKind(kind);
function setTime(t) {
  sec = t;
  try { localStorage.setItem(TIME_KEY, String(t)); } catch {}
  [...$("times").children].forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.sec === t)));
}
$("times").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) setTime(+b.dataset.sec); });
$("rankTimes").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) openRank(null, null, null, +b.dataset.sec); });
setTime(sec);

// 旧ランキング（時間の区別なし＝30秒）を「30秒」に引き継ぐ
(() => {
  const r = loadRank(); let changed = false;
  for (const k of Object.keys(r)) if (k.split(":").length === 2) { r[k + ":30"] = r[k]; delete r[k]; changed = true; }
  if (changed) saveRank(r);
})();
show("home");

// iOS Safari でダブルタップ・ピンチの拡大を止める
document.addEventListener("dblclick", (e) => e.preventDefault(), { passive: false });
document.addEventListener("gesturestart", (e) => e.preventDefault(), { passive: false });

// ---- PWA ----
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
