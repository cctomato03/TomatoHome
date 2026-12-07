// 布局检查:溢出、遮挡、响应式
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:4173';
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

const viewports = [
  { name: 'desktop-1440', width: 1440, height: 900 },
  { name: 'laptop-1280', width: 1280, height: 720 },
  { name: 'tablet-834', width: 834, height: 1112 },
  { name: 'phone-390', width: 390, height: 844 },
  { name: 'phone-360', width: 360, height: 640 },
];

for (const vp of viewports) {
  const page = await browser.newPage();
  await page.setViewport({ width: vp.width, height: vp.height, deviceScaleFactor: 1 });
  await page.goto(BASE, { waitUntil: 'networkidle2' });
  await new Promise((r) => setTimeout(r, 500));

  const report = await page.evaluate(() => {
    const doc = document.documentElement;
    const bar = document.querySelector('.bookmarks').getBoundingClientRect();
    const hero = document.querySelector('.hero').getBoundingClientRect();
    const grid = document.querySelector('.grid').getBoundingClientRect();
    const tile = document.querySelector('.tile').getBoundingClientRect();
    const name = document.querySelector('.tile__name');
    const overflowing = [...document.querySelectorAll('.tile__name')].filter(
      (n) => n.scrollWidth > n.clientWidth + 1,
    ).length;
    return {
      hScroll: doc.scrollWidth - window.innerWidth,
      vScroll: doc.scrollHeight - window.innerHeight,
      barHeight: Math.round(bar.height),
      heroTop: Math.round(hero.top),
      barBottom: Math.round(bar.bottom),
      gridWidth: Math.round(grid.width),
      gridLeft: Math.round(grid.left),
      tileSize: Math.round(tile.width),
      tileNameFont: name ? getComputedStyle(name).fontSize : null,
      ellipsizedName: overflowing,
      columns: (() => {
        const tops = [...document.querySelectorAll('.tile')].map((t) => Math.round(t.getBoundingClientRect().top));
        return tops.filter((t) => t === tops[0]).length;
      })(),
      chips: [...document.querySelectorAll('.bookmarks__items .bm')].length,
    };
  });

  console.log(vp.name, JSON.stringify(report));
  await page.close();
}

await browser.close();
