// 检查带秒的时钟在窄屏下是否溢出,以及整体布局
import { BASE, PW, loginAndOpen, launch } from './helpers.mjs';


const browser = await launch();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

for (const [w, h] of [[1440, 900], [834, 1112], [390, 844], [360, 640]]) {
  const page = await browser.newPage();
  await page.setViewport({ width: w, height: h });
  await loginAndOpen(page, '/');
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
