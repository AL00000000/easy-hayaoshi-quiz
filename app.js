"use strict";
// ===================== 基本ユーティリティ =====================
const $ = (s) => document.querySelector(s);
const app = $("#app");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const rid = () => Math.random().toString(36).slice(2, 10);
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { localStorage.setItem(k, JSON.stringify(v)); },
};
// ===================== 効果音（Web Audio で合成。音声ファイルは使わない） =====================
const Sound = {
  ctx: null,
  unlock() { // ブラウザは操作があるまで音を出せないので、最初のクリック/キーで準備する
    if (!this.ctx) { const A = window.AudioContext || window.webkitAudioContext; if (A) this.ctx = new A(); }
    if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
  },
  tone(freq, start, dur, { type = "sine", vol = 0.25, attack = 0.005, filter = null } = {}) {
    const ctx = this.ctx; if (!ctx) return;
    const t = ctx.currentTime + start;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node = o;
    if (filter) { const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = filter; o.connect(f); node = f; }
    node.connect(g); g.connect(ctx.destination);
    o.start(t); o.stop(t + dur + 0.05);
  },
  noise(start, dur, { vol = 0.2, hp = 1000, lp = 12000 } = {}) {
    const ctx = this.ctx; if (!ctx) return;
    const t = ctx.currentTime + start, len = Math.ceil(ctx.sampleRate * dur), b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const s = ctx.createBufferSource(), h = ctx.createBiquadFilter(), l = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = b; h.type = "highpass"; h.frequency.value = hp; l.type = "lowpass"; l.frequency.value = lp;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(h); h.connect(l); l.connect(g); g.connect(ctx.destination); s.start(t); s.stop(t + dur);
  },
  // 出題：「ジャン！」（和音を一発＋シンバル。se.html の候補3を本人が選択・2026-11-27）
  start() {
    for (const f of [261.6, 329.6, 392, 523.3]) this.tone(f, 0, 0.8, { type: "sawtooth", vol: 0.09, filter: 3000 });
    this.tone(130.8, 0, 0.8, { type: "square", vol: 0.12, filter: 800 });
    this.noise(0, 0.9, { vol: 0.12, hp: 5000 });
  },
  // 早押し：「ピロリローン」
  buzz() {
    [1047, 1319, 1568, 2093].forEach((f, i) => this.tone(f, i * 0.055, 0.09, { type: "triangle", vol: 0.22 }));
    this.tone(2093, 0.22, 0.45, { type: "triangle", vol: 0.2 });
    this.tone(2637, 0.22, 0.45, { type: "sine", vol: 0.08 });
  },
  // 正解：「ピンポーン」
  correct() {
    this.tone(1319, 0, 0.35, { vol: 0.3 }); this.tone(2638, 0, 0.2, { vol: 0.06 });
    this.tone(1047, 0.3, 0.9, { vol: 0.3 }); this.tone(2094, 0.3, 0.5, { vol: 0.06 });
  },
  // 不正解：「ブブー」
  wrong() {
    this.tone(140, 0, 0.14, { type: "square", vol: 0.18, attack: 0.01, filter: 900 });
    this.tone(140, 0.2, 0.55, { type: "square", vol: 0.18, attack: 0.01, filter: 900 });
  },
};
document.addEventListener("pointerdown", () => Sound.unlock(), true);
document.addEventListener("keydown", () => Sound.unlock(), true);

// 一時停止できるタイマー（registry ごとにまとめて止める・再開する）
class PTimer {
  constructor(reg, fn, ms) { this.reg = reg; this.fn = fn; this.left = ms; reg.add(this); if (!reg.paused) this.run(); }
  run() { if (this.id || this.done) return; this.t0 = performance.now(); this.id = setTimeout(() => { this.id = null; this.done = true; this.reg.delete(this); this.fn(); }, Math.max(0, this.left)); }
  hold() { if (!this.id) return; clearTimeout(this.id); this.id = null; this.left -= performance.now() - this.t0; }
  cancel() { clearTimeout(this.id); this.id = null; this.done = true; this.reg.delete(this); }
}
function makeRegistry() {
  const r = new Set(); r.paused = false;
  r.pause = () => { r.paused = true; for (const t of r) t.hold(); };
  r.resume = () => { r.paused = false; for (const t of [...r]) t.run(); };
  return r;
}
const THUMB_DOWN = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M15 3H6c-.83 0-1.54.5-1.84 1.22l-3.02 7.05c-.09.23-.14.47-.14.73v2c0 1.1.9 2 2 2h6.31l-.95 4.57-.03.32c0 .41.17.79.44 1.06L9.83 23l6.59-6.59c.36-.36.58-.86.58-1.41V5c0-1.1-.9-2-2-2zm4 0v12h4V3h-4z"/></svg>`;
// スマホなどタッチ操作の端末か（キーボードの案内を出し分ける）
const TOUCH = window.matchMedia && matchMedia("(pointer: coarse)").matches;
const QMAP = Object.fromEntries(window.QUESTIONS.map((q) => [q.id, q]));

// ===================== プロフィール・ランク =====================
let profile = LS.get("ehq.profile", null);
if (!profile) { profile = { id: rid(), name: "ゲスト" + Math.floor(Math.random() * 900 + 100), rating: 1000, games: 0 }; LS.set("ehq.profile", profile); }
const saveProfile = () => { LS.set("ehq.profile", profile); drawMe(); if (typeof cloudSync === "function") cloudSync(); };
// レーティング → ランク（境界は暫定）
const RANKS = [["S", 1500], ["A", 1300], ["B", 1100], ["C", -Infinity]];
const rankOf = (r) => RANKS.find(([, t]) => r >= t)[0];
// ランクD（2026-12-01 本人指定）：レーティング1000未満は、表示はCのまま、出題では内部のランクDとして扱い、
// 4割をランクD専用の超簡単な問題（データの「印」欄に「ランクD」・q.rankD）から出す。専用の問題はランクD以外・今日の10問には出さない
const RANK_D_BELOW = 1000, RANK_D_SHARE = 0.4;
const playRankOf = (r) => (r < RANK_D_BELOW ? "D" : rankOf(r));
const RANK_TARGET = { D: 0.8, C: 0.7, B: 0.55, A: 0.4, S: 0.25 }; // そのランクの部屋で狙う正答率
function drawMe() {
  $("#me-box").innerHTML = `${esc(profile.name)} <span class="rank">${rankOf(profile.rating)}</span> ${Math.round(profile.rating)}`;
}

// ===================== 問題の統計（正答率・ブーイング・問題レーティング） =====================
// 構造: stats[qid] = { seen, answered, correct, byRank:{C:{answered,correct},...}, rating, boo:{correct,wrong,none},
//                     pos:[10]（正解者が押した位置：問題文の0-10%,10-20%,…の件数）, booReasons:[{key,cat,name,reasons,text,at}] }
// rating は「問題のレーティング」（将来案）。強い人が間違えると上がる。
let stats = LS.get("ehq.stats", {});
const saveStats = () => LS.set("ehq.stats", stats);
function qs(id) {
  if (!stats[id]) stats[id] = { seen: 0, answered: 0, correct: 0, byRank: {}, rating: 1000, boo: { correct: 0, wrong: 0, none: 0 } };
  return stats[id];
}
// 利用者が少ないうちは全体の正答率、ランク別のデータが溜まったらランク別を使う
const RANK_MIN_SAMPLES = 10;
function accuracyFor(id, rank) {
  const s = stats[id];
  if (!s) return null;
  const br = s.byRank[rank];
  if (br && br.answered >= RANK_MIN_SAMPLES) return br.correct / br.answered;
  if (s.answered >= 3) return s.correct / s.answered;
  return null;
}
const BOO_REASONS = ["答えが複数ありうる", "事実の誤り", "易しすぎる", "難しすぎる", "問題文が分かりにくい", "読み・選択肢がおかしい", "その他"];
const isBadCandidate = (s) => s && s.boo.correct >= 2 && s.boo.correct >= Math.max(1, s.correct) * 0.2;
const POS_BINS = 10;
const posBin = (pos) => Math.min(POS_BINS - 1, Math.max(0, Math.floor(pos * POS_BINS)));
function recordReveal(q, results, players) {
  const s = qs(q.id);
  s.pos ||= Array(POS_BINS).fill(0);
  s.seen += players.length;
  for (const [pid, r] of Object.entries(results)) {
    const p = players.find((x) => x.id === pid);
    const rating = p ? p.rating : 1000;
    const rk = rankOf(rating);
    s.answered++; if (r.ok) s.correct++;
    if (r.ok && typeof r.pos === "number") s.pos[posBin(r.pos)]++;
    const br = (s.byRank[rk] ||= { answered: 0, correct: 0 });
    br.answered++; if (r.ok) br.correct++;
    // 問題レーティング（Elo）：プレイヤーが正解＝問題の負け
    const e = 1 / (1 + 10 ** ((rating - s.rating) / 400));
    s.rating += 16 * ((r.ok ? 0 : 1) - e);
  }
  saveStats();
}

// ===================== 自分の成績（アカウント単位） =====================
// 将来アカウント機能（端末をまたいだ同期）を作るときに丸ごと移せるよう、プロフィールIDごとに分けて保存する。
// 構造: { total:{seen,answered,correct}, genre:{[ジャンル]:{seen,answered,correct}}, pos:[10]（正解時の押し位置）, posWrong:[10] }
const myKey = () => "ehq.me." + profile.id;
let me = LS.get(myKey(), null) || { total: { seen: 0, answered: 0, correct: 0 }, genre: {}, pos: Array(POS_BINS).fill(0), posWrong: Array(POS_BINS).fill(0) };
const saveMe = () => { LS.set(myKey(), me); if (typeof cloudSync === "function") cloudSync(); };
function recordMine(q, r) {
  const gs = (me.genre[q.genre] ||= { seen: 0, answered: 0, correct: 0 });
  for (const t of [me.total, gs]) { t.seen++; if (r) { t.answered++; if (r.ok) t.correct++; } }
  if (r && typeof r.pos === "number") (r.ok ? me.pos : me.posWrong)[posBin(r.pos)]++;
  saveMe();
}
// 押し位置の分布（10%刻みの棒グラフ）
function posChart(bins, label) {
  const n = bins.reduce((a, b) => a + b, 0), max = Math.max(1, ...bins);
  return `<div class="pos-chart" title="${esc(label)}">${bins.map((v, i) => `<div class="pos-col"><div class="pos-bar" style="height:${Math.round((60 * v) / max)}px"></div><div class="pos-v">${v || ""}</div><div class="pos-l">${i * 10}%</div></div>`).join("")}</div><div class="muted">${esc(label)}（${n}件）</div>`;
}
const posAvg = (bins) => { const n = bins.reduce((a, b) => a + b, 0); return n ? Math.round(bins.reduce((a, v, i) => a + v * (i * 10 + 5), 0) / n) : null; };

// ===================== かな処理 =====================
const toHira = (s) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
function norm(s) {
  s = String(s).normalize("NFKC");
  s = toHira(s);
  return s.replace(/[\s・、。.,，．!！?？「」『』（）()＝=〜~"'’]/g, "");
}
function acceptSet(q) {
  return new Set([q.answer, q.reading, ...(q.accept || [])].map(norm));
}
// ----- 音声・文字入力の正誤判定 -----
// 方針（本人の要望）: 表記ゆれで正解を×にしないことを優先する。多少甘くて誤って○になるのは許容。
// 1) 表記の正規化（カタカナ/ひらがな・ヴ/バ行・ぢ/じ・づ/ず・長音・大文字小文字）
// 2) 「料理」「県」「川」などの分類語は、付いていても付いていなくても○（トルコ料理 ← トルコ）
// 3) 漢字とかなの混ぜ書きは○（長谷川町子 ← 長谷川まちこ）
// 4) かなで答えたときの1文字違い（読みが5文字以上）、2文字違い（9文字以上）は○
const isKana = (s) => /^[ぁ-ゖ]+$/.test(s);
function loose(s) {
  return norm(s).toLowerCase()
    .replace(/ゔぁ/g, "ば").replace(/ゔぃ/g, "び").replace(/ゔぇ/g, "べ").replace(/ゔぉ/g, "ぼ").replace(/ゔ/g, "ぶ")
    .replace(/ぢ/g, "じ").replace(/づ/g, "ず").replace(/ー/g, "");
}
// 分類語 [表記, 読み…]。答えがこの表記で終わるときだけ、表記と読みの両方から外した形も正解にする（トルコ料理 → トルコ）。
// 「星」「人」「教」は外すと別の答えになる（金星→金、仏教→仏）ので入れない
const SUFFIX_PAIRS = [
  ["料理", "りょうり"], ["県", "けん"], ["府", "ふ"], ["都", "と"], ["道", "どう"], ["市", "し"], ["町", "まち", "ちょう"], ["村", "むら", "そん"], ["区", "く"],
  ["川", "がわ", "かわ"], ["山", "さん", "やま", "ざん"], ["島", "しま", "じま", "とう"], ["湖", "こ"], ["駅", "えき"], ["語", "ご"],
  ["座", "ざ"], ["寺", "じ", "でら", "てら"], ["神社", "じんじゃ"], ["城", "じょう"], ["城郭", "じょうかく"], ["博士", "はかせ"], ["先生", "せんせい"],
  ["さん", "さん"], ["くん", "くん"], ["ちゃん", "ちゃん"], ["様", "さま"], ["大王", "だいおう"], ["警部", "けいぶ"], ["天皇", "てんのう"], ["運河", "うんが"], ["海峡", "かいきょう"],
  ["砂漠", "さばく"], ["山脈", "さんみゃく"], ["諸島", "しょとう"], ["大陸", "たいりく"], ["海", "かい", "うみ"], ["半島", "はんとう"], ["の滝", "のたき"], ["滝", "たき"],
  ["祭り", "まつり"], ["祭", "まつり", "さい"], ["公園", "こうえん"], ["条約", "じょうやく"], ["事件", "じけん"], ["の戦い", "のたたかい"], ["の乱", "のらん"],
  ["時代", "じだい"], ["幕府", "ばくふ"], ["星団", "せいだん"], ["星雲", "せいうん"],
].map((xs) => xs.map(loose)).sort((a, b) => b[0].length - a[0].length);
// 外しても別の答えになりにくい語（これ以外で外した形は、ほかの問題の答えと同じなら正解にしない）
const SAFE_SUFFIXES = new Set(["料理", "県", "府", "都", "語", "さん", "くん", "ちゃん", "様", "先生", "博士"].map(loose));
// 入力側から外すのは SAFE_SUFFIXES だけ（「東京都」→「東京」など）
// かな1文字の読み（と・ふ・ご）は外すと別の言葉になりやすいので除く（まひと→まひ）
const INPUT_SUFFIXES = SUFFIX_PAIRS.filter(([k]) => SAFE_SUFFIXES.has(k)).flat().filter((x) => !(x.length === 1 && isKana(x))).sort((a, b) => b.length - a.length);
// 全問題の答え・読み・別解（ほかの問題の答えを甘い判定で正解にしないために使う）
const KNOWN_ANSWERS = new Set(window.QUESTIONS.flatMap((q) => [q.answer, q.reading, ...(q.accept || [])].map(loose)));
// 答えの表記と読みから、分類語を外した [表記, 読み, 安全か] の組を作る
function answerPairs(q) {
  const rd = loose(q.reading), out = [];
  for (const f of [q.answer, ...(q.accept || [])].map(loose)) {
    out.push([f, rd, true]);
    for (const [k, ...rs] of SUFFIX_PAIRS) {
      if (!f.endsWith(k) || f.length - k.length < 1) continue;
      const rr = rs.find((r) => rd.endsWith(r) && rd.length - r.length >= 2);
      if (rr) out.push([f.slice(0, -k.length), rd.slice(0, -rr.length), SAFE_SUFFIXES.has(k)]);
    }
  }
  if (q.genre === "株式") out.push(...companyShortPairs(q.answer, q.reading));
  return out;
}
// 株式の問題は、社名の後ろの「製菓」「ホールディングス」などを省いても正解にする（森永製菓←森永、アサヒグループホールディングス←アサヒ。本人の要望・2026-11-30）
// 2段まで省ける（信越化学工業→信越化学→信越）。省いた形が3社以上の答えの頭と同じ（三菱・三井・住友・日本・東京など）ときは、どの会社か決まらないので正解にしない
// 省いた形がほかの問題の答えそのもののときも正解にしない（judgeText の safe=false の扱い）
const COMPANY_SUFFIXES = [
  ["ホールディングス", "ほーるでぃんぐす"], ["フィナンシャルグループ", "ふぃなんしゃるぐるーぷ"], ["グループ", "ぐるーぷ"], ["製作所", "せいさくしょ"], ["重工業", "じゅうこうぎょう"],
  ["工業", "こうぎょう"], ["産業", "さんぎょう"], ["製菓", "せいか"], ["製薬", "せいやく"], ["薬品", "やくひん"], ["乳業", "にゅうぎょう"], ["食品", "しょくひん"],
  ["電機", "でんき"], ["電気", "でんき"], ["電工", "でんこう"], ["電子", "でんし"], ["化学", "かがく"], ["化成", "かせい"], ["自動車", "じどうしゃ"],
  ["商事", "しょうじ"], ["物産", "ぶっさん"], ["建設", "けんせつ"], ["不動産", "ふどうさん"], ["電鉄", "でんてつ"], ["鉄道", "てつどう"], ["電力", "でんりょく"],
  ["ガス", "がす"], ["郵船", "ゆうせん"], ["汽船", "きせん"], ["航空", "こうくう"], ["興業", "こうぎょう"], ["紡績", "ぼうせき"], ["製鉄", "せいてつ"], ["精機", "せいき"],
  ["銀行", "ぎんこう"], ["証券", "しょうけん"], ["エレクトロニクス", "えれくとろにくす"], ["ファーマ", "ふぁーま"],
].map((xs) => xs.map(loose)).sort((a, b) => b[0].length - a[0].length);
let STOCK_ANSWERS_LOOSE = null;
function companyShortPairs(answer, reading) {
  STOCK_ANSWERS_LOOSE ||= window.QUESTIONS.filter((x) => x.genre === "株式").map((x) => loose(x.answer));
  const out = [];
  let f = loose(answer), rd = loose(reading);
  for (let step = 0; step < 2; step++) {
    const hit = COMPANY_SUFFIXES.find(([k, r]) => f.endsWith(k) && rd.endsWith(r) && f.length - k.length >= 2 && rd.length - r.length >= 2);
    if (!hit) break;
    f = f.slice(0, -hit[0].length); rd = rd.slice(0, -hit[1].length);
    if (STOCK_ANSWERS_LOOSE.filter((a) => a.startsWith(f)).length >= 3) break;
    out.push([f, rd, false]);
  }
  return out;
}
// 数字を漢数字に直す（3→三、88→八十八、2026→二千二十六）。答えが漢数字の問題に、数字や音声入力（「3」と入る）で答えても正解にするため（本人の要望・2026-11-30）
function kanjiNum(n) {
  const D = "〇一二三四五六七八九", small = (x) => [[1000, "千"], [100, "百"], [10, "十"]].reduce((o, [u, k]) => { const d = Math.floor(x / u) % 10; return o + (d ? (d === 1 ? "" : D[d]) + k : ""); }, "") + (x % 10 ? D[x % 10] : "");
  if (n === 0) return "〇";
  if (n >= 1e8) return null;
  const man = Math.floor(n / 1e4), rest = n % 1e4;
  return (man ? small(man) + "万" : "") + small(rest);
}
const numToKanji = (x) => (/\d/.test(x) ? x.replace(/\d+/g, (d) => kanjiNum(Number(d)) ?? d) : x);
function inputVariants(s) {
  const v = new Set([s, s.replace(/です$/, ""), s.replace(/^(こたえは|えーと|えっと)/, ""), s.replace(/^(株式会社|かぶしきがいしゃ)|(株式会社|かぶしきがいしゃ)$/, "")]);
  for (const x of [...v]) for (const suf of INPUT_SUFFIXES) if (x.length - suf.length >= 2 && x.endsWith(suf)) v.add(x.slice(0, -suf.length));
  for (const x of [...v]) v.add(numToKanji(x)); // 3→三
  return [...v].filter(Boolean);
}
const isHan = (c) => /\p{Script=Han}/u.test(c);
// 漢字の音読みの表（onyomi.js。Unicode Unihan から作った JIS第1・第2水準の漢字）。音声入力を使うときだけ読み込む
let onyomiMap = null, onyomiLoading = null;
function loadOnyomi() {
  return onyomiLoading ||= new Promise((ok) => {
    const sc = document.createElement("script");
    sc.src = BASE + "onyomi.js";
    sc.onload = () => { onyomiMap = new Map(String(window.ONYOMI || "").split("|").map((e) => { const [k, v] = e.split(":"); return [k, new Set(String(v || "").split(","))]; })); ok(); };
    sc.onerror = () => ok();
    document.head.appendChild(sc);
  });
}
const sameOn = (a, b) => { const A = onyomiMap && onyomiMap.get(a), B = onyomiMap && onyomiMap.get(b); return !!(A && B) && [...A].some((x) => B.has(x)); };
// 3文字以上で、同じ音読みを持つ漢字1文字だけが違う（東堂葵←藤堂葵：東と藤はどちらも「とう」）。音声入力のときだけ使う（本人指定・2026-11-30）
function kanjiOneOff(a, b) {
  if (a.length !== b.length || a.length < 3 || a === b) return false;
  let diff = 0;
  for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) { if (!isHan(a[k]) || !isHan(b[k]) || !sameOn(a[k], b[k]) || ++diff > 1) return false; }
  return diff === 1;
}
function editDistance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
// 漢字とかなの混ぜ書き: 漢字部分は答えの表記に、かな部分は読みに、順番どおり含まれていればよい
function mixedMatch(inp, ans, rd) {
  const segs = inp.match(/[ぁ-ゖ]+|[^ぁ-ゖ]+/g) || [];
  if (segs.length < 2 || !segs.some(isKana) || segs.every(isKana)) return false;
  let pa = 0, pr = 0, covered = 0;
  for (let i = 0; i < segs.length; i++) {
    const g = segs[i], kana = isKana(g), src = kana ? rd : ans, from = kana ? pr : pa;
    const at = src.indexOf(g, from);
    if (at < 0 || (i === 0 && at !== 0)) return false;
    if (i === segs.length - 1 && at + g.length !== src.length) return false;
    if (kana) pr = at + g.length; else pa = at + g.length;
    covered += g.length;
  }
  return covered >= rd.length * 0.6;
}
function judgeText(q, text) {
  const raw = loose(text);
  if (!raw) return false;
  // 入力そのものがほかの問題の答え（例：青森市の問題に「青森県」）なら、「県」などを外した形では判定しない（青森県→青森 で○になるのを防ぐ）
  const own = new Set([q.answer, q.reading, ...(q.accept || [])].map(loose));
  const inputs = KNOWN_ANSWERS.has(raw) && !own.has(raw) ? [...new Set([raw, numToKanji(raw)])] : inputVariants(raw), pairs = answerPairs(q);
  // 完全一致（分類語を外した形どうしも含む）
  const exact = (i) => pairs.some(([f, r, safe]) => (i === f || i === r) && (safe || !KNOWN_ANSWERS.has(i)));
  if (inputs.some(exact)) return true;
  // 答えより詳しいフルネーム（リヴァイ←リヴァイ・アッカーマン、ルフィ←モンキー・D・ルフィ）も正解にする（本人の指摘・2026-12-01「より正しいのに×はよくない」）。
  // 入力を「・」「＝」や空白で区切り、どれか1つが答え・読み・別解のどれかと一致すれば○。答え自体が区切りを含む場合と、1文字の答えは対象外
  const parts = String(text).split(/[・･＝=\s　]+/).filter(Boolean);
  // 答えを並べて当てにいく入力（東京 大阪、ジン・ウォッカ）は×のまま：ほかの部分がほかの問題の答えなら使わない
  if (parts.length >= 2 && parts.length <= 4 && !/[・･＝=]/.test(q.answer)) {
    const hit = parts.findIndex((pt) => own.has(loose(pt)) && loose(pt).length >= 2);
    if (hit >= 0 && parts.every((pt, k) => k === hit || !KNOWN_ANSWERS.has(loose(pt)))) return true;
  }
  // 数字の答えは単位を省いてもよい（2025年←2025、1800万円←1800万・1800）。単位は数字の後ろの1〜2文字だけ
  const unitOk = (i) => /\d$/.test(i) || /\d[万億兆]$/.test(i) ? pairs.some(([f]) => f.length > i.length && f.startsWith(i) && /^[^\d]{1,2}$/.test(f.slice(i.length))) : false;
  if (inputs.some(unitOk)) return true;
  // ここから下の甘い判定は、入力がほかの問題の答えそのものなら使わない（岡山県→和歌山県 などを防ぐ）
  const free = inputs.filter((i) => !KNOWN_ANSWERS.has(i));
  // 漢字とかなの混ぜ書き
  for (const i of free) for (const [f, r] of pairs) if (mixedMatch(i, f, r)) return true;
  // かなの打ち間違い・聞き取り違い
  for (const i of free) if (isKana(i)) for (const [, r] of pairs) {
    const lim = r.length >= 9 ? 2 : r.length >= 5 ? 1 : 0;
    if (lim && Math.abs(i.length - r.length) <= lim && editDistance(i, r) <= lim) return true;
  }
  return false;
}
// 「もう一回」：正解ではないが惜しい答え（1問につき1回だけ答え直せる）
// 1) 問題ごとに登録した答え（q.retry）。ほかの問題の答えでもよい（ソフトバンクグループ←ソフトバンク）
// 2) 入力に答え・読み・別解（2文字以上）がまるごと含まれる場合（みずほ←みずほ銀行）。ほかの問題の答えそのものは除く
// 3) 入力が問題文の中に出てくる言葉（2文字以上）の場合（東洋経済新報社←会社四季報、刀←森岡毅）。まだ読まれていない部分でもよい（本人の判断）
function isRetry(q, text) {
  if (q.inText) return false; // 「文中可」の印の問題（ひっかけのなぞなぞなど）は「もう一回」を使わない。ひっかけの答えで答え直せると、ヒントになってしまうため
  const raw = loose(text);
  if (!raw) return false;
  const inputs = inputVariants(raw);
  const manual = (q.retry || []).map(loose);
  if (inputs.some((i) => manual.includes(i))) return true;
  const forms = [q.answer, q.reading, ...(q.accept || [])].map(loose).filter((f) => f.length >= 2);
  if (inputs.some((i) => !KNOWN_ANSWERS.has(i) && forms.some((f) => i.length > f.length && i.includes(f)))) return true;
  // 答えの最後の1〜2文字だけ足りないとき（音声入力で語尾の音が入らないまま「答える」を押した場合。本人の要望・2026-12-01）
  if (inputs.some((i) => i.length >= 2 && forms.some((f) => f.length - i.length >= 1 && f.length - i.length <= 2 && f.startsWith(i)))) return true;
  // 「A、B、CのうちXはどれ？」の選択肢を答えたときは、ただの不正解（もう一回にはしない）
  const qt = [q.text, ...(q.variants || []).map((v) => v.text)].filter((t) => !(t.includes("のうち") && t.endsWith("どれ？"))).map(loose).join("／");
  return inputs.some((i) => i.length >= 2 && qt.includes(i));
}
const KANA_ROWS = ["あいうえお", "かきくけこ", "さしすせそ", "たちつてと", "なにぬねの", "はひふへほ", "まみむめも", "やゆよ", "らりるれろ", "わをん", "がぎぐげご", "ざじずぜぞ", "だぢづでど", "ばびぶべぼ", "ぱぴぷぺぽ"];
const SMALL_PAIRS = { "ぁ": "あ", "ぃ": "い", "ぅ": "う", "ぇ": "え", "ぉ": "お", "ゃ": "や", "ゅ": "ゆ", "ょ": "よ", "っ": "つ" };
const BIG_TO_SMALL = Object.fromEntries(Object.entries(SMALL_PAIRS).map(([a, b]) => [b, a]));
const COMMON = KANA_ROWS.slice(0, 10).join("").replace(/[をぢづ]/g, "") + "がぎぐげござじずぜぞだでどばびぶべぼぱぴぷぺぽ";
// 「ー」「っ」「ん」など、行の概念がない文字の紛らわしい候補
const SPECIAL = { "ー": "うぃいっんぅ", "っ": "つーんぅゅ", "ん": "むうーっぬ", "ゃ": "やゅょぁ", "ゅ": "ゆゃょぅ", "ょ": "よゃゅぉ" };
const vowelOf = (c) => { for (const r of KANA_ROWS) { const i = r.indexOf(c); if (i >= 0 && r.length === 5) return i; } return -1; };
function similarKana(c) {
  const out = new Set();
  if (SPECIAL[c]) for (const x of SPECIAL[c]) out.add(x);
  if (SMALL_PAIRS[c]) out.add(SMALL_PAIRS[c]);
  if (BIG_TO_SMALL[c]) out.add(BIG_TO_SMALL[c]);
  const base = c.normalize("NFD")[0];
  for (const r of KANA_ROWS) {
    if (r.includes(c)) for (const x of r) out.add(x);
    for (const x of r) if (x.normalize("NFD")[0] === base) out.add(x); // 濁点・半濁点違い
  }
  const v = vowelOf(c);
  if (v >= 0) for (const r of KANA_ROWS.slice(0, 7)) out.add(r[v]); // 同じ段
  out.delete(c);
  return [...out];
}
// 別の読み（accept のうち全部ひらがなになるもの）で、その位置に来うる文字は不正解の選択肢にしない
function altReadings(q) {
  return [...acceptSet(q)].filter((x) => /^[ぁ-んー]+$/.test(x) && x !== q.reading);
}
// 答えに数字があるときは、ひらがなの代わりに答えの文字（数字・漢字・カナ・英字）を1つずつ選ばせる
// （本人の要望・2026-12-02「答えが数字のとき、数字を選択肢に入れてほしい。ひらがなで8代とか打たされることがあった」）。
// 数字以外の文字が4文字までのときだけ（8代・1582年・AKB48・ルイ14世など）。それより長い答え・記号入りの答えは今までどおり読みで選ぶ
const NUM_KANJI_POOL = [..."年月日時分秒代世号番人個本枚度歳円万億回目色音類系型週間株"];
const toKata = (s) => s.replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));
function digitSeq(q) {
  if (q._dseq !== undefined) return q._dseq;
  const a = String(q.answer).normalize("NFKC");
  const ok = /[0-9]/.test(a) && /^[0-9A-Za-zぁ-ゖァ-ヺー一-鿿々]+$/.test(a) && a.replace(/[0-9]/g, "").length <= 4;
  return (q._dseq = ok ? [...a] : null);
}
const choiceSeq = (q) => digitSeq(q) || [...q.reading];
function similarToken(c) {
  if (/[0-9]/.test(c)) return [..."0123456789"].filter((x) => x !== c);
  if (/[A-Z]/.test(c)) return [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].filter((x) => x !== c);
  if (/[a-z]/.test(c)) return [..."abcdefghijklmnopqrstuvwxyz"].filter((x) => x !== c);
  if (/[ァ-ヺ]/.test(c)) return similarKana(toHira(c)).map(toKata).filter((x) => /^[ァ-ヺー]$/.test(x));
  if (/[ぁ-ゖー]/.test(c)) return similarKana(c);
  return NUM_KANJI_POOL.filter((x) => x !== c);
}
function makeDigitChoices(q, seq, pos) {
  const correct = seq[pos];
  // 数字の位置では0〜9の10個を全部出す（本人の要望・2026-12-02「10択全部出るように」）。並びは電話・電卓と同じ1〜9、0
  if (/[0-9]/.test(correct)) return [..."1234567890"];
  const prefix = seq.slice(0, pos).join("");
  const forbid = new Set([correct]);
  for (const alt of [q.answer, ...(q.accept || [])]) { const a = [...String(alt).normalize("NFKC")]; if (a.slice(0, pos).join("") === prefix && a[pos]) forbid.add(a[pos]); }
  const picks = [];
  for (const c of shuffle(similarToken(correct))) { if (picks.length >= 3) break; if (!forbid.has(c) && !picks.includes(c)) picks.push(c); }
  return shuffle([correct, ...picks]);
}
function makeChoices(q, pos) {
  const ds = digitSeq(q);
  if (ds) return makeDigitChoices(q, ds, pos);
  const r = [...q.reading];
  const correct = r[pos];
  const prefix = r.slice(0, pos).join("");
  const forbid = new Set([correct]);
  for (const alt of altReadings(q)) { const a = [...alt]; if (a.slice(0, pos).join("") === prefix && a[pos]) forbid.add(a[pos]); }
  const picks = [];
  for (const c of shuffle(similarKana(correct))) { if (picks.length >= 3) break; if (!forbid.has(c) && !picks.includes(c)) picks.push(c); }
  for (const c of shuffle([...COMMON])) { if (picks.length >= 3) break; if (!forbid.has(c) && !picks.includes(c)) picks.push(c); }
  return shuffle([correct, ...picks]);
}

