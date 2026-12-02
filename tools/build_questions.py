"""data/*.txt（1行1問の短い書式）から questions3.js を作り、問題の不備を検査する。
書式: ジャンル|問題文|答え|読み|別解;別解|読み上げ用文|もう一回;もう一回|出やすさ|印|もう一回;もう一回|出やすさ
  - 読みは省略可（答えがカナだけなら自動でひらがなにする）
  - 別解・読み上げ用文・もう一回は省略可。「もう一回」は惜しい答え（正解にはしないが、1回だけ答え直せる）。
    入力に答え・別解がまるごと含まれる場合（みずほ→みずほ銀行）は自動で「もう一回」になるので、それ以外の惜しい答えだけを書く。
  - 問題文を「◇」で区切ると、出し方が複数ある問題になる（出題のたびに1つを選ぶ。「証券コード」から始まる文は合わせて20%）
  - 出やすさは数字。省略すると問題文の数（◇で区切った数）になる。株式の大型株（日経平均の構成銘柄）は問題文を3通りにして3
  - 問題を消すときは、行を消さずにジャンルを「削除」にする（番号がずれない）
  - ジャンルは「ポケモン/アニメ」のように「/」で細かいジャンルを付けられる（genre=ポケモン、sub=アニメ。版の絞り込みと成績は大きいジャンルで行う）
  - 細かいジャンルが「種族値」の問題は、ポケモン版で設定をオンにしたときだけ出る（答えはほかの問題と重なってよい）
  - 「元素記号Xx」は読み上げで自動的にアルファベット読みにする
使い方: python tools/build_questions.py
"""
import glob, json, os, re, sys, unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LETTER = {c: n for c, n in zip("ABCDEFGHIJKLMNOPQRSTUVWXYZ", "エー ビー シー ディー イー エフ ジー エイチ アイ ジェー ケー エル エム エヌ オー ピー キュー アール エス ティー ユー ブイ ダブリュー エックス ワイ ゼット".split())}


def to_hira(s):
    return "".join(chr(ord(c) - 0x60) if "ァ" <= c <= "ヶ" else c for c in s)


def norm(s):
    s = unicodedata.normalize("NFKC", s).lower()  # 大文字小文字もそろえる（M3←m3.com のようなもれを見つけるため・2026-11-30）
    s = to_hira(s)
    return re.sub(r"[\s・、。.,，．!！?？「」『』（）()＝=〜~\"'’]", "", s)


# 当て字・熟字訓の読みを問う問題（「啄木鳥」と書く…）は、そのまま読み上げると答え（きつつき）を言ってしまう。
# 読み上げでは1字ずつ別の読みで「漢字で、ついばむ、き、とり、と書く」と言う（本人の指摘・2026-12-01）。
# 「〇〇」と書く の形の問題を足したら、ここに 漢字→1字ずつの読み を足す（足し忘れは build が「要確認」で出す）
KANJI_SAY = {
    "秋桜": "あき、さくら", "向日葵": "むかう、ひ、あおい", "土筆": "つち、ふで", "海月": "うみ、つき", "河馬": "かわ、うま", "栗鼠": "くり、ねずみ", "海星": "うみ、ほし", "海鼠": "うみ、ねずみ",
    "西瓜": "にし、うり", "蜻蛉": "せい、れい", "蟷螂": "とう、ろう", "柳葉魚": "やなぎ、は、さかな", "公魚": "おおやけ、さかな", "案山子": "あん、やま、こ", "百日紅": "ひゃく、にち、べに", "海苔": "うみ、こけ",
    "河豚": "かわ、ぶた", "秋刀魚": "あき、かたな、さかな", "心太": "こころ、ふとい", "海老": "うみ、おいる", "土竜": "つち、りゅう",
    "海豚": "うみ、ぶた", "蝸牛": "か、うし", "胡瓜": "こ、うり", "南瓜": "みなみ、うり", "玉蜀黍": "たま、しょく、きび",
    "紫陽花": "むらさき、たいよう、はな", "蒲公英": "がま、こう、えい", "檸檬": "ねい、もう", "啄木鳥": "ついばむ、き、とり",
    "百足": "ひゃく、あし", "薔薇": "しょう、び", "麦酒": "むぎ、さけ", "雲雀": "くも、すずめ", "蜜柑": "みつ、かん", "金糸雀": "きん、いと、すずめ",
}
KANJI_WRITE = re.compile(r"「([㐀-鿿々]+)」と書く")


