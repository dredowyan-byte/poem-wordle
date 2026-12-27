# 严老师诗词名句猜猜看

仿 [chengyu-wordle](https://cheeaun.github.io/chengyu-wordle/) 做的中文猜字游戏，单文件网页，打开就能玩，不用安装。站点下有八个游戏页面（另有 `ace6.html` 攻略页）：

| 版本 | 入口 | 范围 | 机会 / 规则 |
| --- | --- | --- | --- |
| 初中版（中考） | [`index.html`](index.html) | 统编版初中课本 + 课外名句，五言 / 七言 | 五言 6 次，七言 7 次 |
| 高中版（高考） | [`gaokao.html`](gaokao.html) | 《高考必背古诗文 60 篇》，五字 / 六字 / 七字，诗词曲与文言文混排 | 五字 6 次，六字 7 次，七字 8 次 |
| 成语版 | [`chengyu.html`](chengyu.html) | 四字成语，困难 / 超难两档 | 困难 6 次，超难 7 次 |
| 逆转6知识要点 | [`ace6.html`](ace6.html) | 《逆转裁判6》流程攻略：5 章 + 特别篇 + 奖杯 | — |
| 文言文词语大挑战·初中版 | [`wenyan-junior.html`](wenyan-junior.html) | 部编版七至九年级 240 题，双人同屏抢答 | 12 回合，每题 10 秒 |
| 文言文词语大挑战·高中版 | [`wenyan-senior.html`](wenyan-senior.html) | 必修 + 选择性必修 300 题，双人同屏抢答 | 12 回合，每题 10 秒 |
| 高中文言知识点大作战 | [`wenyan-topic.html`](wenyan-topic.html) | 26 篇课文逐篇闯关，552 题，双人同屏抢答 | 每篇抽 12 题，每题 10 秒 |
| 文言实词消消乐 | [`wenyan-match.html`](wenyan-match.html) | 中考课内 150 个实词、403 组例句 ↔ 义项配对，单人配对消除 | 10 关，每关 5 对、45 秒（可调） |

所有游戏互链统一放在各页的「怎么玩」说明里（顶部标签栏只留难度、字数、剩余次数这类功能标签），页面更清爽。`ace6.html` 攻略页仍可直接访问，但游戏页不再链它。

## 玩法

- 每局随机一句古诗文，格数就是字数
- 提交后每格变色：
  - 绿 = 这个字位置正确
  - 黄 = 这个字在句中，但位置不对
  - 灰 = 这句里没有这个字
- 判定用标准 Wordle 双遍算法，重复字不会多给提示
- 字库里有若干句干扰名句，很多字能同时拼进好几句，只有一句是答案
- 可以用鼠标点字库，也可以直接用输入法打字
- **提交的必须是题库里完整的一句**。凑字凑出来的、半截的句子会被退回，不算一次机会（`VALID` 集合校验，通假写法如「来吾导夫先路」按「道」收录）
- 「求助」第二次会给篇名，点篇名直接跳去看原文（百科词条）

其他：每次打开随机一题（最近 24 句不重复）、做不出来可点「换题」、网址后加 `#daily` 可玩当天固定题目、两级求助（作者 → 篇名）、连胜统计、emoji 分享、明暗主题切换。

## 题库

| 版本 | 篇目 | 句子 |
| --- | --- | --- |
| 初中版 | 统编版初中语文（七上—九下）+ 课外名句 | 475 句（课内 385 / 课外 90，出题按 80 / 20 加权） |
| 高中版 | 高考必背古诗文 60 篇 | 1020 句（5 字 295 / 6 字 267 / 7 字 458） |

高中版只收**完整单句**。文言文篇目里从长句中间截出来的碎片（「孔子曰三人行」「而言之不详」）、只有引语标记的（「述诸小妹语曰」「因笑谓迈曰」）、叹词混入的（「呜呼盛衰之理」）、两个短句硬拼的（「六王毕四海一」「父母在不远游」「朝闻道夕死可矣」）都已剔除，共删 50 条（六字 26 条 + 五七字 24 条）。清单见 `gaokao/_clean6.py`、`gaokao/_clean57.py`。

诗、词、曲的五七言本身就是完整句，未做删改。

高中版的《短歌行》《无衣》通篇四言，凑不出 5/6/7 字的句子，未收，故为 58 篇。

## 成语版（chengyu.html）

四字成语，去掉原版的「简单模式」，只留困难，并加一档超难：

| 档位 | 题库 | 字库 | 机会 |
| --- | --- | --- | --- |
| 困难 | 1200 条常用成语（词频前 1200） | 40 字 | 6 次 |
| 超难 | 2747 条（困难档 + 词频 1200~2600 + 165 条生僻成语，2.29 倍） | 50 字 | 7 次 |

**不限用字**：猜出的黄字绿字只作线索，下一轮用哪个字都不受限制，只受次数约束（原版 hard mode 已去掉）。

**干扰项**：字库由答案字 + 几十个共享字的干扰成语组成，`buildPool()` 按「新增字最少、与池中字重叠最多、与答案共享字最多」贪心挑选。随机抽 150 题实测，池内可拼出的其他成语：困难档最少 23 / 中位 32，超难档最少 34 / 中位 54。干扰成语优先取常用题库（1200 + 2747 条），不足时从 26219 条合法成语补充，生僻条目只在几乎不新增字时才用。

生僻档里是网上流传较广的那批：惨绿少年、兰因絮果、焚膏继晷、吉光片羽、沆瀣一气、茕茕孑立、曲突徙薪、目无全牛…… 清单在 `chengyu/prep_data.py` 的 `RARE`。

其他：提交前用 26219 条成语词典校验（自己拼的字串直接退回）、提示两级（释义 → 拼音首字母）、每日一题（`#daily`）+ 随机、分档统计、emoji 分享、明暗主题、留言板、访问统计。

数据来源与再生成：

```bash
cd chengyu
pip install pypinyin
python prep_data.py --fetch   # 下载 THUOCL 词频表 + chinese-xinhua 词典，生成 idioms_data.py
python build.py               # 输出 ../chengyu.html
```

`data/` 里是下载的原始文件（约 10MB），已在 `.gitignore` 里排除；`idioms_data.py` 是筛好的结果，已提交，正常构建不需要联网。

## 严老师的文言文词语大挑战（wenyan-*.html）

双人同屏抢答：一句文言文，中间把要考的词高亮，两组各选释义。

| 版本 | 题量 | 范围 |
| --- | --- | --- |
| 初中版 | 240 题 / 33 篇 | 部编版七上—九下，含词语特殊用法与常见虚词 |
| 高中版 | 300 题 / 32 篇 | 必修上 / 下、选择性必修上 / 中 / 下，含 18 个高频虚词与课外常见实词 |

每次进入游戏重新随机抽 12 题，最近 60 题不再出现（`localStorage` 记录，与成语版一致）。玩法：12 回合，每题 10 秒。男生组按 `A S D F`，女生组按 `J K L ;`，也可以直接点选项。答对 +10 分，连击第 2 题起额外加 5/10/15/20 分；答错本组该题锁定，另一组仍可抢答；两组都错或超时则无人得分。两组选项各自独立洗牌，同题在两侧的排列不同。

题库格式 `(词, 例句, 出处, 正确释义, [干扰释义 ×3])`，`build.py` 校验：字段数、例句含该词、干扰项 3 个、四个选项不重复、出处以「《」开头、同词同句不重复。干扰项优先取该词的**其他义项**（如「顾」的「照顾 / 顾念 / 反而」），避免一眼假。

## 严老师的高中文言文知识点大作战（wenyan-topic.html）

按课文分篇的双人抢答，首页就是课文列表，点一篇进去打一局。与 `wenyan-*.html` 的区别是**按单篇课文组题**，考的是这一篇里的知识点。

| 项目 | 说明 |
| --- | --- |
| 篇目 | 26 篇，统编版高中必修上 / 下 + 选择性必修上 / 中 / 下全部文言文课文，覆盖高考必背 60 篇的文言部分（不含诗词） |
| 题量 | 552 题，重点篇目 24 题，其余 20 题 |
| 题型 | 实词、虚词、古今异义、词类活用、特殊句式、句子翻译 |

每局从当前篇目里随机抽 12 题，顺序每局不同。`localStorage` 记录做过的题号，优先抽没做过的，一轮做完后自动重置。

题库格式 `(题型, 例句, 高亮词, 正确项, [干扰项 ×3])`，按篇分组：

```python
T.append(("屈原列传", "司马迁", [
    ("实词", "屈平属草稿未定", "属", "撰写", ["属于", "嘱托", "连接"]),
    ...
]))
```

特殊句式与翻译题的高亮词留空字符串，整句展示；`build.py` 校验字段数、题型合法、干扰项 3 个、选项不重复、高亮词在句中、干扰项与答案不互为子串。

## 文言实词消消乐（wenyan-match.html）

按公众号《文言实词消消乐 · 制作步骤· 嵌入 Word / PPT 完全指南》复刻的单人配对消除游戏，面向中考课内实词复习，深蓝标题栏 + 米黄纸质背景 + 金色强调，单文件离线可双击投屏。

- **题库**：以本地语文知识库「初中文言文一词多义 106 字表」为核心（原文文末标注的 9 处错漏已修正，串行到「如」「将」「请」「行」下的例句已归位），再从 `wenyan/data_junior.py` 补入 44 个初中课内单字实词，共 **150 个实词、403 组配对**，例句均标注统编初中课文出处，红字高亮加点实词。
- **玩法**：左栏义项卡、右栏例句卡（先点哪边都可以），同配对即绿色淡出消除，配错抖动报错并记入错题。默认 10 关，每关随机 5 对、45 秒；每关左卡义项文本与右栏例句互不相同，保证配对无歧义。通关判断用 `done >= G.pairs.length`。
- **计分**：每对基础 +10 分，连击额外加 `min(20, (连击-1)×2)` 分，过关奖励剩余秒数 ×1 分；连击 ≥2 弹出连击提示。时间到自动进入下一关，未配完的对子全部记入错题。
- **音乐音效**：Web Audio 实时合成五声音阶（C D E G A）古筝风拨弦 + 低音鼓点，约 380ms 一音；配对铃音随连击升调，另有点选、答错、过关、通关音效；顶部按钮一键开关。
- **错题讲评**：独立全屏页面逐题展示，正确义项（绿色）与误选义项（红色划掉，含误选次数/超时次数）对比，下方列同词其他例句义项与补充义项辨析；支持键盘 ← → 翻页、Esc 返回。「打印讲评讲义」生成含姓名/日期栏和笔记横线的 A4 打印版。
- **覆盖全部实词的练习方式**：除经典全库随机 10 关外，提供按拼音首字母分 6 组的分组练习、localStorage 错题本「错题重练」（错题重练答对自动移出错题本）和首页「错题本讲评」。普通模式优先抽本机未练过的配对（`localStorage` 记录已练配对）。

数据与构建：

```bash
# 可选：知识库 106 表或初中题库变动时重新整理题库（会写 data_shici.py）
python wenyan-match/prep_data.py --kb "<知识库>/references/初高中语文-初中-文言文一词多义106字表.md"
# 日常构建：校验题库字段、例句含实词、DOM id 引用与 node --check 后输出 ../wenyan-match.html
python wenyan-match/build.py
```

## 目录结构

```
index.html            初中版（构建产物）
gaokao.html           高中版（构建产物）
chengyu.html          成语版（构建产物）
wenyan-junior.html    文言版·初中（构建产物）
wenyan-senior.html    文言版·高中（构建产物）
wenyan-topic.html     高中文言知识点大作战（构建产物）
wenyan-match.html     文言实词消消乐（构建产物）
junior/               初中版源码
  poems_data.py       题库：(篇名, 作者, 朝代, [句子...])
  template.html       页面模板，含 __POEMS__ / __PINYIN__ 占位符
  build.py            校验字数 + 生成拼音 + 注入模板
gaokao/               高中版源码（结构同上，题库多一个「文体」字段）
chengyu/              成语版源码
  prep_data.py        从词频表 + 词典筛出两档题库，写 idioms_data.py
  idioms_data.py      生成产物：HARD / SUPER / DICT / PY / CHARPY / VALID
  template.html       页面模板
  build.py            校验题库 + 注入模板
wenyan/               文言版源码（两版共用模板）
  data_junior.py      初中题库：(词, 例句, 出处, 释义, [干扰 ×3])
  data_senior.py      高中题库（格式同上）
  template.html       对战页模板，含 __DATA__ / __LEVEL__ / __OTHER_LINK__ 占位符
  build.py            校验题库 + 一次构建两个页面
wenyan-topic/         知识点大作战源码
  data_topics.py      按篇分组的题库：(题型, 例句, 高亮词, 答案, [干扰 ×3])
  template.html       首页选课文 + 对战页模板，含 __DATA__ 占位符
  build.py            校验题库 + 注入模板
wenyan-match/         文言实词消消乐源码
  prep_data.py        从知识库 106 字表 + 初中题库生成 data_shici.py
  data_shici.py       150 个实词、403 组配对题库（已提交，日常构建无需知识库）
  template.html       游戏 + 全屏讲评 + 打印讲义模板，含 __DATA__ 占位符
  build.py            校验题库 / DOM id / JS 语法 + 注入模板
```

## 本地构建

网页是单文件产物，无需服务器，双击 `index.html` 即可。改题库后重新生成：

```bash
pip install pypinyin
cd junior && python build.py     # 输出 ../index.html
cd ../gaokao && python build.py  # 输出 ../gaokao.html
cd ../chengyu && python build.py # 输出 ../chengyu.html
cd ../wenyan && python build.py  # 输出 ../wenyan-junior.html 与 ../wenyan-senior.html
cd ../wenyan-topic && python build.py  # 输出 ../wenyan-topic.html
cd ../wenyan-match && python build.py  # 输出 ../wenyan-match.html
```

构建时会打印不合规的句子（字数不符或含标点），直接跳过。

## 访问统计

页面默认**不加载任何第三方脚本**。要统计访问量，二选一：

**1. GoatCounter（推荐，免费，有面板 + 可在页面显示数字）**

1. 到 https://www.goatcounter.com/signup 注册，选一个站点代码（例如 `dredowyan`）
2. 三个模板（`junior/`、`gaokao/`、`chengyu/`）里的 `const STATS_CODE` 填成站点代码，现已填 `dredowyan`
3. 重新 build 并推送，页面底部就会出现「N 次开局」，面板在 `https://dredowyan.goatcounter.com`

统计不用 cookie，只记路径 / 来源 / 国家，不存 IP。

**2. Cloudflare Web Analytics（要完整报表：来源、地区、路径）**

在 Cloudflare 后台 Web Analytics 里添加站点 `dredowyan-byte.github.io`（不需要改 DNS），把拿到的 `<script>` 粘到各模板的 `</body>` 前，重新 build。

> GitHub 仓库自带的 Insights → Traffic 只统计 github.com 上的仓库页面，不统计 Pages 站点，看不到玩家人数。

## 留言板

留言存在 Supabase（免费额度足够），不填配置时入口不显示。

1. 注册 https://supabase.com ，新建 project（区域选 Singapore / Tokyo，国内访问相对快）
2. 左侧 SQL Editor → New query → 粘贴 `supabase/schema.sql` 全文 → Run
3. Project Settings → API Keys，复制 `Project URL` 和公钥——新版控制台叫 **Publishable key**（`sb_publishable_...`），旧版叫 **anon public**（`eyJ...` 开头的 JWT），两个都能用
4. 把这两个值填进三个模板（`junior/`、`gaokao/`、`chengyu/`）：

```js
const GUEST = {
  url: "https://xxxxxxxx.supabase.co",
  key: "sb_publishable_xxxxxxxx"
};
```

5. 重新 build 并推送

`anon` / publishable key 是公开密钥，设计上就放在前端，安全性由 RLS 保证：`schema.sql` 只开放了 `select` 和 `insert`，前端拿不到改和删的能力。删留言去 Supabase 的 Table Editor。

`schema.sql` 末尾那三条 `grant` 别删：Supabase 新项目默认不把新建表的权限给 `anon`，少了它会报 `permission denied for table messages`，表现是留言一直「加载失败」。

防刷手段：昵称 20 字 / 正文 200 字上限（数据库 CHECK 约束兜底）、表单蜜罐字段、同一浏览器 30 秒内只能发一条。

注意 Supabase 免费项目连续 7 天无请求会暂停，重新打开控制台点一下恢复即可。

## 许可

代码 MIT。诗句均为公有领域作品。