// ===================== 絵の問題・曲の問題（2026-12-02 本人指定）=====================
// 絵：問題文を出し始めると同時に絵を全部出す（「最初から全体を出す方針」）。曲：問題文「次の曲は何でしょう？」を出し終えたら曲を流し、押したら止める。
// どちらも既定では出さない（ジャンルしぼりこみの画面でオン）。今日の10問・ランクマッチには出さない。画像・音源は著作権の切れたもの・自由ライセンスのものだけ（出典は credits.html）
const mediaBase = () => (EDITION === "all" ? "" : "../"); // EDITION はこのあとで決まるので関数にする
const IMAGE_LOOK_MS = 8000; // 絵の問題で、問題文を出し終えてから待つ時間を足す
const mediaMs = (q) => (q.image ? IMAGE_LOOK_MS : q.audio ? Math.round((q.audioLen || 20) * 1000) + 1000 : 0);
let MEDIA_AUDIO = null, MEDIA_PRE = null;
function preloadMedia(q) {
  stopMedia();
  if (q.image) { const im = new Image(); im.src = mediaBase() + q.image; }
  if (q.audio) { MEDIA_PRE = new Audio(mediaBase() + q.audio); MEDIA_PRE.preload = "auto"; MEDIA_PRE.muted = SPEECH_MUTED; }
}
function playMedia(q) {
  if (!q.audio) return;
  const a = MEDIA_PRE && MEDIA_PRE.src.endsWith(q.audio) ? MEDIA_PRE : new Audio(mediaBase() + q.audio);
  MEDIA_PRE = null;
  a.muted = SPEECH_MUTED; // ?mute=1 の端末では曲も鳴らさない（AI のテスト用）
  const start = q.audioStart || 0, end = start + (q.audioLen || 20);
  const go = () => { try { a.currentTime = start; } catch {} a.play().catch(() => {}); };
  if (a.readyState >= 1) go(); else a.addEventListener("loadedmetadata", go, { once: true });
  a.ontimeupdate = () => { if (a.currentTime >= end) a.pause(); };
  MEDIA_AUDIO = a;
}
function stopMedia() { if (MEDIA_AUDIO) { MEDIA_AUDIO.pause(); MEDIA_AUDIO = null; } }
function drawMediaImage(c, all) {
  const box = $("#qimg");
  if (!box) return;
  const want = c.q.image && (all || c.t0 != null) ? mediaBase() + c.q.image : "";
  if (box.dataset.src === want) return;
  box.dataset.src = want;
  box.innerHTML = want ? `<img src="${esc(want)}" alt="出題の絵">` : "";
}

// ===================== 読み上げ =====================
// 読み上げを止める切り替え（本人の要望・2026-11-30「テストのときにこのパソコンで問題文を流さないで」）。
// URL に ?mute=1 を付けて開くとこの端末では読み上げない（端末に記憶する。?mute=0 で戻す）。AI がブラウザで確認するときは必ず ?mute=1 で開く
const SPEECH_MUTED = (() => {
  try {
    const m = new URLSearchParams(location.search).get("mute");
    if (m !== null) localStorage.setItem("ehq_speech_muted", m === "0" ? "0" : "1");
    return localStorage.getItem("ehq_speech_muted") === "1";
  } catch { return false; }
})();
// 読み上げの読み間違いを直す辞書（本人の指摘・2026-12-01「名探偵コナンのことを…読むのだけ直してほしい」）。
// 端末の読み上げ音声が読み間違える言葉を [書き方, 読ませ方] で並べる。読み上げにだけ使い、画面の文字は変えない。
// 読み間違いを見つけたらここに足す（問題1つだけの読み方は、その問題の「読み上げ用文」の欄で直す）
const SR_DB = /ドラゴンボール/;
const SR_KM = /鬼滅/;
const SPEECH_READINGS = [
  ["名探偵", "めいたんてい"],
  ["猫猫", "マオマオ"],
  // 『ドラゴンボール』の名前・技（本人の指摘・2026-12-01「孫悟飯が孫悟り飯と言われてる」）。問題文に「ドラゴンボール」があるときだけ置き換える（餃子＝ぎょうざ などほかの問題を変えないため）
  ["孫悟飯", "そんごはん", SR_DB],
  ["悟飯", "ごはん", SR_DB],
  ["孫悟天", "そんごてん", SR_DB],
  ["悟天", "ごてん", SR_DB],
  ["孫悟空", "そんごくう", SR_DB],
  ["悟空", "ごくう", SR_DB],
  ["天津飯", "てんしんはん", SR_DB],
  ["天さん", "てんさん", SR_DB],
  ["餃子", "チャオズ", SR_DB],
  ["桃白白", "タオパイパイ", SR_DB],
  ["仙豆", "せんず", SR_DB],
  ["界王拳", "かいおうけん", SR_DB],
  ["界王", "かいおう", SR_DB],
  ["魔貫光殺砲", "まかんこうさっぽう", SR_DB],
  ["筋斗雲", "きんとうん", SR_DB],
  ["神龍", "シェンロン", SR_DB],
  ["亀仙人", "かめせんにん", SR_DB],
  ["鶴仙流", "つるせんりゅう", SR_DB],
  ["鶴仙人", "つるせんにん", SR_DB],
  ["武天老師", "むてんろうし", SR_DB],
  ["気円斬", "きえんざん", SR_DB],
  ["気功砲", "きこうほう", SR_DB],
  ["元気玉", "げんきだま", SR_DB],
  ["狼牙風風拳", "ろうがふうふうけん", SR_DB],
  ["武舞台", "ぶぶたい", SR_DB],
  ["天下一武道会", "てんかいちぶどうかい", SR_DB],
  ["戦闘力", "せんとうりょく", SR_DB],
  ["人造人間", "じんぞうにんげん", SR_DB],
  ["魔導師", "まどうし", SR_DB],
  ["超サイヤ人", "スーパーサイヤじん", SR_DB],
  ["精神と時の部屋", "せいしんとときのへや", SR_DB],
  ["カリン塔", "カリンとう", SR_DB],
  ["魔人", "まじん", SR_DB],
  // 『ONE PIECE』の悪魔の実（本人の指摘・2026-12-01「実をジツと読んでしまう」）。「ゴムゴムの実」のように同じカタカナを2回くり返した名前の後ろの「の実」と、「悪魔の実」だけを「のみ」と読ませる（「実の兄」などは変えない）
  // 『鬼滅の刃』（本人の指摘・2026-12-01「オニ滅の刃と読んでしまう」）。作品名と鬼殺隊はどの問題でも、人名などは問題文に「鬼滅」があるときだけ置き換える
  ["鬼滅の刃", "きめつのやいば"],
  ["鬼殺隊", "きさつたい"],
  ["竈門炭治郎", "かまどたんじろう", SR_KM],
  ["竈門禰豆子", "かまどねずこ", SR_KM],
  ["禰豆子", "ねずこ", SR_KM],
  ["炭治郎", "たんじろう", SR_KM],
  ["竈門", "かまど", SR_KM],
  ["我妻善逸", "あがつまぜんいつ", SR_KM],
  ["善逸", "ぜんいつ", SR_KM],
  ["嘴平伊之助", "はしびらいのすけ", SR_KM],
  ["伊之助", "いのすけ", SR_KM],
  ["煉獄杏寿郎", "れんごくきょうじゅろう", SR_KM],
  ["煉獄", "れんごく", SR_KM],
  ["冨岡義勇", "とみおかぎゆう", SR_KM],
  ["胡蝶しのぶ", "こちょうしのぶ", SR_KM],
  ["宇髄天元", "うずいてんげん", SR_KM],
  ["甘露寺蜜璃", "かんろじみつり", SR_KM],
  ["時透無一郎", "ときとうむいちろう", SR_KM],
  ["悲鳴嶼行冥", "ひめじまぎょうめい", SR_KM],
  ["不死川実弥", "しなずがわさねみ", SR_KM],
  ["伊黒小芭内", "いぐろおばない", SR_KM],
  ["鱗滝左近次", "うろこだきさこんじ", SR_KM],
  ["栗花落カナヲ", "つゆりカナヲ", SR_KM],
  ["鋼鐵塚蛍", "はがねづかほたる", SR_KM],
  ["珠世", "たまよ", SR_KM],
  ["産屋敷", "うぶやしき", SR_KM],
  ["鬼舞辻無惨", "きぶつじむざん", SR_KM],
  ["無惨", "むざん", SR_KM],
  ["猗窩座", "あかざ", SR_KM],
  ["童磨", "どうま", SR_KM],
  ["黒死牟", "こくしぼう", SR_KM],
  ["十二鬼月", "じゅうにきづき", SR_KM],
  ["日輪刀", "にちりんとう", SR_KM],
  ["全集中", "ぜんしゅうちゅう", SR_KM],
  ["炎柱", "えんばしら", SR_KM],
  ["水柱", "みずばしら", SR_KM],
  ["上弦", "じょうげん", SR_KM],
  ["下弦", "かげん", SR_KM],
  ["遊郭編", "ゆうかくへん", SR_KM],
  // 『バクマン。』（本人の指摘・2026-12-01「真城最高はもりたか、高木秋人はあきと」）
  ["真城最高", "ましろもりたか"],
  ["高木秋人", "たかぎあきと"],
  ["亜城木夢叶", "あしろぎむと"],
  ["小畑健", "おばたたけし"],
  ["悪魔の実", "あくまのみ"],
  ["木の実", "きのみ"],
  [/([ァ-ヶー]{2,3})\1の実/g, "$1$1のみ"],
];
// [書き方（文字か正規表現）, 読ませ方, 置き換える問題の条件（正規表現。なければ全部）]
function fixReadings(t) { const src = t; for (const [w, r, ctx] of SPEECH_READINGS) if (!ctx || ctx.test(src)) t = w instanceof RegExp ? t.replace(w, r) : t.split(w).join(r); return t; }
function speak(q, enabled) {
  if (SPEECH_MUTED || !enabled || !("speechSynthesis" in window)) return;
  speechSynthesis.cancel();
  // 長い問題文を1回で読ませると、Chrome は15秒ほどで途中で黙ることがある（本人の指摘・2026-12-01「最後まで読み切らずに途中で終わる」）。
  // 句読点で短く区切って順に並べる。読み終わる前に捨てられないよう、区切った読み上げは SPEAK_QUEUE に持っておく
  const v = speechSynthesis.getVoices().find((v) => v.lang && v.lang.startsWith("ja"));
  SPEAK_QUEUE = splitForSpeech(fixReadings(q.tts || q.text)).map((part) => {
    const u = new SpeechSynthesisUtterance(part);
    u.lang = "ja-JP"; u.rate = 1.15;
    if (v) u.voice = v;
    speechSynthesis.speak(u);
    return u;
  });
}
let SPEAK_QUEUE = [];
// 「。」「？」「！」で文に分け、40字を超える文は「、」で分ける（それでも長ければ40字ごと）
function splitForSpeech(text) {
  const out = [];
  for (const sent of String(text).match(/[^。？！?!]+[。？！?!]*/g) || []) {
    if (sent.length <= 40) { out.push(sent); continue; }
    let buf = "";
    for (const piece of sent.match(/[^、，,]+[、，,]*/g) || [sent]) {
      if (buf && (buf + piece).length > 40) { out.push(buf); buf = ""; }
      buf += piece;
      while (buf.length > 60) { out.push(buf.slice(0, 40)); buf = buf.slice(40); }
    }
    if (buf) out.push(buf);
  }
  return out.filter((x) => x.trim());
}
const stopSpeak = () => { SPEAK_QUEUE = []; if ("speechSynthesis" in window) speechSynthesis.cancel(); };