def tts_for(text):
    def rep(m):
        sym = m.group(1)
        return "元素記号" + "・".join(LETTER[c.upper()] for c in sym)
    t = re.sub(r"元素記号([A-Z][a-z]?)", rep, text)
    t = KANJI_WRITE.sub(lambda m: f"漢字で、{KANJI_SAY[m.group(1)]}、と書く" if m.group(1) in KANJI_SAY else m.group(0), t)
    return t if t != text else None


def existing_questions():
    out = []
    for f in ["questions.js", "questions2.js"]:
        s = open(os.path.join(ROOT, f), encoding="utf-8").read()
        for m in re.finditer(r'id: "([^"]+)".*?answer: "([^"]+)", reading: "([^"]+)", accept: \[([^\]]*)\]', s):
            acc = re.findall(r'"([^"]+)"', m.group(4))
            out.append({"id": m.group(1), "answer": m.group(2), "reading": m.group(3), "accept": acc})
    return out


def changed_dates(path):
    """各行を最後に変えた日（git blame）。まだコミットしていない行は今日。隠しコマンドの「新問モード」で使う"""
    import subprocess, datetime
    jst = datetime.timezone(datetime.timedelta(hours=9))
    today = datetime.datetime.now(jst).strftime("%Y-%m-%d")
    try:
        out = subprocess.run(["git", "blame", "--line-porcelain", os.path.basename(path)], cwd=os.path.dirname(path),
                             capture_output=True, text=True, encoding="utf-8", check=True).stdout
    except Exception:
        return {}
    dates, cur, uncommitted, t = {}, None, False, None
    for line in out.splitlines():
        m = re.match(r"^([0-9a-f]{40}) \d+ (\d+)", line)
        if m:
            cur, uncommitted = int(m.group(2)), m.group(1) == "0" * 40
        elif line.startswith("author-time "):
            t = int(line.split()[1])
        elif line.startswith("	") and cur:
            dates[cur] = today if uncommitted else datetime.datetime.fromtimestamp(t, jst).strftime("%Y-%m-%d")
    return dates


