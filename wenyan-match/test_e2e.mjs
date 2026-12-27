// 文言实词消消乐端到端测试：Node 原生 http/WebSocket + Edge headless CDP，零第三方依赖。
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "..");
const edgeCandidates = [
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
];
const edgePath = edgeCandidates.find((p) => fs.existsSync(p));
if (!edgePath) throw new Error("未找到本机 Edge/Chrome 浏览器");

const mime = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css" };
const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
  const rel = urlPath === "/" ? "wenyan-match.html" : urlPath.slice(1);
  const full = path.resolve(repo, rel);
  if (!full.startsWith(repo) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
    res.writeHead(404); res.end("not found"); return;
  }
  res.writeHead(200, { "Content-Type": mime[path.extname(full)] || "application/octet-stream" });
  fs.createReadStream(full).pipe(res);
});

await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const port = server.address().port;
const debugPort = 9345 + Math.floor(Math.random() * 400);
const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), "shici-edge-"));
const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "shici-shots-"));

const edge = spawn(edgePath, [
  "--headless=new", "--disable-gpu", "--no-sandbox", "--mute-audio",
  `--remote-debugging-port=${debugPort}`, `--user-data-dir=${profileDir}`,
  "--window-size=1440,960", "about:blank",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let wsUrl = null;
for (let i = 0; i < 60; i++) {
  try {
    const r = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
    const list = await r.json();
    const page = list.find((t) => t.type === "page");
    if (page) { wsUrl = page.webSocketDebuggerUrl; break; }
  } catch {}
  await sleep(250);
}
if (!wsUrl) { edge.kill(); server.close(); throw new Error("Edge CDP 未就绪"); }

const ws = new WebSocket(wsUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let nextId = 1;
const pending = new Map();
const pageErrors = [];
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
  } else if (msg.method === "Runtime.exceptionThrown") {
    pageErrors.push(JSON.stringify(msg.params.exceptionDetails).slice(0, 500));
  } else if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") {
    pageErrors.push(JSON.stringify(msg.params.args).slice(0, 400));
  }
};
function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}
async function ev(expression) {
  const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error("页面执行异常: " + JSON.stringify(r.exceptionDetails).slice(0, 600));
  return r.result.value;
}
function assert(cond, msg) {
  if (!cond) throw new Error("断言失败: " + msg);
  console.log("PASS  " + msg);
}
async function screenshot(name) {
  const r = await send("Page.captureScreenshot", { format: "png" });
  const file = path.join(outDir, name + ".png");
  fs.writeFileSync(file, Buffer.from(r.data, "base64"));
  console.log("SHOT  " + file);
}

