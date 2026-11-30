"""株式版の練習モード「出題の範囲」で使う分類（stock_groups.js）を作る。
入力:
  data/stock_meta/tags.txt  答え|証券コードか#分類（;で複数）。株式の問題を足したら1行足す
  data/stock_meta/jpx.csv   JPX「東証上場銘柄一覧」から抜き出した銘柄の市場・規模・業種
  data/stock_meta/n225.txt  日経平均の構成銘柄の証券コード
出力: stock_groups.js（window.STOCK_GROUPS = { 答え: [範囲のキー, ...] }）
範囲のキー: n225 / large（TOPIX Core30・Large70）/ prime / standard / growth / sector:業種名 / 人物 などの分類名
使い方: python tools/build_stock_groups.py
"""
import csv, glob, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MARKET = {"プライム": "prime", "スタンダード": "standard", "グロース": "growth"}


def lines(*name):
    for line in open(os.path.join(ROOT, "data", *name), encoding="utf-8"):
        line = line.strip()
        if line and not line.startswith("#"):
            yield line


def stock_answers():
    """data/*.txt のうちジャンルが「株式」の問題の答え"""
    out = []
    for path in sorted(glob.glob(os.path.join(ROOT, "data", "*.txt"))):
        for line in open(path, encoding="utf-8"):
            p = line.strip().split("|")
            if len(p) >= 3 and p[0].split("/")[0].strip() == "株式":
                out.append(p[2].strip())
    return out


def main():
    jpx = {}
    rows = [l for l in open(os.path.join(ROOT, "data", "stock_meta", "jpx.csv"), encoding="utf-8") if not l.startswith("#")]
    for r in csv.DictReader(rows):
        jpx[r["コード"]] = r
    n225 = set(lines("stock_meta", "n225.txt"))
    groups, problems = {}, []
    for line in lines("stock_meta", "tags.txt"):
        answer, tags = line.split("|", 1)
        g = []
        for t in [x.strip() for x in tags.split(";") if x.strip()]:
            if t.startswith("#"):
                g.append(t[1:])
                continue
            if t in n225:
                g.append("n225")
            r = jpx.get(t)
            if not r:
                problems.append(f"{answer}: 証券コード {t} が jpx.csv にない")
                continue
            for k, v in MARKET.items():
                if r["市場・商品区分"].startswith(k):
                    g.append(v)
            if r["規模区分"] in ("TOPIX Core30", "TOPIX Large70"):
                g.append("large")
            if r["33業種区分"] not in ("", "-"):
                g.append("sector:" + r["33業種区分"])
        groups[answer] = g
    for a in stock_answers():
        if a not in groups:
            problems.append(f"{a}: data/stock_meta/tags.txt に行がない（出題の範囲を絞ると出ない）")
    js = "// 株式版の出題の範囲（tools/build_stock_groups.py が data/stock_meta/tags.txt などから生成。直接編集しない）\nwindow.STOCK_GROUPS = " + json.dumps(groups, ensure_ascii=False, separators=(",", ":")) + ";\n"
    open(os.path.join(ROOT, "stock_groups.js"), "w", encoding="utf-8", newline="\n").write(js)
    print(f"分類 {len(groups)} 件")
    for p in problems:
        print("要確認:", p)
    print(f"要確認 {len(problems)} 件")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