// ===================== 部屋（ホスト側のロジック） =====================
// ホストのブラウザが審判役。オンライン時は PeerJS（WebRTC）で他の参加者とつなぐ。
// ランクマッチ（簡易版・2026-11-30 本人指定）：相手探しも対戦も PeerJS。決まった部屋の名前（ehq-rk-版-番号）を1番から順に試し、
// だれもいなければ自分が立てて待つ・いれば入る・満員かゲーム中なら次の番号へ。部屋を立てる人は選べない（先に来た人）
const RANKED_MAX = 4, RANKED_MIN_MS = 100, RANKED_MAX_DELTA = 32;
const RANKED_GRACE_SEC = 60; // ランクマッチで接続が切れた人を待つ秒数
const NET_SILENT_MS = 7000; // この間なにも届かなければ、接続が切れたとみなす
const COLLECT_MS = 150; // 最初の押下から、ほぼ同時の押下を集める猶予（押した時刻は各自の画面基準で比較）
class Host {
  constructor(online) {
    this.online = online;
    this.players = []; // {id,name,rating}
    this.ranked = false; // ランクマッチの部屋か（ランクマッチは未実装なので今は常に false。true のときだけレーティングが動く）
    this.conns = new Map(); // pid -> conn
    this.settings = defaultSettings();
    this.inGame = false;
    this.timers = makeRegistry();
    this.paused = false;
  }
  later(fn, ms) { return new PTimer(this.timers, fn, ms); }
  setPaused(on, by) {
    if (!this.inGame || this.paused === on) return;
    this.paused = on;
    if (on) this.timers.pause(); else this.timers.resume();
    this.broadcast({ t: "pause", on, by: nameOfPlayer(this.players, by) });
  }
  open(onReady, onError, fixedId) {
    if (!this.online) { onReady(null); return; }
    if (typeof Peer === "undefined") { onError("通信ライブラリ（PeerJS）を読み込めませんでした"); return; }
    const code = fixedId ? "" : String(Math.floor(10000 + Math.random() * 90000));
    this.peer = new Peer(fixedId || "ehq-" + code);
    this.peer.on("open", () => { this.code = code; onReady(code); });
    // 画面が消えるなどで仲介サーバーとの接続が切れたら、同じ名前でつなぎ直す（切れたままだと、戻ってきた人が入り直せない）
    this.peer.on("disconnected", () => { if (!this.peer.destroyed) try { this.peer.reconnect(); } catch {} });
    this.peer.on("error", (e) => {
      if (this.inGame || this.finished) return; // ゲーム中のつなぎ直しの失敗は、相手側の再接続の待ち時間で扱う
      if (e.type === "unavailable-id" && fixedId) { this.peer.destroy(); onError("taken"); } // ランクマッチ：同じ部屋の名前を先に取られた
      else if (e.type === "unavailable-id") { this.peer.destroy(); this.open(onReady, onError); }
      else onError("通信エラー: " + e.type);
    });
    this.peer.on("connection", (conn) => {
      conn.on("data", (m) => { if (conn.pid && this.conns.get(conn.pid) === conn) this.seen(conn.pid); this.handle(conn, m); });
      conn.on("close", () => { if (conn.pid && this.conns.get(conn.pid) === conn) this.lost(conn.pid); }); // 入り直した人の古い接続が閉じても無視
    });
  }
  broadcast(m) { for (const c of this.conns.values()) { try { c.send(m); } catch {} } client.onMsg(m); }
  sendTo(pid, m) { if (pid === profile.id) client.onMsg(m); else { const c = this.conns.get(pid); if (c) try { c.send(m); } catch {} } }
  lobby() { this.broadcast({ t: "lobby", players: this.players, settings: this.settings, code: this.code, hostId: profile.id, inGame: this.inGame, ranked: !!this.ranked }); }
  handle(conn, m) {
    const pid = conn ? conn.pid : profile.id;
    if (m.t === "join") {
      // 接続が切れた人が戻ってきた：ゲームの途中から入り直せる（ランクマッチで打ち切り・負け扱いが決まったあとは入れない）
      const was = conn && this.startPlayers && this.startPlayers.some((p) => p.id === m.id);
      if (was && this.ranked && (this.finished || (this.gone && this.gone.has(m.id)))) { conn.send({ t: "reject", gone: true, reason: "戻るまでに時間がかかったため、この試合は終わっていました。" }); return; }
      if (was && this.inGame) { this.rejoin(conn, m.id); return; }
      if (this.inGame) { conn && conn.send({ t: "reject", reason: "ゲーム中のため入れません。終わるまでお待ちください。" }); return; }
      if (this.ranked && conn && (this.players.length >= RANKED_MAX || this.finished)) { conn.send({ t: "reject", reason: "この部屋は満員でした", full: true }); return; }
      // ランクマッチ：同じ記録（引き継ぎコードで同じにした別の端末）どうしは対戦させない。以前は同じ人の入り直しとして1人にまとめてしまい、いつまでも始まらなかった（2026-12-01）
      if (this.ranked && conn && this.players.some((x) => x.id === m.id)) { conn.send({ t: "reject", same: true, reason: "同じ記録の端末どうしでは、ランクマッチで対戦できません（引き継ぎコードで同じ記録にした端末は、同じ人として扱われます）。別の人の端末か、引き継ぎをしていない端末で試してください。" }); return; }
      const p = { id: m.id, name: String(m.name).slice(0, 16), rating: Number(m.rating) || 1000 };
      this.players = this.players.filter((x) => x.id !== p.id).concat(p);
      if (conn) { conn.pid = p.id; this.conns.set(p.id, conn); }
      this.lobby();
      return;
    }
    if (!pid) return;
    if (m.t === "buzz") this.onBuzz(pid, Number(m.elapsed), m.charIdx);
    else if (m.t === "answer") this.onAnswer(pid, !!m.ok, String(m.text || "").slice(0, 40));
    else if (m.t === "boo") this.onBoo(pid, m.qid, !!m.on);
    else if (m.t === "booReason") this.onBooReason(pid, m);
    else if (m.t === "pause") { if (!this.ranked) this.setPaused(!!m.on, pid); } // ランクマッチは手動の一時停止なし（相手を待たせる嫌がらせになるため）
    else if (m.t === "pass") this.onPass(pid);
    else if (m.t === "typing") { const c = this.cur; if (this.inGame && c && !c.closed && c.rights.includes(pid) && !c.results[pid]) this.broadcast({ t: "typing", pid, text: String(m.text || "").slice(0, 40) }); }
    else if (m.t === "retry") { const c = this.cur; if (this.inGame && c && !c.closed && c.rights.includes(pid) && !c.results[pid]) this.broadcast({ t: "retry", pid }); }
  }
  leave(pid) {
    this.conns.delete(pid);
    this.players = this.players.filter((p) => p.id !== pid);
    const c = this.cur;
    if (this.inGame && c && !c.closed && c.rights.includes(pid) && !c.results[pid]) this.onAnswer(pid, false, "（退出）");
    if (!this.inGame) this.lobby(); else this.broadcast({ t: "players", players: this.players });
  }
  // ----- 接続が切れた人の扱い（2026-12-02 本人指定「スクリーンセーバーで落ちる→復帰できるように」「不戦勝にはしてほしくない」） -----
  // ふつうの部屋：今まで通り抜けた扱い（ゲームはそのまま続く）。戻ってきたら途中から入り直せる。
  // ランクマッチ：全員の画面を止めて RANKED_GRACE_SEC 秒待つ。戻ればその問題をはじめからやり直して再開。
  //   戻らなければその人は「切断で負け扱い」。残りが2人以上なら続け、1人になったらその時点で打ち切って残った人の不戦勝（2026-12-02 本人指定「60秒経ったら不戦勝」）
  lost(pid) { if (this.ranked && this.inGame && this.startPlayers.some((p) => p.id === pid)) this.markAway(pid); else this.leave(pid); }
  seen(pid) { if (this.lastSeen) this.lastSeen[pid] = Date.now(); if (this.away && this.away.has(pid)) this.back(pid); }
  markAway(pid) {
    if (!this.inGame || pid === profile.id || this.away.has(pid) || this.gone.has(pid)) return;
    if (!this.away.size) this.awayFrom = Date.now();
    this.away.set(pid, Date.now() + RANKED_GRACE_SEC * 1000);
    this.awayPause();
  }
  awayPause() {
    const names = [...this.away.keys()].map((id) => nameOfPlayer(this.startPlayers, id));
    const left = Math.ceil((Math.max(...this.away.values()) - Date.now()) / 1000);
    if (!this.paused) { this.paused = true; this.timers.pause(); }
    this.broadcast({ t: "pause", on: true, wait: { names, left } });
  }
  back(pid) {
    this.away.delete(pid);
    if (this.away.size) this.awayPause(); else this.resumeAfterAway();
  }
  resumeAfterAway() {
    this.paused = false; this.timers.resume();
    const c = this.cur, redo = !!(c && !c.closed);
    if (redo) { c.closed = true; c.endTimer.cancel(); clearTimeout(c.batch); this.qi--; } // 止まる前の押し・解答は無しにして、同じ問題をはじめから
    this.broadcast({ t: "pause", on: false, redo });
    if (redo) this.later(() => this.next(), 2000);
  }
  giveUp(pid) {
    this.away.delete(pid); this.gone.add(pid);
    const conn = this.conns.get(pid);
    this.conns.delete(pid); if (conn) try { conn.close(); } catch {}
    this.players = this.players.filter((p) => p.id !== pid);
    if (this.startPlayers.filter((p) => !this.gone.has(p.id)).length < 2) return this.finish(true);
    this.broadcast({ t: "players", players: this.players });
    if (this.away.size) this.awayPause(); else this.resumeAfterAway();
  }
  rejoin(conn, pid) {
    const old = this.conns.get(pid);
    conn.pid = pid; this.conns.set(pid, conn);
    if (old && old !== conn) try { old.close(); } catch {}
    if (!this.players.some((p) => p.id === pid)) this.players.push({ ...this.startPlayers.find((p) => p.id === pid) });
    if (this.lastSeen) this.lastSeen[pid] = Date.now();
    conn.send({ t: "rejoin", total: this.qlist.length, players: this.startPlayers, settings: this.settings, roomRank: this.roomRank, scores: this.scores, ranked: !!this.ranked });
    this.broadcast({ t: "players", players: this.players });
    if (this.away && this.away.has(pid)) this.back(pid);
    else if (this.paused && this.away && this.away.size) this.awayPause();
  }
  // 2秒ごとに合図を送る（相手からの返事で、切れたことに早く気づく。PeerJS の切断の知らせは30秒ほど遅れるため）
  heartbeat() {
    clearInterval(this.hb);
    if (!this.online) return;
    let lastTick = Date.now();
    this.hb = setInterval(() => {
      const now = Date.now();
      if (now - lastTick > NET_SILENT_MS) client.lastAwayAt = now;
      if (this.ranked && this.inGame) touchPending();
      if (now - lastTick > 4000) { // 自分（部屋を立てた人）の画面が止まっていた
        for (const k in this.lastSeen) this.lastSeen[k] = now;
        if (this.ranked && this.inGame && now - lastTick > (RANKED_GRACE_SEC + 10) * 1000) { lastTick = now; return this.selfGone(); } // 相手はもう待つのをやめている
      }
      lastTick = now;
      for (const c of this.conns.values()) try { c.send({ t: "ping" }); } catch {}
      if (!this.ranked || !this.inGame) return;
      for (const p of this.startPlayers) if (p.id !== profile.id && !this.gone.has(p.id) && !this.away.has(p.id) && now - (this.lastSeen[p.id] || 0) > NET_SILENT_MS) this.markAway(p.id);
      for (const [pid, until] of [...this.away]) if (now > until && this.inGame) this.giveUp(pid);
    }, 1000);
  }
  // 部屋を立てた人の画面が長く止まっていて、戻ったときには相手が待つのをやめていた：自分が切断で負け扱い
  selfGone() {
    clearInterval(this.hb);
    this.inGame = false; this.finished = true;
    rankedDisconnectEnd("lost");
  }
  setSettings(s) {
    if (s.mode === 2) s.input = "choice"; // 方式2は同時に複数人が答えるため音声入力は不可
    this.settings = s; this.lobby();
  }
  start() {
    const s = this.settings;
    this.inGame = true;
    this.paused = false; this.timers = makeRegistry();
    this.startPlayers = this.players.map((p) => ({ ...p }));
    const avg = this.players.reduce((a, p) => a + p.rating, 0) / this.players.length;
    this.roomRank = rankOf(avg);
    if (EDITION === "pokemon") s.pfocus = movesMode() ? "moves" : "normal"; // 部屋を立てたあとに切り替えても効くように
    if (!this.ranked) s.gpick = genrePick(); // ジャンルしぼりこみも同じ（ランクマッチには効かせない）
    s.media = this.ranked ? {} : mediaPick(); // 絵の問題・曲の問題（ジャンルしぼりこみの画面で切り替え。ランクマッチには出さない）
    this.qlist = this.daily ? dailyQuestions(this.daily.key, this.daily.mode) : !this.online && newModeDays() ? pickNewQuestions(s.count, s.genre, s) : pickQuestions(s.count, avg < RANK_D_BELOW ? "D" : this.roomRank, s.genre, s); // 表示の部屋のランクはCのまま、出題だけランクD
    this.scores = Object.fromEntries(this.players.map((p) => [p.id, 0]));
    this.reviewCount = {}; this.isReview = this.qlist.map(() => false);
    this.log = [];
    this.gameId = rid();
    this.qi = -1;
    this.away = new Map(); this.gone = new Set(); this.awayFrom = 0;
    this.lastSeen = Object.fromEntries(this.players.map((p) => [p.id, Date.now()]));
    this.heartbeat();
    this.broadcast({ t: "start", total: this.qlist.length, players: this.startPlayers, roomRank: this.roomRank, settings: s });
    this.later(() => this.next(), 800);
  }
  next() {
    this.qi++;
    if (this.qi >= this.qlist.length) return this.finish();
    const q = withVariant(this.qlist[this.qi], this.daily && this.daily.key);
    const n = this.players.length;
    const slots = this.settings.mode === 1 ? 1 : Math.max(1, Math.ceil((n * this.settings.pct) / 100));
    const review = !!(this.isReview && this.isReview[this.qi]);
    this.cur = { q, buzzes: [], rights: [], results: {}, closed: false, slots, timeUp: false, review };
    const delay = 1200;
    this.broadcast({ t: "q", i: this.qi, total: this.qlist.length, q, delay, slots, review });
    const dur = delay + (isStatShow(q) ? 7 * statStepMs(this.settings.charMs) : [...q.text].length * this.settings.charMs) + 5000 + mediaMs(q);
    this.cur.endTimer = this.later(() => this.onTimeUp(), dur);
  }
  onBuzz(pid, elapsed, charIdx) {
    const c = this.cur;
    if (!c || c.closed || this.paused || c.buzzes.some((b) => b.pid === pid)) return;
    if (this.ranked && !(elapsed >= RANKED_MIN_MS)) return; // ランクマッチ：問題文が出てから0.1秒未満の押下（人の反応では無理）や、数字でない申告は捨てる
    if (this.settings.mode === 1 && c.rights.length) { c.buzzes.push({ pid, elapsed, charIdx, done: true }); this.sendTo(pid, { t: "noright" }); return; } // 遅れて押した人の秒数も、正解発表で出す
    c.buzzes.push({ pid, elapsed, charIdx, done: false });
    if (!c.batch) c.batch = setTimeout(() => this.assign(), COLLECT_MS);
  }
  assign() {
    const c = this.cur;
    c.batch = null;
    const pend = c.buzzes.filter((b) => !b.done).sort((a, b) => a.elapsed - b.elapsed);
    for (const b of pend) {
      b.done = true;
      if (c.rights.length < c.slots) {
        c.rights.push(b.pid);
        if (this.settings.mode === 1) c.endTimer.cancel(); // 方式1は解答が終わるまで待つ
        this.broadcast({ t: "right", pid: b.pid, order: c.rights.length, charIdx: b.charIdx, ms: Math.round(b.elapsed) });
      } else this.sendTo(b.pid, { t: "noright" });
    }
  }
  onAnswer(pid, ok, text) {
    const c = this.cur;
    if (!c || c.closed || !c.rights.includes(pid) || c.results[pid]) return;
    const b = c.buzzes.find((x) => x.pid === pid), len = qUnits(c.q).length;
    if (this.ranked && ok && !judgeText(c.q, text)) ok = false; // ランクマッチ：「正解」の申告も、部屋を立てた側で答えを判定し直す
    c.results[pid] = { ok, text, pos: b && len ? Math.min(1, Number(b.charIdx) / len) : null };
    if (text === "（パス）" && !this.online && !this.daily) c.passed = true;
    this.broadcast({ t: "answered", pid, ok, text });
    const allAnswered = c.rights.every((p) => c.results[p]);
    if (this.settings.mode === 1) return this.reveal();
    const full = c.rights.length >= c.slots || c.rights.length >= this.players.length;
    if (allAnswered && (full || c.timeUp)) this.reveal();
  }
  // 復習：ひとり練習で、まちがえた・パスした・押さなかった問題を、3問あとにもう一度出す（1問につき2回まで。本人の要望・2026-11-30）
  // 2回目以降は別の出し方（◇）になることがある。復習の出題は成績（正答率）には数えない
  queueReview(c) {
    if (this.online || this.daily || !this.settings.reviewOn) return;
    if (Object.values(c.results).some((r) => r.ok)) return;
    const orig = this.qlist[this.qi];
    this.reviewCount = this.reviewCount || {};
    if ((this.reviewCount[orig.id] || 0) >= 2) return;
    this.reviewCount[orig.id] = (this.reviewCount[orig.id] || 0) + 1;
    const at = Math.min(this.qi + 4, this.qlist.length);
    this.qlist.splice(at, 0, orig);
    this.isReview.splice(at, 0, true);
  }
  // ひとり練習のパス：すぐ正解を出して次へ（部屋・今日の10問では使わない）
  onPass(pid) {
    const c = this.cur;
    if (this.online || this.daily || !this.inGame || this.paused || !c || c.closed) return;
    stopSpeak();
    c.passed = true;
    if (c.rights.includes(pid) && !c.results[pid]) this.onAnswer(pid, false, "（パス）");
    else this.reveal();
  }
  onTimeUp() {
    const c = this.cur;
    c.timeUp = true;
    if (c.rights.every((p) => c.results[p])) this.reveal();
  }
  reveal() {
    const c = this.cur;
    if (c.closed) return;
    c.closed = true;
    c.endTimer.cancel(); clearTimeout(c.batch);
    for (const [pid, r] of Object.entries(c.results)) if (r.ok) this.scores[pid] = (this.scores[pid] || 0) + 1;
    this.log.push({ qid: c.q.id, results: c.results });
    this.queueReview(c);
    const buzzes = c.buzzes.filter((b) => Number.isFinite(b.elapsed)).sort((a, b) => a.elapsed - b.elapsed).map((b) => ({ pid: b.pid, ms: Math.round(b.elapsed) }));
    this.broadcast({ t: "reveal", q: c.q, results: c.results, scores: this.scores, review: !!c.review, buzzes });
    this.later(() => this.next(), c.passed ? 1500 : 2500); // パスしたときはテンポよく次へ
  }
  // forfeit：ランクマッチで切断した人が戻らず、残りが1人になった（その時点で打ち切り・残った人の不戦勝）
  finish(forfeit) {
    clearInterval(this.hb);
    const c = this.cur;
    if (c && !c.closed) { c.closed = true; c.endTimer.cancel(); clearTimeout(c.batch); }
    this.inGame = false;
    this.finished = true; // ランクマッチ：終わった部屋には新しい人を入れない（次の番号の部屋を探してもらう）
    this.paused = false; this.timers = makeRegistry();
    // レーティングはランクマッチだけで動かす（2026-11-30 本人指定）。切断で戻らなかった人（gone）は点数に関係なく最下位（残った人の勝ち）
    const ranked = !!this.ranked, gone = [...(this.gone || [])];
    const deltas = ranked ? eloDeltas(this.startPlayers, forfeitScores(this.scores, gone)) : {};
    for (const p of this.players) p.rating += deltas[p.id] || 0;
    this.broadcast({ t: "end", scores: this.scores, deltas, ranked, log: this.log, players: this.startPlayers, gone, forfeit: !!forfeit });
  }
  onBoo(pid, qid, on) {
    if (!this.log || !this.log.some((l) => l.qid === qid)) return;
    const r = this.log.find((l) => l.qid === qid).results[pid];
    const cat = !r ? "none" : r.ok ? "correct" : "wrong";
    this.broadcast({ t: "boo", pid, qid, on, cat });
  }
  onBooReason(pid, m) {
    if (!this.log || !this.log.some((l) => l.qid === m.qid)) return;
    const r = this.log.find((l) => l.qid === m.qid).results[pid];
    const cat = !r ? "none" : r.ok ? "correct" : "wrong";
    const p = this.players.find((x) => x.id === pid);
    const reasons = (Array.isArray(m.reasons) ? m.reasons : []).filter((x) => BOO_REASONS.includes(x));
    this.broadcast({ t: "booReason", key: pid + ":" + this.gameId, qid: m.qid, cat, name: p ? p.name : "？", reasons, text: String(m.text || "").slice(0, 200), pid });
  }
  close() { clearInterval(this.hb); if (this.peer) this.peer.destroy(); }
}

const nameOfPlayer = (players, pid) => (players.find((p) => p.id === pid) || {}).name || "？";
function defaultSettings() {
  const s = Object.assign({ mode: 1, input: "choice", pct: 50, count: 10, tts: true, charMs: 120, genre: "all", pstats: "off", pfocus: "normal", scope: "all", reviewOn: false }, LS.get("ehq.settings", {}));
  delete s.review; // 復習モードは既定オフ（2026-11-30 本人指定）。既定オンだった頃に保存された review は使わず、reviewOn で持ち直す
  if (s.pstats === true) s.pstats = "mix"; else if (s.pstats === false) s.pstats = "off";
  s.pfocus = movesMode() ? "moves" : "normal"; // 出題の範囲は隠しコマンドの「わざ・道具モード」で決める（設定画面には出さない）
  s.gpick = genrePick(); // ジャンルしぼりこみ（隠しコマンド Alt+G）。設定画面には出さない
  s.media = mediaPick(); // 絵の問題・曲の問題（同じ画面で切り替え。既定はどちらもオフ）
  if (EDITION !== "all") s.genre = EDITION; // ポケモン版・株式版は常にそのジャンルだけ
  return s;
}

// 正答率の低い問題ほど高ランクの部屋で多く出す
// ジャンルの絞り込み（"all" ならすべて）
// 全体版（すべて）には株式の問題を出さない（証券コード・PERなどは一般向けにはマニアックすぎるため。本人の要望・2026-11-28）。株式の問題は株式版（/stock/）だけで出す
// ポケモン版向けの問題（data/08_pokemon*.txt）も全体版には出さない（全体版でポケモンが多すぎるため。本人の要望・2026-11-28）。全体版のポケモンは 02_manga などの一般向けの約40問だけ
const isPokemonEditionQ = (q) => /^08_pokemon/.test(q.id);
// 全ポケモンの「全国図鑑」問題（data/08_pokemon_dex.txt）。今日の10問には出さない（数が多く、10問の大半を占めてしまうため）
const isDexQ = (q) => q.sub === "全国図鑑";
// ----- 株式版の「出題の範囲」（本人の要望・2026-11-30）-----
// 日経225・グロースなど対象を絞って、同じ問題が何度も出て復習しやすいようにする。分類は stock_groups.js（tools/build_stock_groups.py が生成）
const STOCK_SCOPES = [["all", "すべて"], ["n225", "日経225の銘柄"], ["large", "大型株（TOPIX Core30・Large70）"], ["prime", "プライムの銘柄"], ["standard", "スタンダードの銘柄"], ["growth", "グロースの銘柄"], ["海外の企業", "海外の企業"], ["上場していない会社", "上場していない会社（上場廃止・非上場）"], ["人物", "人物"], ["用語・制度", "用語・制度"], ["歴史・事件", "歴史・事件"]];
const stockGroupsOf = (q) => (window.STOCK_GROUPS && window.STOCK_GROUPS[q.answer]) || [];
const inStockScope = (q, scope) => !scope || scope === "all" || stockGroupsOf(q).includes(scope);
// 業種（33業種）は問題が3問以上ある業種だけを選べるようにする
function stockScopeOptions() {
  const qs = window.QUESTIONS.filter((q) => q.genre === "株式"), n = (k) => qs.filter((q) => inStockScope(q, k)).length;
  const sectors = [...new Set(qs.flatMap((q) => stockGroupsOf(q).filter((g) => g.startsWith("sector:"))))].map((k) => [k, "業種：" + k.slice(7)]).filter(([k]) => n(k) >= 3).sort((a, b) => n(b[0]) - n(a[0]));
  return [...STOCK_SCOPES, ...sectors].map(([k, l]) => [k, l, n(k)]).filter(([k, , c]) => k === "all" || c > 0);
}
// ポケモン版は、問題文に「ポケモン」とあるだけの声優・科学・企業の問題（答えは林原めぐみ・水晶など）を拾わない。作品を扱うアニメ・漫画・ゲームの問題だけ足す（2026-12-06 本人指摘・2026-12-14 修正）
const GENRE_FILTERS = { all: ["すべて", (q) => q.genre !== "株式" && !isPokemonEditionQ(q)], pokemon: ["ポケモンだけ", (q) => q.genre === "ポケモン" || (["アニメ", "漫画", "ゲーム"].includes(q.genre) && /ポケモン|ポケットモンスター/.test(q.text))], stock: ["株式だけ", (q) => q.genre === "株式"] };
// 種族値の問題（ポケモン版の細かいジャンル「種族値」）は、ポケモンだけを出すときに設定で選ぶ（本人の要望・2026-11-28）。
//   off＝出さない（既定。本人の指定）／mix＝まぜる（数が多いので、出題の約3割になるように重みを下げる）／only＝種族値だけ
// 全体版の「すべて」と今日の10問には出さない（全員が同じ問題を解く今日の10問を、設定で変えないため）
const isStatQ = (q) => q.sub === "種族値";
const STATS_MODES = [["off", "出さない"], ["mix", "まぜる（約3割）"], ["only", "種族値だけ"]];
const STATS_MIX_SHARE = 0.3;
// 種族値の問題の出し方（本人の要望・2026-11-28）：六角形のグラフの上に合計を出し、H・A・B・C・D・S を1つずつ足していく。
// 文字の代わりに「情報1つ」を1段階として流す（合計＋6つで7段階）。押した位置の記録も7段階のどこで押したかになる
const STAT_KEYS = ["H", "A", "B", "C", "D", "S"];
const STAT_SAY = ["エイチ", "エー", "ビー", "シー", "ディー", "エス"];
// 数字をかなの読みにする（読み上げが「110」を「ひゃくとおばん」と読むことがあるため。本人の指摘・2026-11-28）。0〜9999
function numKana(n) {
  n = Math.floor(n);
  if (n === 0) return "ぜろ";
  const one = ["", "いち", "に", "さん", "よん", "ご", "ろく", "なな", "はち", "きゅう"];
  const ten = ["", "じゅう", "にじゅう", "さんじゅう", "よんじゅう", "ごじゅう", "ろくじゅう", "ななじゅう", "はちじゅう", "きゅうじゅう"];
  const hun = ["", "ひゃく", "にひゃく", "さんびゃく", "よんひゃく", "ごひゃく", "ろっぴゃく", "ななひゃく", "はっぴゃく", "きゅうひゃく"];
  const tho = ["", "せん", "にせん", "さんぜん", "よんせん", "ごせん", "ろくせん", "ななせん", "はっせん", "きゅうせん"];
  const d = String(n % 10000).padStart(4, "0").split("").map(Number);
  return tho[d[0]] + hun[d[1]] + ten[d[2]] + one[d[3]];
}
const isStatShow = (q) => isStatQ(q) && Array.isArray(q.bs) && q.bs.length === 6;
const statStepMs = (charMs) => charMs * 12; // ふつう（120ms）で1.44秒ごと
const statSteps = (q) => [`合計種族値${q.bs.reduce((a, b) => a + b, 0)}`, ...q.bs.map((v, i) => STAT_KEYS[i] + v)];
const qUnits = (q) => (isStatShow(q) ? statSteps(q) : [...q.text]);
// 2026-11-28 に足したポケモンの問題（08_pokemon の113問目以降）は、その日の今日の10問を途中で変えないように 11/29 から入れる
// [ファイル, この番号以降, この日から今日の10問に入れる]。足した日の今日の10問を途中で変えないため
const LATE_ADDS = [["08_pokemon", 113, "2026-11-29"], ["08_pokemon", 179, "2026-12-01"], ["08_pokemon", 251, "2026-12-02"]];
const addedLater = (q, key) => { const m = /^(.+)-(\d+)$/.exec(q.id); return !!m && LATE_ADDS.some(([f, n, from]) => key < from && m[1] === f && Number(m[2]) >= n); };
// わざ・道具の問題（data/08_pokemon_moves.txt）は対戦寄りなので、本人が一覧を確認するまでは「出題の範囲：わざ・道具だけ」のときだけ出す（2026-11-28）
const isMoveItemQ = (q) => ["わざ", "道具", "わざ図鑑", "専用わざ", "特性"].includes(q.sub); // 専用わざ・特性も対戦寄りなので、わざ・道具モードだけ（2026-12-01）
// ----- わざ・道具モード（隠しコマンド。ポケモン版だけ。本人の要望・2026-11-28）-----
// Alt+W（スマホはトップ画面で左上のタイトルを5回続けてタップ）でオン／オフ。
// オンのとき、ひとり練習と部屋（立てた人の画面の状態で決まる）ではわざ・道具の問題だけを出す。今日の10問には効かない。
// オンの間はヘッダーの色と札が変わり、切り替えた瞬間には画面の真ん中に大きく出す
const movesMode = () => EDITION === "pokemon" && LS.get("ehq.movesmode", false) === true;
function applyMovesModeLook() { document.body.classList.toggle("moves-mode", movesMode()); }
function showModeToast(html) {
  const el = document.createElement("div");
  el.className = "mode-toast";
  el.innerHTML = html;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2200);
}
function toggleMovesMode() {
  if (EDITION !== "pokemon") return;
  LS.set("ehq.movesmode", !movesMode());
  applyMovesModeLook();
  Sound.tone(movesMode() ? 660 : 440, 0, 0.12, { type: "square", vol: 0.08 });
  Sound.tone(movesMode() ? 990 : 330, 0.12, 0.18, { type: "square", vol: 0.08 });
  showModeToast(movesMode() ? `⚔ わざ・道具モード <b>ON</b><small>わざ・道具の問題（${genrePool("pokemon", { pfocus: "moves" }).length}問）だけが出ます</small>` : `わざ・道具モード <b>OFF</b><small>ふつうの出題に戻りました</small>`);
  if ($("#home-moves") || $("#daily-" + EDITION)) renderHome(); // トップ画面にいるときだけ描き直す（部屋の設定画面などはそのまま）
}
// ----- ジャンルしぼりこみ（隠しコマンド。全体版だけ。本人の要望・2026-12-01「漫画からだけ出すとか」）-----
// Alt+G（スマホはトップ画面で左上のタイトルを5回続けてタップ）で、ジャンルを選ぶ画面を開く。複数選べる。
// 選んでいる間、ひとり練習と部屋（立てた人の画面の状態で決まる）では選んだジャンルの問題だけを出す。今日の10問とランクマッチには効かない
// 選ぶ画面でひとまとめにするジャンル（本人の指定・2026-12-01「マンガアニメはまとめて」）
const GENRE_GROUPS = { "漫画・アニメ": ["漫画", "アニメ"] };
const expandGenres = (list) => new Set(list.flatMap((g) => GENRE_GROUPS[g] || [g]));
// 絵の問題・曲の問題のオン・オフ（本人の要望・2026-12-02「オンオフができるようにっていうのを隠しコマンドの中に」「ジャンル絞るモードの中にね」）。既定はオフ
const mediaPick = () => { if (EDITION !== "all") return {}; const m = LS.get("ehq.media", {}); return m && typeof m === "object" ? { art: !!m.art, music: !!m.music } : {}; };
const genrePick = () => { if (EDITION !== "all") return []; const g = LS.get("ehq.genrepick", []); return Array.isArray(g) ? g : []; };
function genreCounts() {
  const c = {};
  const groupOf = {}; for (const [k, v] of Object.entries(GENRE_GROUPS)) for (const g of v) groupOf[g] = k;
  for (const q of window.QUESTIONS) if (GENRE_FILTERS.all[1](q) && !q.rankD && !q.image && !q.audio) { const g = groupOf[q.genre] || q.genre; c[g] = (c[g] || 0) + 1; }
  return Object.entries(c).sort((a, b) => b[1] - a[1]);
}
function applyGenrePickLook() { document.body.classList.toggle("gpick-mode", genrePick().length > 0); }
function closeGenrePick() { const ov = $("#gpick-overlay"); if (ov) ov.remove(); }
function showGenrePick() {
  if (EDITION !== "all") return;
  closeGenrePick();
  const cur = new Set(genrePick());
  const ov = document.createElement("div");
  ov.id = "gpick-overlay";
  ov.innerHTML = `<div class="qr-box gpick-box" role="dialog" aria-label="ジャンルをしぼる">
    <button class="sub qr-close" title="閉じる（Esc）">✕</button>
    <h2>🎯 ジャンルをしぼる</h2>
    <p class="muted">選んだジャンルの問題だけを、ひとり練習と部屋で出します（今日の10問・ランクマッチはふつうのまま）。</p>
    <div class="gpick-media"><b>画像・音の問題</b><span class="muted">オンにすると、ひとり練習と部屋でふつうの問題に混ぜて出します</span>
      <label><input type="checkbox" id="gpick-art" ${mediaPick().art ? "checked" : ""}> 🖼 絵の問題（次の絵の作者は？） <span class="muted">${window.QUESTIONS.filter((q) => q.image).length}</span></label>
      <label><input type="checkbox" id="gpick-music" ${mediaPick().music ? "checked" : ""}> 🎵 曲の問題（イントロ） <span class="muted">${window.QUESTIONS.filter((q) => q.audio).length}</span></label></div>
    <div class="gpick-list">${genreCounts().map(([g, n]) => `<label><input type="checkbox" value="${g}" ${cur.has(g) ? "checked" : ""}> ${g} <span class="muted">${n}</span></label>`).join("")}</div>
    <div class="row"><button id="gpick-ok">この範囲で出す</button><button class="sub" id="gpick-clear">しぼりこみをやめる</button></div>
  </div>`;
  document.body.appendChild(ov);
  const done = (list) => {
    LS.set("ehq.genrepick", list);
    LS.set("ehq.media", { art: ov.querySelector("#gpick-art").checked, music: ov.querySelector("#gpick-music").checked });
    closeGenrePick(); applyGenrePickLook();
    const md = mediaPick(), mtxt = [md.art && "絵の問題", md.music && "曲の問題"].filter(Boolean).join("・");
    const mnote = mtxt ? `<small>🖼🎵 ${mtxt}も混ぜて出します</small>` : "";
    showModeToast((list.length ? `🎯 ジャンルしぼりこみ <b>ON</b><small>${list.join("・")}（${genrePool("all", { gpick: list, media: md }).length}問）だけが出ます</small>` : `ジャンルしぼりこみ <b>OFF</b><small>ふつうの出題に戻りました</small>`) + mnote);
    if (!client.game || client.game.over) { if ($("#daily-" + EDITION)) renderHome(); }
  };
  ov.onclick = (e) => { if (e.target === ov) closeGenrePick(); };
  ov.querySelector(".qr-close").onclick = closeGenrePick;
  ov.querySelector("#gpick-ok").onclick = () => done([...ov.querySelectorAll("input:checked")].map((i) => i.value));
  ov.querySelector("#gpick-clear").onclick = () => done([]);
}
// stats は種族値の設定（文字）か、設定そのもの（{ pstats, pfocus, gpick }）
function genrePool(genre = "all", opt = "off") {
  const o = typeof opt === "string" ? { pstats: opt } : opt || {}, stats = o.pstats;
  const med = o.media || {};
  let base0 = window.QUESTIONS.filter((GENRE_FILTERS[genre] || GENRE_FILTERS.all)[1]).filter((q) => !q.rankD && (!q.image || med.art) && (!q.audio || med.music));
  if (genre === "all" && Array.isArray(o.gpick) && o.gpick.length) { const want = expandGenres(o.gpick), f = base0.filter((q) => want.has(q.genre)); if (f.length) base0 = f; } // 選んだジャンルに1問もなければすべてから出す
  if (genre === "stock" && o.scope && o.scope !== "all") { const f = base0.filter((q) => inStockScope(q, o.scope)); if (f.length) base0 = f; } // 範囲に1問もなければ（分類が変わったときなど）すべてから出す
  if (genre === "pokemon" && o.pfocus === "moves") return base0.filter(isMoveItemQ);
  const base = base0.filter((q) => !isMoveItemQ(q));
  if (genre !== "pokemon" || !stats || stats === "off") return base.filter((q) => !isStatQ(q));
  return stats === "only" ? base.filter(isStatQ) : base;
}
// まぜるとき、種族値の問題1問あたりの重み（種族値の問題の重みの合計が全体の約3割になる）
function statsWeight(pool) {
  const n = pool.filter(isStatQ).length, m = pool.length - n;
  return n && m ? (STATS_MIX_SHARE / (1 - STATS_MIX_SHARE)) * (m / n) : 1;
}
// ----- 新問モード（隠しコマンド。問題を足した・直したときの確認用）-----
// Alt+N（スマホはヘッダーの名前の欄を5回続けてタップ）で オン（直近1日）とオフが切り替わる（本人の指定・2026-11-28）。
// オンのとき、ひとり練習では最近足した・直した問題（q.added）だけを新しい順に出す。部屋と今日の10問には効かない
const NEW_MODE_STEPS = [0, 1];
const newModeDays = () => (Number(LS.get("ehq.newmode", 0)) ? 1 : 0); // 以前の3日・7日の設定が残っていても直近1日として扱う
function cycleNewMode() {
  const i = NEW_MODE_STEPS.indexOf(newModeDays());
  const d = NEW_MODE_STEPS[(i + 1) % NEW_MODE_STEPS.length];
  LS.set("ehq.newmode", d);
  if (!client.game || client.game.over) renderHome();
  alert(d ? `新問モード：オン（直近${d}日に足した・直した問題だけ。ひとり練習のみ）` : "新問モード：オフ");
}
function newPool(genre = "all", stats = defaultSettings()) {
  const since = todayKey(-(newModeDays() - 1));
  return genrePool(genre, stats).filter((q) => q.added && q.added >= since);
}
function pickNewQuestions(count, genre, stats) {
  const pool = newPool(genre, stats);
  if (!pool.length) return pickQuestions(count, playRankOf(profile.rating), genre, stats);
  return shuffle(pool).sort((a, b) => (a.added < b.added ? 1 : a.added > b.added ? -1 : 0)).slice(0, count);
}
// 日本語入力がオンでも効くように、キーの位置（code）と文字（key：n・N・全角のｎ）のどちらでも判定する
document.addEventListener("keydown", (e) => { if (e.altKey && !e.ctrlKey && !e.shiftKey && (e.code === "KeyN" || /^[nNｎＮ]$/.test(e.key))) { e.preventDefault(); cycleNewMode(); } }, true);
document.addEventListener("keydown", (e) => { if (e.altKey && !e.ctrlKey && !e.shiftKey && e.code === "KeyW") { e.preventDefault(); toggleMovesMode(); } });
document.addEventListener("keydown", (e) => { if (e.altKey && !e.ctrlKey && !e.shiftKey && (e.code === "KeyG" || /^[gGｇＧ]$/.test(e.key))) { e.preventDefault(); showGenrePick(); } }, true);
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && $("#gpick-overlay")) closeGenrePick(); });
let movesModeTaps = [];
document.addEventListener("click", (e) => {
  if (!e.target.closest || !e.target.closest("#logo") || !$("#daily-" + EDITION)) return; // トップ画面でだけ数える
  const now = Date.now();
  movesModeTaps = movesModeTaps.filter((t) => now - t < 2500).concat(now);
  if (movesModeTaps.length >= 5) { movesModeTaps = []; if (EDITION === "all") showGenrePick(); else toggleMovesMode(); }
});
// スマホ：速く続けてタップすると「ダブルタップで拡大」に吸われて click が来ないことがあるので、指を置いた瞬間（pointerdown）で数える
let newModeTaps = [];
document.addEventListener("pointerdown", (e) => {
  if (!e.target.closest || !e.target.closest("#me-box")) return;
  const now = Date.now();
  newModeTaps = newModeTaps.filter((t) => now - t < 3000).concat(now);
  if (newModeTaps.length >= 5) { newModeTaps = []; cycleNewMode(); }
});

