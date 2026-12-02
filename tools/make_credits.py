"""画像・音源の出典ページ credits.html を作る（絵の問題・曲の問題。2026-12-02）。

元データ：data/media/credits_art.json と data/media/credits_music.json（問題を足すスクリプトが書く）。
使い方：python tools/make_credits.py
"""
import html, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def load(name):
    p = os.path.join(ROOT, "data", "media", name)
    return json.load(open(p, encoding="utf-8")) if os.path.exists(p) else []


def main():
    art, music = load("credits_art.json"), load("credits_music.json")
    e = html.escape
    rows_a = "".join(
        f"<tr><td>{e(x['answer'])}</td><td>{e(x.get('note', ''))}</td><td>{e(x['license'])}</td>"
        f"<td><a href=\"{e(x['page'])}\" rel=\"noopener\">Wikimedia Commons</a></td></tr>" for x in art)
    rows_m = "".join(
        f"<tr><td>{e(x['title'])}</td><td>{e(x['composer'])}</td><td>{e(x['performer'])}</td><td>{e(x['license'])}"
        f"{'（MIDIから合成）' if x.get('synth') else ''}</td><td><a href=\"{e(x['source'])}\" rel=\"noopener\">Wikimedia Commons</a></td></tr>" for x in music)
    page = f"""<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>画像・音源の出典 - かんたん早押しクイズ</title>
<link rel="stylesheet" href="style.css">
<style>
  main {{ max-width: 960px; margin: 0 auto; padding: 16px; line-height: 1.7; }}
  table {{ border-collapse: collapse; width: 100%; font-size: 13px; }}
  td, th {{ border-bottom: 1px solid #ddd; padding: 4px 6px; text-align: left; vertical-align: top; }}
</style>
</head>
<body>
<header><h1><a href="./" style="color:inherit;text-decoration:none">かんたん早押しクイズ</a></h1></header>
<main>
<div class="card">
<h1 style="font-size:22px;margin-top:0">画像・音源の出典</h1>
<p>「絵の問題」「曲の問題」で使っている画像と音源は、すべて Wikimedia Commons で公開されているものです。</p>
<ul>
  <li><b>絵</b>：作者が亡くなってから日本の著作権の保護期間が過ぎた作品の画像で、Commons でパブリックドメインまたは CC0 とされているものだけを使っています（{len(art)}点）。表示用に縮小しています。</li>
  <li><b>曲</b>：作曲の著作権が切れた曲を、パブリックドメイン・CC0・CC BY・CC BY-SA の録音から一部を切り出して使っています（{len(music)}曲）。CC BY-SA の録音を切り出したものは、同じ CC BY-SA で提供します。</li>
</ul>
<h2 style="font-size:18px">曲</h2>
<table><tr><th>曲</th><th>作曲</th><th>演奏</th><th>ライセンス</th><th>出典</th></tr>{rows_m}</table>
<h2 style="font-size:18px">絵</h2>
<table><tr><th>作者</th><th>作品</th><th>ライセンス</th><th>出典</th></tr>{rows_a}</table>
</div>
</main>
</body>
</html>
"""
    open(os.path.join(ROOT, "credits.html"), "w", encoding="utf-8", newline="\n").write(page)
    print(f"credits.html：絵 {len(art)}・曲 {len(music)}")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
