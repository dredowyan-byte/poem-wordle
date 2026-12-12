# -*- coding: utf-8 -*-
"""构建《严老师的高中文言文知识点大作战》单文件页面。

用法：python build.py  →  输出 ../wenyan-topic.html
"""

import io
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from data_topics import T  # noqa: E402

KINDS = {"实词", "虚词", "古今异义", "词类活用", "特殊句式", "翻译"}
MIN_PER_TOPIC = 12


def check():
    errs = []
    names = set()
    for name, author, qs in T:
        if name in names:
            errs.append(f"篇名重复：{name}")
        names.add(name)
        if len(qs) < MIN_PER_TOPIC:
            errs.append(f"{name}：只有 {len(qs)} 题，少于 {MIN_PER_TOPIC}")
        for i, item in enumerate(qs, 1):
            tag = f"{name} 第 {i} 题"
            if len(item) != 5:
                errs.append(f"{tag}：字段数 {len(item)}，应为 5")
                continue
            kind, sent, word, ans, ds = item
            if kind not in KINDS:
                errs.append(f"{tag}：未知题型 {kind}")
            if not sent or not ans:
                errs.append(f"{tag}：例句或答案为空")
            if len(ds) != 3:
                errs.append(f"{tag}：干扰项 {len(ds)} 个，应为 3")
            if len({ans, *ds}) != 4:
                errs.append(f"{tag}：选项有重复")
            if kind in ("特殊句式", "翻译"):
                if word:
                    errs.append(f"{tag}：{kind} 题的高亮词应为空")
            else:
                if not word:
                    errs.append(f"{tag}：{kind} 题缺少高亮词")
                elif word not in sent:
                    errs.append(f"{tag}：高亮词「{word}」不在例句中")
            # 干扰项与答案互为子串，容易让选对的被判错
            for d in ds:
                if d and (ans in d or d in ans):
                    errs.append(f"{tag}：干扰项「{d}」与答案「{ans}」语义重叠")
    return errs


def payload():
    out = []
    for name, author, qs in T:
        items = []
        for kind, sent, word, ans, ds in qs:
            items.append({
                "k": kind,
                "s": sent,
                "w": word,
                "a": ans,
                "opts": [ans, *ds],
            })
        out.append({"t": name, "a": author, "q": items})
    return out


def main():
    errs = check()
    if errs:
        print("题库校验未通过：")
        for e in errs:
            print("  -", e)
        sys.exit(1)

    here = os.path.dirname(os.path.abspath(__file__))
    tpl = io.open(os.path.join(here, "template.html"), encoding="utf-8").read()
    data = json.dumps(payload(), ensure_ascii=False, separators=(",", ":"))
    html = tpl.replace("__DATA__", data)

    out = os.path.join(here, "..", "wenyan-topic.html")
    io.open(out, "w", encoding="utf-8").write(html)

    total = sum(len(q) for _, _, q in T)
    print(f"OK  {len(T)} 篇 / {total} 题 → {os.path.normpath(out)}")
    print(f"    体积 {len(html.encode('utf-8')) / 1024:.1f} KB")
    for name, _, qs in T:
        print(f"    {name:<24}{len(qs):>3} 题")


if __name__ == "__main__":
    main()
