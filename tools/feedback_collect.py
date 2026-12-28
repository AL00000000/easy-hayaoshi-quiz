"""プレイヤーからの意見（👎と「よくない理由」）を集めて、問題ごとの課題（イシュー）にまとめる。本人の要望・2026-12-01。

流れ（ソフトウェアファクトリー：集める → まとめる → 直す → 記録する を自動で回す）
  1. サイト：👎や理由を送ると、その人のクラウドの記録 players/{uid} の me.fb に最近の40件まで書き足される（app.js の sendFeedback）。
  2. このスクリプト（毎日・Windows タスクスケジューラ）：全員の me.fb を集め、問題ごとに1つの課題にまとめて
     data/feedback/issues.json（課題の台帳）と data/feedback/ISSUES.md（人が読む一覧）を更新する。
     同じ問題への意見は同じ課題にまとめ、理由ごとの件数を数える。同じ人の同じ問題への意見は最新の1件だけ数える。
  3. AI（毎日・Claude の定期実行）：未対応の課題を読み、方針（CLAUDE.md の「5. 意見の課題」）に沿って直すか、残すか、本人に回すかを決め、
     python tools/feedback_collect.py --set <qid> <状態> "<メモ>" で台帳に記録する。
  直したあとに同じ問題へ新しい意見が来たら、課題は自動で「未対応」に戻る（再発）。

課題の状態：open（未対応）／fixed（直した）／keep（方針で残す・直さない）／owner（本人の判断待ち）

使い方:
  python tools/feedback_collect.py                          … 集めて台帳と一覧を更新（変化がなければ何も書かない）
  python tools/feedback_collect.py --set <qid> <状態> "<メモ>" … 課題の状態を記録する
  python tools/feedback_collect.py --open                   … 未対応の課題を一覧で出す（AI が読む用。自由記入の文と名前は出さない）
"""
import json, os, sys, urllib.request, datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
from leak_check import load, texts  # noqa: E402

DIR = os.path.join(ROOT, "data", "feedback")
DB = os.path.join(DIR, "issues.json")
MD = os.path.join(DIR, "ISSUES.md")
PROJECT = "easy-hayaoshi-quiz"
API_KEY = "AIzaSyCB38fZxheY8dQePWJlkpJP8M6uGH58-es"  # Web 用の公開キー（cloud.js と同じ。秘密ではない）
CAT = {"correct": "正解者", "wrong": "不正解者", "none": "未解答"}
STATUS = {"open": "未対応", "fixed": "直した", "keep": "残す（方針）", "owner": "本人の判断待ち"}


def now():
    return datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=9))).isoformat(timespec="seconds")


def ts(x):
    """日時の文字列を比べられる形にする（サイトは世界標準時の「Z」、台帳は日本時間の「+09:00」）"""
    try:
        return datetime.datetime.fromisoformat(str(x).replace("Z", "+00:00"))
    except ValueError:
        return datetime.datetime.min.replace(tzinfo=datetime.timezone.utc)


def val(v):
    """Firestore REST の値をふつうの値に直す"""
    if "mapValue" in v:
        return {k: val(x) for k, x in v["mapValue"].get("fields", {}).items()}
    if "arrayValue" in v:
        return [val(x) for x in v["arrayValue"].get("values", [])]
    for k in ("stringValue", "booleanValue", "timestampValue"):
        if k in v:
            return v[k]
    if "integerValue" in v:
        return int(v["integerValue"])
    if "doubleValue" in v:
        return v["doubleValue"]
    return None


def fetch_players():
    out, token = [], ""
    while True:
        u = f"https://firestore.googleapis.com/v1/projects/{PROJECT}/databases/(default)/documents/players?pageSize=300&key={API_KEY}"
        if token:
            u += "&pageToken=" + token
        d = json.load(urllib.request.urlopen(u, timeout=60))
        for doc in d.get("documents", []):
            f = {k: val(v) for k, v in doc.get("fields", {}).items()}
            f["uid"] = doc["name"].rsplit("/", 1)[1]
            out.append(f)
        token = d.get("nextPageToken")
        if not token:
            return out


def load_db():
    if os.path.exists(DB):
        return json.load(open(DB, encoding="utf-8"))
    return {"updated": "", "issues": {}}


def save(db):
    os.makedirs(DIR, exist_ok=True)
    s = json.dumps(db, ensure_ascii=False, indent=1, sort_keys=True)
    if os.path.exists(DB) and open(DB, encoding="utf-8").read() == s:
        return False
    open(DB, "w", encoding="utf-8", newline="\n").write(s)
    return True


def summarize(issue):
    votes = sum(1 for r in issue["reports"].values() if r.get("b") == 1)
    reasons, comments = {}, []
    for r in issue["reports"].values():
        for x in r.get("r") or []:
            reasons[x] = reasons.get(x, 0) + 1
        if r.get("t"):
            comments.append(f"{r.get('name', '？')}（{CAT.get(r.get('c'), '？')}）：{r['t']}")
    return votes, reasons, comments


