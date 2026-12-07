// 检查带秒的时钟在窄屏下是否溢出,以及整体布局
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8080';
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

for (const [w, h] of [[1440, 900], [834, 1112], [390, 844], [360, 640]]) {
  const page = await browser.newPage();
  await page.setViewport({ width: w, height: h });
  await page.goto(BASE, { waitUntil: 'networkidle2' });
  await sleep(500);
  const info = await page.evaluate(() => {
    const doc = document.documentElement;
    const time = document.querySelector('#clock-time');
    const r = time.getBoundingClientRect();
    return {
      timeText: time.textContent.replace(/\s+/g, ''),
      timeWidth: Math.round(r.width),
      timeFont: getComputedStyle(document.querySelector('#clock-hm')).fontSize,
      overflowX: doc.scrollWidth - window.innerWidth,
      overflowsViewport: r.right > window.innerWidth + 1 || r.left < -1,
    };
  });
  console.log(`${w}x${h}`, JSON.stringify(info));
  await page.close();
}

await browser.close();