try {
  await send("Runtime.enable");
  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 960, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: `http://127.0.0.1:${port}/wenyan-match.html` });
  await sleep(900);

  assert(await ev("BANK.length === 150 && PAIRS.length === 403"), "题库加载 150 实词 / 403 配对");
  assert(await ev("document.getElementById('screen-home').style.display !== 'none'"), "首页默认显示");
  assert(await ev("document.title === '严老师的实词消消乐' && document.querySelector('.brand-title').textContent === '严老师的实词消消乐'"), "页面标题与顶部标题为「严老师的实词消消乐」");
  await screenshot("01-home");

  const linksOk = await ev(`(async () => {
    const pages = ['index.html','gaokao.html','chengyu.html','wenyan-junior.html','wenyan-senior.html','wenyan-topic.html'];
    for (const p of pages) {
      const t = await (await fetch(p)).text();
      if (!t.includes('href="wenyan-match.html"')) return false;
    }
    const homeHtml = document.querySelector('.rules-links').innerHTML;
    return pages.every(p => homeHtml.includes('href="' + p + '"'));
  })()`);
  assert(linksOk, "6 个现有游戏页与本页「其他游戏」双向互链全部生效");

  const musicBefore = await ev("G.musicOn");
  await ev(`document.getElementById('btn-music').click()`);
  assert(await ev("G.musicOn") === !musicBefore, "顶部音乐一键开关生效");
  await ev(`document.getElementById('btn-music').click()`);

  // 开始经典 10 关
  await ev(`document.getElementById('btn-start-random').click()`);
  await sleep(200);
  assert(await ev("G.level === 1 && G.totalLevels === 10 && G.pairs.length === 5"), "默认第 1/10 关、每关 5 对");
  assert(await ev("new Set(G.pairs.map(p=>p.m)).size === 5 && new Set(G.pairs.map(p=>p.e)).size === 5"), "本关左卡义项与右栏例句互不重复");
  assert(await ev(`document.querySelectorAll('#meaning-list .match-card').length === 5 && document.querySelectorAll('#sentence-list .hl').length >= 5`), "左右各 5 张卡且例句红字高亮实词");
  await screenshot("02-play");

  // 故意配错两次（同一题多次错聚合）
  const wrongInfo = await ev(`(() => {
    const mEl = document.querySelector('#meaning-list .match-card');
    const sEl = Array.from(document.querySelectorAll('#sentence-list .match-card')).find(el => el.dataset.key !== mEl.dataset.key);
    window.__wrongMKey = mEl.dataset.key; window.__wrongSKey = sEl.dataset.key; window.__wrongMText = mEl.textContent;
    mEl.click(); sEl.click();
    return { lockedNow: G.locked, wrongClass: mEl.classList.contains('wrong') };
  })()`);
  assert(wrongInfo.lockedNow && wrongInfo.wrongClass, "配错立即抖动标红并短暂锁板");
  await sleep(560);
  assert(await ev("G.combo === 0 && G.errors.size === 1"), "配错连击清零并进入错题聚合表");

  await ev(`(() => {
    document.querySelector('#meaning-list .match-card[data-key="' + window.__wrongMKey + '"]').click();
    document.querySelector('#sentence-list .match-card[data-key="' + window.__wrongSKey + '"]').click();
  })()`);
  await sleep(560);
  assert(await ev("G.errors.size === 1 && Array.from(G.errors.values())[0].wrongCount === 2"), "同一题错两次合并为一条且计数为 2");
  assert(await ev("Object.keys(JSON.parse(localStorage.getItem('shiciMatch.wrongBook.v1'))).length === 1"), "错题已持久化到 localStorage 错题本");

  // 配对本关剩余全部对子，验证连击弹窗与通关
  const comboToastSeen = await ev(`(async () => {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const keys = G.pairs.map(p => p.key);
    for (const k of keys) {
      const m = document.querySelector('#meaning-list .match-card[data-key="' + k + '"]');
      const s = document.querySelector('#sentence-list .match-card[data-key="' + k + '"]');
      if (m && s && !m.classList.contains('matched')) { m.click(); s.click(); }
      await sleep(30);
    }
    return { levelOver: G.levelOver, bannerShown: document.getElementById('level-banner').classList.contains('show'), done: G.done, len: G.pairs.length };
  })()`);
  assert(comboToastSeen.levelOver && comboToastSeen.bannerShown && comboToastSeen.done === comboToastSeen.len, "动态 done >= G.pairs.length 触发过关横幅");

  await ev(`advanceLevel()`);
  assert(await ev("G.level === 2 && G.levelOver === false && G.done === 0"), "进入第 2 关并正确重置状态");

  // 触发超时，未配完记入错题
  await ev(`onTimeout()`);
  assert(await ev("G.levelOver === true && G.pairs.every(p => G.errors.has(p.key) || G.errors.get(p.key))"), "超时后本关未配完对子全部记入错题");
  assert(await ev("Array.from(G.errors.values()).some(r => r.timeoutCount > 0)"), "超时错误单独记录 timeoutCount");

  // 跑完剩余关卡
  await ev(`advanceLevel()`);
  for (let lv = 3; lv <= 10; lv++) {
    const cur = await ev(`(async () => {
      for (const p of G.pairs) {
        const m = document.querySelector('#meaning-list .match-card[data-key="' + p.key + '"]');
        const s = document.querySelector('#sentence-list .match-card[data-key="' + p.key + '"]');
        if (m && s) { m.click(); s.click(); }
      }
      return { lv: G.level, done: G.done, len: G.pairs.length };
    })()`);
    assert(cur.lv === lv && cur.done === cur.len, `第 ${lv} 关全部配对完成`);
    if (lv < 10) {
      await ev(`advanceLevel()`);
    }
  }
  await ev(`advanceLevel()`);
  await sleep(200);
  assert(await ev("G.finished === true && document.getElementById('screen-result').style.display !== 'none'"), "10 关后进入结算页");
  const errCount = await ev("G.errors.size");
  assert(errCount >= 2 && await ev("Number(document.getElementById('res-wrong').textContent)") === errCount, `结算页去重错题数为 ${errCount}`);
  await screenshot("03-result");

  // 错题讲评
  await ev(`document.getElementById('btn-review').click()`);
  await sleep(150);
  assert(await ev(`document.getElementById('review-screen').classList.contains('open')`), "打开独立全屏错题讲评页");
  assert(await ev(`document.querySelectorAll('#rv-wrong-list .bad-m').length > 0 && document.getElementById('rv-correct-meaning').textContent.length > 0`), "讲评页正确义项与误选红字对比渲染正常");
  await screenshot("04-review");

  await ev(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }))`);
  assert(await ev("G.reviewIndex === 1"), "键盘 → 翻下一题");
  await ev(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }))`);
  assert(await ev("G.reviewIndex === 0"), "键盘 ← 回上一题");

  const printOk = await ev(`(() => {
    window.__printed = false; window.print = () => { window.__printed = true; };
    document.getElementById('btn-print-review').click();
    return window.__printed && document.querySelectorAll('#print-sheet .pr-item').length === G.reviewList.length && document.querySelectorAll('#print-sheet .pr-lines div').length === G.reviewList.length * 2;
  })()`);
  assert(printOk, "打印讲义生成姓名/日期栏、每题 2 行笔记横线并调用打印");

  await ev(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))`);
  assert(await ev(`!document.getElementById('review-screen').classList.contains('open')`), "Esc 关闭讲评页返回结算");

  // 错题重练模式
  await ev(`document.getElementById('btn-back-home').click()`);
  await ev(`document.getElementById('btn-start-wrong').click()`);
  await sleep(150);
  assert(await ev("G.mode === 'wrong' && G.pairs.length >= 1"), "错题重练模式按错题数量动态开局");
  const bookBefore = await ev("Object.keys(G.wrongBook).length");
  await ev(`(() => {
    const k = G.pairs[0].key;
    document.querySelector('#meaning-list .match-card[data-key="' + k + '"]').click();
    document.querySelector('#sentence-list .match-card[data-key="' + k + '"]').click();
  })()`);
  const bookAfter = await ev("Object.keys(G.wrongBook).length");
  assert(bookAfter === bookBefore - 1, "错题重练答对后自动从持久错题本移除");

  // 分组模式与暂停
  await ev(`quitToHome()`);
  await ev(`document.querySelector('.group-btn[data-group="W—X"]').click()`);
  await sleep(120);
  assert(await ev(`G.mode === 'group' && G.group === 'W—X' && G.pairs.every(p => p.g === 'W—X')`), "分组地毯式仅抽所选字母组的实词");
  await ev(`document.getElementById('btn-pause').click()`);
  assert(await ev(`G.paused === true && document.getElementById('pause-modal').classList.contains('open')`), "暂停弹窗与倒计时锁定正常");
  await ev(`document.getElementById('btn-resume').click()`);
  assert(await ev("G.paused === false"), "恢复游戏正常");

  // ===== 困难版（高中 +50 词、固定 30 秒）=====
  await ev(`quitToHome()`);
  await ev(`(() => {
    const sel = document.getElementById('opt-time-limit');
    sel.value = '60';
    sel.dispatchEvent(new Event('change'));
  })()`);
  assert(await ev("G.normalTimeLimit === 60"), "标准版自定义限时 60 秒已记录");

  await ev(`document.getElementById('btn-diff-hard').click()`);
  const hardHome = await ev(`({
    diff: G.difficulty,
    words: activeBank().length,
    pairs: PAIRS.length,
    hsWords: HS_BANK.length,
    statWords: document.getElementById('stat-words').textContent,
    statPairs: document.getElementById('stat-pairs').textContent,
    selDisabled: document.getElementById('opt-time-limit').disabled,
    selVal: document.getElementById('opt-time-limit').value,
    hintShown: document.getElementById('time-limit-hint').style.display !== 'none',
    groupBtns: document.querySelectorAll('.group-btn').length,
    hasHsGroup: !!document.querySelector('.group-btn[data-group="高中"]'),
    overlap: BANK.some(b => HS_BANK.some(h => h.w === b.w)),
    hasBothPool: PAIRS.some(p => p.g === '高中') && PAIRS.some(p => p.g !== '高中'),
  })`);
  assert(hardHome.diff === "hard" && hardHome.words === 200 && hardHome.hsWords === 50 && !hardHome.overlap, "困难版题库为 200 词（150+50，零重叠）");
  assert(hardHome.pairs === 566 && hardHome.statWords === "200" && hardHome.statPairs === "566", "困难版 566 组配对且首页统计同步");
  assert(hardHome.selDisabled && hardHome.selVal === "30" && hardHome.hintShown, "困难版限时选择器锁定为 30 秒不可调");
  assert(hardHome.groupBtns === 7 && hardHome.hasHsGroup && hardHome.hasBothPool, "困难版出现「高中实词」专练按钮且总池含高中与中考配对");
  await screenshot("05-home-hard");

  await ev(`document.querySelector('.group-btn[data-group="高中"]').click()`);
  await sleep(250);
  const hsRun = await ev(`({
    mode: G.mode, group: G.group, timeLimit: G.timeLimit,
    timeLeftOk: G.timeLeft > 25 && G.timeLeft <= 30,
    timerText: Number(document.getElementById('timer-val').textContent),
    allHs: G.pairs.every(p => p.g === '高中'),
    savedHardSeen: (JSON.parse(localStorage.getItem('shiciMatch.seenHard.v1') || '[]')).length,
  })`);
  assert(hsRun.mode === "group" && hsRun.group === "高中" && hsRun.allHs, "困难版「高中实词」专练只抽高中 50 词");
  assert(hsRun.timeLimit === 30 && hsRun.timeLeftOk && hsRun.timerText >= 28 && hsRun.timerText <= 30, `困难版每关倒计时从 30 秒启动（当前显示 ${hsRun.timerText} 秒）`);
  assert(hsRun.savedHardSeen > 0, "困难版已练进度独立写入 shiciMatch.seenHard.v1");
  await screenshot("06-hard-play");

  // 随机 10 关困难模式同样强制 30 秒
  await ev(`quitToHome()`);
  await ev(`document.getElementById('btn-start-random').click()`);
  await sleep(150);
  assert(await ev("G.timeLimit === 30 && G.pairsPerLevel === 5"), "困难版经典 10 关同样固定每关 30 秒");

  // 刷新后保持困难版设置
  await send("Page.navigate", { url: `http://127.0.0.1:${port}/wenyan-match.html` });
  await sleep(900);
  assert(await ev("G.difficulty === 'hard' && G.timeLimit !== undefined && document.getElementById('opt-time-limit').disabled && document.getElementById('opt-time-limit').value === '30'"), "刷新后保持困难版与 30 秒锁定");

  // 切回标准版恢复 150 词与先前设置的 60 秒
  await ev(`document.getElementById('btn-diff-normal').click()`);
  const backNormal = await ev(`({
    diff: G.difficulty,
    words: activeBank().length,
    pairs: PAIRS.length,
    selDisabled: document.getElementById('opt-time-limit').disabled,
    selVal: document.getElementById('opt-time-limit').value,
    groupBtns: document.querySelectorAll('.group-btn').length,
  })`);
  assert(backNormal.diff === "normal" && backNormal.words === 150 && backNormal.pairs === 403 && backNormal.groupBtns === 6, "切回标准版恢复 150 词 / 403 对与 6 个字母分组");
  assert(!backNormal.selDisabled && backNormal.selVal === "60", "切回标准版恢复限时选择器解锁与原设置 60 秒");

  assert(pageErrors.length === 0, "全流程无未捕获 JS 异常（" + pageErrors.join("; ") + "）");
  console.log("\nALL E2E TESTS PASSED. Screenshots in:", outDir);
} finally {
  try { ws.close(); } catch {}
  try { edge.kill(); } catch {}
  server.close();
}