def write_md(db, qmap):
    rows = []
    for qid, it in db["issues"].items():
        votes, reasons, comments = summarize(it)
        score = votes + sum(reasons.values()) * 2 + len(comments) * 3
        rows.append((it["status"] != "open", -score, qid, it, votes, reasons, comments))
    rows.sort()
    n = {k: sum(1 for r in rows if r[3]["status"] == k) for k in STATUS}
    L = ["# プレイヤーからの意見（課題の一覧）", "",
         "tools/feedback_collect.py が毎日自動で作る一覧です（直接編集しない）。課題の台帳は issues.json。", "",
         f"最終更新：{db['updated']}｜" + "｜".join(f"{STATUS[k]} {n[k]}" for k in STATUS), ""]
    for done, _, qid, it, votes, reasons, comments in rows:
        q = qmap.get(qid, {})
        L.append(f"## {qid}　{q.get('answer', '（消えた問題）')}　【{STATUS[it['status']]}】")
        L.append(f"- 問題文：{(texts(q)[0] if q else '')}")
        L.append(f"- 👎 {votes}件" + ("｜理由：" + "、".join(f"{k}×{v}" for k, v in sorted(reasons.items(), key=lambda x: -x[1])) if reasons else ""))
        for c in comments:
            L.append(f"  - {c}")
        if it.get("note"):
            L.append(f"- 対応：{it['note']}（{it.get('resolvedAt', '')}）")
        L.append("")
    s = "\n".join(L)
    if not os.path.exists(MD) or open(MD, encoding="utf-8").read() != s:
        open(MD, "w", encoding="utf-8", newline="\n").write(s)


def collect():
    db = load_db()
    qmap = {q["id"]: q for q in load()}
    changed = False
    for p in fetch_players():
        for e in (p.get("me") or {}).get("fb") or []:
            qid = e.get("q")
            if not qid or str(e.get("t", "")).startswith("【テスト】"):  # 動作確認の送信は数えない
                continue
            kind = "b" if "b" in e else "r"
            key = f"{p['uid']}|{kind}"
            it = db["issues"].setdefault(qid, {"status": "open", "first": e.get("at", ""), "reports": {}})
            rep = {k: e.get(k) for k in ("b", "r", "t", "c", "ed", "at") if e.get(k) is not None}
            rep["name"] = p.get("name", "？")
            if it["reports"].get(key) != rep:
                it["reports"][key] = rep
                changed = True
                # 直した・残すと決めたあとに、新しい👎や理由が来たら「未対応」に戻す（再発）
                if it["status"] != "open" and ts(e.get("at", "")) > ts(it.get("resolvedAt", "")) and (rep.get("b") == 1 or rep.get("r") or rep.get("t")):
                    it["status"] = "open"
                    it["note"] = (it.get("note", "") + "｜再発：対応のあとに新しい意見").strip("｜")
    # 👎を取り消しただけで理由もない課題は、数に入れない（課題としては残す）
    if changed:
        db["updated"] = now()
    wrote = save(db)
    write_md(db, qmap)
    opn = sum(1 for it in db["issues"].values() if it["status"] == "open")
    print(f"課題 {len(db['issues'])} 件（未対応 {opn} 件）{'・更新あり' if wrote else '・変化なし'}")


def set_status(qid, status, note):
    assert status in STATUS, f"状態は {list(STATUS)} のどれか"
    db = load_db()
    it = db["issues"][qid]
    it["status"], it["note"], it["resolvedAt"] = status, note, now()
    db["updated"] = now()
    save(db)
    write_md(db, {q["id"]: q for q in load()})
    print(qid, "→", STATUS[status], note)


# サイトの「よくない理由」の選択肢（app.js の BOO_REASONS と同じ）。これ以外の文字列は数だけ数え、中身は出さない
BOO_REASONS = ["答えが複数ありうる", "事実の誤り", "易しすぎる", "難しすぎる", "問題文が分かりにくい", "読み・選択肢がおかしい", "その他"]


def show_open():
    """AI が読む用の未対応一覧。
    プレイヤーが自由に書いた文（理由の自由記入・名前）は出さない（2026-12-28 本人指定「読ませないようにする」。
    命令を混ぜた書き込みへの対策）。自由記入は本人が ISSUES.md で読む。出すのは問題の中身・👎の数・選択肢の理由の数・自由記入の件数だけ。"""
    db = load_db()
    qmap = {q["id"]: q for q in load()}
    unknown = 0
    for qid, it in db["issues"].items():
        if it["status"] != "open":
            continue
        q = qmap.get(qid)
        if not q:  # 問題IDもプレイヤー側から来る値。存在しない問題の課題は中身を出さない
            unknown += 1
            continue
        votes, reasons, comments = summarize(it)
        known = {k: v for k, v in reasons.items() if k in BOO_REASONS}
        other = sum(v for k, v in reasons.items() if k not in BOO_REASONS)
        print(json.dumps({"qid": qid, "answer": q.get("answer"), "accept": q.get("accept"), "text": texts(q),
                          "votes": votes, "reasons": known, "unknown_reasons": other, "free_text_count": len(comments),
                          "note": it.get("note", "")}, ensure_ascii=False))
    if unknown:
        print(json.dumps({"skipped_unknown_qid": unknown}, ensure_ascii=False))


if __name__ == "__main__":
    a = sys.argv[1:]
    if a[:1] == ["--set"]:
        set_status(a[1], a[2], a[3] if len(a) > 3 else "")
    elif a[:1] == ["--open"]:
        show_open()
    else:
        collect()
