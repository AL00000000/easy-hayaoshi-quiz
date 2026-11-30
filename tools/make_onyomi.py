"""onyomi.js（漢字の音読みの表）を作る。音声入力で同じ音読みの別の漢字になったとき（東堂葵←藤堂葵）の判定に使う。
元データは Unicode の Unihan（https://www.unicode.org/Public/UCD/latest/ucd/Unihan.zip）。
JIS第1・第2水準（kJis0）の漢字だけ、kJapaneseOn（音読み・ローマ字）を書き出す。
使い方: Unihan.zip を展開したフォルダを指定して  python tools/make_onyomi.py <展開したフォルダ>
"""
import os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = sys.argv[1]
jis = set()
for line in open(os.path.join(src, "Unihan_OtherMappings.txt"), encoding="utf-8"):
    if "\tkJis0\t" in line:
        jis.add(line.split("\t")[0])
on = {}
for line in open(os.path.join(src, "Unihan_Readings.txt"), encoding="utf-8"):
    c = line.rstrip("\n").split("\t")
    if len(c) == 3 and c[1] == "kJapaneseOn" and c[0] in jis:
        on[chr(int(c[0][2:], 16))] = c[2].split()
body = "|".join(k + ":" + ",".join(v) for k, v in sorted(on.items()))
js = ("// 漢字の音読み（Unicode Unihan の kJapaneseOn から、JIS第1・第2水準の漢字だけ）。音声入力で同じ音読みの別の漢字になったときの判定に使う。\n"
      "// tools/make_onyomi.py で作る（直接編集しない）\nwindow.ONYOMI = \"" + body + "\";\n")
open(os.path.join(ROOT, "onyomi.js"), "w", encoding="utf-8").write(js)
print(len(on), "字", len(js.encode("utf-8")), "バイト")
