"""問題を作る前に、Wikipedia の冒頭（導入部）をまとめて取る。照合用（本人の指示：クイズは必ず外部の資料と照らし合わせる）。

使い方:
    python tools/wiki_intro.py 出力.json 記事名1 記事名2 ...
    python tools/wiki_intro.py 出力.json --file 記事名の一覧.txt   # 1行1記事
  日本語版で見つからない記事は、名前の頭に「en:」を付けると英語版から取る（例 en:Teradyne）。
  20件ずつまとめて取り、429 が出たら待って取り直す。結果は {記事名: {"title": 実際の記事名, "text": 導入部}}。
"""
import json
import sys
import time
import urllib.parse
import urllib.request

UA = "easy-hayaoshi-quiz-factcheck/1.0"


def fetch(lang, titles):
    q = dict(action="query", prop="extracts", exintro=1, explaintext=1, exlimit=20, redirects=1,
             format="json", formatversion=2, titles="|".join(titles))
    url = f"https://{lang}.wikipedia.org/w/api.php?" + urllib.parse.urlencode(q)
    for wait in (0, 5, 15, 40):
        time.sleep(wait)
        try:
            r = urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=30)
            return json.loads(r.read().decode())["query"]
        except urllib.error.HTTPError as e:
            if e.code != 429:
                raise
    raise RuntimeError("429 が続いた")


def main():
    out_path, args = sys.argv[1], sys.argv[2:]
    if args[:1] == ["--file"]:
        args = [l.strip() for l in open(args[1], encoding="utf-8") if l.strip()]
    res = {}
    for lang in ("ja", "en"):
        names = [a for a in args if (a.startswith("en:") if lang == "en" else not a.startswith("en:"))]
        names = [a[3:] if lang == "en" else a for a in names]
        for i in range(0, len(names), 20):
            chunk = names[i:i + 20]
            q = fetch(lang, chunk)
            back = {}
            for m in q.get("normalized", []) + q.get("redirects", []):
                back[m["to"]] = back.get(m["from"], m["from"])
            for p in q["pages"]:
                src = back.get(p["title"], p["title"])
                key = ("en:" if lang == "en" else "") + src
                res[key] = {"title": p["title"], "text": p.get("extract", "") if not p.get("missing") else ""}
            time.sleep(2)
    json.dump(res, open(out_path, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    miss = [k for k, v in res.items() if not v["text"]]
    print(f"{len(res)}件取得、見つからない記事 {len(miss)}件: {miss}")


if __name__ == "__main__":
    main()
