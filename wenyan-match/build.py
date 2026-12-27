# -*- coding: utf-8 -*-
"""构建《文言实词消消乐》单文件页面。

用法：python build.py → 输出 ../wenyan-match.html
校验：题库字段与例句含字、DOM id 引用命中、node --check JS 语法。
"""
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from data_shici import BANK, GROUPS  # noqa: E402
from data_hs import HS_BANK, HS_GROUP  # noqa: E402


def _check_bank(bank, label, allow_groups):
    errs = []
    words = set()
    total_pairs = 0
    for b in bank:
        if set(b.keys()) < {"w", "g", "note", "items"}:
            errs.append(f"[{label}] 词条缺字段：{b.get('w')}")
            continue
        w = b["w"]
        if len(w) != 1:
            errs.append(f"[{label}] 实词非单字：{w}")
        if w in words:
            errs.append(f"[{label}] 实词重复：{w}")
        words.add(w)
        if b["g"] not in allow_groups:
            errs.append(f"[{label}] {w} 分组非法：{b['g']}")
        if not b["items"]:
            errs.append(f"[{label}] {w} 无例句")
        seen = set()
        for it in b["items"]:
            if set(it.keys()) != {"e", "s", "m"}:
                errs.append(f"[{label}] {w} 三元组字段错误：{it}")
                continue
            e, s, m = it["e"], it["s"], it["m"]
            if not e or not s or not m:
                errs.append(f"[{label}] {w} 有空字段：{it}")
            if w not in e:
                errs.append(f"[{label}] 例句不含实词「{w}」：{e}")
            if not s.startswith("《"):
                errs.append(f"[{label}] {w} 出处非书名号：{s}")
            key = (w, e, m)
            if key in seen:
                errs.append(f"[{label}] {w} 重复配对：{e} / {m}")
            seen.add(key)
            total_pairs += 1
    return errs, total_pairs, words


def check_data():
    errs1, p1, w1 = _check_bank(BANK, "中考", GROUPS)
    errs2, p2, w2 = _check_bank(HS_BANK, "高中", [HS_GROUP])
    errs = errs1 + errs2
    if len(BANK) != 150:
        errs.append(f"中考实词数应为 150，实为 {len(BANK)}")
    if len(HS_BANK) != 50:
        errs.append(f"高中实词数应为 50，实为 {len(HS_BANK)}")
    overlap = w1 & w2
    if overlap:
        errs.append(f"高中扩展词与中考词重叠：{sorted(overlap)}")
    total_pairs = p1 + p2
    if total_pairs < 550:
        errs.append(f"困难版配对总数过少：{total_pairs}")
    return errs, p1, p2


def check_dom_and_js(html):
    errs = []
    ids = set(re.findall(r'id="([^"]+)"', html))
    scripts = re.findall(r"<script>(.*?)</script>", html, flags=re.S)
    if len(scripts) != 1:
        errs.append(f"内联 script 数量异常：{len(scripts)}")
        return errs
    js = scripts[0]
    ref_ids = set(re.findall(r'\$\("([A-Za-z0-9_-]+)"\)', js))
    ref_ids |= set(re.findall(r'getElementById\("([A-Za-z0-9_-]+)"\)', js))
    missing = sorted(ref_ids - ids)
    if missing:
        errs.append("JS 引用了不存在的 DOM id：" + ", ".join(missing))

    node = shutil.which("node")
    if node:
        fd, tmp = tempfile.mkstemp(suffix=".js")
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as f:
                f.write(js)
            proc = subprocess.run([node, "--check", tmp], capture_output=True, text=True)
            if proc.returncode != 0:
                errs.append("node --check 未通过：\n" + proc.stderr)
        finally:
            try:
                os.remove(tmp)
            except OSError:
                pass
    else:
        errs.append("未找到 node，无法执行 JS 语法检查")
    return errs


def main():
    errs, p1, p2 = check_data()
    tpl_path = os.path.join(HERE, "template.html")
    tpl = io.open(tpl_path, encoding="utf-8").read()
    data_json = json.dumps(BANK, ensure_ascii=False, separators=(",", ":"))
    hs_json = json.dumps(HS_BANK, ensure_ascii=False, separators=(",", ":"))
    html = tpl.replace("__DATA__", data_json).replace("__HS_DATA__", hs_json)
    for token in ("__DATA__", "__HS_DATA__"):
        if token in html:
            errs.append(f"模板占位符 {token} 未完全替换")
    errs.extend(check_dom_and_js(html))

    if errs:
        print("构建校验未通过：")
        for e in errs:
            print("  -", e)
        sys.exit(1)

    out = os.path.join(HERE, "..", "wenyan-match.html")
    with io.open(out, "w", encoding="utf-8") as f:
        f.write(html)
    print(f"OK  标准版 {len(BANK)} 实词 / {p1} 对；困难版 {len(BANK) + len(HS_BANK)} 实词 / {p1 + p2} 对 → {os.path.normpath(out)}")
    print(f"    体积 {len(html.encode('utf-8')) / 1024:.1f} KB（JS 语法、DOM 引用、题库校验全部通过）")


if __name__ == "__main__":
    main()
