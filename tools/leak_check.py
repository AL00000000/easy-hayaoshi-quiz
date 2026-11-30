"""「問題文に答えが出ていないか」の検査と、その記録（データベース）。本人の要望・2026-11-30。

記録は data/checks/leak.tsv（1問1行）。列：
  id / 内容の指紋（問題文・答え・別解が変わると変わる） / 機械の検査 / 目で読んだ検査 / 検査した日 / 検査した人・メモ
  - 機械の検査 … ok / ng（このスクリプトが毎回やり直す）
  - 目で読んだ検査 … ok / ng / 未。英語の表記（ライオン←LION）や言い換えなど、機械では見つけにくいもれを AI か人が読んで確かめた結果。
    問題文・答え・別解を直すと指紋が変わり、「未」に戻る（＝もう一度確かめる）。

並び順の記録 data/checks/order.tsv も同じ仕組み（--kind order を先頭に付ける）。機械の欄は「対象（羅列の問題）／対象外」、目視の欄は有名なものが後ろに来ているかを読んだ結果。

使い方:
  python tools/leak_check.py                 … 全問を機械で検査し、記録を更新して、集計と機械の ng を出す
  python tools/leak_check.py --export FILE   … 目で読んでいない問題（未）を FILE に書き出す（id・答え・読み・別解・問題文）
  python tools/leak_check.py --mark ok|ng FILE [メモ]  … FILE の各行の先頭の id を、目で読んだ結果として記録する
build_questions.py のあとに動かす（questions*.js から読む）。
"""
import hashlib, json, os, re, sys, unicodedata, datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KIND = "leak"
LEDGERS = {"leak": os.path.join(ROOT, "data", "checks", "leak.tsv"), "order": os.path.join(ROOT, "data", "checks", "order.tsv")}
LEDGER = LEDGERS["leak"]
HEAD = "id\t指紋\t機械\t目視\t日付\tメモ"


def to_hira(s):
    return "".join(chr(ord(c) - 0x60) if "ァ" <= c <= "ヶ" else c for c in s)


def norm(s):
    s = unicodedata.normalize("NFKC", s).lower()  # 全角半角・大文字小文字をそろえる
    s = to_hira(s)  # カタカナとひらがなをそろえる
    return re.sub(r"[\s・、。.,，．!！?？「」『』（）()＝=〜~\"'’]", "", s)


def load():
    qs = []
    for f in ["questions3.js", "questions_hard.js"]:
        for line in open(os.path.join(ROOT, f), encoding="utf-8"):
            line = line.strip()
            if line.startswith("{"):
                qs.append(json.loads(line.rstrip(",")))
    for f in ["questions.js", "questions2.js"]:  # 手書きの古い問題
        for line in open(os.path.join(ROOT, f), encoding="utf-8"):
            m = re.search(r'\{ id: "([^"]+)"', line)
            if not m:
                continue
            q = {"id": m.group(1)}
            for k in ["text", "answer", "reading"]:
                mm = re.search(k + r': ("(?:[^"\\]|\\.)*")', line)
                q[k] = json.loads(mm.group(1)) if mm else ""
            mm = re.search(r"variants: (\[.*?\])\s*,\s*(?:answer|tts)", line)
            if mm:
                try:
                    q["variants"] = json.loads(mm.group(1))
                except Exception:
                    pass
            mm = re.search(r"accept: (\[[^\]]*\])", line)
            q["accept"] = json.loads(mm.group(1)) if mm else []
            q["genre"] = (re.search(r'genre: "([^"]*)"', line) or [None, ""])[1]
            qs.append(q)
    return qs


def texts(q):
    return [v["text"] for v in q.get("variants") or [{"text": q.get("text", "")}]]


def forms(q):
    out = {q["answer"], q.get("reading", ""), *q.get("accept", [])}
    return {norm(f) for f in out if f and len(norm(f)) >= 2}


