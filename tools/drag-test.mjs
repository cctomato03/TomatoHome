// 验证书签栏拖拽排序 + 网格拖拽排序
import { loginAndOpen, enterEditing, launch } from './helpers.mjs';

const browser = await launch();
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await loginAndOpen(page, '/');
await enterEditing(page);

// 用 DataTransfer 模拟 HTML5 拖拽(无头环境最稳)
const drag = async (fromSel, toSel, indexFrom, indexTo) => {
  await page.evaluate(
    (from, to, iFrom, iTo) => {
      const items = [...document.querySelectorAll(to)];
      const source = document.querySelectorAll(from)[iFrom];
      const target = items[iTo];
      const dt = new DataTransfer();
      source.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt }));
      target.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
      target.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
      source.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: dt }));
    },
    fromSel,
    toSel,
    indexFrom,
    indexTo,
  );
  await sleep(900);
};

const titles = () => page.$$eval('.bookmarks__items > .bm-wrap > .bm', (n) => n.map((x) => x.textContent.trim()));
log('bar before:', await titles());

const barCount = (await page.$$('.bookmarks__items > .bm-wrap')).length;
log('bar count:', barCount);
await drag('.bookmarks__items > .bm-wrap', '.bookmarks__items > .bm-wrap', 0, Math.min(barCount - 1, 3));
log('bar after moving #0 -> last:', await titles());

const tileNames = () => page.$$eval('.tile:not(.tile--add) .tile__name', (n) => n.map((x) => x.textContent));
log('tiles before:', (await tileNames()).slice(0, 5));
const tileCount = (await page.$$('.tile:not(.tile--add)')).length;
await drag('.tile:not(.tile--add)', '.tile:not(.tile--add)', 0, Math.min(tileCount - 1, 3));
log('tiles after:', (await tileNames()).slice(0, 5));

log('errors:', errors.length ? errors : 'none');

await browser.close();

function log(...a) {
  console.log(...a);
}