function pickQuestions(count, rank, genre = "all", stats = "off") {
  const gp = typeof stats === "object" && stats && Array.isArray(stats.gpick) && stats.gpick.length;
  // ジャンルをしぼっているときと、ポケモン版・株式版ではランクD専用の問題を混ぜない（ランクDの問題はほとんどが一般向けのため）
  if (rank === "D" && count && !gp && genre === "all") {
    // ランクD：4割をランクD専用の問題から、残りをふつうの問題（ランクCの狙い）から出し、混ぜる
    const dpool = shuffle(window.QUESTIONS.filter((GENRE_FILTERS[genre] || GENRE_FILTERS.all)[1]).filter((q) => q.rankD));
    const nd = Math.min(dpool.length, Math.round(count * RANK_D_SHARE));
    return shuffle(dpool.slice(0, nd).concat(pickQuestions(count - nd, "C", genre, stats)));
  }
  const target = RANK_TARGET[rank] ?? RANK_TARGET.C;
  const pool = genrePool(genre, stats);
  if (!count) count = pool.length; // 問題数「範囲の全部」
  const so = typeof stats === "string" ? { pstats: stats } : stats || {};
  const sw = so.pstats === "mix" && so.pfocus !== "moves" ? statsWeight(pool) : 1;
  // わざ・道具モードでは、ジャンル（わざ・わざ図鑑・道具）ごとの出題率をそろえる（全わざの問題ばかり出ないように。本人の要望・2026-12-01）
  const subN = {};
  if (so.pfocus === "moves") for (const q of pool) subN[q.sub] = (subN[q.sub] || 0) + 1;
  const subW = (q) => (so.pfocus === "moves" ? pool.length / (Object.keys(subN).length * subN[q.sub]) : 1);
  // 全国図鑑の問題（1025匹）は数が多いので、ふつうの出題では約3割になるよう重みを下げる（本人の要望「偏らないように」・2026-12-01）
  const dexN = pool.filter(isDexQ).length, dw = dexN && dexN < pool.length ? (0.3 / 0.7) * ((pool.length - dexN) / dexN) : 1;
  const items = pool.map((q) => {
    const acc = accuracyFor(q.id, rank);
    const p = acc == null ? 0.6 : acc; // データがない問題は「やや易しい」とみなす
    let w = Math.exp(-((p - target) ** 2) / (2 * 0.2 ** 2)) + 0.05;
    if (isBadCandidate(stats[q.id])) w *= 0.3;
    if (isStatQ(q)) w *= sw;
    w *= subW(q);
    if (isDexQ(q)) w *= dw;
    if (genre === "stock") w *= q.weight || 1; // 出やすさ（株式版だけ。日経平均の構成銘柄などの大型株を重くしてある。本人の要望）
    return { q, w };
  });
  const out = [];
  while (out.length < count && items.length) {
    const total = items.reduce((a, x) => a + x.w, 0);
    let r = Math.random() * total;
    const i = items.findIndex((x) => (r -= x.w) <= 0);
    out.push(items.splice(i < 0 ? items.length - 1 : i, 1)[0].q);
  }
  return out;
}

// 最終得点で総当たりのElo。1人プレイではレーティングは動かさない
function eloDeltas(players, scores) {
  const d = Object.fromEntries(players.map((p) => [p.id, 0]));
  const n = players.length;
  if (n < 2) return d;
  const K = 32 / (n - 1);
  for (const a of players) for (const b of players) {
    if (a === b) continue;
    const e = 1 / (1 + 10 ** ((b.rating - a.rating) / 400));
    const sa = scores[a.id] > scores[b.id] ? 1 : scores[a.id] === scores[b.id] ? 0.5 : 0;
    d[a.id] += K * (sa - e);
  }
  for (const k in d) d[k] = Math.round(d[k]);
  return d;
}

// ===================== クライアント（画面側） =====================
const client = {
  host: null, conn: null, isHost: false,
  players: [], settings: null, code: null, hostId: null,
  game: null,
  timers: makeRegistry(),
  paused: false,
  send(m) {
    if (this.isHost) this.host.handle(null, m);
    else if (this.conn) this.conn.send(m);
  },
  onMsg(m) {
    const h = handlers[m.t];
    if (h) h(m);
  },
};
const handlers = {
  lobby(m) {
    Object.assign(client, { players: m.players, settings: m.settings, code: m.code, hostId: m.hostId, ranked: !!m.ranked });
    if ((!client.game || client.game.over) && !client.daily) renderLobby();
  },
  reject(m) {
    if (m.gone && client.game && !client.game.over) return rankedDisconnectEnd("lost"); // 戻るのが遅く、もう負け扱いになっていた
    if (client.rankedRetry && !m.same) { const f = client.rankedRetry; client.rankedRetry = null; if (client.peer) client.peer.destroy(); Object.assign(client, { conn: null, peer: null }); return f(); } alert(m.reason); leaveRoom(); },
  players(m) { client.players = m.players; drawScoreboard(); },
  start(m) {
    client.game = { total: m.total, players: m.players, settings: m.settings, roomRank: m.roomRank, scores: {}, over: false, myResults: {}, qs: [] };
    if (client.ranked) LS.set(RK_PENDING, { players: m.players, at: Date.now(), tab: TAB_ID }); // 途中でページを閉じたら、次に開いたとき負け扱いにする（終われば消す）
    renderGame();
    netWatch();
  },
  // 接続が切れて入り直した：途中の点数から続ける
  rejoin(m) {
    client.game = { total: m.total, players: m.players, settings: m.settings, roomRank: m.roomRank, scores: m.scores || {}, over: false, myResults: {}, qs: [] };
    renderGame();
    setStatus("接続が戻りました。");
    netWatch();
  },
  ping() { client.send({ t: "pong" }); },
  typing(m) { const c = client.game?.cur; if (!c || m.pid === profile.id) return; (c.typing ||= {})[m.pid] = m.text; drawTyping(); },
  q(m) { onQuestion(m); },
  right(m) { onRight(m); },
  noright() { const g = client.game; if (g && g.cur) { g.cur.myState = "noright"; if (g.settings.mode === 2) setStatus("回答枠がいっぱいでした。"); updateBuzz(); } },
  answered(m) { onAnswered(m); },
  retry(m) { if (m.pid !== profile.id && client.game?.cur) setStatus(`${esc(nameOf(m.pid))}：<span class="result-ng">もう一回！</span>`); },
  reveal(m) { onReveal(m); },
  end(m) { onEnd(m); },
  pause(m) { onPause(m); },
  booReason(m) {
    const s = qs(m.qid);
    s.booReasons ||= [];
    const e = { key: m.key, cat: m.cat, name: m.name, reasons: m.reasons, text: m.text, at: new Date().toISOString() };
    const i = s.booReasons.findIndex((x) => x.key === m.key);
    if (i >= 0) s.booReasons[i] = e; else s.booReasons.push(e);
    if (s.booReasons.length > 100) s.booReasons.splice(0, s.booReasons.length - 100);
    saveStats();
    if (m.pid === profile.id) { const el = document.querySelector(`.boo-form[data-q="${CSS.escape(m.qid)}"] .boo-sent`); if (el) el.textContent = m.reasons.length || m.text ? "送りました" : "送りました（理由なし）"; }
    if (m.pid === profile.id) sendFeedback({ q: m.qid, c: m.cat, r: m.reasons, t: m.text });
  },
  boo(m) {
    const s = qs(m.qid);
    s.boo[m.cat] = Math.max(0, s.boo[m.cat] + (m.on ? 1 : -1));
    saveStats();
    if (m.pid === profile.id) { const g = client.game; if (g) { if (m.on) g.myBoos.add(m.qid); else g.myBoos.delete(m.qid); drawBooButtons(); } }
    if (m.pid === profile.id) sendFeedback({ q: m.qid, c: m.cat, b: m.on ? 1 : 0 });
  },
};
// ===================== 運営への意見（👎と理由）を集める =====================
// 押した人のクラウドの記録（players/{uid} の me.fb）に、最近の40件まで書き足す。tools/feedback_collect.py が毎日全員分を集めて
// data/feedback/ の課題（問題ごと）にまとめる（本人の要望・2026-12-01「ユーザーからもらった意見を自動的にイシューとしてまとめ…定期的にアップデートしていく仕組み」）
const FB_MAX = 40;
function sendFeedback(e) {
  me.fb ||= [];
  const kind = e.b !== undefined ? "b" : "r"; // 👎の押し外し（b）と、理由（r）は、問題ごとに1件ずつ（あとの操作で置き換える）
  me.fb = me.fb.filter((x) => !(x.q === e.q && (x.b !== undefined ? "b" : "r") === kind));
  me.fb.push({ ...e, ed: EDITION, at: new Date().toISOString() });
  if (me.fb.length > FB_MAX) me.fb.splice(0, me.fb.length - FB_MAX);
  saveMe();
}

// ===================== 今日の10問（全員共通の出題・ゴースト対戦・シェア） =====================
// 記録は Google フォーム「簡単早押しクイズ 今日の10問の記録」に送り、回答シート（リンクを知っている人は閲覧可）から
// gviz の CSV で読む。サーバーを持たずに「ほかの人の記録」を共有するための仕組み。
const DAILY_COUNT = 10;
// 2026-11-27〜28 の記録は Googleフォーム→スプレッドシートにあった（読み取りだけ残す）
const DAILY_SHEET = "https://docs.google.com/spreadsheets/d/1v7S6vgtqQ9nWrvLPNtPEdW0XrfrU5N4ejDxgeVhGwSs/gviz/tq";
const SITE_URL = "https://al00000000.github.io/easy-hayaoshi-quiz/";
// 版：全体版（/）とポケモン版（/pokemon/）は URL を分ける。ポケモン版は pokemon/index.html で EHQ_EDITION を設定する
// 版：全体版（/）・ポケモン版（/pokemon/）・株式版（/stock/）
const EDITION = ["pokemon", "stock"].includes(window.EHQ_EDITION) ? window.EHQ_EDITION : "all";
const BASE = EDITION === "all" ? "" : "../"; // サイト直下のファイル（プライバシーポリシーなど）への相対パス
const EDITION_URL = { all: SITE_URL, pokemon: SITE_URL + "pokemon/", stock: SITE_URL + "stock/" };
// 日本時間の日付（YYYY-MM-DD）
const todayKey = (offsetDays = 0) => new Date(Date.now() + 9 * 3600e3 + offsetDays * 86400e3).toISOString().slice(0, 10);
// シートで日付に自動変換されないよう、記録には「d20261127」の形で書く
// ジャンルごとに別の記録にする（全体は d、ポケモンは p）
const DAILY_MODES = { all: { label: "今日の10問", tag: "d", ls: "ehq.daily" }, pokemon: { label: "今日の10問（ポケモン）", tag: "p", ls: "ehq.daily.pokemon" }, stock: { label: "今日の10問（株式）", tag: "s", ls: "ehq.daily.stock" } };
const dailyTag = (key, mode = "all") => DAILY_MODES[mode].tag + key.replace(/-/g, "");
// 問題文の出し方が複数ある問題は、出題のたびに1つを選ぶ。「証券コード」から始まる文は合わせて20%
// （コードを覚えている人だけが極端に有利にならないように。本人の要望）。今日の10問は日付で決めて全員同じ文にする
const CODE_FIRST_RATE = 0.2;
function withVariant(q, seed) {
  const vs = q.variants;
  if (!vs || vs.length < 2) return q;
  const code = vs.filter((v) => v.text.startsWith("証券コード")), other = vs.filter((v) => !v.text.startsWith("証券コード"));
  const r = seed ? mix32(hash32(seed + ":" + q.id)) / 4294967296 : Math.random();
  let pool, x;
  if (!code.length || !other.length) { pool = vs; x = r; }
  else if (r < CODE_FIRST_RATE) { pool = code; x = r / CODE_FIRST_RATE; }
  else { pool = other; x = (r - CODE_FIRST_RATE) / (1 - CODE_FIRST_RATE); }
  const v = pool[Math.min(pool.length - 1, Math.floor(x * pool.length))];
  const out = { ...q, text: v.text };
  if (v.tts) out.tts = v.tts; else delete out.tts;
  return out;
}
// hash32 は似た文字列どうしで値が近くなるので、乱数として使うときは混ぜる（hash32 自体は 2026-11-27 までの今日の10問の選び方に使うので変えない）
function mix32(h) { h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return h >>> 0; }
function hash32(str) { let h = 0x811c9dc5; for (const ch of str) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; } return h; }
// 日付と問題IDのハッシュが小さい順に10問。全員が同じ10問になる（問題が増えても大半は変わらない）
function dailyQuestions(key, mode = "all") {
  // その日に足した・直した問題（q.added がその日）は、その日の10問には入れない（問題を足すたびに、その日の10問が途中で入れ替わらないように。2026-11-29から）
  const pool = genrePool(mode, "off").filter((q) => !isDexQ(q) && !addedLater(q, key) && !(key >= "2026-11-29" && q.added && q.added >= key));
  const salt = mode === "all" ? "" : mode + "|";
  // 2026-11-28 からは出やすさ（q.weight）を反映し、ハッシュも混ぜて偏りをなくす（その日の途中で10問が変わらないよう、27日までは従来のまま）
  const useW = key >= "2026-11-28", wOf = (q) => (mode === "stock" ? q.weight || 1 : 1); // 出やすさは株式版だけ
  const score = (q, h) => (useW ? -Math.log(1 - (mix32(h) + 0.5) / 4294967296) / wOf(q) : h);
  return pool.map((q) => ({ q, h: score(q, hash32(salt + key + "|" + q.id)) })).sort((a, b) => a.h - b.h).slice(0, DAILY_COUNT).map((x) => x.q);
}
const dailyStates = {};
const dailyState = (mode = "all") => (dailyStates[mode] ||= LS.get(DAILY_MODES[mode].ls, { streak: 0, best: 0, last: null, days: {} }));
const saveDaily = (mode = "all") => LS.set(DAILY_MODES[mode].ls, dailyState(mode));
const dailyDone = (mode = "all", key = todayKey()) => !!dailyState(mode).days[key];
// 連続日数（最後に挑戦した日が昨日より前なら途切れている）
const currentStreak = (mode = "all") => { const d = dailyState(mode); return d.last === todayKey(-1) || d.last === todayKey() ? d.streak : 0; };

// ----- ゴースト（その日にほかの人が残した記録） -----
function parseCSV(text) {
  const rows = []; let row = [], cur = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(cur); cur = ""; }
    else if (c === "\n") { row.push(cur); rows.push(row); row = []; cur = ""; }
    else if (c !== "\r") cur += c;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows;
}
// ゴーストの記録は Firebase（Cloud Firestore の daily/{タグ}/records/{uid}）から読む（2026-11-28 から）。
// 移行前の記録（Googleフォーム→スプレッドシート）も、当日分は一緒に読む（移行日の記録を消さないため。11/29以降は空になるだけ）。
async function fetchDailyRecords(tag) {
  const out = [];
  try {
    const c = await cloudInit();
    const f = c.fs;
    const snap = await f.getDocs(f.query(f.collection(c.db, "daily", tag, "records"), f.orderBy("created", "desc"), f.limit(300)));
    for (const d of snap.docs) out.push([d.data().name, d.data().rec]);
  } catch (e) { console.warn("ghosts(firebase)", e); }
  if (tag.slice(1) <= "20261128") {
    try {
      const tq = encodeURIComponent(`select C,D,E where B='${tag}' order by A desc limit 300`);
      const text = await fetch(`${DAILY_SHEET}?tqx=out:csv&tq=${tq}`).then((r) => r.text());
      for (const [name, rec] of parseCSV(text).slice(1)) out.push([name, rec]);
    } catch {}
  }
  return out;
}
async function loadGhosts(key, qids, mode = "all") {
  let timer;
  try {
    const rows = await Promise.race([fetchDailyRecords(dailyTag(key, mode)), new Promise((ok) => { timer = setTimeout(() => ok([]), 5000); })]);
    const seen = new Set([profile.id]), list = [];
    for (const [name, recText] of rows) {
      let rec; try { rec = JSON.parse(recText); } catch { continue; }
      if (!rec || !Array.isArray(rec.q) || !Array.isArray(rec.r) || seen.has(rec.u)) continue;
      seen.add(rec.u);
      const map = {};
      rec.q.forEach((id, i) => { const r = rec.r[i] || []; map[id] = { p: typeof r[0] === "number" && r[0] >= 0 ? r[0] / 100 : null, ok: !!r[1] }; });
      if (!qids.some((id) => map[id])) continue;
      list.push({ name: String(name).slice(0, 16) || "名無し", map, score: qids.filter((id) => map[id]?.ok).length });
    }
    // いちばん成績の良い人＋ランダムに2人
    list.sort((a, b) => b.score - a.score);
    const out = list.length ? [list[0]] : [];
    const rest = shuffle(list.slice(1));
    while (out.length < 3 && rest.length) out.push(rest.pop());
    return out;
  } catch { return []; } finally { clearTimeout(timer); }
}
// ゴーストとの勝敗：正解した人のうち、早く押した方の勝ち
function ghostDuel(me, gh) {
  const mo = me?.ok, go = gh?.ok;
  if (mo && go) { const a = me.p ?? 1, b = gh.p ?? 1; return a < b ? 1 : a > b ? -1 : 0; }
  return mo ? 1 : go ? -1 : 0;
}

