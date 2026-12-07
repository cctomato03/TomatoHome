// 截图 + Pillow 分析(确认背景图渲染、布局有内容)
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:4173';
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

const shots = [
  { file: 'tools/shot-desktop.png', width: 1440, height: 900 },
  { file: 'tools/shot-phone.png', width: 390, height: 844 },
];

for (const shot of shots) {
  const page = await browser.newPage();
  await page.setViewport({ width: shot.width, height: shot.height, deviceScaleFactor: 1 });
  await page.goto(BASE, { waitUntil: 'networkidle2' });
  await new Promise((r) => setTimeout(r, 700));
  await page.screenshot({ path: shot.file });
  console.log('saved', shot.file);

  // 顺带量一些视觉属性
  const styles = await page.evaluate(() => {
    const tile = document.querySelector('.tile__icon');
    const name = document.querySelector('.tile__name');
    const bar = document.querySelector('.bookmarks');
    const cs = getComputedStyle(tile);
    return {
      tileBg: cs.backgroundImage.slice(0, 80),
      tileRadius: cs.borderRadius,
      tileShadow: cs.boxShadow.slice(0, 60),
      nameColor: getComputedStyle(name).color,
      nameShadow: getComputedStyle(name).textShadow.slice(0, 50),
      nameFont: getComputedStyle(name).fontSize + ' / ' + getComputedStyle(name).fontWeight,
      barBg: getComputedStyle(bar).backgroundImage.slice(0, 70),
      barBlur: getComputedStyle(bar).backdropFilter,
      barColor: getComputedStyle(bar).color,
      heroSize: getComputedStyle(document.querySelector('.hero__time')).fontSize,
    };
  });
  console.log(JSON.stringify(styles, null, 1));
  await page.close();
}

await browser.close();
