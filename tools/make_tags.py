"""作品のタグを data/tags.tsv に自動で書き足す（2026-12-01 本人指定）。
漫画・アニメ・映画・ドラマ・ゲームなどのジャンルの問題で、問題文の最初の『作品名』をタグにする。
すでに tags.tsv にある問題IDは書き換えない（手で直したタグを残すため）。新しい問題を足したら build のあとに回す。
使い方: python tools/make_tags.py
"""
import json, os, re, glob, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORK_GENRES = {"漫画", "アニメ", "ゲーム", "ドラマ", "映画", "特撮", "声優", "キャラ", "作者", "文学", "テレビ"}
# 同じ作品の表記ゆれ・シリーズの言い方をそろえる（必要になったら足す）
NORMALIZE = [(re.compile(r"^ポケットモンスター.*"), "ポケットモンスター"), (re.compile(r"^ハリー・ポッターと.*"), "ハリー・ポッター")]

def load(fname, var):
    src = open(os.path.join(ROOT, fname), encoding="utf-8").read()
    out = []
    for m in re.finditer(r'\{\s*"?id"?:.*?\}(?=\s*,?\s*(?:\n|\)|\]))', src, re.S):
        t = m.group(0)
        t = re.sub(r'([{,]\s*)([A-Za-z_]+)\s*:(?!\s*\/)', r'\1"\2":', t)
        t = re.sub(r',\s*([}\]])', r'\1', t)
        try: out.append(json.loads(t))
        except Exception: pass
    return out

path = os.path.join(ROOT, "data", "tags.tsv")
have = set()
if os.path.exists(path):
    for line in open(path, encoding="utf-8"):
        if "\t" in line and not line.startswith("#"): have.add(line.split("\t", 1)[0])
qs = []
for f in ["questions.js", "questions2.js", "questions3.js", "questions_hard.js"]:
    if os.path.exists(os.path.join(ROOT, f)): qs += load(f, None)
new = []
for q in qs:
    if q.get("genre") not in WORK_GENRES or q["id"] in have: continue
    texts = [v["text"] for v in q.get("variants", [])] or [q.get("text", "")]
    m = re.search(r"『([^』]+)』", texts[0]) or next((re.search(r"『([^』]+)』", t) for t in texts if re.search(r"『([^』]+)』", t)), None)
    if not m: continue
    w = m.group(1).strip()
    for pat, rep in NORMALIZE:
        if pat.match(w): w = rep
    new.append(f"{q['id']}\t{w}")
    have.add(q["id"])
if new:
    exists = os.path.exists(path)
    with open(path, "a", encoding="utf-8", newline="\n") as f:
        if not exists: f.write("# 問題ID<TAB>タグ;タグ（作品名など。出題中の画面には出さない）。tools/make_tags.py が自動で足す。手で直してよい\n")
        f.write("\n".join(new) + "\n")
print(f"タグを {len(new)} 問に付けました（{path}）")
