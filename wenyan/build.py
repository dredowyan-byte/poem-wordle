# -*- coding: utf-8 -*-
"""构建脚本：校验题库并注入模板，输出初中版 / 高中版单文件网页。"""
import json
import sys
from pathlib import Path

from data_junior import Q as JUNIOR
from data_senior import Q as SENIOR

ROOT = Path(__file__).parent
TPL = ROOT / "template.html"

TARGETS = {
    "junior": dict(
        data=JUNIOR, level="初中版", out="wenyan-junior.html",
        other_link="wenyan-senior.html", other_name="高中版 · 文言文词语大挑战",
    ),
    "senior": dict(
        data=SENIOR, level="高中版", out="wenyan-senior.html",
        other_link="wenyan-junior.html", other_name="初中版 · 文言文词语大挑战",
    ),
}


def check(name, data):
    problems = []
    seen = set()
    for i, item in enumerate(data):
        if len(item) != 5:
            problems.append(f"{name} #{i + 1} 字段数不是 5")
            continue
        w, s, src, a, ds = item
        if w not in s:
            problems.append(f"{name} #{i + 1} 句子不含「{w}」：{s}")
        if len(ds) != 3:
            problems.append(f"{name} #{i + 1}「{w}」干扰项不是 3 个")
        opts = [a] + list(ds)
        if len(set(opts)) != 4:
            problems.append(f"{name} #{i + 1}「{w}」选项有重复：{opts}")
        if not src.startswith("《"):
            problems.append(f"{name} #{i + 1}「{w}」出处格式异常：{src}")
        key = (w, s)
        if key in seen:
            problems.append(f"{name} #{i + 1}「{w}」与前面的题重复（同词同句）")
        seen.add(key)
    return problems


def main():
    problems = check("初中", JUNIOR) + check("高中", SENIOR)
    if problems:
        print("[ERROR] 题库校验未通过：")
        for p in problems[:40]:
            print("   ", p)
        return 1

    tpl = TPL.read_text(encoding="utf-8")
    for key, cfg in TARGETS.items():
        data = [
            {"w": w, "s": s, "src": src, "a": a, "opts": [a] + list(ds)}
            for w, s, src, a, ds in cfg["data"]
        ]
        html = (tpl
                .replace("__DATA__", json.dumps(data, ensure_ascii=False, separators=(",", ":")))
                .replace("__LEVEL__", cfg["level"])
                .replace("__OTHER_LINK__", cfg["other_link"])
                .replace("__OTHER_NAME__", cfg["other_name"]))
        out = ROOT.parent / cfg["out"]
        out.write_text(html, encoding="utf-8")
        print(f"{cfg['level']}：{len(data)} 题 -> {out.name}（{out.stat().st_size / 1024:.0f} KB）")
    return 0


if __name__ == "__main__":
    sys.exit(main())