async function startDaily(mode = "all") {
  const key = todayKey(), qs = dailyQuestions(key, mode);
  app.innerHTML = `<div class="card">${DAILY_MODES[mode].label}を準備しています…</div>`;
  const ghosts = await loadGhosts(key, qs.map((q) => q.id), mode);
  client.daily = { key, mode, official: !dailyDone(mode, key), ghosts, qids: qs.map((q) => q.id) };
  createRoom(false);
}
// 1問ごとのゴースト表示（押した瞬間にチップを出し、正解発表で結果を出す）
function drawGhosts(reveal) {
  const el = $("#ghostbar"), g = client.game, c = g?.cur;
  if (!el || !client.daily || !c) return;
  const gs = client.daily.ghosts;
  if (!gs.length) { el.innerHTML = `<span class="muted">👻 今日のゴーストはまだいません（あなたが一番乗り）</span>`; return; }
  el.innerHTML = gs.map((gh, i) => {
    const r = gh.map[c.q.id];
    let st = "まだ";
    if (reveal) st = !r ? "記録なし" : r.p == null ? "押さず" : `${r.ok ? "○" : "×"} ${Math.round(r.p * 100)}%`;
    else if (c.ghostPressed?.has(i)) st = "押した！";
    return `<span class="ghost ${reveal && r?.ok ? "ok" : ""} ${!reveal && c.ghostPressed?.has(i) ? "pressed" : ""}">👻${esc(gh.name)}：${st}</span>`;
  }).join("");
}
function checkGhosts() {
  const c = client.game?.cur;
  if (!client.daily || !c) return;
  c.ghostPressed ||= new Set();
  const frac = c.shown / c.chars.length;
  let changed = false;
  client.daily.ghosts.forEach((gh, i) => { const r = gh.map[c.q.id]; if (r && r.p != null && frac >= r.p && !c.ghostPressed.has(i)) { c.ghostPressed.add(i); changed = true; } });
  if (changed) { Sound.tone(880, 0, 0.08, { type: "triangle", vol: 0.08 }); drawGhosts(false); }
}

// ----- 終了時：記録・連続日数・送信・シェア -----
function finishDaily(m) {
  const d = client.daily, key = d.key, mode = d.mode || "all", daily = dailyState(mode);
  const recs = d.qids.map((id) => { const l = m.log.find((x) => x.qid === id), r = l?.results[profile.id]; return { p: r && typeof r.pos === "number" ? r.pos : null, ok: !!r?.ok }; });
  const score = recs.filter((r) => r.ok).length;
  if (d.official) {
    daily.days[key] = { score, r: recs.map((r) => [r.p == null ? -1 : Math.round(r.p * 100), r.ok ? 1 : 0]) };
    daily.streak = daily.last === todayKey(-1) ? daily.streak + 1 : daily.last === key ? daily.streak : 1;
    daily.last = key; daily.best = Math.max(daily.best || 0, score);
    saveDaily(mode);
    // 最初の1回だけ、ゴースト用に記録を Firebase へ送る（同じ日に2回は書けないルール）
    const rec = JSON.stringify({ v: 1, u: profile.id, q: d.qids, r: daily.days[key].r });
    cloudInit().then((c) => c.fs.setDoc(c.fs.doc(c.db, "daily", dailyTag(key, mode), "records", c.uid), { name: String(profile.name).slice(0, 16), rec, score, created: c.fs.serverTimestamp() })).catch((e) => console.warn("daily(firebase)", e));
    d.official = false; // 2回目以降は練習扱い
  }
  return { recs, score };
}
function dailyShareText(key, recs, score, mode = "all") {
  const row = recs.map((r) => (r.ok ? "🟩" : r.p == null ? "⬜" : "🟥")).join("");
  const ps = recs.filter((r) => r.ok && r.p != null).map((r) => r.p);
  const avg = ps.length ? Math.round((ps.reduce((a, b) => a + b, 0) / ps.length) * 100) : null;
  const [, mm, dd] = key.split("-");
  return [`${mode === "stock" ? "株式早押しクイズ 今日の10問" : "かんたん早押しクイズ " + DAILY_MODES[mode].label} ${Number(mm)}/${Number(dd)}`, `${row} ${score}/${DAILY_COUNT}`, avg != null ? `⚡正解した問題は平均${avg}%で押した` : null, currentStreak(mode) > 1 ? `🔥${currentStreak(mode)}日連続` : null, EDITION_URL[mode]].filter(Boolean).join("\n");
}
function dailyResultHTML(m) {
  const d = client.daily, wasOfficial = d.official;
  const { recs, score } = finishDaily(m);
  const mode = d.mode || "all";
  const text = dailyShareText(d.key, recs, score, mode);
  const duel = d.ghosts.map((gh) => {
    let w = 0, l = 0;
    d.qids.forEach((id, i) => { const v = ghostDuel(recs[i], gh.map[id]); if (v > 0) w++; else if (v < 0) l++; });
    return `<tr><td>👻${esc(gh.name)}</td><td>${gh.score}/${DAILY_COUNT}</td><td>${w}勝${l}敗${w > l ? " 🏆" : ""}</td></tr>`;
  }).join("");
  return `
  <div class="card daily-result">
    <h2>${DAILY_MODES[mode].label}の結果 ${wasOfficial ? "" : `<span class="muted">（2回目以降は練習扱い・記録は最初の1回）</span>`}</h2>
    <div style="font-size:26px;letter-spacing:2px">${recs.map((r) => (r.ok ? "🟩" : r.p == null ? "⬜" : "🟥")).join("")}</div>
    <p style="font-size:20px;margin:6px 0"><b>${score}</b> / ${DAILY_COUNT} 問正解　🔥 ${currentStreak(mode)}日連続</p>
    ${duel ? `<h3>ゴーストとの勝負</h3><table><tr><th>相手</th><th>正解数</th><th>あなたから見て</th></tr>${duel}</table><p class="muted">同じ問題で、正解した人のうち早く押した方の勝ち。</p>` : `<p class="muted">今日のゴーストはまだいません。あなたの記録が、次に遊ぶ人のゴーストになります。</p>`}
    <h3>結果をシェア</h3>
    <pre class="share-text">${esc(text)}</pre>
    <div class="row">
      <a class="btn" href="https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}" target="_blank" rel="noopener">Xでポスト</a>
      <a class="btn" href="https://line.me/R/share?text=${encodeURIComponent(text)}" target="_blank" rel="noopener">LINEで送る</a>
      <button class="sub" id="share-copy">コピー</button>
      ${navigator.share ? `<button class="sub" id="share-native">ほかのアプリで共有</button>` : ""}
      <span class="muted" id="share-msg"></span>
    </div>
    <p class="muted">名前と成績は、ほかの人の「ゴースト」として表示されます。</p>
  </div>`;
}
function bindDailyShare() {
  const text = $(".share-text")?.textContent;
  if (!text) return;
  $("#share-copy").onclick = async () => { try { await navigator.clipboard.writeText(text); $("#share-msg").textContent = "コピーしました"; } catch { $("#share-msg").textContent = "コピーできませんでした"; } };
  if ($("#share-native")) $("#share-native").onclick = () => navigator.share({ text }).catch(() => {});
}

// ---------- 画面: ホーム ----------
function renderHome() {
  stopAll();
  const dailyRow = (mode) => {
    const done = dailyDone(mode), today = dailyState(mode).days[todayKey()], st = currentStreak(mode);
    return `<div class="row daily-row"><button id="daily-${mode}">${done ? "もう一度（練習）" : "挑戦する"}</button>${done ? `<span>今日：<b>${today.score}</b> / ${DAILY_COUNT}</span>` : ""}${st ? `<span>🔥${st}日連続</span>` : ""}</div>`;
  };
  const nm = newModeDays();
  app.innerHTML = `${isInstalled() ? "" : `<div class="card install-card"><span class="install-text">📲 <b>ホーム画面に追加</b>すると、アプリのようにワンタップで開けます</span><button id="install-btn">ホーム画面に追加する</button></div>`}${movesMode() ? `<div class="card moves-banner" id="home-moves"><b>⚔ わざ・道具モード</b>　ひとり練習と部屋では、わざ・道具の問題（${genrePool("pokemon", { pfocus: "moves" }).length}問）だけが出ます。<span class="muted">今日の10問はふつうのまま。戻すときは Alt+W（スマホは左上のタイトルを5回タップ）</span></div>` : ""}${genrePick().length ? `<div class="card gpick-banner" id="home-gpick"><b>🎯 ジャンルしぼりこみ</b>　ひとり練習と部屋では「${genrePick().join("・")}」の問題（${genrePool("all", { gpick: genrePick() }).length}問）だけが出ます。<span class="muted">今日の10問とランクマッチはふつうのまま。変えるときは Alt+G（スマホは左上のタイトルを5回タップ）</span></div>` : ""}${nm ? `<div class="card" style="border:2px dashed #e67e22"><b>🧪 新問モード</b>（直近${nm}日に足した・直した問題 ${newPool(EDITION).length}問。ひとり練習だけ。Alt+N で切り替え）</div>` : ""}
  <div class="card daily-card">
    <h2>今日の10問 <span class="muted">${todayKey().slice(5).replace("-", "/")}</span></h2>
    <p class="muted">全員共通の10問。ほかの人の記録（ゴースト）と早押しで勝負できます。</p>
    ${dailyRow(EDITION)}
  </div>
  <div class="card">
    <h2>名前</h2>
    <div class="row"><input type="text" id="name" maxlength="16" value="${esc(profile.name)}"> <button class="sub" id="save-name">保存</button></div>
    <p class="muted">ランク <span class="rank">${rankOf(profile.rating)}</span> レーティング ${Math.round(profile.rating)}（ランクマッチでだけ変動）</p>
  </div>
  <div class="card">
    <h2>遊ぶ</h2>
    <div class="row">
      <button id="ranked" class="ranked-btn">⚔ ランクマッチ</button>
      <button id="solo">ひとりで練習</button>
      <button id="create">部屋を立てる</button>
      <input type="text" id="code" placeholder="部屋番号（5桁）" maxlength="5" size="10" inputmode="numeric">
      <button class="sub" id="join">部屋に入る</button>
    </div>
    <p class="muted">早押しはクリックかスペースキー。答えはひらがな4択（1〜4キーでも選べます。答えに数字があるときは数字を選びます）か、音声入力。</p>
  </div>
  <div class="card"><div class="row"><button class="sub" id="stats">自分の成績・問題ごとの記録を見る</button><button class="sub" id="submit-q">問題を投稿する</button><button class="sub" id="cloud">ランキング・別の端末で続きを遊ぶ</button></div></div>
  <p class="muted" style="text-align:center"><a href="${BASE}privacy.html">プライバシーポリシー</a>${EDITION === "all" ? `・<a href="${BASE}credits.html">画像・音源の出典</a>` : ""}</p>`;
  $("#save-name").onclick = () => { profile.name = $("#name").value.trim() || profile.name; saveProfile(); };
  $("#solo").onclick = () => { client.daily = null; createRoom(false); };
  $("#ranked").onclick = () => (typeof startRanked === "function" ? startRanked() : alert("読み込み中です。少し待ってからもう一度押してください"));
  $(`#daily-${EDITION}`).onclick = () => startDaily(EDITION);
  $("#create").onclick = () => { client.daily = null; createRoom(true); };
  $("#join").onclick = () => joinRoom($("#code").value.trim());
  $("#stats").onclick = renderStats;
  $("#submit-q").onclick = () => renderSubmit("full");
  $("#cloud").onclick = () => (typeof renderCloud === "function" ? renderCloud() : alert("読み込み中です。少し待ってからもう一度押してください"));
}

// ---------- 画面: 問題の投稿 ----------
// 投稿は Google フォームに送る（回答はフォーム所有者のスプレッドシートにだけ入り、外からは見えない）。
// 2つの出し方（2026-12-27 本人指定「問題を直接と、答えのみを投稿してAIが問題をつくる機能」）：
//   問題を投稿 … 問題文・答え・読みを送る。Claude が文法だけ整える。
//   答えだけ投稿 … 答え（と任意のメモ）だけ送る。Claude が裏取りして問題文を作る。問題文の欄に「【答えのみ】メモ」を入れて見分ける。
// どちらも毎晩の定時タスク（nightly-hayaoshi-quiz）が下書きにし、本人が確認したものだけ data/07_user.txt に足して公開する（2026-12-27 本人の選択。命令を混ぜた投稿への対策）。
// どの版から送ったかは、ジャンルの欄の末尾に「［版:all|pokemon|stock］」を付けて伝える。
const SUBMIT_URL = "https://docs.google.com/forms/d/e/1FAIpQLSexB_m447RgeWP5t8gJQqU6bRbGO9hgQ1y_ywN8swWUWByBZg/formResponse";
const SUBMIT_FIELDS = { text: "entry.1221034603", answer: "entry.588971532", reading: "entry.885368661", accept: "entry.1858969264", genre: "entry.1758969097", name: "entry.818392278" };
const ANSWER_ONLY_MARK = "【答えのみ】";
function renderSubmit(mode) {
  stopAll();
  const ans = mode === "answer";
  const tab = (m, label) => `<button class="${(m === "answer") === ans ? "" : "sub"}" data-sqmode="${m}" aria-pressed="${(m === "answer") === ans}">${label}</button>`;
  app.innerHTML = `
  <div class="card">
    <h2>問題を投稿する</h2>
    <div class="row" style="margin-bottom:8px">${tab("full", "問題を書いて投稿")}${tab("answer", "答えだけ投稿（AIが問題を作る）")}</div>
    ${ans ? `
    <p class="muted">答えにしてほしい言葉だけ送ってください。AI（Claude）が事実を調べて問題文を作り、運営が確認してから出題に加えます（反映は不定期）。事実を確かめられなかったものは加えません。</p>
    <div class="row">
      <label style="flex:1">答え（必須）<input type="text" id="sq-answer" maxlength="40" style="width:100%" placeholder="例：インビジブルゴリラ"></label>
      <label style="flex:1">答えの読み・ひらがな（任意）<input type="text" id="sq-reading" maxlength="40" style="width:100%"></label>
    </div>
    <label>入れてほしい話・メモ（任意）<textarea id="sq-memo" rows="2" maxlength="200" style="width:100%" placeholder="例：前振りに「〇〇を受賞した」を入れてほしい"></textarea></label>
    <label>ジャンル（任意）<input type="text" id="sq-genre" maxlength="20" style="width:100%"></label>` : `
    <p class="muted">投稿された問題は、文法だけ整え、事実を確かめ、運営が確認してから出題に加えます（反映は不定期）。加わった問題にも、ほかの問題と同じように👎が付けられます。</p>
    <ul class="muted" style="margin:6px 0 12px 1.2em;padding:0">
      <li>難しいヒントから先に書き、だんだん易しくなるように</li>
      <li>答えが一つに決まるように（同じ種類の言葉で別の答えにならないように）</li>
      <li>問題文の中に答えそのものを書かないように</li>
    </ul>
    <label>問題文（必須）<textarea id="sq-text" rows="3" maxlength="300" style="width:100%" placeholder="〜は何でしょう？"></textarea></label>
    <div class="row">
      <label style="flex:1">答え（必須）<input type="text" id="sq-answer" maxlength="40" style="width:100%"></label>
      <label style="flex:1">答えの読み・ひらがな（必須）<input type="text" id="sq-reading" maxlength="40" style="width:100%"></label>
    </div>
    <div class="row">
      <label style="flex:1">別の正解（あれば。「、」区切り）<input type="text" id="sq-accept" maxlength="80" style="width:100%"></label>
      <label style="flex:1">ジャンル（任意）<input type="text" id="sq-genre" maxlength="20" style="width:100%"></label>
    </div>`}
    <label>投稿者名（任意）<input type="text" id="sq-name" maxlength="20" value="${esc(profile.name)}"></label>
    <div class="row" style="margin-top:12px"><button id="sq-send">送信する</button><button class="sub" id="back">戻る</button><span id="sq-msg" class="muted"></span></div>
  </div>`;
  $("#back").onclick = renderHome;
  app.querySelectorAll("[data-sqmode]").forEach((b) => (b.onclick = () => { if ((b.dataset.sqmode === "answer") !== ans) renderSubmit(b.dataset.sqmode); }));
  $("#sq-send").onclick = async () => {
    const v = (id) => ($("#" + id) ? $("#" + id).value.trim() : "");
    const msg = (t) => ($("#sq-msg").textContent = t);
    const reading = toHira(v("sq-reading").normalize("NFKC"));
    const genre = (v("sq-genre") + " ［版:" + EDITION + "］").trim();
    let d;
    if (ans) {
      if (!v("sq-answer")) return msg("答えは必須です");
      if (reading && !/^[ぁ-んー]+$/.test(reading)) return msg("読みはひらがなで入力してください");
      // フォームの必須の欄を空にしないよう、問題文の欄には目印を、読みが空なら「-」を入れる
      d = { text: ANSWER_ONLY_MARK + v("sq-memo"), answer: v("sq-answer"), reading: reading || "-", accept: "", genre, name: v("sq-name") };
    } else {
      d = { text: v("sq-text"), answer: v("sq-answer"), reading, accept: v("sq-accept"), genre, name: v("sq-name") };
      if (!d.text || !d.answer || !d.reading) return msg("問題文・答え・読みは必須です");
      if (!/^[ぁ-んー]+$/.test(d.reading)) return msg("読みはひらがなで入力してください");
      if (norm(d.text).includes(norm(d.answer))) return msg("問題文の中に答えが入っています");
    }
    const body = new URLSearchParams();
    for (const [k, f] of Object.entries(SUBMIT_FIELDS)) body.append(f, d[k]);
    $("#sq-send").disabled = true; msg("送信中…");
    try {
      await fetch(SUBMIT_URL, { method: "POST", mode: "no-cors", body });
      msg("送信しました。ありがとうございます！");
      for (const id of ["sq-text", "sq-answer", "sq-reading", "sq-accept", "sq-memo"]) if ($("#" + id)) $("#" + id).value = "";
    } catch (e) { msg("送信できませんでした：" + e.message); }
    $("#sq-send").disabled = false;
  };
}

function createRoom(online) {
  client.isHost = true;
  client.host = new Host(online);
  if (online) wakeLockOn();
  app.innerHTML = `<div class="card">部屋を準備しています…</div>`;
  client.host.open(() => {
    client.host.handle(null, { t: "join", id: profile.id, name: profile.name, rating: profile.rating });
    if (client.daily) { // 今日の10問：方式1・10問・ふつうの速さで固定。答え方と読み上げはふだんの設定のまま
      const s = defaultSettings();
      client.host.settings = { ...s, mode: 1, count: DAILY_COUNT, charMs: 120 };
      client.host.daily = client.daily;
      client.host.start();
    }
  }, (err) => { alert(err); leaveRoom(); });
}
function joinRoom(code, onFail) {
  const full = code.startsWith("ehq-"); // ランクマッチは部屋の名前をそのまま渡す
  if (!full && !/^\d{5}$/.test(code)) { alert("部屋番号は5桁の数字です"); return; }
  if (typeof Peer === "undefined") { alert("通信ライブラリ（PeerJS）を読み込めませんでした"); return; }
  client.isHost = false;
  app.innerHTML = full ? `<div class="card"><h2>ランクマッチ</h2><p>相手を探しています…</p></div>` : `<div class="card">部屋 ${esc(code)} に接続しています…</div>`;
  const peer = new Peer();
  client.peer = peer;
  client.roomId = full ? code : "ehq-" + code; // 接続が切れたときの入り直し先
  wakeLockOn();
  peer.on("open", () => {
    const conn = peer.connect(client.roomId, { reliable: true });
    client.conn = conn;
    // ランクマッチ：部屋の名前は残っているのに相手が応答しない（スマホでタブが裏に回った・閉じた直後など）と、いつまでも「相手を探しています」のままだった。8秒で見切って次の部屋へ（2026-12-01）
    if (onFail) setTimeout(() => { if (client.peer === peer && !conn.open) { client.peer = null; client.conn = null; peer.destroy(); onFail({ type: "timeout" }); } }, 8000);
    conn.on("open", () => conn.send({ t: "join", id: profile.id, name: profile.name, rating: profile.rating }));
    conn.on("data", (m) => { client.lastHostMsg = Date.now(); client.onMsg(m); });
    conn.on("close", () => onConnClose(conn));
  });
  peer.on("error", (e) => {
    if (client.peer !== peer) return; // 抜けたあと（leaveRoom 後）に届いたエラーは無視する
    if (client.game && !client.game.over) return; // ゲーム中は入り直し（netWatch）で扱う
    if (onFail && !client.conn?.open) { client.peer = null; peer.destroy(); return onFail(e); } // ランクマッチ：入れなかったら次の部屋か、自分が部屋を立てる
    alert(e.type === "peer-unavailable" ? "その部屋は見つかりませんでした" : "通信エラー: " + e.type); leaveRoom();
  });
}
function onConnClose(conn) {
  if (client.conn !== conn) return;
  client.conn = null;
  if (client.game && client.game.over) return; // 終わったあとに部屋が閉じても、結果の画面はそのまま
  if (client.game) { netLost(); return; } // ゲーム中：入り直しを試す（画面が消えて戻ってきたときなど）
  alert("部屋との接続が切れました"); leaveRoom();
}
function leaveRoom() {
  stopAll();
  netStop(); wakeLockOff();
  if (typeof rankedCleanup === "function") rankedCleanup();
  if (client.host) client.host.close();
  const oldPeer = client.peer;
  client.peer = null; // 先に外してから閉じる（閉じたときに出るエラーで、ランクマッチの「次の部屋を探す」が動かないように）
  client.conn = null; // 同じく、閉じたときの「部屋との接続が切れました」を出さないように
  if (oldPeer) oldPeer.destroy();
  Object.assign(client, { host: null, conn: null, peer: null, isHost: false, game: null, paused: false, daily: null, ranked: false, rankedRetry: null });
  drawPause();
  renderHome();
}

// 左上のロゴ: トップページへ戻る（部屋にいるときは確認してから抜ける）
document.getElementById("logo").addEventListener("click", (e) => {
  e.preventDefault();
  const inRoom = client.peer || client.host || client.conn;
  if (inRoom && !confirm("部屋から抜けてトップページに戻りますか？")) return;
  leaveRoom();
});

// 左上のQRボタン: この版のURLをQRコードで表示（スマホで読み取って開ける）
// QRの生成ライブラリは押されたときだけ読み込む（一度読めば sw.js が保存するのでオフラインでも出せる）
const QR_LIB = "https://unpkg.com/qrcode-generator@1.4.4/qrcode.js";
let qrLibLoading = null;
const loadQrLib = () => (qrLibLoading ||= new Promise((ok, ng) => {
  if (window.qrcode) return ok();
  const s = document.createElement("script");
  s.src = QR_LIB; s.onload = ok; s.onerror = () => { qrLibLoading = null; ng(new Error("QR")); };
  document.head.appendChild(s);
}));
function closeQr() { const ov = $("#qr-overlay"); if (ov) ov.remove(); }
async function showQr() {
  if ($("#qr-overlay")) return closeQr();
  const url = EDITION_URL[EDITION];
  const ov = document.createElement("div");
  ov.id = "qr-overlay";
  ov.innerHTML = `<div class="qr-box" role="dialog" aria-label="このページのQRコード">
    <button class="sub qr-close" title="閉じる（Esc）">✕</button>
    <h2>スマホで読み取って開く</h2>
    <div id="qr-img">QRコードを作っています…</div>
    <p class="qr-url">${esc(url)}</p>
    <div class="row" style="justify-content:center"><button id="qr-copy" class="sub">URLをコピー</button></div>
  </div>`;
  document.body.appendChild(ov);
  ov.onclick = (e) => { if (e.target === ov) closeQr(); };
  ov.querySelector(".qr-close").onclick = closeQr;
  $("#qr-copy").onclick = async () => {
    try { await navigator.clipboard.writeText(url); $("#qr-copy").textContent = "コピーしました"; } catch { $("#qr-copy").textContent = "コピーできませんでした"; }
  };
  try {
    await loadQrLib();
    const qr = qrcode(0, "M");
    qr.addData(url);
    qr.make();
    const box = $("#qr-img");
    if (box) box.innerHTML = qr.createSvgTag({ cellSize: 6, margin: 3, scalable: true });
  } catch {
    const box = $("#qr-img");
    if (box) box.textContent = "QRコードを作れませんでした（ネットにつながっているか確認してください）";
  }
}
{
  const btn = document.createElement("button");
  btn.id = "qr-btn"; btn.type = "button"; btn.title = "このページのQRコードを表示"; btn.textContent = "QR";
  btn.onclick = showQr;
  // ロゴは一番左上、QR・バグ報告は右側へ（本人の要望・2026-12-01）。株式版・ポケモン版はロゴの右に一般版へのリンク
  const h1 = document.querySelector("header h1");
  const wrap = document.createElement("div");
  wrap.className = "head-left";
  h1.before(wrap); wrap.append(h1);
  if (EDITION !== "all") {
    const a = document.createElement("a");
    a.id = "ed-link"; a.href = "../"; a.textContent = "一般版へ"; a.title = "かんたん早押しクイズ（一般版）を開く";
    wrap.append(a);
  }
  document.querySelector("header .row").prepend(btn);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && $("#qr-overlay")) { e.stopImmediatePropagation(); closeQr(); } }, true);
}

