"""整理中考课内实词题库并生成 data_shici.py。

核心来源：本地语文知识库《文言文一词多义106字表》（统编初中课内，例句/出处/释义照录并按文末「待核」修正）。
补充来源：仓库 wenyan/data_junior.py（部编初中文言 240 题）中的单字实词。
"""
import argparse
import collections
import json
import pathlib
import re
import sys

HERE = pathlib.Path(__file__).resolve().parent
REPO = HERE.parent
DEFAULT_KB = pathlib.Path(
    r"C:/Users/dredo/WorkBuddy AI/2026-11-11-11-18-46/初高中语文知识库/references/初高中语文-初中-文言文一词多义106字表.md"
)

GROUP_NAMES = ["A—D", "F—H", "J—M", "Q—T", "W—X", "Y—Z"]

# 106 字表之外的 44 个初中课内单字实词：(字, 拼音首字母组, 补充常见义项)
EXTRA_WORDS = [
    ("把", "A—D", ["把握、掌握", "守把、把守"]),
    ("策", "A—D", ["计策、策略", "马鞭（名词）"]),
    ("穿", "A—D", ["穿透、贯通", "穿着（衣着）"]),
    ("奔", "A—D", ["奔跑、急走", "奔向、投奔"]),
    ("恶", "A—D", ["恶劣、不好", "坏事、罪恶"]),
    ("光", "F—H", ["光亮、光明", "光荣、荣耀"]),
    ("国", "F—H", ["国家、诸侯国", "国土、疆域"]),
    ("惠", "F—H", ["仁惠、恩惠", "同「慧」，聪明（汝之不惠）"]),
    ("服", "F—H", ["衣服、服饰", "服从、信服"]),
    ("讽", "F—H", ["含蓄地暗示、劝告", "诵读（讽诵）"]),
    ("克", "J—M", ["克制、约束", "能够"]),
    ("军", "J—M", ["军队", "军营"]),
    ("困", "J—M", ["困窘、处境艰难", "困住、包围"]),
    ("念", "J—M", ["思念、想念", "念头、想法"]),
    ("苦", "J—M", ["艰苦、困苦", "愁苦、辛苦"]),
    ("兼", "J—M", ["兼顾、同时涉及", "加倍（兼程）"]),
    ("乐", "J—M", ["快乐、高兴", "乐趣"]),
    ("市", "Q—T", ["集市、市场", "交易、做买卖"]),
    ("徒", "Q—T", ["步行", "白白地、徒然"]),
    ("汤", "Q—T", ["热水、沸水", "汤羹、汤水"]),
    ("秋", "Q—T", ["秋天、秋季", "庄稼成熟"]),
    ("私", "Q—T", ["私人的、自己的", "私下、偷偷地"]),
    ("趋", "Q—T", ["趋向、归向", "小步快走"]),
    ("嗜", "Q—T", ["特殊的爱好（嗜好）"]),
    ("微", "W—X", ["微小、细微", "暗中、悄悄地"]),
    ("晓", "W—X", ["天亮、拂晓", "明白、知晓"]),
    ("谢", "W—X", ["感谢、答谢", "推辞、谢绝"]),
    ("咸", "W—X", ["咸味（与「淡」相对）"]),
    ("因", "Y—Z", ["凭借、依据", "因此、于是"]),
    ("延", "Y—Z", ["延长、延续", "延缓、推迟"]),
    ("异", "Y—Z", ["不同、差异", "奇异、特别"]),
    ("狱", "Y—Z", ["监狱、牢房", "罪案、案件"]),
    ("要", "Y—Z", ["重要、关键", "要领、要点"]),
    ("越", "Y—Z", ["越过、超越", "更加、越发"]),
    ("再", "Y—Z", ["两次", "重新、又"]),
    ("夷", "Y—Z", ["平坦", "铲平、削平"]),
    ("寓", "Y—Z", ["居住（寓居、寄寓）", "寓所、住所"]),
    ("已", "Y—Z", ["已经", "同「以」（已后典籍皆为板本）"]),
    ("与", "Y—Z", ["和、同、跟", "参与、结交"]),
    ("作", "Y—Z", ["制作、写作", "劳作、振作"]),
    ("俟", "Q—T", ["俟机（等待时机）"]),
    ("谒", "Y—Z", ["谒见、拜见（敬辞色彩）"]),
    ("谕", "Y—Z", ["谕示、告知（旧时上级对下级）", "比喻、晓谕"]),
    ("尤", "Y—Z", ["责怪、怨恨", "尤其、更加"]),
]


def normalize_source(source):
    s = source.strip()
    if s == "《论语》十二章":
        return "《〈论语〉十二章》"
    return s


def clean_mark(s):
    return re.sub(r"\s*[†‡§¶]+\s*$", "", s.strip())


def parse_kb_table(kb_path):
    text = kb_path.read_text(encoding="utf-8")
    items = collections.defaultdict(list)
    order = []
    group_of = {}
    current_group = GROUP_NAMES[0]
    row_re = re.compile(r"^\|\s*(\d+)\s*\|\s*([^\s|]+)\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|$")
    for line in text.splitlines():
        if line.startswith("## "):
            for g in GROUP_NAMES:
                if g in line:
                    current_group = g
                    break
            continue
        m = row_re.match(line)
        if not m:
            continue
        _, w, e, s, mean = m.groups()
        e, s, mean = e.strip(), normalize_source(s), clean_mark(mean)
        if w not in items:
            order.append(w)
            group_of[w] = current_group
        items[w].append([e, s, mean])
    return order, items, group_of


