# -*- coding: utf-8 -*-
"""构建《严老师的虚词消消乐》单文件页面。

用法：python build.py → 输出 ../xuci-match.html
校验：24 虚词（覆盖高考 18 词 + 6 个初中补充虚词）、字段、例句含目标字且仅出现 1 次（高亮唯一）、
      书名号出处、无重复配对、DOM id 引用命中、node --check JS 语法。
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
from data_xuci import BANK, GROUPS  # noqa: E402

GK18 = set("而何乎乃其且若所为焉也以因于与则者之")


def check_data():
    errs = []
    if len(BANK) != 24:
        errs.append(f"虚词数应为 24，实为 {len(BANK)}")
    words = set()
    total_pairs = 0
    for b in BANK:
        if set(b.keys()) < {"w", "g", "note", "items"}:
            errs.append(f"词条缺字段：{b.get('w')}")
            continue
        w = b["w"]
        if len(w) != 1:
            errs.append(f"虚词非单字：{w}")
        if w in words:
            errs.append(f"虚词重复：{w}")
        words.add(w)
        if b["g"] not in GROUPS:
            errs.append(f"{w} 分组非法：{b['g']}")
        if not b["items"]:
            errs.append(f"{w} 无例句")
        seen = set()
        for it in b["items"]:
            if set(it.keys()) != {"e", "s", "m"}:
                errs.append(f"{w} 三元组字段错误：{it}")
                continue
            e, s, m = it["e"], it["s"], it["m"]
            if not e or not s or not m:
                errs.append(f"{w} 有空字段：{it}")
            if e.count(w) != 1:
                errs.append(f"{w} 例句含目标虚词次数非 1（{e.count(w)} 次）：{e}")
            if not s.startswith("《") or "》" not in s:
                errs.append(f"{w} 出处非书名号：{s}")
            key = (w, e, m)
            if key in seen:
                errs.append(f"{w} 重复配对：{e} / {m}")
            seen.add(key)
            total_pairs += 1
    missing_gk = GK18 - words
    if missing_gk:
        errs.append(f"高考 18 虚词未覆盖：{sorted(missing_gk)}")
    if total_pairs < 140:
        errs.append(f"配对总数过少：{total_pairs}")
    return errs, total_pairs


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
    # 检查 __DATA__ 占位符是否已替换干净
    if "__DATA__" in html:
        errs.append("模板占位符 __DATA__ 未替换")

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
    errs, total_pairs = check_data()
    tpl_path = os.path.join(HERE, "template.html")
    tpl = io.open(tpl_path, encoding="utf-8").read()
    data_json = json.dumps(BANK, ensure_ascii=False, separators=(",", ":"))
    html = tpl.replace("__DATA__", data_json)
    errs.extend(check_dom_and_js(html))

    if errs:
        print("构建校验未通过：")
        for e in errs:
            print("  -", e)
        sys.exit(1)

    out = os.path.join(HERE, "..", "xuci-match.html")
    with io.open(out, "w", encoding="utf-8") as f:
        f.write(html)
    print(f"OK  {len(BANK)} 虚词 / {total_pairs} 组配对（高考18+初中补充6）→ {os.path.normpath(out)}")
    print(f"    体积 {len(html.encode('utf-8')) / 1024:.1f} KB（JS 语法、DOM 引用、题库校验全部通过）")


if __name__ == "__main__":
    main()