def mech(q):
    """機械の検査：問題文の中に、答え・読み・別解（全角半角・大小・かなカナの違いを無視）が入っていないか"""
    if q.get("inText"):  # 「文中可」の印（ひっかけ）は対象外
        return "ok", ""
    if any("のうち" in t and ("どれ" in t or "どっち" in t) for t in texts(q)):  # 選択肢型（「AとBのうちどれ？」）は答えが文中にあるのが前提
        return "ok", ""
    for t in texts(q):
        nt = norm(t)
        for f in forms(q):
            if f in nt:
                return "ng", f"問題文に「{f}」"
    return "ok", ""


def is_list(q):
    """羅列の問題か：作品名『』を2つ以上、または「」を3つ以上並べている問題"""
    return any(t.count("『") >= 2 or t.count("「") >= 3 for t in texts(q))


def order_mech(q):
    """並び順の検査（2026-11-30 本人指定「羅列系問題、有名なやつが後ろに来るように」）：機械では羅列かどうかだけを見る。順番の良し悪しは目で読む"""
    return ("対象", "") if is_list(q) else ("対象外", "")


def fp(q):
    return hashlib.sha1(json.dumps([texts(q), q["answer"], q.get("reading", ""), q.get("accept", [])], ensure_ascii=False).encode()).hexdigest()[:10]


def read_ledger():
    d = {}
    if os.path.exists(LEDGER):
        for line in open(LEDGER, encoding="utf-8").read().splitlines()[1:]:
            c = line.split("\t")
            if len(c) >= 6:
                d[c[0]] = c
    return d


def write_ledger(d):
    os.makedirs(os.path.dirname(LEDGER), exist_ok=True)
    with open(LEDGER, "w", encoding="utf-8", newline="\n") as f:
        f.write(HEAD + "\n")
        for k in sorted(d):
            f.write("\t".join(d[k]) + "\n")


def main():
    global KIND, LEDGER
    if sys.argv[1:2] == ["--kind"]:
        KIND = sys.argv[2]; del sys.argv[1:3]
    LEDGER = LEDGERS[KIND]
    check = order_mech if KIND == "order" else mech
    today = datetime.date.today().isoformat()
    qs = [q for q in load() if q.get("genre") != "削除"]
    led = read_ledger()
    new = {}
    for q in qs:
        h, (m, note) = fp(q), check(q)
        old = led.get(q["id"])
        if old and old[1] == h:
            row = [q["id"], h, m, old[3], old[4], old[5]]
        else:
            row = [q["id"], h, m, "-" if m == "対象外" else "未", today, note]
        if m == "ng":
            row[5] = note
        new[q["id"]] = row
    args = sys.argv[1:]
    if args[:1] == ["--mark"]:
        res, path, memo = args[1], args[2], (args[3] if len(args) > 3 else "")
        ids = [l.split("\t")[0].strip() for l in open(path, encoding="utf-8") if l.strip() and not l.startswith("#")]
        n = 0
        for i in ids:
            if i in new:
                new[i][3], new[i][4], n = res, today, n + 1
                if memo:
                    new[i][5] = memo
        print(f"目視の結果「{res}」を {n} 問に記録")
    write_ledger(new)
    if args[:1] == ["--export"]:
        byid = {q["id"]: q for q in qs}
        with open(args[1], "w", encoding="utf-8") as f:
            for k, r in sorted(new.items()):
                if r[3] == "未" and r[2] != "対象外":
                    q = byid[k]
                    f.write("\t".join([k, q["answer"], q.get("reading", ""), ";".join(q.get("accept", [])), " ◇ ".join(texts(q))]) + "\n")
        print("書き出し:", args[1])
    rows = list(new.values())
    head = f"羅列の問題 {sum(r[2] == '対象' for r in rows)}" if KIND == "order" else f"機械 ng {sum(r[2] == 'ng' for r in rows)}"
    print(f"[{KIND}] 全 {len(rows)} 問｜{head}｜目視 ok {sum(r[3] == 'ok' for r in rows)}・ng {sum(r[3] == 'ng' for r in rows)}・未 {sum(r[3] == '未' for r in rows)}")
    for r in rows:
        if r[2] == "ng":
            print("  機械 ng:", r[0], r[5])


if __name__ == "__main__":
    main()
