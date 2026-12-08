// 截图文件夹图标 + 检查填充,确认不再是黑色线条图标
import { BASE, PW, loginAndOpen, launch } from './helpers.mjs';


const browser = await launch();
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 4 });
await loginAndOpen(page, '/');
await new Promise((r) => setTimeout(r, 600));

// 打开菜单,顺带检查面板里的文件夹图标
await page.click('.bookmarks__items .bm[aria-haspopup]');
await new Promise((r) => setTimeout(r, 400));

const fill = await page.evaluate(() => {
  const icon = document.querySelector('.bookmarks__items .bm__icon--folder');
  const paths = [...icon.querySelectorAll('path')];
  return {
    size: [Math.round(icon.getBoundingClientRect().width), Math.round(icon.getBoundingClientRect().height)],
    fills: paths.map((p) => getComputedStyle(p).fill),
    strokes: paths.map((p) => getComputedStyle(p).stroke),
  };
});
console.log('folder icon:', JSON.stringify(fill));

const box = await page.evaluate(() => {
  const icon = document.querySelector('.bookmarks__items .bm__icon--folder');
  const r = icon.getBoundingClientRect();
  return { x: r.x, y: r.y, width: r.width, height: r.height };
});
await page.screenshot({ path: 'tools/folder-icon.png', clip: box });
console.log('saved tools/folder-icon.png', JSON.stringify(box));

await browser.close();