// ---------- ホーム画面に追加（トップ画面の目立つボタン。本人の要望・2026-11-30「習慣的に遊ぶゲームになりやすい」） ----------
// Android・PC の Chrome / Edge は、ブラウザの「インストール」画面をそのまま出す（beforeinstallprompt）。
// iPhone・iPad の Safari にはその仕組みがないので、共有ボタンからの手順を絵文字つきで案内する。追加済み（アプリとして開いている）ときは出さない。
let installEvt = null;
function isInstalled() { return matchMedia("(display-mode: standalone)").matches || navigator.standalone === true; }
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installEvt = e; });
window.addEventListener("appinstalled", () => { installEvt = null; const c = $(".install-card"); if (c) c.remove(); });
function closeInstallHelp() { const ov = $("#install-overlay"); if (ov) ov.remove(); }
function showInstallHelp() {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const inApp = /Line\/|FBAN|FBAV|Instagram|Twitter/i.test(ua);
  const steps = inApp
    ? `<li>この画面はアプリの中のブラウザです。右上や右下のメニューから<b>「ブラウザで開く」</b>（iPhone は Safari、Android は Chrome）を選んでください</li><li>開いたページで、もう一度このボタンを押してください</li>`
    : ios
      ? `<li>Safari の下（iPad は上）にある<b>共有ボタン</b>（四角から上向きの矢印）を押す</li><li>メニューを下にずらして<b>「ホーム画面に追加」</b>を押す</li><li>右上の<b>「追加」</b>を押すと、ホーム画面にアイコンができます</li>`
      : /Android/.test(ua)
        ? `<li>Chrome の右上の<b>︙（メニュー）</b>を押す</li><li><b>「ホーム画面に追加」</b>または<b>「アプリをインストール」</b>を押す</li><li><b>「インストール」</b>（または「追加」）を押すと、ホーム画面にアイコンができます</li>`
        : `<li>Chrome や Edge なら、アドレスバーの右にある<b>インストールのマーク</b>（画面に↓の付いたアイコン）を押す</li><li>見つからないときは、右上の<b>︙（メニュー）</b>から<b>「アプリとして…インストール」</b>を選ぶ</li><li>スマホでは、このページを Safari（iPhone）か Chrome（Android）で開いて同じボタンを押してください</li>`;
  const ov = document.createElement("div");
  ov.id = "install-overlay";
  ov.innerHTML = `<div class="qr-box" role="dialog" aria-label="ホーム画面に追加する方法">
    <button class="sub qr-close" title="閉じる（Esc）">✕</button>
    <h2>ホーム画面に追加する方法</h2>
    <ol class="install-steps">${steps}</ol>
  </div>`;
  document.body.appendChild(ov);
  ov.onclick = (e) => { if (e.target === ov) closeInstallHelp(); };
  ov.querySelector(".qr-close").onclick = closeInstallHelp;
}
document.addEventListener("click", async (e) => {
  if (!e.target.closest("#install-btn")) return;
  if (installEvt) {
    installEvt.prompt();
    const { outcome } = await installEvt.userChoice;
    installEvt = null;
    if (outcome === "accepted") { const c = $(".install-card"); if (c) c.remove(); }
  } else showInstallHelp();
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && $("#install-overlay")) { e.stopImmediatePropagation(); closeInstallHelp(); } }, true);

// ---------- ご意見（右上のボタン。3つの版すべて。本人の要望・2026-11-30。2026-12-01に「バグ報告」から「ご意見」へ名前を変更、送り先のフォームは同じ） ----------
// 送り先は Googleフォーム「簡単早押しクイズ バグ報告」。回答はスプレッドシート「簡単早押しクイズ バグ報告（回答）」に入る。
// 版・画面・端末・そのときの問題・URLは自動で添える（報告する人は内容を書くだけ）。
const BUG_URL = "https://docs.google.com/forms/d/e/1FAIpQLSd41utFJO-IpSmmZGFOvseQ8iiy61yOEzbKLtA82RIkTN6DfQ/formResponse";
const BUG_FIELDS = { body: "entry.1221034603", where: "entry.588971532", device: "entry.885368661", question: "entry.1858969264", url: "entry.1758969097", name: "entry.818392278" };
const EDITION_NAME = { all: "一般版", pokemon: "ポケモン版", stock: "株式版" };
function closeBug() { const ov = $("#bug-overlay"); if (ov) ov.remove(); }
function showBug() {
  if ($("#bug-overlay")) return closeBug();
  const g = client.game, q = g && g.cur && g.cur.q;
  const screen = (document.querySelector("#app h2") || {}).textContent || "";
  const ov = document.createElement("div");
  ov.id = "bug-overlay";
  ov.innerHTML = `<div class="qr-box bug-box" role="dialog" aria-label="ご意見">
    <button class="sub qr-close" title="閉じる（Esc）">✕</button>
    <h2>ご意見を送る</h2>
    <p class="muted" style="text-align:left;margin:0 0 8px">ご意見・ご要望や、表示がおかしい・正解なのに×になった・動かない など、気づいたことを教えてください。今の画面・端末${q ? "・出ていた問題" : ""}は自動で添えます。</p>
    <textarea id="bug-body" rows="5" maxlength="1000" placeholder="ご意見・ご要望／不具合なら、どの画面で・何をしたら・どうなったか"></textarea>
    <label style="display:block;text-align:left;margin-top:6px">名前（任意）<input type="text" id="bug-name" maxlength="20" value="${esc(profile.name || "")}"></label>
    <div class="row" style="justify-content:center;margin-top:10px"><button id="bug-send">送信する</button><span id="bug-msg" class="muted"></span></div>
  </div>`;
  document.body.appendChild(ov);
  ov.onclick = (e) => { if (e.target === ov) closeBug(); };
  ov.addEventListener("keydown", (e) => { if (e.key !== "Escape") e.stopPropagation(); }); // 入力中に早押しのキー操作が動かないように
  ov.querySelector(".qr-close").onclick = closeBug;
  $("#bug-body").focus();
  $("#bug-send").onclick = async () => {
    const msg = (t) => ($("#bug-msg").textContent = t);
    const body = $("#bug-body").value.trim();
    if (!body) return msg("内容を書いてください");
    const d = {
      body,
      where: `${EDITION_NAME[EDITION]}／${screen}${g && !g.over ? "（ゲーム中）" : ""}`,
      device: `${navigator.userAgent} ／ 画面 ${innerWidth}×${innerHeight}`,
      question: q ? `${q.id}：${q.text}（答え：${q.answer}）` : "",
      url: `${location.href} ／ ${new Date().toLocaleString("ja-JP")}`,
      name: $("#bug-name").value.trim(),
    };
    const form = new URLSearchParams();
    for (const [k, f] of Object.entries(BUG_FIELDS)) form.append(f, d[k]);
    $("#bug-send").disabled = true; msg("送信中…");
    try {
      await fetch(BUG_URL, { method: "POST", mode: "no-cors", body: form });
      msg("送信しました。ありがとうございます！");
      $("#bug-body").value = "";
    } catch (e) { msg("送信できませんでした：" + e.message); }
    $("#bug-send").disabled = false;
  };
}
{
  const btn = document.createElement("button");
  btn.id = "bug-btn"; btn.type = "button"; btn.title = "ご意見を送る"; btn.textContent = "💬 ご意見";
  btn.onclick = showBug;
  $("#qr-btn").after(btn);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && $("#bug-overlay")) { e.stopImmediatePropagation(); closeBug(); } }, true);
}

// ---------- 画面: 部屋（設定） ----------
function renderLobby() {
  stopAll();
  if (client.ranked) return renderRankedWait();
  setTimeout(bindInvite, 0);
  const s = client.settings;
  const solo = client.isHost && !client.host.online;
  const dis = client.isHost ? "" : "disabled";
  app.innerHTML = `
  <div class="card">
    ${solo ? "<h2>ひとりで練習</h2>" : `<h2>部屋番号</h2><div class="code">${esc(client.code)}</div><p class="muted">この番号を一緒に遊ぶ人に伝えてください。招待URLを送れば、開くだけで入れます。</p>
    <div class="invite-row"><input type="text" class="invite-url" readonly value="${esc(inviteUrl(client.code))}"><button class="sub" id="invite-copy">招待URLをコピー</button>${navigator.share ? `<button class="sub" id="invite-share">送る</button>` : ""}</div>`}
    <div class="players">${client.players.map((p) => `<span>${esc(p.name)} <span class="rank">${rankOf(p.rating)}</span></span>`).join("")}</div>
  </div>
  <div class="card">
    <h2>ゲームの設定${client.isHost ? "" : "（部屋を立てた人が決めます）"}</h2>
    <label>出題方式
      <select id="s-mode" ${dis}>
        <option value="1" ${s.mode === 1 ? "selected" : ""}>方式1：最初に押した1人だけが答える</option>
        <option value="2" ${s.mode === 2 ? "selected" : ""}>方式2：押した順に、人数の上位◯％までが答える</option>
      </select></label>
    <label id="pct-row" style="${s.mode === 2 ? "" : "display:none"}">方式2で答えられる人数（部屋の人数に対する割合・暫定）
      <select id="s-pct" ${dis}>${[30, 50, 70, 100].map((v) => `<option value="${v}" ${s.pct === v ? "selected" : ""}>上位${v}％</option>`).join("")}</select></label>
    <label>答え方
      <select id="s-input" ${dis}>
        <option value="choice" ${s.input === "choice" ? "selected" : ""}>ひらがな4択</option>
        <option value="voice" ${s.input === "voice" ? "selected" : ""} ${s.mode === 2 ? "disabled" : ""}>音声入力${s.mode === 2 ? "（方式2では使えません）" : ""}</option>
      </select></label>
    <label ${EDITION !== "all" ? 'style="display:none"' : ""}>ジャンル <select id="s-genre" ${dis}>${Object.entries(GENRE_FILTERS).map(([k, [l]]) => `<option value="${k}" ${(s.genre || "all") === k ? "selected" : ""}>${l}</option>`).join("")}</select></label>
    <label id="pstats-row" ${(EDITION === "pokemon" || (EDITION === "all" && s.genre === "pokemon")) && !movesMode() ? "" : 'style="display:none"'}>種族値の問題（合計とHABCDSから答える） <select id="s-pstats" ${dis}>${STATS_MODES.map(([v, l]) => `<option value="${v}" ${(s.pstats || "off") === v ? "selected" : ""}>${l}</option>`).join("")}</select></label>
    <label id="scope-row" ${EDITION === "stock" ? "" : 'style="display:none"'}>出題の範囲 <select id="s-scope" ${dis}>${(EDITION === "stock" ? stockScopeOptions() : [["all", "すべて", 0]]).map(([k, l, c]) => `<option value="${esc(k)}" ${(s.scope || "all") === k ? "selected" : ""}>${esc(l)}（${c}問）</option>`).join("")}</select></label>
    <label>問題数 <select id="s-count" ${dis}>${[5, 10, 15, 20].map((v) => `<option value="${v}" ${s.count === v ? "selected" : ""}>${v}</option>`).join("")}<option value="0" ${s.count === 0 ? "selected" : ""}>範囲の全部</option></select></label>
    <label id="review-row" class="review-opt${s.reviewOn ? " on" : ""}" ${solo ? "" : 'style="display:none"'}><input type="checkbox" id="s-review" ${s.reviewOn ? "checked" : ""} ${dis}> <b>復習モード</b>：まちがえた問題を、3問あとにもう一度出す
      <span class="review-note">🔁 オンになっています。まちがえた・パスした問題が何度も出ます（1問につき2回まで）</span></label>
    <label>文字の速さ <select id="s-speed" ${dis}>${[[160, "ゆっくり"], [120, "ふつう"], [85, "はやい"]].map(([v, l]) => `<option value="${v}" ${s.charMs === v ? "selected" : ""}>${l}</option>`).join("")}</select></label>
    <label><input type="checkbox" id="s-tts" ${s.tts ? "checked" : ""} ${dis}> 問題文を音声で読み上げる</label>
    <div class="row" style="margin-top:12px">
      ${client.isHost ? `<button id="go">ゲーム開始</button>` : `<span class="muted">開始を待っています…</span>`}
      <button class="sub" id="leave">部屋を出る</button>
    </div>
  </div>`;
  $("#leave").onclick = leaveRoom;
  if (!client.isHost) return;
  const read = () => {
    const mode = Number($("#s-mode").value);
    let input = $("#s-input").value;
    if (mode === 2) input = "choice"; // 方式2は同時に複数人が答えるため音声入力は不可
    const pk = EDITION === "pokemon" || (EDITION === "all" && $("#s-genre").value === "pokemon");
    $("#pstats-row").style.display = pk && !movesMode() ? "" : "none"; // わざ・道具モードのときは種族値の設定は使わない
    $("#review-row").classList.toggle("on", $("#s-review").checked); // 復習モードがオンのときは目立たせる（知らないうちにオンで同じ問題ばかり出る、と分かりにくかったため・2026-11-30）
    const ns = { mode, input, pct: Number($("#s-pct").value), count: Number($("#s-count").value), charMs: Number($("#s-speed").value), tts: $("#s-tts").checked, pstats: $("#s-pstats").value, pfocus: movesMode() ? "moves" : "normal", genre: EDITION !== "all" ? EDITION : $("#s-genre").value, scope: $("#s-scope").value, reviewOn: $("#s-review").checked };
    if (EDITION !== "all") { LS.set("ehq.settings", { ...ns, genre: LS.get("ehq.settings", {}).genre || "all" }); client.host.setSettings(ns); return; }
    LS.set("ehq.settings", ns);
    client.host.setSettings(ns);
  };
  for (const id of ["s-mode", "s-pct", "s-input", "s-count", "s-speed", "s-tts", "s-genre", "s-pstats", "s-scope", "s-review"]) $("#" + id).onchange = read;
  $("#go").onclick = () => client.host.start();
}

// ---------- 画面: ゲーム ----------
function renderGame() {
  const g = client.game;
  app.innerHTML = `
  <div class="card">
    <div class="row" style="justify-content:space-between"><b id="qno"></b>${g.settings.reviewOn && !client.daily && client.isHost && !client.host.online ? `<span class="review-badge" title="まちがえた・パスした問題が3問あとにもう一度出ます。設定で切り替えられます">🔁 復習モード オン</span>` : ""}<span class="muted">部屋のランク <span class="rank">${g.roomRank}</span>・${g.settings.mode === 1 ? "方式1" : "方式2"}・${g.settings.input === "voice" ? "音声入力" : "ひらがな4択"}</span></div>
    <div id="scoreboard" class="players"></div>
    ${client.daily ? `<div id="ghostbar" class="players ghostbar"></div>` : ""}
  </div>
  <div class="card" id="game-card">
    <div id="qimg"></div>
    <div id="qtext"></div>
    <div class="status" id="status"></div>
    <div id="others-typing"></div>
    <div id="answer-area"></div>
    <button id="buzz" disabled>押す！${TOUCH ? "" : "<small>（スペース）</small>"}</button>
    ${canPass() ? `<button id="pass-btn" class="sub">パス${TOUCH ? "" : "（S）"}</button>` : ""}
  </div>`;
  $("#buzz").onclick = buzz;
  if ($("#pass-btn")) $("#pass-btn").onclick = pass;
  client.paused = false; client.timers = makeRegistry();
  drawPause();
  drawScoreboard();
}
function drawScoreboard() {
  const g = client.game, el = $("#scoreboard");
  if (!g || !el) return;
  // 点数を大きく出す（2026-12-06 本人指定「点数を目立たせてほしい」）。首位（0点より上）には色を付ける
  const top = Math.max(0, ...g.players.map((p) => g.scores[p.id] || 0));
  el.innerHTML = g.players.map((p) => { const sc = g.scores[p.id] || 0; return `<span class="score-chip${p.id === profile.id ? " me" : ""}${top > 0 && sc === top ? " lead" : ""}"><span class="score-name">${esc(p.name)}</span><b class="score-num">${sc}</b></span>`; }).join("");
}
const setStatus = (h) => { const el = $("#status"); if (el) el.innerHTML = h; };
const nameOf = (pid) => { const p = (client.game?.players || client.players).find((x) => x.id === pid); return p ? p.name : "？"; };

function onQuestion(m) {
  const g = client.game;
  stopAll();
  g.cur = { q: m.q, chars: qUnits(m.q), shown: 0, t0: null, pausedMs: 0, myState: "wait", token: rid(), slots: m.slots };
  drawTyping();
  preloadMedia(m.q);
  Sound.start();
  g.qs.push(m.q);
  $("#qno").innerHTML = esc(`第${m.i + 1}問 / ${m.total}${m.q.sub ? `（${m.q.sub}）` : ""}`) + (m.review ? ` <span class="review-tag">🔁 復習の問題</span>` : "");
  $("#answer-area").innerHTML = "";
  drawText();
  drawGhosts(false);
  setStatus("まもなく出題…");
  updateBuzz();
  const tok = g.cur.token;
  g.cur.delayTimer = new PTimer(client.timers, () => {
    if (!g.cur || g.cur.token !== tok) return;
    g.cur.t0 = performance.now();
    g.cur.myState = "listen";
    setStatus("");
    updateBuzz();
    if (!isStatShow(m.q)) speak(m.q, g.settings.tts); // 種族値の問題は1段階ずつ読み上げる（streamTick）
    streamTick(tok);
  }, m.delay);
}
function streamTick(tok) {
  const c = client.game?.cur;
  if (!c || c.token !== tok || c.paused) return;
  c.shown++;
  drawText();
  checkGhosts();
  const stat = isStatShow(c.q);
  if (stat) {
    // 1つ出すごとに短い音を鳴らし、その情報だけを読み上げる
    Sound.tone(c.shown === 1 ? 660 : 880, 0, 0.09, { type: "square", vol: 0.06 });
    const i = c.shown - 1, say = i === 0 ? "ごうけいしゅぞくち、" + numKana(c.q.bs.reduce((a, b) => a + b, 0)) : STAT_SAY[i - 1] + "、" + numKana(c.q.bs[i - 1]);
    speak({ text: say, tts: say + (c.shown === c.chars.length ? "。このポケモンは何でしょう？" : "") }, client.game.settings.tts);
  }
  if (c.shown < c.chars.length) c.streamTimer = new PTimer(client.timers, () => streamTick(tok), stat ? statStepMs(client.game.settings.charMs) : client.game.settings.charMs);
  else if (c.q.audio) c.streamTimer = new PTimer(client.timers, () => { if (c.token === tok && !c.paused) playMedia(c.q); }, 400); // 曲の問題：問題文を出し終えたら曲を流す
}
function pauseStream() {
  const c = client.game?.cur;
  stopMedia();
  if (!c) return;
  c.paused = true;
  c.streamTimer?.cancel();
  stopSpeak();
}
function drawText(all) {
  const c = client.game.cur, el = $("#qtext");
  if (!el) return;
  drawMediaImage(c, all);
  if (isStatShow(c.q)) { el.innerHTML = statChart(c.q.bs, c.shown, all); return; }
  const n = all ? c.chars.length : c.shown;
  el.innerHTML = esc(c.chars.slice(0, n).join(""));
  if (all && c.shown < c.chars.length) el.innerHTML = esc(c.chars.slice(0, c.shown).join("")) + `<span class="rest">${esc(c.chars.slice(c.shown).join(""))}</span>`;
}
// 種族値の六角形のグラフ。shown＝出した段階の数（1で合計、2〜7でH〜S）。all＝正解発表（まだ出していない値は薄く出す）
// 並びはゲームの画面と同じ：上がH、右上A、右下B、下S、左下D、左上C
function statChart(bs, shown, all) {
  const W = 320, H = 300, cx = 160, cy = 170, R = 92, MAX = 200;
  const ang = { H: -90, A: -30, B: 30, S: 90, D: 150, C: 210 };
  const pt = (k, r) => { const a = (ang[k] * Math.PI) / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };
  const vis = (i) => shown >= i + 2; // i番目（H=0）を出したか
  // 線を結ぶ順番は、出す順番（H・A・B・C・D・S）ではなく、置いた位置の時計回り。出す順番のまま結ぶと B–S と C–H の辺が切れて、B–C と S–H が中を横切る（本人指摘・2026-12-14）
  const RING = ["H", "A", "B", "S", "D", "C"];
  const grid = [1, 2 / 3, 1 / 3].map((f) => `<polygon points="${RING.map((k) => pt(k, R * f).join(",")).join(" ")}" fill="none" stroke="#ccc" stroke-width="${f === 1 ? 1.5 : 1}" ${f === 1 ? "" : 'stroke-dasharray="3 3"'}/>`).join("");
  const axes = STAT_KEYS.map((k) => `<line x1="${cx}" y1="${cy}" x2="${pt(k, R)[0]}" y2="${pt(k, R)[1]}" stroke="#ddd"/>`).join("");
  const poly = (useAll) => RING.map((k) => { const i = STAT_KEYS.indexOf(k); return pt(k, (useAll || vis(i) ? Math.min(bs[i], MAX * 1.2) / MAX : 0) * R).join(","); }).join(" ");
  const full = all && shown < 7 ? `<polygon points="${poly(true)}" fill="rgba(150,150,150,.15)" stroke="#bbb" stroke-dasharray="4 3"/>` : "";
  const shape = shown >= 2 ? `<polygon points="${poly(false)}" fill="rgba(230,126,34,.35)" stroke="#e67e22" stroke-width="2"/>` : "";
  const dots = STAT_KEYS.map((k, i) => (vis(i) ? `<circle cx="${pt(k, Math.min(bs[i], MAX * 1.2) / MAX * R)[0]}" cy="${pt(k, Math.min(bs[i], MAX * 1.2) / MAX * R)[1]}" r="3.5" fill="#e67e22"/>` : "")).join("");
  const labels = STAT_KEYS.map((k, i) => {
    const [x, y] = pt(k, R + 30), seen = vis(i), latest = shown === i + 2 && !all;
    const val = seen || all ? bs[i] : "？";
    const col = seen ? (latest ? "#e67e22" : "currentColor") : "#bbb";
    return `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="middle" fill="${col}" font-weight="bold" font-size="${latest ? 22 : 18}">${k} ${val}</text>`;
  }).join("");
  const total = shown >= 1 || all ? bs.reduce((a, b) => a + b, 0) : "？";
  const totalCol = shown >= 1 ? (shown === 1 && !all ? "#e67e22" : "currentColor") : "#bbb";
  return `<div class="stat-q"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="種族値のグラフ" style="width:100%;max-width:360px;display:block;margin:0 auto">
    <text x="${cx}" y="22" text-anchor="middle" font-size="22" font-weight="bold" fill="${totalCol}">合計種族値 ${total}</text>
    ${grid}${axes}${full}${shape}${dots}${labels}</svg>
    <div style="text-align:center;font-size:18px">${shown >= 7 || all ? "このポケモンは何でしょう？" : '<span class="muted">このポケモンは何でしょう？</span>'}</div></div>`;
}
function updateBuzz() {
  const b = $("#buzz"), c = client.game?.cur;
  // 方式1で相手が解答中でも、押した時間を記録するために1回だけ押せる（2026-12-06 本人指定「どっちがどれくらい押し勝ったか見れるように」）
  if (b) b.disabled = !(c && c.t0 != null && (c.myState === "listen" || (c.myState === "locked" && !c.lateBuzz)));
  const p = $("#pass-btn");
  if (p) p.disabled = !(c && ["wait", "listen", "buzzed", "answering"].includes(c.myState));
}
// パスはひとり練習だけ（部屋と今日の10問では出さない）
const canPass = () => !!(client.isHost && client.host && !client.host.online && !client.daily);
function pass() {
  const c = client.game?.cur;
  if (!canPass() || !c || client.paused || client.game.over || !["wait", "listen", "buzzed", "answering"].includes(c.myState)) return;
  stopSpeak();
  if (c.myState === "answering") { submitAnswer(false, "（パス）"); return; } // 解答中のパスは不正解として送る（ホストがすぐ正解を出す）
  c.myState = "over";
  pauseStream();
  c.delayTimer?.cancel();
  updateBuzz();
  client.send({ t: "pass" });
}
function buzz() {
  const c = client.game?.cur;
  if (c && c.myState === "locked" && !c.lateBuzz && c.t0 != null && !client.paused) { // 押し負け：時間だけ記録（回答権はない）
    c.lateBuzz = true;
    updateBuzz();
    client.send({ t: "buzz", elapsed: performance.now() - c.t0 - c.pausedMs, charIdx: c.shown });
    return;
  }
  if (!c || c.myState !== "listen" || c.t0 == null || client.paused) return;
  c.myState = "buzzed";
  c.buzzSoundPlayed = true;
  Sound.buzz();
  pauseStream();
  updateBuzz();
  setStatus("押しました！");
  client.send({ t: "buzz", elapsed: performance.now() - c.t0 - c.pausedMs, charIdx: c.shown });
}
function onRight(m) {
  const g = client.game, c = g.cur;
  if (!c) return;
  if (m.pid !== profile.id || !c.buzzSoundPlayed) Sound.buzz();
  if (m.pid === profile.id) {
    c.myState = "answering";
    updateBuzz();
    setStatus(`<b>回答権を得ました</b>${g.settings.mode === 2 ? `（${m.order}番目）` : ""}${m.ms != null ? `（${secStr(m.ms)}）` : ""}`);
    if (g.settings.input === "voice") startVoiceAnswer(); else startChoiceAnswer();
  } else {
    if (g.settings.mode === 1) {
      pauseStream();
      if (c.myState === "listen" || c.myState === "buzzed") c.myState = "locked";
      updateBuzz();
      setStatus(`${esc(nameOf(m.pid))} さんが解答中…${m.ms != null ? `（${secStr(m.ms)}）` : ""}`);
    } else {
      setStatus(`${esc(nameOf(m.pid))} さんが押しました（${m.order}/${c.slots}${m.ms != null ? `・${secStr(m.ms)}` : ""}）`);
    }
  }
}
function onAnswered(m) {
  const tc = client.game?.cur;
  if (tc && tc.typing && tc.typing[m.pid] != null) { delete tc.typing[m.pid]; drawTyping(); }
  if (m.pid === profile.id) return;
  if (m.ok) Sound.correct(); else Sound.wrong();
  const g = client.game;
  if (g.settings.mode === 1) setStatus(`${esc(nameOf(m.pid))}：<span class="${m.ok ? "result-ok" : "result-ng"}">${m.ok ? "正解" : "不正解"}</span>`);
}
function submitAnswer(ok, text) {
  const c = client.game.cur;
  if (c.myState !== "answering") return;
  c.myState = "done";
  stopAnswerUI();
  client.game.myResults[c.q.id] = ok;
  if (ok) Sound.correct(); else Sound.wrong();
  setStatus(ok ? `<span class="result-ok">正解！</span>` : `<span class="result-ng">不正解…</span>`);
  $("#answer-area").innerHTML = "";
  client.send({ t: "answer", ok, text });
}