def apply_kb_corrections(items):
    def remove(w, e_part):
        items[w] = [r for r in items[w] if e_part not in r[0]]

    def add(w, e, s, mean):
        items[w].append([e, s, mean])

    # 文档「待核」9 处 + 同字多现歧义修正
    for r in items["当"]:
        if "咨臣以当世之事" in r[0]:
            r[2] = "当今、当代"
        if "当余之从师也" in r[0]:
            r[2] = "在……的时候"
    for r in items["命"]:
        if "天命" in r[0]:
            r[2] = "上天的意旨"
    for r in items["复"]:
        if "而问其妾曰" in r[0]:
            r[0] = "而复问其妾曰"

    remove("将", "进尽忠言")
    add("尽", "进尽忠言", "《出师表》", "全，全部")
    remove("请", "欲穷其林")
    add("穷", "欲穷其林", "《桃花源记》", "尽")
    remove("行", "静以修身")
    add("修", "静以修身", "《诫子书》", "修养")

    for r in items["鲜"]:
        if "陶后鲜有闻" in r[0]:
            r[0] = "菊之爱，陶后鲜有闻"
            r[1] = "《爱莲说》"
    for r in items["宜"]:
        if "宜乎众矣" in r[0]:
            r[2] = "当然（「宜乎」即当然）"
        if "不宜异同" in r[0]:
            r[2] = "应当，应该"

    # 「烨然若神人」加点字为「若」而非「如」，归位到「若」
    remove("如", "烨然若神人")
    add("若", "烨然若神人", "《送东阳马生序》", "像，好像")

    # 居天下之广居有两处「居」，改取单「居」句；使使句两处「使」义不同，改取单义句
    remove("居", "居天下之广居")
    add("居", "面山而居", "《愚公移山》", "居住")
    for i, r in enumerate(items["使"]):
        if "使使持节" in r[0]:
            items["使"][i] = ["上使外将兵", "《陈涉世家》", "派遣"]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--kb", default=str(DEFAULT_KB))
    args = parser.parse_args()
    kb_path = pathlib.Path(args.kb)
    if not kb_path.exists():
        raise SystemExit(f"找不到知识库文件：{kb_path}")

    sys.path.insert(0, str(REPO / "wenyan"))
    import data_junior  # noqa: E402

    q_by_word = collections.defaultdict(list)
    for row in data_junior.Q:
        w, sent, src, mean = row[0], row[1], row[2], row[3]
        q_by_word[w].append((sent, normalize_source(src), mean))

    order, items, group_of = parse_kb_table(kb_path)
    apply_kb_corrections(items)

    extra_notes = {}
    for w, g, notes in EXTRA_WORDS:
        if w in items:
            raise SystemExit(f"补充字 {w} 已在 106 字表中，请调整 EXTRA_WORDS")
        rows = q_by_word.get(w, [])
        if not rows:
            raise SystemExit(f"初中题库未找到补充字：{w}")
        order.append(w)
        group_of[w] = g
        extra_notes[w] = notes
        items[w] = [[e, s, mean] for e, s, mean in rows]
        # 给「与」「再」各补一条同课不同句的课文例句
    items["与"].append(["蹴尔而与之", "《鱼我所欲也》", "给予"])
    items["再"].append(["主人日再食", "《送东阳马生序》", "两次"])
    extra_notes["与"] = ["和、同、跟", "参与、结交"]
    extra_notes["再"] = ["重新、又"]

    bank = []
    pair_count = 0
    for w in order:
        entries = []
        seen = set()
        for e, s, m in items[w]:
            key = (e, m)
            if key in seen:
                continue
            seen.add(key)
            entries.append({"e": e, "s": s, "m": m})
            pair_count += 1
        bank.append({"w": w, "g": group_of[w], "note": extra_notes.get(w, []), "items": entries})

    assert len(bank) == 150, f"实词数量应为 150，实为 {len(bank)}"
    for entry in bank:
        w = entry["w"]
        assert len(w) == 1, w
        assert len(entry["items"]) >= 1, w
        for it in entry["items"]:
            assert w in it["e"], f"例句不含实词 {w}：{it['e']}"
            assert it["s"].startswith("《"), f"出处格式异常：{it['s']}"
            assert it["m"] and "†" not in it["m"] and "‡" not in it["m"], it

    out = HERE / "data_shici.py"
    out.write_text(
        '"""中考课内 150 个实词题库（由 prep_data.py 生成，勿手改）。\n'
        "格式：{w: 实词, g: 字母分组, note: 补充常见义项, items: [{e: 例句, s: 出处, m: 义项}]}\n"
        '"""\n\n'
        "BANK = " + json.dumps(bank, ensure_ascii=False, indent=2) + "\n"
        "\nGROUPS = " + json.dumps(GROUP_NAMES, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    print(f"已生成 {out.name}：{len(bank)} 个实词，{pair_count} 组配对")
    print("每组字数：", {g: sum(1 for b in bank if b["g"] == g) for g in GROUP_NAMES})


if __name__ == "__main__":
    main()
