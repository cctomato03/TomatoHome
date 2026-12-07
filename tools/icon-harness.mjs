// 把 sprite 里的 iOS 文件夹图标单独放大渲染成图片,用于像素级检查
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const SIZE = 240;

const html = fs.readFileSync('public/index.html', 'utf8');
const sprite = html.match(/<svg class="sprite"[\s\S]*?<\/svg>/)?.[0];
if (!sprite) throw new Error('没找到 sprite');

const page = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--force-color-profile=srgb'],
  defaultViewport: { width: 400, height: 400, deviceScaleFactor: 1 },
}).then((b) => b.newPage());

await page.setContent(
  `<!doctype html><html><head><meta charset="utf-8"><style>
     html,body{margin:0;background:#fff}
     .sprite{position:absolute;width:0;height:0;overflow:hidden}
     .wrap{position:fixed;left:0;top:0;width:${SIZE}px;height:${SIZE}px}
     .wrap svg{width:100%;height:100%;display:block}
   </style></head><body>
   ${sprite}
   <div class="wrap"><svg viewBox="0 0 24 24"><use href="#i-folder-ios"/></svg></div>
   </body></html>`,
  { waitUntil: 'load' },
);
await new Promise((r) => setTimeout(r, 200));

await page.screenshot({ path: 'tools/icon-240.png', clip: { x: 0, y: 0, width: SIZE, height: SIZE } });
console.log('saved tools/icon-240.png');
await page.browser().close();
