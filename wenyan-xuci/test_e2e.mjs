// 严老师的虚词消消乐端到端测试：Node 原生 http/WebSocket + Edge headless CDP，零第三方依赖。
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
  const rel = urlPath === "/" ? "xuci-match.html" : urlPath.slice(1);
  const full = path.resolve(repo, rel);
  if (!full.startsWith(repo) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
    res.writeHead(404); res.end("not found"); return;
  }
  res.writeHead(200, { "Content-Type": mime[path.extname(full)] || "application/octet-stream" });
  fs.createReadStream(full).pipe(res);
});

await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const port = server.address().port;
const debugPort = 9545 + Math.floor(Math.random() * 400);
const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), "xuci-edge-"));
const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "xuci-shots-"));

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
  await send("Page.navigate", { url: `http://127.0.0.1:${port}/xuci-match.html` });
  await sleep(900);

  assert(await ev("BANK.length === 24 && PAIRS.length === 146"), "题库加载 24 虚词 / 146 配对");
  assert(await ev("document.getElementById('screen-home').style.display !== 'none'"), "首页默认显示");
  assert(await ev("document.title === '严老师的虚词消消乐' && document.querySelector('.brand-title').textContent === '严老师的虚词消消乐'"), "页面标题与顶部标题为「严老师的虚词消消乐」");
  assert(await ev("document.getElementById('stat-words').textContent === '24' && document.getElementById('stat-pairs').textContent === '146'"), "首页统计卡显示 24 虚词 / 146 对");
  const groupBtns = await ev("Array.from(document.querySelectorAll('.group-btn')).map(b => b.innerText.replace(/\\n/g, ' '))");
  assert(groupBtns.length === 4, "分组地毯式共 4 个按钮（各 6 字）：" + groupBtns.join(" | "));
  await screenshot("01-home");

  // 7 个兄弟游戏页双向互链
  const linksOk = await ev(`(async () => {
    const pages = ['index.html','gaokao.html','chengyu.html','wenyan-junior.html','wenyan-senior.html','wenyan-topic.html','wenyan-match.html'];
    for (const p of pages) {
      const t = await (await fetch(p)).text();
      if (!t.includes('href="xuci-match.html"')) return false;
    }
    const homeHtml = document.querySelector('.rules-links').innerHTML;
    return pages.every(p => homeHtml.includes('href="' + p + '"'));
  })()`);
  assert(linksOk, "7 个现有游戏页（含诗词、成语、实词消消乐等）与本页「其他游戏」双向互链全部生效");

  const musicBefore = await ev("G.musicOn");
  await ev(`document.getElementById('btn-music').click()`);
  assert(await ev("G.musicOn") === !musicBefore, "顶部音乐一键开关生效");
  await ev(`document.getElementById('btn-music').click()`);

  // 开始经典 10 关（默认 45 秒）
  await ev(`document.getElementById('btn-start-random').click()`);
  await sleep(200);
  assert(await ev("G.level === 1 && G.totalLevels === 10 && G.pairs.length === 5 && G.timeLimit === 45"), "默认第 1/10 关、每关 5 对、限时 45 秒");
  assert(await ev("new Set(G.pairs.map(p=>p.m)).size === 5 && new Set(G.pairs.map(p=>p.e)).size === 5 && new Set(G.pairs.map(p=>p.w)).size === 5"), "本关左卡用法、右栏例句与虚词字均互不重复");
  assert(await ev(`Array.from(document.querySelectorAll('#sentence-list .match-card')).every(el => el.querySelectorAll('.hl').length === 1)`), "每张右卡例句中目标虚词高亮且仅高亮 1 处");
  assert(await ev(`JSON.parse(localStorage.getItem('xuciMatch.seen.v1')).length === 5`), "已练进度写入虚词专属 localStorage 键（不与实词混淆）");
  await screenshot("02-play");

  // 故意配错两次（同一题多次错聚合）
  const wrongInfo = await ev(`(() => {
    const mEl = document.querySelector('#meaning-list .match-card');
    const sEl = Array.from(document.querySelectorAll('#sentence-list .match-card')).find(el => el.dataset.key !== mEl.dataset.key);
    window.__wrongMKey = mEl.dataset.key; window.__wrongSKey = sEl.dataset.key;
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
  assert(await ev("Object.keys(JSON.parse(localStorage.getItem('xuciMatch.wrongBook.v1'))).length === 1"), "错题已持久化到虚词专属错题本 localStorage");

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

  // 触发超时
  await ev(`onTimeout()`);
  assert(await ev("G.levelOver === true && G.pairs.every(p => G.errors.has(p.key))"), "超时后本关未配完对子全部记入错题");

  await ev(`advanceLevel()`);
  for (let lv = 3; lv <= 10; lv++) {
    const cur = await ev(`(() => {
      for (const p of G.pairs) {
        const m = document.querySelector('#meaning-list .match-card[data-key="' + p.key + '"]');
        const s = document.querySelector('#sentence-list .match-card[data-key="' + p.key + '"]');
        if (m && s) { m.click(); s.click(); }
      }
      return { lv: G.level, done: G.done, len: G.pairs.length };
    })()`);
    assert(cur.lv === lv && cur.done === cur.len, `第 ${lv} 关全部配对完成`);
    if (lv < 10) await ev(`advanceLevel()`);
  }
  await ev(`advanceLevel()`);
  await sleep(200);
  assert(await ev("G.finished === true && document.getElementById('screen-result').style.display !== 'none'"), "10 关后进入结算页");
  await screenshot("03-result");

  // 错题讲评与打印
  await ev(`document.getElementById('btn-review').click()`);
  await sleep(150);
  assert(await ev(`document.getElementById('review-screen').classList.contains('open')`), "打开独立全屏错题讲评页");
  assert(await ev(`document.querySelectorAll('#rv-wrong-list .bad-m').length > 0 && document.getElementById('rv-correct-meaning').textContent.length > 0`), "讲评页正确用法与误选红字对比渲染正常");
  await screenshot("04-review");

  await ev(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }))`);
  assert(await ev("G.reviewIndex === 1"), "键盘 → 翻下一题");
  await ev(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }))`);
  assert(await ev("G.reviewIndex === 0"), "键盘 ← 回上一题");

  const printOk = await ev(`(() => {
    window.__printed = false; window.print = () => { window.__printed = true; };
    document.getElementById('btn-print-review').click();
    return window.__printed && document.querySelectorAll('#print-sheet .pr-item').length === G.reviewList.length && document.querySelectorAll('#print-sheet .pr-lines div').length === G.reviewList.length * 2 && document.querySelector('#print-sheet h1').textContent.includes('严老师的虚词消消乐');
  })()`);
  assert(printOk, "打印讲义标题为「严老师的虚词消消乐」且每题 2 行横线并调用打印");

  await ev(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))`);
  assert(await ev(`!document.getElementById('review-screen').classList.contains('open')`), "Esc 关闭讲评页返回结算");

  // 错题重练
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
  assert(await ev("Object.keys(G.wrongBook).length") === bookBefore - 1, "错题重练答对后自动从持久错题本移除");

  // 分组模式与暂停
  await ev(`quitToHome()`);
  await ev(`document.querySelector('.group-btn[data-group="第2组"]').click()`);
  await sleep(120);
  assert(await ev(`G.mode === 'group' && G.group === '第2组' && G.pairs.length === 5 && G.pairs.every(p => p.g === '第2组')`), "分组地毯式仅抽所选字组的虚词");
  await ev(`document.getElementById('btn-pause').click()`);
  assert(await ev(`G.paused === true && document.getElementById('pause-modal').classList.contains('open')`), "暂停弹窗与倒计时锁定正常");
  await ev(`document.getElementById('btn-resume').click()`);
  assert(await ev("G.paused === false"), "恢复游戏正常");

  // 手动选 30 秒挑战限时可选（非锁定）
  await ev(`quitToHome()`);
  await ev(`(() => {
    const sel = document.getElementById('opt-time-limit');
    sel.disabled === false && (sel.value = '30');
    sel.dispatchEvent(new Event('change'));
  })()`);
  assert(await ev("document.getElementById('opt-time-limit').disabled === false"), "单题库模式下限时不锁定可自选");
  await ev(`document.getElementById('btn-start-random').click()`);
  await sleep(150);
  assert(await ev("G.timeLimit === 30 && G.timeLeft <= 30 && G.timeLeft > 25"), "手动选 30 秒后每关按 30 秒倒计时");

  assert(pageErrors.length === 0, "全流程无未捕获 JS 异常（" + pageErrors.join("; ") + "）");
  console.log("\nALL XUCI E2E TESTS PASSED. Screenshots in:", outDir);
} finally {
  try { ws.close(); } catch {}
  try { edge.kill(); } catch {}
  server.close();
}
