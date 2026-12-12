// Renders public/smartpark-icon.svg to the PNG icons the web app manifest needs.
// Run with: node scripts/make-icons.mjs   (uses the installed Edge; set PW_CHANNEL to change)
import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const svg = readFileSync('public/smartpark-icon.svg', 'utf8');
const channel = process.env.PW_CHANNEL ?? 'msedge';

// "any" icons use the artwork as drawn. The maskable icon fills the whole square with the brand
// colour and shrinks the artwork into the central safe zone, so any mask shape keeps it intact.
const sheets = [
  { file: 'public/icon-192.png', size: 192, html: (n) => `<body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg width="${n}" height="${n}" `)}</body>` },
  { file: 'public/icon-512.png', size: 512, html: (n) => `<body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg width="${n}" height="${n}" `)}</body>` },
  {
    file: 'public/icon-maskable-512.png',
    size: 512,
    html: (n) => `<body style="margin:0;background:#156b56"><div style="width:${n}px;height:${n}px;display:grid;place-items:center">${svg.replace('<svg ', `<svg width="${n * 0.62}" height="${n * 0.62}" `)}</div></body>`,
  },
];

const browser = await chromium.launch({ channel });
for (const { file, size, html } of sheets) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(html(size));
  await page.screenshot({ path: file, omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
  await page.close();
  console.log('wrote', file);
}
await browser.close();