// ----- ひらがな4択 -----
const CHOICE_MS = 6000; // 1文字ごとの制限時間
function startChoiceAnswer() {
  const c = client.game.cur;
  c.typed = [];
  drawChoices();
}
function drawChoices() {
  const c = client.game.cur, q = c.q;
  const pos = c.typed.length;
  const ch = makeChoices(q, pos);
  c.choices = ch;
  $("#answer-area").innerHTML = `
    <div class="typed">${esc(c.typed.join(""))}<span class="muted">${"＿".repeat(choiceSeq(q).length - pos)}</span></div>
    <div class="timer"><div id="tbar" style="width:100%"></div></div>
    <div class="choices${ch.length === 10 ? " digits" : ""}">${ch.map((x, i) => `<button data-i="${i}">${esc(x)}<span class="key">${ch.length === 10 ? x : i + 1}</span></button>`).join("")}</div>`;
  for (const b of document.querySelectorAll(".choices button")) b.onclick = () => pickChoice(Number(b.dataset.i));
  startTimer(CHOICE_MS, () => submitAnswer(false, c.typed.join("") + "…（時間切れ）"));
}
function pickChoice(i) {
  const c = client.game.cur;
  if (c.myState !== "answering" || !c.choices || client.paused) return;
  const r = choiceSeq(c.q);
  const pick = c.choices[i];
  c.typed.push(pick);
  sendTyping(c.typed.join(""));
  if (pick !== r[c.typed.length - 1]) return submitAnswer(false, c.typed.join(""));
  if (c.typed.length === r.length) return submitAnswer(true, c.typed.join(""));
  drawChoices();
}

// ----- 音声入力 -----
const VOICE_MS = 15000;
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
function startVoiceAnswer() {
  const c = client.game.cur;
  $("#answer-area").innerHTML = `
    <div class="timer"><div id="tbar" style="width:100%"></div></div>
    <p class="muted">${SR ? "マイクに向かって答えを言ってください。認識された文字を確認して Enter で解答（直接書き換えもできます）。" : "このブラウザは音声認識に対応していません（Chrome / Edge で使えます）。答えを入力して Enter で解答してください。"}</p>
    <div id="retry-msg"></div>
    <div id="snap-msg"></div>
    <input type="text" id="voice-input" class="voice-text" style="width:100%" autocomplete="off">
    <div class="row" style="margin-top:8px"><button id="voice-ok">この答えで解答（Enter）</button>${SR ? `<button class="sub" id="voice-retry">言い直す</button>` : ""}</div>`;
  const inp = $("#voice-input");
  inp.focus();
  loadPokemonNames(); // 答えがポケモンの名前なら、聞き取りを近いポケモンに寄せる（初回だけ読み込む）
  // timeUp のときは「もう一回」にしない（残り時間がないため）
  const submit = (timeUp) => {
    if (c.myState !== "answering") return;
    const ok = judgeText(c.q, inp.value);
    if (!ok && timeUp !== true && !c.retried && isRetry(c.q, inp.value)) {
      c.retried = true;
      Sound.wrong();
      $("#retry-msg").innerHTML = `<span class="result-ng">もう一回！</span><span class="muted">（「${esc(inp.value)}」は惜しい。制限時間はそのまま）</span>`;
      inp.value = "";
      inp.focus();
      if (SR) startRecognition(inp);
      client.send({ t: "retry" });
      return;
    }
    submitAnswer(ok, inp.value);
  };
  inp.oninput = () => sendTyping(inp.value);
  inp.onkeydown = (e) => { if (client.paused) { e.preventDefault(); return; } if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); submit(); } };
  $("#voice-ok").onclick = () => submit();
  if (SR) { $("#voice-retry").onclick = () => { inp.value = ""; startRecognition(inp); }; startRecognition(inp); }
  startTimer(VOICE_MS, () => submit(true));
}
// ----- 音声入力：聞き取った音を、いちばん近いポケモンの名前に寄せる（本人の要望・2026-11-28）-----
// ポケモンの固有名詞は音声認識で当たりにくいので、答えがポケモンの名前の問題だけ、
// 聞き取った候補（最大5つ）を全ポケモン（1025匹。pokemon_names.json）の名前と音で比べ、十分に近ければその名前に置き換える。
// 比べる相手を全ポケモンにするのは、別のポケモンを言った人を誤って正解にしないため（エンブオー→エンブオーのまま×）。
// 漢字で聞き取られたものは読みに直せないので、POKEMON_MISHEARD の表で補う（外れた聞き取りが分かったら足していく）
const POKEMON_MISHEARD = { "具足": "グソクムシャ", "ポリゴンゼット": "ポリゴンZ", "ぽりごんぜっと": "ポリゴンZ", "ポリゴンツー": "ポリゴン2", "ぽりごんつー": "ポリゴン2" };
let pokemonNames = null, pokemonNamesLoading = null;
function loadPokemonNames() {
  return (pokemonNamesLoading ||= fetch(BASE + "pokemon_names.json").then((r) => r.json()).then((xs) => {
    pokemonNames = xs.map((name) => ({ name, k: phon(name), l: loose(name) })).filter((x) => x.k.length >= 2);
    pokemonNames.set = new Set(pokemonNames.map((x) => x.l));
    return pokemonNames;
  }).catch(() => { pokemonNamesLoading = null; return null; }));
}
// 音で比べるための形：かなだけにして、濁点・半濁点・小さい字・っの違いを無視する。伸ばす音「ー」は前の母音にする（ちゅー→ちゅう）
const VOWEL_OF = {};
for (const [v, cs] of [["あ", "あかさたなはまやらわがざだばぱぁゃゎ"], ["い", "いきしちにひみりぎじぢびぴぃ"], ["う", "うくすつぬふむゆるぐずづぶぷぅゅゔ"], ["え", "えけせてねへめれげぜでべぺぇ"], ["お", "おこそとのほもよろをごぞどぼぽぉょ"]]) for (const ch of cs) VOWEL_OF[ch] = v;
const longVowel = (s) => toHira(String(s).normalize("NFKC")).replace(/([ぁ-ゖ])ー/g, (m, ch) => ch + (VOWEL_OF[ch] || ""));
const SMALL_KANA = { ぁ: "あ", ぃ: "い", ぅ: "う", ぇ: "え", ぉ: "お", ゃ: "や", ゅ: "ゆ", ょ: "よ", ゎ: "わ", ゕ: "か", ゖ: "け" };
const phon = (s) => loose(longVowel(s)).normalize("NFD").replace(/[゙゚]/g, "").normalize("NFC").replace(/っ/g, "").replace(/[ぁぃぅぇぉゃゅょゎゕゖ]/g, (c) => SMALL_KANA[c]).replace(/[^ぁ-ゖ]/g, "");
const isPokemonAnswer = (q) => !!pokemonNames && pokemonNames.set.has(loose(q.answer));
// 候補の中からいちばん近いポケモンを1匹選ぶ。近さが同じポケモンが2匹以上いるときは決めない（null）
function snapPokemon(transcripts) {
  if (!pokemonNames) return null;
  let best = null;
  for (let t of transcripts) {
    for (const [k, v] of Object.entries(POKEMON_MISHEARD)) t = t.split(k).join(v);
    // そのままの形（伸ばす音も残す）→ 伸ばす音を無視した形 →「です」などを外した形、の順に、名前とぴったり合うものを探す（ガメノデス・パーモット/パモット）
    const nt = norm(t), lt = loose(t), l = lt.replace(/です$/, "").replace(/^(こたえは|えーと|えっと)/, "");
    if (!l) continue;
    const exact = pokemonNames.find((x) => norm(x.name) === nt) || pokemonNames.find((x) => x.l === lt) || pokemonNames.find((x) => x.l === l);
    if (exact) return { name: exact.name, heard: t };
    if (/[^ぁ-ゖ]/.test(l)) continue; // 漢字・英字が残るものは音に直せない
    const k = phon(l);
    if (k.length < 2) continue;
    const scored = pokemonNames.map((x) => ({ x, d: editDistance(k, x.k), d2: editDistance(l, x.l) })).sort((a, b) => a.d - b.d || a.d2 - b.d2);
    const [a, b] = scored, lim = a.x.k.length <= 3 ? 1 : a.x.k.length <= 5 ? 2 : 3;
    if (a.d > lim || (b && b.d === a.d && b.d2 === a.d2)) continue;
    if (!best || a.d < best.d) best = { name: a.x.name, heard: t, d: a.d };
  }
  return best;
}
function startRecognition(inp, keep) {
  const c = client.game.cur;
  try { c.rec && c.rec.abort(); } catch {}
  loadOnyomi(); // 同じ音読みの別の漢字を正解にするための表
  const rec = new SR();
  // 聞き直すときは、それまでに聞き取った文字を残して後ろに足す
  const base = keep ? inp.value : "";
  rec.lang = "ja-JP"; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 5;
  rec.onresult = (e) => {
    let t = "";
    for (const r of e.results) {
      // 候補の中に正解があればそれを採用（同音の別表記で誤判定するのを減らす）
      let best = r[0].transcript;
      if (r.isFinal) {
        const alts = [...r].map((x) => x.transcript);
        const hit = alts.find((x) => judgeText(c.q, x));
        // 同じ音読みの別の漢字で聞き取ったとき（東堂葵←藤堂葵）：3文字以上で、同じ音読みの漢字1文字だけ違えば、答えの表記に直す（本人の要望・2026-11-30「もっと甘めに」）。
        // 音声入力のときだけ。ほかの問題の答えそのもの（徳川家光など）は直さない
        const forms = [c.q.answer, ...(c.q.accept || [])];
        const near = hit ? null : alts.map((x) => [x, forms.find((f) => kanjiOneOff(loose(x), loose(f)))]).find(([x, f]) => f && !KNOWN_ANSWERS.has(loose(x)));
        if (hit) best = hit;
        else if (near) {
          const el = $("#snap-msg");
          if (el) el.innerHTML = `<span class="muted">聞き取り「${esc(near[0])}」→ <b>${esc(near[1])}</b> にしました（違うときは書き換えてください）</span>`;
          best = near[1];
        }
        else if (isPokemonAnswer(c.q)) {
          const sn = snapPokemon(alts);
          if (sn) {
            const el = $("#snap-msg");
            if (el && loose(sn.heard) !== loose(sn.name)) el.innerHTML = `<span class="muted">聞き取り「${esc(sn.heard)}」→ <b>${esc(sn.name)}</b> にしました（違うときは書き換えてください）</span>`;
            best = sn.name;
          }
        }
      }
      t += best;
    }
    inp.value = base + t.replace(/[。、]/g, "");
    sendTyping(inp.value);
  };
  rec.onerror = (e) => {
    if (e.error === "not-allowed" || e.error === "service-not-allowed") { rec.denied = true; setStatus("マイクが許可されていません。答えを入力して Enter で解答してください。"); }
    else if (e.error === "audio-capture" || e.error === "network") rec.denied = true; // 聞き直しても直らないので繰り返さない
  };
  // 考えて黙っていると、ブラウザが数秒で聞き取りを打ち切る（その後に話しても拾わない）。解答中ならすぐ聞き直す
  rec.onend = () => {
    if (rec.denied || c.rec !== rec || c.myState !== "answering" || client.paused || client.game?.cur !== c) return;
    setTimeout(() => { if (c.rec === rec && c.myState === "answering" && !client.paused) startRecognition(inp, true); }, 150);
  };
  c.rec = rec;
  try { rec.start(); } catch {}
}

// ----- 一時停止（部屋の全員が止まる。誰でも押せる） -----
function togglePause() {
  if (!client.game || client.game.over || client.ranked) return; // ランクマッチは手動の一時停止なし
  client.send({ t: "pause", on: !client.paused });
}
function onPause(m) {
  const c = client.game?.cur;
  client.pauseWait = m.on && m.wait ? { names: m.wait.names, until: Date.now() + m.wait.left * 1000, local: !!m.wait.local } : null; // 接続が切れた人を待っている
  if (m.on && client.paused) return drawPause(m.by); // 待っている人が増えた・戻った人がいた（表示だけ更新）
  client.paused = m.on;
  if (m.on) {
    client.timers.pause();
    if ("speechSynthesis" in window) speechSynthesis.pause();
    MEDIA_AUDIO?.pause();
    if (c) { c.pauseStart = performance.now(); try { c.rec && c.rec.abort(); } catch {} }
  } else {
    client.timers.resume();
    if ("speechSynthesis" in window) speechSynthesis.resume();
    if (MEDIA_AUDIO && c && c.myState === "listen") MEDIA_AUDIO.play().catch(() => {});
    if (c && c.pauseStart != null) { if (c.t0 != null) c.pausedMs += performance.now() - c.pauseStart; c.pauseStart = null; }
    const inp = $("#voice-input");
    if (c && c.myState === "answering" && inp && SR) startRecognition(inp, true);
    if (m.redo) { stopAll(); if (c) c.myState = "over"; $("#answer-area").innerHTML = ""; setStatus("接続が戻ったので、この問題をはじめからやり直します…"); updateBuzz(); }
  }
  drawPause(m.by);
}
function drawPause(by) {
  const b = $("#pause-btn");
  if (b) {
    b.textContent = client.paused ? "▶ 再開" : "⏸ 一時停止";
    b.style.display = client.game && !client.game.over && !client.ranked ? "" : "none";
    b.onclick = togglePause;
  }
  const card = $("#game-card");
  if (!card) return;
  let ov = $("#pause-overlay");
  if (client.paused) {
    if (!ov) { ov = document.createElement("div"); ov.id = "pause-overlay"; card.appendChild(ov); }
    clearInterval(drawPause.tick);
    const w = client.pauseWait;
    if (w) { // ランクマッチ：接続が切れた人を待っている（再開ボタンは出さない）
      const left = () => Math.max(0, Math.ceil((w.until - Date.now()) / 1000));
      ov.innerHTML = w.local // 入った側から見て、部屋を立てた人と切れた（どちらの側が切れたかは、この時点では分からない）
        ? `<div><div style="font-size:22px">部屋（${esc(w.names.join("・"))} さん）との接続が切れました</div><div>つなぎ直しています（あと <b id="wait-left">${left()}</b> 秒）</div><div class="muted" style="margin-top:8px">つながれば続きから遊べます。${client.ranked ? "戻れなかったときは、自分の側が切れていたなら負け、相手の側なら不戦勝です。" : ""}</div></div>`
        : `<div><div style="font-size:22px">${esc(w.names.join("・"))} さんの接続が切れました</div><div>戻るのを待っています（あと <b id="wait-left">${left()}</b> 秒）</div><div class="muted" style="margin-top:8px">戻ればこの問題からやり直します。戻らなければ、その人の負け（2人の試合なら、その時点であなたの不戦勝）になります</div></div>`;
      drawPause.tick = setInterval(() => { const el = $("#wait-left"); if (el) el.textContent = left(); else clearInterval(drawPause.tick); }, 500);
    } else {
      ov.innerHTML = `<div><div style="font-size:28px">一時停止中</div><div class="muted">${esc(by || "")} さんが止めました</div><button id="resume-btn" style="margin-top:12px">▶ 再開</button></div>`;
      $("#resume-btn").onclick = togglePause;
    }
  } else { clearInterval(drawPause.tick); if (ov) ov.remove(); }
}

// ----- タイマー -----
function startTimer(ms, onEnd) {
  const c = client.game.cur;
  clearInterval(c.timer);
  let used = 0, last = performance.now();
  c.timer = setInterval(() => {
    const now = performance.now();
    if (!client.paused) used += now - last; // 一時停止中は制限時間を進めない
    last = now;
    const left = 1 - used / ms;
    const bar = $("#tbar");
    if (bar) bar.style.width = Math.max(0, left * 100) + "%";
    if (left <= 0) { clearInterval(c.timer); onEnd(); }
  }, 50);
}
function stopAnswerUI() {
  const c = client.game?.cur;
  if (!c) return;
  clearInterval(c.timer);
  try { c.rec && c.rec.abort(); } catch {}
  c.choices = null;
}
function stopAll() {
  stopMedia();
  const c = client.game?.cur;
  if (c) { c.delayTimer?.cancel(); c.streamTimer?.cancel(); c.paused = true; stopAnswerUI(); c.token = null; }
  stopSpeak();
}

function onReveal(m) {
  const g = client.game, c = g.cur;
  if (!c) return;
  stopAnswerUI(); pauseStream();
  if (c.myState === "answering") c.myState = "done";
  c.myState = c.myState === "done" ? "done" : "over";
  updateBuzz();
  g.scores = m.scores;
  drawScoreboard();
  drawText(true);
  if (!m.review) { recordReveal(m.q, m.results, g.players); recordMine(m.q, m.results[profile.id]); } // 復習の出題は正答率に数えない
  const rows = Object.entries(m.results).map(([pid, r]) => `<div>${esc(nameOf(pid))}：<span class="${r.ok ? "result-ok" : "result-ng"}">${r.ok ? "○" : "×"}</span> <span class="muted">${esc(r.text)}</span></div>`).join("");
  $("#answer-area").innerHTML = `<div style="font-size:22px">正解：<b>${esc(m.q.answer)}</b> <span class="muted">（${esc(m.q.reading)}）</span></div>${m.q.note ? `<div class="muted">${esc(m.q.note)}</div>` : ""}${rows || `<div class="muted">誰も押しませんでした</div>`}`;
  setStatus("");
  if (c.typing) { c.typing = {}; drawTyping(); }
  // 押した秒数（0.01秒単位）と、1番に押した人からの差（2026-12-06 本人指定「どっちがどれくらい押し勝ったか見れるように」）
  if (m.buzzes && m.buzzes.length) {
    const t0 = m.buzzes[0].ms;
    $("#answer-area").insertAdjacentHTML("beforeend", `<div class="buzz-times"><span class="muted">押した時間</span>${m.buzzes.map((b, i) => `<span class="buzz-time${b.pid === profile.id ? " me" : ""}">${i + 1}. ${esc(nameOf(b.pid))} <b>${secStr(b.ms)}</b>${i ? `<span class="muted">（+${((b.ms - t0) / 1000).toFixed(2)}秒）</span>` : ""}</span>`).join("")}</div>`);
  }
  g.resultsLog = g.resultsLog || {};
  g.resultsLog[m.q.id] = m.results;
  drawGhosts(true);
}

// ---------- 画面: ゲーム終了（ブーイング） ----------
function onEnd(m) {
  stopAll();
  const g = client.game;
  g.over = true;
  client.paused = false;
  drawPause();
  g.myBoos = new Set();
  g.endLog = m.log;
  netStop(); wakeLockOff();
  localStorage.removeItem(RK_PENDING); // 最後まで結果を受け取れた（途中で閉じた扱いにしない）
  const gone = m.gone || [];
  const fsc = forfeitScores(m.scores, gone); // 切断で戻らなかった人は点数に関係なく最下位（残った人の不戦勝）
  const solo = m.players.length < 2;
  const rated = !!m.ranked && !solo; // レーティングはランクマッチだけで動く（古いホストから deltas が届いても使わない）
  const myDelta = rated ? Math.max(-RANKED_MAX_DELTA, Math.min(RANKED_MAX_DELTA, eloDeltas(m.players, fsc)[profile.id] || 0)) : 0; // 部屋を立てた人から届く値は使わず、点数から自分で計算する
  if (rated) { profile.rating += myDelta; profile.games = (profile.games || 0) + 1; saveProfile(); }
  // 打ち切りになったのが、部屋を立てた自分の側の切断のせい（画面が止まっていた・回線が切れていた）なら、自分が負け扱い
  if (m.forfeit && client.isHost && client.host && selfWasAway(client.host.awayFrom)) return rankedDisconnectEnd("lost");
  if (m.forfeit) recordEarlyEnd(m.scores, m.players, m.log.length, g.total);
  const ranking = m.players.slice().sort((a, b) => (fsc[b.id] || 0) - (fsc[a.id] || 0));
  const dailyHTML = client.daily ? dailyResultHTML(m) : "";
  app.innerHTML = dailyHTML + (client.daily ? "" : `
  <div class="card">
    <h2>結果</h2>
    <table><tr><th>順位</th><th>名前</th><th>正解数</th><th>レーティング</th></tr>
    ${m.forfeit ? `<p class="result-ok">相手の接続が切れたまま${RANKED_GRACE_SEC}秒戻らなかったため、不戦勝になりました。</p>` : ""}
    ${ranking.map((p, i) => `<tr><td>${i + 1}</td><td>${esc(p.name)}</td><td>${m.scores[p.id] || 0}</td><td>${gone.includes(p.id) ? "切断（負け）" : !rated ? "（ランクマッチ以外は変動なし）" : `${Math.round(p.rating)} → ${Math.round(p.rating + (m.deltas[p.id] || 0))}（${(m.deltas[p.id] || 0) >= 0 ? "+" : ""}${m.deltas[p.id] || 0}）`}</td></tr>`).join("")}
    </table>
  </div>`) + `
  <div class="card">
    <h2>出た問題</h2>
    <p class="muted">悪い問題だと思ったら ${THUMB_DOWN.replace('width="22" height="22"', 'width="14" height="14"')} を押してください（もう一度押すと取り消し）。</p>
    <table>${m.log.map((l) => { const q = QMAP[l.qid] || g.qs.find((x) => x.id === l.qid); const r = l.results[profile.id]; return `<tr><td>${esc(q.text)}<br><b>${esc(q.answer)}</b> <span class="muted">あなた：${!r ? "答えず" : r.ok ? "○" : "×"}</span></td><td><button class="boo" data-q="${esc(l.qid)}" title="よくない問題" aria-label="よくない問題" aria-pressed="false">${THUMB_DOWN}</button></td></tr>
      <tr class="boo-row" data-q="${esc(l.qid)}" hidden><td colspan="2"><div class="boo-form" data-q="${esc(l.qid)}">
        <div class="muted">よくないと思った理由（任意・いくつでも。書かずに「送信する」でも、送らずに画面を移っても👎は届きます）。送った内容は運営に届き、問題を直すのに使います（名前と一緒に公開の場所に保存されます）</div>
        <div class="boo-reasons">${BOO_REASONS.map((x) => `<label><input type="checkbox" value="${esc(x)}"> ${esc(x)}</label>`).join("")}</div>
        <div class="row"><input type="text" class="boo-text" maxlength="200" placeholder="具体的に（例：○○も正解になる）" style="flex:1;min-width:200px"><button class="sub boo-send">送信する</button><span class="muted boo-sent"></span></div>
      </div></td></tr>`; }).join("")}</table>
  </div>
  <div class="row">${client.ranked ? `<button id="again-ranked">もう一度ランクマッチ</button><button class="sub" id="leave">トップに戻る</button>` : client.daily ? `<button id="leave">トップに戻る</button>` : `${client.isHost ? `<button id="again">部屋に戻る</button>` : `<span class="muted">部屋を立てた人が戻るのを待っています</span>`}<button class="sub" id="leave">部屋を出る</button>`}</div>`;
  bindDailyShare();
  for (const b of document.querySelectorAll(".boo")) b.onclick = () => client.send({ t: "boo", qid: b.dataset.q, on: !g.myBoos.has(b.dataset.q) });
  for (const f of document.querySelectorAll(".boo-form")) {
    f.querySelector(".boo-send").onclick = () => {
      const reasons = [...f.querySelectorAll("input[type=checkbox]:checked")].map((x) => x.value);
      const text = f.querySelector(".boo-text").value.trim();
      // 理由を書かずに送ってもよい（👎が入ったことだけが届く）。送らずに画面を移っても、👎を押した時点で記録済み（本人の要望・2026-12-01）
      f.querySelector(".boo-sent").textContent = "送信中…";
      client.send({ t: "booReason", qid: f.dataset.q, reasons, text });
    };
  }
  $("#leave").onclick = leaveRoom;
  if (client.isHost && $("#again")) $("#again").onclick = () => client.host.lobby();
  if ($("#again-ranked")) $("#again-ranked").onclick = () => { leaveRoom(); startRanked(); };
}
function drawBooButtons() {
  const g = client.game;
  for (const b of document.querySelectorAll(".boo")) { const on = g.myBoos.has(b.dataset.q); b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); }
  for (const r of document.querySelectorAll(".boo-row")) r.hidden = !g.myBoos.has(r.dataset.q);
}

