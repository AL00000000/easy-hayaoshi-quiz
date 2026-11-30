"""問題の事実を Wikipedia と照らし合わせる道具（クイズを作るときは必ず照合する、という本人のルールのため）。

使い方:
    python tools/factcheck.py checks.json
checks.json は {"記事名": ["探す言葉", ...], ...}。記事名の頭に "en:" を付けると英語版を見る。
記事の本文から探す言葉の前後を抜き出して表示する。見つからなければ NOT FOUND。
Wikipedia は連続で取ると 429 を返すので、1件ずつ間を空けて取り、429 なら待って取り直す。
"""
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

UA = {"User-Agent": "quiz-factcheck/1.0 (one-off fact check)"}


def fetch(title):
    lang = "ja"
    if title.startswith("en:"):
        lang, title = "en", title[3:]
    q = {"action": "query", "prop": "extracts", "explaintext": "1", "format": "json", "formatversion": "2", "redirects": "1", "titles": title}
    url = f"https://{lang}.wikipedia.org/w/api.php?" + urllib.parse.urlencode(q)
    for k in range(6):
        try:
            p = json.load(urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30))["query"]["pages"][0]
            return p.get("title"), p.get("extract") or ""
        except urllib.error.HTTPError as e:
            if e.code == 429:
                time.sleep(15 * (k + 1))
                continue
            raise
    return title, ""


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    checks = json.load(open(sys.argv[1], encoding="utf-8"))
    for title, words in checks.items():
        got, text = fetch(title)
        print(f"## {title} -> {got}" + ("" if text else "  MISSING"))
        for w in words:
            if not text:
                continue
            m = re.search(r"[^。\n.]{0,60}" + re.escape(w) + r"[^。\n.]{0,60}", text)
            print(f"   [{w}] " + (m.group(0)[:170] if m else "NOT FOUND"))
        time.sleep(2)


if __name__ == "__main__":
    main()
