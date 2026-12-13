"use strict";
const TIMES = [30, 60, 90], DEFAULT_TIME = 60;
const LEVELS = { easy: "かんたん", normal: "ノーマル", hard: "ハード", hardcore: "ハードコア" };
const KINDS = { gcd: "最大公約数", lcm: "最小公倍数" };
const RANK_KEY = "gls-rank-v2", KIND_KEY = "gls-kind", TIME_KEY = "gls-time";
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
// 「28と56」のように一番小さい数が他を割り切る問題（答え＝小さい数／大きい数）の割合
const DIVIDES_RATE = 0.05;
const dividesAll = (xs) => xs.every((x) => x % xs[0] === 0);

function makeNums(level, kind) {
  const sp = SPEC[level];
  const big = Math.random() < (sp.bigRate || 0);
  const max = big ? sp.bigMax : sp.max;
  const cap = big ? sp.bigCap : (kind === "lcm" && sp.lcmCap) || sp.cap;
  const coprime = Math.random() < COPRIME_RATE[kind];
  const divides = !coprime && Math.random() < DIVIDES_RATE;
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
    xs.sort((a, b) => a - b);
    if (dividesAll(xs) !== divides) continue;
    return xs;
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

// ---- 音（Web Audioで合成。音声ファイルなし） ----
const SOUND_KEY = "gls-sound";
const Sound = {
  on: (() => { try { return localStorage.getItem(SOUND_KEY) !== "off"; } catch { return true; } })(),
  ctx: null,
  unlock() { // ボタンを押したタイミングで呼ぶ（iPhoneは操作なしに音を出せない）
    try {
      if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (this.ctx.state === "suspended") this.ctx.resume();
    } catch {}
  },
  tone(freq, dur, { type = "sine", vol = 0.25, at = 0, slide = 0 } = {}) {
    if (!this.on || !this.ctx) return;
    const c = this.ctx, t = c.currentTime + at;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(c.destination);
    o.start(t); o.stop(t + dur + 0.02);
  },
  correct() { this.tone(880, 0.12, { type: "triangle" }); this.tone(1320, 0.18, { type: "triangle", at: 0.08 }); },
  wrong()   { this.tone(180, 0.35, { type: "square", vol: 0.12, slide: 0.7 }); },
  tick()    { this.tone(1000, 0.03, { type: "square", vol: 0.05 }); },          // ふだんのチクタク
  hurry()   { this.tone(1500, 0.05, { type: "square", vol: 0.09 }); },          // 残り10秒
  alarm()   { this.tone(2000, 0.06, { type: "square", vol: 0.12 }); },          // 残り5秒（0.5秒ごと）
  start()   { [523, 659, 784].forEach((f, i) => this.tone(f, 0.12, { type: "triangle", at: i * 0.09 })); },
  end()     { this.tone(784, 0.5, { type: "sawtooth", vol: 0.12 }); this.tone(523, 0.7, { type: "sawtooth", vol: 0.12, at: 0.2 }); },
};
function renderSound() {
  document.querySelectorAll(".soundBtn").forEach((b) => {
    b.textContent = Sound.on ? "🔊" : "🔇";
    b.setAttribute("aria-label", Sound.on ? "音を消す" : "音を出す");
  });
}
document.querySelectorAll(".soundBtn").forEach((b) => b.addEventListener("click", () => {
  Sound.on = !Sound.on;
  try { localStorage.setItem(SOUND_KEY, Sound.on ? "on" : "off"); } catch {}
  Sound.unlock();
  renderSound();
  if (Sound.on) Sound.correct();
}));
renderSound();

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
  Sound.unlock();
  game = {
    level, kind, sec, score: 0, misses: [], input: "",
    endAt: performance.now() + sec * 1000, q: null, lock: false, timer: null, paused: false, left: 0, beat: null,
  };
  $("hudLevel").textContent = `${LEVELS[level]}・${timeLabel(sec)}`;
  $("hudScore").textContent = "0";
  $("feedback").textContent = " ";
  $("feedback").className = "feedback";
  show("play");
  nextQ();
  Sound.start();
  game.timer = setInterval(tick, 50);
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
  if (left <= 0) { Sound.end(); return finish(); }
  // 時計の音：ふだんは1秒ごと、残り10秒で高い音、残り5秒で0.5秒ごとの警告音
  const beat = left <= 5 ? Math.ceil(left * 2) / 2 : Math.ceil(left);
  if (game.beat !== null && beat !== game.beat) {
    if (left <= 5) Sound.alarm(); else if (left <= 10) Sound.hurry(); else Sound.tick();
  }
  game.beat = beat;
}

function submit() {
  if (!game || game.lock || game.paused || !game.input) return;
  const v = parseInt(game.input, 10);
  const fb = $("feedback");
  if (v === game.q.answer) {
    game.score++;
    $("hudScore").textContent = game.score;
    Sound.correct();
    fb.textContent = "○ せいかい";
    fb.className = "feedback good";
    nextQ();
  } else {
    Sound.wrong();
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
  Sound.unlock();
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
  // ランキングに自動で登録（0問は登録しない）
  const before = (loadRank()[rankKey(last.kind, last.level, last.sec)] || [])[0];
  const rank = last.score > 0 ? saveResult(last) : 0;
  $("resBest").textContent =
    last.score === 0 ? "0問なのでランキングには入りません"
    : !before ? "はじめての記録！ 1位"
    : rank === 1 && last.score > before.score ? `🎉 1位を更新！（これまで ${before.score}問）`
    : rank ? `ランキング ${rank}位（1位は ${rank === 1 ? last.score : before.score}問）`
    : `ランキング圏外（20位まで。1位は ${before.score}問）`;
  $("misses").innerHTML = misses.length
    ? "まちがえた問題:<br>" + misses.map((m) =>
        `${m.nums.join("・")} の${m.type === "gcd" ? "最大公約数" : "最小公倍数"} → <b>${m.answer}</b>（${m.given}）`).join("<br>")
    : "";
  show("result");
}

// ---- ランキング（端末内保存） ----
function loadRank() {
  try { return JSON.parse(localStorage.getItem(RANK_KEY)) || {}; } catch { return {}; }
}
function saveRank(r) { try { localStorage.setItem(RANK_KEY, JSON.stringify(r)); } catch {} }

// 記録して順位を返す（20位に入らなければ 0）
function saveResult(last) {
  const r = loadRank();
  const key = rankKey(last.kind, last.level, last.sec);
  const list = r[key] || [];
  const entry = { score: last.score, miss: last.miss, at: new Date().toISOString(), id: Math.random().toString(36).slice(2) };
  list.push(entry);
  list.sort((a, b) => b.score - a.score || a.miss - b.miss || a.at.localeCompare(b.at));
  r[key] = list.slice(0, 20);
  saveRank(r);
  last.id = entry.id;
  return r[key].indexOf(entry) + 1;
}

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
        const d = new Date(x.at), hm = `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
        return `<li class="${x.id === highlightId ? "me" : ""}"><span>${i + 1}</span><span>${d.getMonth() + 1}/${d.getDate()} ${hm}</span><span class="s">${x.score}問</span>
          <span class="d">まちがい${x.miss}${x.name ? "・" + esc(x.name) : ""}</span></li>`;
      }).join("")
    : "<li><span></span><span>まだ記録がありません</span></li>";
  show("rank");
}
const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// ---- ボタン ----
$("levels").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) start(b.dataset.level); });
$("again").onclick = () => { setTime(last.sec); start(last.level); };
$("toHome").onclick = () => show("home");
$("resRank").onclick = () => openRank(last.level, last.id, last.kind, last.sec);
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