// ---------- 画面: 統計 ----------
function renderStats() {
  stopAll();
  const rows = window.QUESTIONS.map((q) => ({ q, s: stats[q.id] })).sort((a, b) => (b.s?.answered || 0) - (a.s?.answered || 0));
  const pct = (c, a) => (a ? Math.round((100 * c) / a) + "%" : "—");
  const genres = Object.entries(me.genre).sort((a, b) => b[1].answered - a[1].answered);
  const reasonCount = (s) => { const c = {}; for (const e of s.booReasons || []) for (const r of e.reasons) c[r] = (c[r] || 0) + 1; return Object.entries(c).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}×${v}`).join("、"); };
  const reasonTexts = (s) => (s.booReasons || []).filter((e) => e.text).map((e) => `${e.name}（${e.cat === "correct" ? "正解者" : e.cat === "wrong" ? "不正解者" : "未解答"}）：${e.text}`).join("\n");
  app.innerHTML = `
  <div class="card">
    <h2>あなたの成績（${esc(profile.name)}）</h2>
    <p>全体：出題 ${me.total.seen}問 ／ 解答 ${me.total.answered}問 ／ 正解 ${me.total.correct}問 ／ 正答率 <b>${pct(me.total.correct, me.total.answered)}</b>（押した問題のうち） ／ 出題に対する正解率 ${pct(me.total.correct, me.total.seen)}</p>
    <table><tr><th>ジャンル</th><th>出題</th><th>解答</th><th>正解</th><th>正答率</th><th>正解率（出題比）</th></tr>
    ${genres.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${v.seen}</td><td>${v.answered}</td><td>${v.correct}</td><td>${pct(v.correct, v.answered)}</td><td>${pct(v.correct, v.seen)}</td></tr>`).join("") || `<tr><td colspan="6" class="muted">まだ記録がありません</td></tr>`}
    </table>
    <h3>押した位置（問題文の何%まで出たところで押したか）</h3>
    <div class="row" style="align-items:flex-start;gap:30px">
      <div>${posChart(me.pos, "正解したとき")}${posAvg(me.pos) != null ? `<div class="muted">平均 約${posAvg(me.pos)}%</div>` : ""}</div>
      <div>${posChart(me.posWrong, "不正解だったとき")}${posAvg(me.posWrong) != null ? `<div class="muted">平均 約${posAvg(me.posWrong)}%</div>` : ""}</div>
    </div>
    <p class="muted">記録はこの端末のこの名前（プロフィール）に保存されます。端末をまたいだアカウント機能は未対応です。</p>
  </div>
  <div class="card">
    <h2>問題ごとの記録（この端末）</h2>
    <p class="muted">正答率＝正解数 ÷ 答えた人数。ランク別はそのランクで${RANK_MIN_SAMPLES}件以上たまると出題の重み付けに使います。悪問候補＝正解した人から2件以上、かつ正解数の2割以上の${THUMB_DOWN.replace('width="22" height="22"', 'width="14" height="14"')}。</p>
    <table><tr><th>ジャンル</th><th>答え</th><th>答えた</th><th>正答率</th><th>ランク別</th><th>問題レート</th><th>正解時の押し位置</th><th>${THUMB_DOWN.replace('width="22" height="22"', 'width="14" height="14"')}（正解者/不正解者/未解答）</th><th>${THUMB_DOWN.replace('width="22" height="22"', 'width="14" height="14"')}の理由</th></tr>
    ${rows.map(({ q, s }) => `<tr><td>${esc(q.genre)}</td><td>${esc(q.answer)}</td><td>${s?.answered || 0}</td><td>${pct(s?.correct, s?.answered)}</td><td>${s ? Object.entries(s.byRank).map(([k, v]) => `${k}:${pct(v.correct, v.answered)}`).join(" ") : ""}</td><td>${s ? Math.round(s.rating) : ""}</td><td>${s?.pos && posAvg(s.pos) != null ? `平均${posAvg(s.pos)}%（${s.pos.reduce((a, b) => a + b, 0)}件）` : ""}</td><td>${s ? `${s.boo.correct}/${s.boo.wrong}/${s.boo.none}` : ""}${isBadCandidate(s) ? ` <b class="result-ng">悪問候補</b>` : ""}</td><td>${s ? `<span title="${esc(reasonTexts(s))}">${esc(reasonCount(s))}${reasonTexts(s) ? " 💬" : ""}</span>` : ""}</td></tr>`).join("")}
    </table>
    <div class="row" style="margin-top:12px"><button class="sub" id="back">戻る</button><button class="sub" id="export">記録をJSONで保存</button></div>
  </div>`;
  $("#back").onclick = renderHome;
  $("#export").onclick = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ profile, me, stats }, null, 1)], { type: "application/json" }));
    a.download = "easy-hayaoshi-stats.json"; a.click();
  };
}

// ---------- キー操作 ----------
document.addEventListener("keydown", (e) => {
  const c = client.game?.cur;
  if (!c) return;
  const inInput = document.activeElement && /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName);
  if (e.key === "Escape" || (e.key.toLowerCase() === "p" && !inInput)) { if (!client.game.over) { e.preventDefault(); togglePause(); } return; }
  if (client.paused) return;
  if (e.code === "Space" && !inInput) { e.preventDefault(); buzz(); return; }
  if (e.code === "KeyS" && !inInput && !e.altKey && !e.ctrlKey && !e.metaKey && canPass()) { e.preventDefault(); pass(); return; }
  if (c.myState === "answering" && c.choices && c.choices.length === 10 && /^[0-9]$/.test(e.key)) { e.preventDefault(); pickChoice(c.choices.indexOf(e.key)); } // 数字の10択は押した数字をそのまま選ぶ
  else if (c.myState === "answering" && c.choices && /^[1-4]$/.test(e.key)) { e.preventDefault(); pickChoice(Number(e.key) - 1); }
});

drawMe();
applyMovesModeLook();
applyGenrePickLook();
renderHome();

// ===================== ランクマッチ（簡易版・2026-11-30 本人指定） =====================
// 相手探し：部屋の名前「ehq-rk-版-番号」を1番から順に試す。だれもいなければ自分が立てて待つ／いれば入る／満員・ゲーム中なら次の番号。
// 2人そろったら10秒待って（最大4人。4人なら2秒）自動で始まる。90秒だれも来なければやめる。
// 設定は全員同じ（方式1・10問・ふつうの速さ・ひらがな4択・その版の全ジャンル）。
// ズル対策（簡易）：0.1秒未満の押下は捨てる／「正解」の申告は部屋を立てた側で判定し直す／レーティングは各自が点数から計算し±32に収める。
// 本格的なズル対策（問題と答えをサーバーが持つ・判定をサーバーでする）は、人が集まってから（本人と相談済み）。
const RK = { startTimer: null, waitTimer: null, tick: null, startAt: 0, deadline: 0 };
const RANKED_SLOTS = 30, RANKED_WAIT_SEC = 90, RANKED_FILL_SEC = 10;
const rankedSlotId = (i) => `ehq-rk-${EDITION}-${i}`;
function rankedSettings() {
  return { ...defaultSettings(), mode: 1, input: "choice", count: 10, charMs: 120, tts: false, pstats: "off", pfocus: "normal", genre: EDITION, scope: "all", reviewOn: false, gpick: [] };
}
function rankedCleanup() {
  clearTimeout(RK.startTimer); clearTimeout(RK.waitTimer); clearInterval(RK.tick);
  Object.assign(RK, { startTimer: null, waitTimer: null, tick: null });
}
function startRanked() {
  stopAll();
  if (typeof Peer === "undefined") { alert("通信ライブラリ（PeerJS）を読み込めませんでした"); return; }
  app.innerHTML = `<div class="card"><h2>ランクマッチ</h2><p>相手を探しています…</p></div>`;
  checkPendingLoss();
  wakeLockOn();
  rankedTry(1, 0);
}
// i 番の部屋に入ってみる。いなければ立てる。満員・ゲーム中なら次の番号
function rankedTry(i, races) {
  if (i > RANKED_SLOTS) { leaveRoom(); alert("ランクマッチの部屋がいっぱいです。少し待ってからもう一度お試しください。"); return; }
  client.daily = null; client.ranked = true;
  client.rankedRetry = () => rankedTry(i + 1, 0); // 満員・ゲーム中で断られたら次へ
  joinRoom(rankedSlotId(i), (e) => {
    client.rankedRetry = null;
    if (e && e.type === "peer-unavailable") rankedHost(i, races);
    else if (e && e.type === "timeout") rankedTry(i + 1, 0);
    else { leaveRoom(); alert("通信エラーで相手を探せませんでした: " + (e && e.type)); }
  });
}
function rankedHost(i, races) {
  client.daily = null; client.ranked = true; client.rankedRetry = null;
  client.isHost = true;
  client.host = new Host(true);
  client.host.ranked = true;
  client.host.settings = rankedSettings();
  client.host.open(() => {
    RK.deadline = Date.now() + RANKED_WAIT_SEC * 1000;
    RK.waitTimer = setTimeout(() => {
      if (client.host && !client.host.inGame && client.host.players.length < 2) {
        leaveRoom();
        app.insertAdjacentHTML("afterbegin", `<div class="card"><p class="result-ng">ランクマッチの相手が見つかりませんでした。時間をおいて、もう一度お試しください。</p><p class="muted">2台で試すときは、引き継ぎコードで同じ記録にした端末どうしでは対戦できません。回線の組み合わせによっては、つながらないこともあります。</p></div>`);
      }
    }, RANKED_WAIT_SEC * 1000);
    client.host.handle(null, { t: "join", id: profile.id, name: profile.name, rating: profile.rating });
  }, (err) => {
    client.host = null; client.isHost = false;
    if (err === "taken" && races < 3) return rankedTry(i, races + 1); // ほぼ同時に別の人が立てた：その部屋に入り直す
    alert(err === "taken" ? "相手探しに失敗しました。もう一度お試しください。" : err); leaveRoom();
  }, rankedSlotId(i));
}
// 待っている画面（部屋を立てた人も、入った人も）。人数がそろったら、部屋を立てた人の画面が自動で始める
function renderRankedWait() {
  const n = client.players.length;
  app.innerHTML = `<div class="card">
    <h2>⚔ ランクマッチ</h2>
    <div class="players">${client.players.map((p) => `<span>${esc(p.name)} <span class="rank">${rankOf(p.rating)}</span> ${Math.round(p.rating)}</span>`).join("")}</div>
    <p id="rk-status">${n < 2 ? "相手を待っています…" : "まもなく始まります…"}</p>
    <p class="muted">ルールは全員同じ：最初に押した1人だけが答える・10問・ひらがな4択。勝ち負けでレーティングが変わります（1回で最大±32）。</p>
    <div class="row"><button class="sub" id="leave">やめる</button></div>
  </div>`;
  $("#leave").onclick = leaveRoom;
  clearInterval(RK.tick);
  if (!client.isHost || !client.host) return;
  const h = client.host;
  if (n >= 2 && (!RK.startTimer || n >= RANKED_MAX)) {
    clearTimeout(RK.startTimer);
    RK.startAt = Math.min(RK.startAt && RK.startTimer ? RK.startAt : Infinity, Date.now() + (n >= RANKED_MAX ? 2 : RANKED_FILL_SEC) * 1000);
    RK.startTimer = setTimeout(() => {
      RK.startTimer = null;
      if (!client.host || client.host.inGame || client.host.players.length < 2) return;
      clearTimeout(RK.waitTimer); clearInterval(RK.tick);
      h.start();
    }, RK.startAt - Date.now());
  } else if (n < 2 && RK.startTimer) { clearTimeout(RK.startTimer); RK.startTimer = null; RK.startAt = 0; }
  if (RK.startTimer) RK.tick = setInterval(() => { const el = $("#rk-status"); if (el) el.textContent = `あと ${Math.max(0, Math.ceil((RK.startAt - Date.now()) / 1000))} 秒で始まります（最大${RANKED_MAX}人）`; }, 250);
  else RK.tick = setInterval(() => { const el = $("#rk-status"); if (el) el.textContent = `相手を待っています…（あと ${Math.max(0, Math.ceil((RK.deadline - Date.now()) / 1000))} 秒）`; }, 500);
}

// ===================== 接続が切れたときの入り直し・画面の消灯防止（2026-12-02 本人指定） =====================
// 本人「スマホが途中でスクリーンセーバーになったら落ちちゃう…復帰できるようにできればしたい」
// 「相手が落ちた時も自分一人で続いちゃう」「不戦勝にはしてほしくない」
// 1. 部屋に入っている間は画面の消灯を止める（Wake Lock。対応していない端末では何もしない）
// 2. 部屋を立てた人が2秒ごとに合図を送り、7秒なにも届かなければ切れたとみなす。入った側は自動で入り直す（ゲームの途中から）
// 3. ランクマッチで60秒戻らなかった人は負け。2人ならその時点で残った人の不戦勝、3人以上なら残りで続ける（戻らなかった人は最下位）
//    切れたのが自分の側（画面が止まっていた・自分の回線が落ちていた・途中でページを閉じた）なら負け、相手の側なら不戦勝
const TAB_ID = sessionStorage.getItem("ehq.tab") || rid(); // タブごとの印（読み込み直しても同じ）
sessionStorage.setItem("ehq.tab", TAB_ID);
const RK_PENDING = "ehq.rkPending"; // ランクマッチの試合中の印。結果を受け取れずにページを閉じたら、次に開いたとき負け扱いにする
const WL = { lock: null, want: false };
async function wakeLockOn() {
  WL.want = true;
  if (!("wakeLock" in navigator) || WL.lock || document.visibilityState !== "visible") return;
  try { WL.lock = await navigator.wakeLock.request("screen"); WL.lock.addEventListener("release", () => { WL.lock = null; }); } catch {}
}
function wakeLockOff() { WL.want = false; if (WL.lock) WL.lock.release().catch(() => {}); WL.lock = null; }
client.lastAwayAt = 0; // 自分の画面が止まっていた（裏に回った・消灯した）最後の時刻
let hiddenSince = 0;
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { hiddenSince = Date.now(); return; }
  if (hiddenSince && Date.now() - hiddenSince >= NET_SILENT_MS) client.lastAwayAt = Date.now();
  hiddenSince = 0;
  if (WL.want) wakeLockOn(); // 裏に回ると Wake Lock は自動で外れるので、戻ったらかけ直す
  if (client.game && !client.game.over && !client.isHost && client.roomId && !(client.conn && client.conn.open)) netLost();
});
// 自分の側が切れていたか（since 以降に画面が止まっていた・仲介サーバーにつながらない・端末がオフライン）
function selfWasAway(since) {
  return client.lastAwayAt >= (since || 0) - 10000 || !navigator.onLine || !!(client.host && client.host.peer && client.host.peer.disconnected);
}
function touchPending() { const p = LS.get(RK_PENDING, null); if (p) { p.alive = Date.now(); LS.set(RK_PENDING, p); } }
// 切断で戻らなかった人を、点数に関係なく最下位にした点数表（不戦勝の計算用）
function forfeitScores(scores, gone) {
  const s = { ...(scores || {}) };
  for (const id of gone || []) s[id] = -1;
  return s;
}
// 部屋を立てた人が戻らなかった：その人を最下位にして、ほかの人とは今の点数で計算（不戦勝）
function rankedForfeitWin(players, scores, gone) {
  const ps = players.map((p) => (p.id === profile.id ? { ...p, rating: profile.rating } : p));
  const d = Math.max(-RANKED_MAX_DELTA, Math.min(RANKED_MAX_DELTA, eloDeltas(ps, forfeitScores(scores, gone))[profile.id] || 0));
  const before = profile.rating;
  profile.rating += d; profile.games = (profile.games || 0) + 1; saveProfile();
  return { before, after: profile.rating };
}
// 切断で負け扱い：自分以外の全員に負けたとして計算（最大 -32）
function rankedPenalty(players) {
  const ps = players.map((p) => (p.id === profile.id ? { ...p, rating: profile.rating } : p));
  const sc = Object.fromEntries(ps.map((p) => [p.id, p.id === profile.id ? 0 : 1]));
  const d = Math.max(-RANKED_MAX_DELTA, Math.min(0, eloDeltas(ps, sc)[profile.id] || 0));
  const before = profile.rating;
  profile.rating += d; profile.games = (profile.games || 0) + 1; saveProfile();
  return { before, after: profile.rating };
}
// ----- 入った側（部屋を立てていない人）の見張りと入り直し -----
const NET = { iv: null, lastTick: 0, lostAt: 0, deadline: 0, trying: false, peerOk: false };
function netStop() { clearInterval(NET.iv); Object.assign(NET, { iv: null, lostAt: 0, deadline: 0, trying: false }); }
function netWatch() {
  netStop();
  if (client.isHost || !client.roomId) return;
  client.lastHostMsg = Date.now(); NET.lastTick = Date.now();
  NET.iv = setInterval(() => {
    const now = Date.now(), g = client.game;
    if (!g || g.over) return netStop();
    const gap = now - NET.lastTick;
    NET.lastTick = now;
    if (gap > NET_SILENT_MS) client.lastAwayAt = now; // 自分の画面が止まっていた
    if (client.ranked) touchPending();
    const silent = now - client.lastHostMsg;
    const ok = client.conn && client.conn.open && silent < NET_SILENT_MS;
    if (ok) { if (NET.lostAt) netBack(); return; }
    if (!NET.lostAt) netLost(gap);
    if (!NET.trying && (!client.conn || !client.conn.open || silent > NET_SILENT_MS + 5000)) tryReconnect();
    if (now > NET.deadline) netGiveUp();
  }, 1000);
}
// 部屋を立てた人と切れた：画面を止めて、入り直しを試す
function netLost(gap = 0) {
  if (NET.lostAt || !client.game || client.game.over) return;
  const now = Date.now();
  if (!NET.iv) netWatch();
  NET.lostAt = now; NET.peerOk = false;
  NET.deadline = now + (gap > RANKED_GRACE_SEC * 1000 ? 15000 : (RANKED_GRACE_SEC + 5) * 1000); // 自分が長く止まっていたなら、相手はもう待っていないので早めに見切る
  if (!client.paused) onPause({ on: true, wait: { names: [nameOf(client.hostId)], left: Math.round((NET.deadline - now) / 1000), local: true } });
  if (!(client.conn && client.conn.open)) tryReconnect();
}
function netBack() {
  NET.lostAt = 0;
  if (client.pauseWait && client.pauseWait.local) onPause({ on: false }); // 部屋を立てた人が止めているなら、そちらから改めて届く
}
function tryReconnect() {
  if (NET.trying) return;
  NET.trying = true;
  const old = client.peer;
  client.conn = null;
  const peer = new Peer();
  client.peer = peer;
  try { old && old.destroy(); } catch {}
  const fail = () => { if (client.peer !== peer) return; NET.trying = false; };
  peer.on("open", () => {
    NET.peerOk = true; // 自分の回線は生きている（仲介サーバーまで届いた）
    const conn = peer.connect(client.roomId, { reliable: true });
    setTimeout(() => { if (client.peer === peer && !conn.open) { try { peer.destroy(); } catch {} fail(); } }, 8000);
    conn.on("open", () => { if (client.peer !== peer) return; client.conn = conn; NET.trying = false; client.lastHostMsg = Date.now(); conn.send({ t: "join", id: profile.id, name: profile.name, rating: profile.rating }); });
    conn.on("data", (m) => { if (client.peer !== peer) return; client.lastHostMsg = Date.now(); client.onMsg(m); });
    conn.on("close", () => onConnClose(conn));
  });
  peer.on("error", () => { fail(); });
}
function netGiveUp() {
  const fault = selfWasAway(NET.lostAt) || !NET.peerOk;
  netStop();
  if (!client.ranked) { alert("部屋との接続が切れました"); leaveRoom(); return; }
  if (!fault && client.game) recordEarlyEnd(client.game.scores, client.game.players, Object.keys(client.game.resultsLog || {}).length, client.game.total);
  rankedDisconnectEnd(fault ? "lost" : "win");
}
// ランクマッチを切断で終える。lost：自分の側が切れていた（負け扱い）／win：部屋を立てた人の側が切れて戻らなかった（不戦勝）
function rankedDisconnectEnd(kind) {
  netStop(); wakeLockOff(); stopAll();
  if (client.game) client.game.over = true;
  client.paused = false; client.pauseWait = null; drawPause();
  const pend = LS.get(RK_PENDING, null);
  localStorage.removeItem(RK_PENDING);
  const r = kind === "lost" && pend ? rankedPenalty(pend.players) : kind === "win" && client.game ? rankedForfeitWin(client.game.players, client.game.scores, [client.hostId]) : null;
  if (client.host) client.host.close();
  const old = client.peer;
  client.peer = null; client.conn = null;
  try { old && old.destroy(); } catch {}
  app.innerHTML = `<div class="card"><h2>⚔ ランクマッチ</h2>${kind === "lost"
    ? `<p class="result-ng">接続が切れたまま戻れなかったため、この試合は負け扱いになりました。</p>${r ? `<p>レーティング ${Math.round(r.before)} → ${Math.round(r.after)}</p>` : ""}<p class="muted">画面が消えたり、ほかのアプリに切り替えたりすると接続が切れることがあります。${RANKED_GRACE_SEC}秒以内に戻れば続きから遊べます。</p>`
    : `<p class="result-ok">相手の接続が切れたまま${RANKED_GRACE_SEC}秒戻らなかったため、不戦勝になりました。</p>${r ? `<p>レーティング ${Math.round(r.before)} → ${Math.round(r.after)}</p>` : ""}`}
    <div class="row"><button id="again-ranked">もう一度ランクマッチ</button><button class="sub" id="leave">トップに戻る</button></div></div>`;
  $("#again-ranked").onclick = () => { leaveRoom(); startRanked(); };
  $("#leave").onclick = leaveRoom;
}
// 前回ランクマッチの途中でページを閉じた・読み込み直した（結果を受け取っていない）：負け扱い。
// 別のタブで試合中（そのタブの印で、10秒以内に更新されている）なら何もしない。開いたときと、ランクマッチを始めるときに調べる
function checkPendingLoss() {
  const p = LS.get(RK_PENDING, null);
  if (!p || (client.game && !client.game.over)) return;
  if (p.tab !== TAB_ID && Date.now() - (p.alive || p.at || 0) < 10000) return;
  localStorage.removeItem(RK_PENDING);
  const r = rankedPenalty(p.players);
  app.insertAdjacentHTML("afterbegin", `<div class="card"><p class="result-ng">前回のランクマッチを途中で抜けたため、負け扱いになりました（レーティング ${Math.round(r.before)} → ${Math.round(r.after)}）。</p></div>`);
}
checkPendingLoss();
// 相手の切断で、問題を最後まで終えずに打ち切りになったランクマッチの回数（2026-12-02 本人指定「問題を全部終わらせないで、勝っているとかは、回数を記録するようにはしといてほしい」）
// レーティングは動かさず記録だけ。me.rk（クラウドの players/{uid} にも写る）に、回数・そのとき自分が単独首位だった回数・直近20件を残す
function recordEarlyEnd(scores, players, done, total) {
  scores = scores || {};
  const mine = scores[profile.id] || 0;
  const lead = players.every((p) => p.id === profile.id || (scores[p.id] || 0) < mine);
  me.rk ||= { early: 0, earlyLead: 0, log: [] };
  me.rk.early++;
  if (lead) me.rk.earlyLead++;
  me.rk.log.push({ at: new Date().toISOString(), done, total, mine, lead, opp: players.filter((p) => p.id !== profile.id).map((p) => p.id) });
  if (me.rk.log.length > 20) me.rk.log.splice(0, me.rk.log.length - 20);
  saveMe();
}

// ===================== 解答中の文字を、ほかの人にも見せる（2026-12-06 本人指定「相手が入力している間の途中の文字を見れるようにして」） =====================
// 4択で1文字選ぶたび・音声で聞き取るたびに部屋を立てた人へ送り、全員に配る（回答権を持っている人の分だけ）。送るのは0.15秒に1回まで
const secStr = (ms) => (ms / 1000).toFixed(2) + "秒";
const TYPING = { last: 0, timer: null, text: "" };
function sendTyping(text) {
  const g = client.game;
  if (!g || g.over || !g.players || g.players.length < 2) return; // ひとりのときは送らない
  TYPING.text = String(text || "");
  const go = () => { TYPING.last = Date.now(); TYPING.timer = null; client.send({ t: "typing", text: TYPING.text }); };
  const wait = 150 - (Date.now() - TYPING.last);
  if (wait <= 0) go(); else if (!TYPING.timer) TYPING.timer = setTimeout(go, wait);
}
function drawTyping() {
  const el = $("#others-typing"), c = client.game?.cur;
  if (!el) return;
  const ent = c && c.typing ? Object.entries(c.typing) : [];
  if (!ent.length) { el.innerHTML = ""; return; }
  const choice = client.game.settings.input !== "voice";
  const total = choice ? choiceSeq(c.q).length : 0;
  el.innerHTML = ent.map(([pid, text]) => {
    const n = [...text].length;
    const rest = choice && total > n ? `<span class="muted">${"＿".repeat(total - n)}</span>` : "";
    return `<div class="others-typing"><span class="muted">${esc(nameOf(pid))} さんの解答：</span><b>${esc(text)}</b>${rest}<span class="typing-caret">▌</span></div>`;
  }).join("");
}

// ===================== 招待URL（2026-12-06 本人指定「部屋を作ったら、招待URLで直接入れるようにしてほしい」） =====================
// 部屋の画面に「この版のURL?room=部屋番号」を出し、そのURLを開いた人はそのまま部屋に入る（全体版・ポケモン版・株式版どれでも）
const inviteUrl = (code) => location.origin + location.pathname + "?room=" + code;
(() => {
  const sp = new URLSearchParams(location.search), code = sp.get("room");
  if (!code) return;
  sp.delete("room");
  history.replaceState(null, "", location.pathname + (sp.toString() ? "?" + sp : "") + location.hash); // 読み込み直しで同じ部屋に入り直さないように消す
  if (/^\d{5}$/.test(code)) joinRoom(code);
})();
// 新しい版が出たとき、自動で読み込み直してよい画面か（update.js）。トップ画面だけ。部屋は、読み込み直すと消えるか抜けてしまうので待合室でも行わない
window.canReload = () => !!$("#solo") && !document.querySelector("[id$=-overlay]");
function bindInvite() {
  const c = $("#invite-copy"), sh = $("#invite-share");
  if (!c || !client.code) return;
  const url = inviteUrl(client.code);
  c.onclick = async () => { try { await navigator.clipboard.writeText(url); c.textContent = "コピーしました"; } catch { $(".invite-url").select(); c.textContent = "選んだ文字をコピーしてください"; } };
  if (sh) sh.onclick = () => navigator.share({ title: document.title, text: `かんたん早押しクイズの部屋（${client.code}）に招待します`, url }).catch(() => {});
}
