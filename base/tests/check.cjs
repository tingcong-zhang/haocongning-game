// 用隔离的 Chrome 上下文测试，所有导出仅保留在临时目录。
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const dir = path.resolve(__dirname, '..');
const input = process.argv[2] || path.join(dir, 'dist', 'base.html');
const media = path.join(dir, 'src/data/case1/video.mp4');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hcn-check-'));
async function test(browser) {
  const p = await browser.newPage({ viewport: { width: 1431, height: 830 } });
  const errors = [];
  p.on('pageerror', (e) => {
    console.error(e.stack);
    errors.push(e.message);
  });
  let removalDialogs = 0;
  p.on('dialog', async (d) => {
    if (d.type() === 'confirm' && d.message().includes('移除第')) removalDialogs++;
    if (d.type() === 'alert') errors.push(d.message());
    await d.accept();
  });
  p.setDefaultTimeout(4500);
  const click = (sel) => p.locator(sel).first().click();
  const nav = (t) => click('#tabs [data-go="' + t + '"]');
  const vis = (sel) => p.locator(sel).first().waitFor({ state: 'visible' });
  const file = async (sel, name) => {
    const wait = p.waitForEvent('filechooser');
    await click(sel);
    await (await wait).setFiles(name);
  };
  const save = async (sel, name) => {
    const wait = p.waitForEvent('download');
    await click(sel);
    const out = path.join(tmp, name);
    await (await wait).saveAs(out);
    return out;
  };
  await p.goto(pathToFileURL(path.resolve(input)).href);
  const rules = async () => {
    await nav('outline');
    await vis('body > #outline #outline-map .o-fold');
    await vis('#lesson h2');
    assert(
      await p.evaluate(() =>
        ['#outline', '#lesson', '#outline-map'].every((k) => {
          const node = document.querySelector(k);
          return node.offsetWidth > 200 && node.offsetHeight > 60 && node.innerText.trim();
        }),
      ),
    );
    assert.equal(await p.locator('#outline').count(), 1);
  };
  await rules();
  await click('#fold-all');
  await vis('#outline-map .o-fold');
  await vis('#lesson h2');
  await click('#fold-all');
  for (const route of [
    ['read'],
    ['arena'],
    ['arena', 'master'],
    ['arena', 'read'],
    ['master', 'arena', 'master', 'read'],
    ['arena', 'arena'],
  ]) {
    for (const item of route) await nav(item);
    await rules();
  }
  await nav('arena');
  await click('#fold-all');
  await vis('#arena.side-collapsed');
  await rules();
  await nav('arena');
  await vis('#arena.side-collapsed');
  await click('#fold-all');
  await vis('#arena #lesson h2');
  await p.evaluate(() => {
    for (let i = 0; i < 20; i++)
      for (const view of ['arena', 'master', 'read', 'outline'])
        document.querySelector('#tabs [data-go="' + view + '"]').click();
  });
  await rules();
  console.log('PASS 导航、快速连切、折叠恢复');
  await nav('read');
  await click('[data-go="case:1"]');
  await vis('#cases .raw');
  assert.match(await p.locator('#cases .raw').innerText(), /羽毛/);
  await rules();
  await nav('arena');
  await p.locator('#video-input').setInputFiles(media);
  await p.waitForFunction(() => document.querySelector('#practice-video').duration > 10);
  await p.fill('#vt-jump-input', '1.2');
  await p.press('#vt-jump-input', 'Enter');
  await p.waitForFunction(() => Math.abs(document.querySelector('#practice-video').currentTime - 1.2) < 0.01);
  await click('[data-tstep="0.1"]');
  await p.waitForFunction(() => Math.abs(document.querySelector('#practice-video').currentTime - 1.3) < 0.01);
  await p.locator('#paper textarea').first().focus();
  await click('#stamp');
  assert.equal(await p.locator('#paper textarea').first().inputValue(), '1.3秒');
  const desc = p.locator('#paper textarea').last();
  await desc.fill('0.0-2.5秒，镜头固定。\n2.5-6.9秒，主体移动。');
  await vis('#shot-list button');
  assert.equal(await p.locator('#shot-list button').count(), 2);
  await click('#pip-open');
  await vis('#pip #practice-video');
  await nav('master');
  await vis('#mv-dock #practice-video');
  await vis('#mv-dock #shot-stamps');
  await vis('#mv-dock #video-timer');
  await click('#mv-pip');
  await vis('#pip #practice-video');
  await rules();
  assert(await p.evaluate(() => document.querySelector('#practice-video').paused));
  await nav('arena');
  await vis('#arena #practice-video');
  await vis('#arena #video-timer');
  assert.equal(await p.locator('#paper textarea').first().inputValue(), '1.3秒');
  console.log('PASS 时间轴、分镜、浮窗、视频归位、作业保留');
  await click('#brush');
  await desc.evaluate((el) => {
    let i = el.value.indexOf('镜头');
    el.focus();
    el.setSelectionRange(i, i + 4);
    el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
  });
  await click('#custom-review');
  assert.equal(await p.locator('#review-dialog footer [data-drop-note]').count(), 0);
  await p.locator('#review-dialog select').selectOption({ label: '运镜' });
  await p.fill('#review-dialog textarea', '复核镜头');
  await p.check('#remember-error');
  await click('#review-dialog .primary');
  await vis('#paper .flagged');
  await p.keyboard.press('Escape');
  await nav('master');
  await vis('#a-copy .flagged');
  await p
    .locator('#a-copy .hw-text')
    .last()
    .evaluate((el) => {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = walker.nextNode())) {
        const i = n.data.indexOf('主体移动');
        if (i < 0) continue;
        const r = document.createRange();
        r.setStart(n, i);
        r.setEnd(n, i + 4);
        getSelection().removeAllRanges();
        getSelection().addRange(r);
        el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
        return;
      }
      throw Error('同步失败');
    });
  await p.locator('#review-dialog .p0-choice').filter({ hasText: '复核镜头' }).click();
  await p.waitForFunction(() => document.querySelectorAll('#a-copy .flagged').length === 2);
  const word = await save('#hw-export', 'review.docx');
  await file('#import-b', word);
  await vis('#b-copy [data-comment]');
  await click('#b-copy [data-comment]');
  assert.match(await p.innerText('#feedback-notes'), /复核镜头/);
  await click('#analysis-tab');
  await file('#studio [data-pick-video]', media);
  await file('#studio [data-pick-doc]', word);
  await vis('#studio [data-clip]');
  assert.equal(await p.locator('#studio [data-clip]').count(), 2);
  await click('#feedback-tab');
  await rules();
  await nav('arena');
  await p.locator('#word-input').setInputFiles(word);
  await vis('#paper .flagged');
  await p.waitForFunction(() => document.querySelector('#draft-state').innerText.includes('已导入'));
  const report = await save('#report', 'report.docx');
  assert(fs.statSync(report).size > 1000);
  console.log('PASS 批注记忆、看板批改、Word 导入导出、报告及拆解');
  await p.reload();
  await rules();
  await nav('arena');
  await vis('#paper .flagged');
  const originalText = await desc.inputValue();
  const remove = '#review-dialog footer [data-drop-note]';
  await desc.evaluate((el) => {
    const i = el.value.indexOf('主体移动');
    el.focus();
    el.setSelectionRange(i, i+4);
    el.dispatchEvent(new MouseEvent('dblclick',{bubbles:true}));
  });
  await vis(remove);
  assert.deepEqual(await p.locator('#review-dialog footer button').allTextContents(),['移除批注','返回','保存批注']);
  if (process.env.REVIEW_PREVIEW) await p.locator('#review-dialog').screenshot({path:process.env.REVIEW_PREVIEW});
  await click('#review-dialog [data-back]');
  await click('#all-reviews');
  await click('#review-dialog [data-edit-note="2"]');
  await click(remove);
  assert.equal(removalDialogs, 0);
  await p.waitForSelector('#review-dialog',{state:'hidden'});
  assert.equal(await desc.inputValue(),originalText);
  assert.equal(await p.innerText('#all-reviews'),'1 条批注');
  assert.equal(await p.locator('#paper .flagged').count(),1);
  assert.match(await p.innerText('#paper .flagged'),/镜头固定/);
  const readWord = async (file) => p.evaluate(async bytes => {
    const result=await WordIO.read(new Blob([Uint8Array.from(bytes)]));
    return {count:result.annotations.length,body:JSON.stringify(result.paragraphs)};
  },Array.from(fs.readFileSync(file)));
  assert.equal((await readWord(await save('#export-word','after.docx'))).count,1);
  assert.match((await readWord(await save('#report','after-report.docx'))).body,/共 1 条批注/);
  await p.reload();
  await nav('arena');
  await vis('#paper .flagged');
  assert.equal(await p.locator('#paper .flagged').count(),1);
  assert.equal(await desc.inputValue(),originalText);
  console.log('PASS 直接移除无二次确认、返回、计数、正文、导出与重开');
  for (const width of [1024, 680, 1431]) {
    await p.setViewportSize({ width, height: 830 });
    await nav('arena');
    await nav('master');
    await rules();
  }
  assert.deepEqual(errors, []);
  console.log('PASS 重开草稿、不同宽度，无脚本异常');
}
(async () => {
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROME_PATH ? {executablePath: process.env.CHROME_PATH} : {channel: 'chrome'}),
  });
  try {
    await test(browser);
  } finally {
    await browser.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