def main():
    rows, problems = [], []
    # data/hard/*.txt は上級問題（一定ランク以上の部屋だけで出す予定。2026-11-30 本人指定）。
    # ランクでの出し分けはまだ作っていないので、検査だけして questions_hard.js に分けて書き出す（どのページも読み込まない＝今は出ない）
    paths = [(p, False) for p in sorted(glob.glob(os.path.join(ROOT, "data", "*.txt")))]
    paths += [(p, True) for p in sorted(glob.glob(os.path.join(ROOT, "data", "hard", "*.txt")))]
    # data/media/*.txt は絵の問題・曲の問題（2026-12-02 本人指定）。ふつうの9欄のあとに
    # 10欄目：画像か音源のパス（media/art/x.jpg ／ media/music/x.mp3@開始秒+長さ秒）、11欄目：正解のあとに出すメモ（作品名など）
    # サイトでは既定で出さない（ジャンルしぼりこみの画面でオン）
    paths += [(p, "media") for p in sorted(glob.glob(os.path.join(ROOT, "data", "media", "*.txt")))]
    for path, hard in paths:
        media = hard == "media"
        if media:
            hard = False
        base = ("hard_" if hard else "media_" if media else "") + os.path.splitext(os.path.basename(path))[0]
        dates = changed_dates(path)
        n = 0
        for ln, line in enumerate(open(path, encoding="utf-8"), 1):
            line = line.strip()
            if not line or line.startswith("#"):
                continue
            parts = line.split("|")
            if len(parts) < 3:
                problems.append(f"{base}:{ln} 列が足りない: {line}")
                continue
            parts += [""] * (11 - len(parts))
            # 9番目の欄は印（いまは「文中可」だけ：答えが問題文の中にあるのが仕掛けの問題。例：太郎の父親の5人の子ども）
            genre, text, answer, reading, accept, tts, retry, weight, flags = [p.strip() for p in parts[:9]]
            if genre == "削除":
                # 消した問題：行を残して番号だけ進める（後ろの問題のIDと記録がずれないように）
                n += 1
                continue
            if not reading:
                reading = to_hira(re.sub(r"[・＝=\s]", "", answer))
            n += 1
            texts = [x.strip() for x in text.split("◇") if x.strip()]
            text = texts[0]
            sub = ""
            if "/" in genre:
                genre, sub = [x.strip() for x in genre.split("/", 1)]
            q = {"id": f"{base}-{n:03d}", "genre": genre, **({"sub": sub} if sub else {}), "text": text, "answer": answer, "reading": reading,
                 "accept": [a for a in accept.split(";") if a]}
            for x in texts:
                for k in KANJI_WRITE.findall(x):
                    if k not in KANJI_SAY and "何と読む" in x:
                        problems.append(f"{base}:{ln} 読み上げで答えを言ってしまう: 「{k}」と書く → tools/build_questions.py の KANJI_SAY に1字ずつの読みを足す")
            t = tts or tts_for(text)
            if t:
                q["tts"] = t
            if len(texts) > 1:
                # 問題文の出し方が複数ある問題（出題のたびに1つを選ぶ。証券コードから始まるものは合わせて20%）
                if tts:
                    problems.append(f"{base}:{ln} 問題文が複数あるときは読み上げ用文を書けない")
                q["variants"] = [{"text": x, **({"tts": tts_for(x)} if tts_for(x) else {})} for x in texts]
            if sub == "種族値":
                # 六角形のグラフで1つずつ出すための数値（H・A・B・C・D・S）。問題文から読み、合計と合うかを確かめる
                m = re.match(r"合計種族値(\d+)、H(\d+)・A(\d+)・B(\d+)・C(\d+)・D(\d+)・S(\d+)の", text)
                if not m:
                    problems.append(f"{base}:{ln} 種族値の問題文の形が違う: {text[:30]}")
                else:
                    nums = [int(x) for x in m.groups()]
                    q["bs"] = nums[1:]
                    if sum(nums[1:]) != nums[0]:
                        problems.append(f"{base}:{ln} 合計種族値が合わない: {text[:30]}")
            if retry:
                q["retry"] = [a for a in retry.split(";") if a]
            if not weight and len(texts) > 1:
                weight = str(len(texts))  # 出し方が複数ある問題は、その数だけ出やすくする（本人の要望。株式版でだけ効く）
            if weight:
                try:
                    q["weight"] = float(weight)
                except ValueError:
                    problems.append(f"{base}:{ln} 出やすさが数字でない: {weight}")
            if dates.get(ln):
                q["added"] = dates[ln]  # この行を最後に変えた日（新問モード用）
            if "文中可" in flags:
                q["inText"] = True
            if "ランクD" in flags:
                q["rankD"] = True  # ランクD（レーティング1000未満）専用の超簡単な問題。ほかのランク・今日の10問には出さない（2026-12-01 本人指定）
            if hard:
                q["hard"] = True
            if media:
                spec, note = parts[9].strip(), parts[10].strip()
                m = re.fullmatch(r"(media/[\w./-]+?)(?:@([\d.]+)\+([\d.]+))?", spec)
                if not m or not os.path.exists(os.path.join(ROOT, m.group(1))):
                    problems.append(f"{base}:{ln} 画像・音源のファイルがない: {spec}")
                elif m.group(1).endswith((".mp3", ".ogg", ".m4a")):
                    q["audio"] = m.group(1)
                    q["audioStart"] = float(m.group(2) or 0)
                    q["audioLen"] = float(m.group(3) or 20)
                else:
                    q["image"] = m.group(1)
                if note:
                    q["note"] = note
            q["_where"] = f"{base}:{ln}"
            rows.append(q)

    old = existing_questions()
    # ほかの問題と答えが同じでもよい（本人指定・2026-11-30「何の問題もないから、そのフロー消していいよ」）ので、答えの重複は検査しない
    for q in rows:
        w = q["_where"]
        if not re.fullmatch(r"[ぁ-んー]+", q["reading"]):
            problems.append(f"{w} 読みがひらがなでない: {q['reading']} ({q['answer']})")
        for vt in [v["text"] for v in q.get("variants", [])] or [q["text"]]:
            t = norm(vt)
            # 「A、B、CのうちXはどれ？」のように、選択肢を並べる問題は答えが文中にあってよい
            choice_style = ("のうち" in vt and vt.endswith("どれ？")) or q.get("inText")
            for a in {q["answer"], q["reading"], *q["accept"]}:
                a = norm(a)
                if len(a) >= 2 and a in t and not choice_style:
                    problems.append(f"{w} 答え「{a}」が問題文に入っている: {q['answer']}")
            if not vt.endswith("？") and not vt.startswith("次の"):  # 「次のわざは何でしょう？」「次のジムリーダーがいる地方は何でしょう？」のように、問いを先に言ってから情報を並べる形は「？」で終わらなくてよい（本人の指定の形）
                problems.append(f"{w} 問題文が「？」で終わっていない: {vt[:20]}")
        ok_forms = {norm(a) for a in (q["answer"], q["reading"], *q["accept"])}
        for r in q.get("retry", []):
            if norm(r) in ok_forms:
                problems.append(f"{w} 「もう一回」に正解と同じ答えがある: {r}")

    # 作品のタグ（2026-12-01 本人指定「ジャンルの中のワンピースの問題…そういうくらい」）：data/tags.tsv（問題ID<TAB>タグ;タグ）から付ける。
    # 問題の行に書かないのは、行を書き換えると「新問モード」の日付（その行を最後に変えた日）が変わってしまうため。
    # 細かいジャンル（sub）と違い、タグは出題中の画面に出さない（作品名が答えのヒントになるため）。自動で付けるのは tools/make_tags.py
    tags_path = os.path.join(ROOT, "data", "tags.tsv")
    if os.path.exists(tags_path):
        tag_map = {}
        for line in open(tags_path, encoding="utf-8"):
            if line.startswith("#") or chr(9) not in line:
                continue
            qid, t = line.rstrip(chr(10)).split(chr(9), 1)
            tag_map[qid] = [x for x in t.split(";") if x]
        for q in rows:
            if tag_map.get(q["id"]):
                q["tags"] = tag_map[q["id"]]

    def write_js(fname, qs, head):
        js = head
        for q in qs:
            q = {k: v for k, v in q.items() if not k.startswith("_")}
            js += "  " + json.dumps(q, ensure_ascii=False) + ",\n"
        js += ");\n"
        open(os.path.join(ROOT, fname), "w", encoding="utf-8", newline="\n").write(js)

    normal = [q for q in rows if not q.get("hard")]
    hard_rows = [q for q in rows if q.get("hard")]
    write_js("questions3.js", normal, "// 追加問題（tools/build_questions.py が data/*.txt から生成。直接編集しない）\nwindow.QUESTIONS.push(\n")
    write_js("questions_hard.js", hard_rows, "// 上級問題（tools/build_questions.py が data/hard/*.txt から生成。直接編集しない）\n"
             "// 一定ランク以上の部屋だけで出す予定。ランクでの出し分けはまだ作っていないので、今はどのページも読み込まない（＝出ない）\n"
             "window.HARD_QUESTIONS = window.HARD_QUESTIONS || [];\nwindow.HARD_QUESTIONS.push(\n")
    print(f"追加 {len(normal)} 問（既存 {len(old)} 問、合計 {len(normal) + len(old)} 問）、上級（今は出ない） {len(hard_rows)} 問")
    for p in problems:
        print("要確認:", p)
    print(f"要確認 {len(problems)} 件")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
