// 全問の自動検査（ブラウザで サイトを開き、開発者ツールのコンソールに貼って実行する。PCに node が無いため）
// build_questions.py の検査（問題文に答え・読みの形式）に加えて、画面の判定と4択を全問で確かめる。
// 1) 自分の答え・読み・別解が、判定で正解になるか
// 2) 問題文（出し方が複数ならすべて）が「？」で終わっているか
// 3) ひらがな4択が、全問・全文字で「4つ・重複なし・正解を含む」か（各3回）
// （ほかの問題と答えが同じ・判定が重なる組み合わせは問題ないので調べない。本人指定・2026-11-30）
// 読み上げが鳴らないよう、サイトは http://localhost:8766/?mute=1 で開いてから貼る（下でもこのタブの読み上げを止める）
(() => {
  localStorage.setItem("ehq_speech_muted", "1");
  speechSynthesis.cancel();
  speechSynthesis.speak = () => {};
  const Q = window.QUESTIONS, out = { total: Q.length, selfFail: [], noQ: [], choiceFail: [], dupId: [] };
  const ids = new Set();
  for (const q of Q) {
    if (ids.has(q.id)) out.dupId.push(q.id);
    ids.add(q.id);
    for (const s of [q.answer, q.reading, ...(q.accept || [])]) if (!judgeText(q, s)) out.selfFail.push(q.id + " " + s);
    for (const v of q.variants || [{ text: q.text }]) if (!v.text.endsWith("？") && !v.text.startsWith("次の")) out.noQ.push(q.id); // 「次の〇〇は何でしょう？」と問いを先に言う形は「？」で終わらなくてよい
    const r = choiceSeq(q); // 答えに数字がある問題は読みでなく答えの文字で選ぶ（app.js の digitSeq）
    for (let pos = 0; pos < r.length; pos++) for (let k = 0; k < 3; k++) {
      const ch = makeChoices(q, pos);
      const n = /^[0-9]$/.test(r[pos]) ? 10 : 4; // 数字は0〜9の10個から選ぶ
      if (ch.length !== n || new Set(ch).size !== n || !ch.includes(r[pos])) { out.choiceFail.push(q.id + "@" + pos); break; }
    }
  }
  console.log(out);
  return out;
})();
