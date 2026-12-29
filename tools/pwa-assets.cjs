// Generate static PWA icons and install screenshots using a local Chromium binary.
// Checked-in PNGs keep regular offline builds and GitHub Actions dependency-free.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');

const root = path.resolve(__dirname, '..');
const outDir = path.join(root, 'docs', 'icons');
const logoSvg = fs.readFileSync(path.join(root, 'docs', 'logo.svg'), 'utf8');
const logoInner = logoSvg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');

function findBrowser() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  for (const bin of ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome', 'chromium', 'google-chrome']) {
    try {
      const resolved = bin.startsWith('/') ? (fs.existsSync(bin) ? bin : null)
        : execFileSync('which', [bin], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
      if (resolved) return resolved;
    } catch {
      /* Try next candidate. */
    }
  }
  throw Error('No Chromium or Chrome binary found. Set CHROME_PATH to generate PWA assets.');
}

function pngDimensions(file) {
  const buf = fs.readFileSync(file);
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (buf.length < 24 || !buf.subarray(0, 8).equals(sig) || buf.subarray(12, 16).toString('ascii') !== 'IHDR')
    throw Error(file + ' is not a valid PNG');
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function capture(browser, url, file, width, height, temp, budgetMs = 2500) {
  const profile = fs.mkdtempSync(path.join(temp, 'profile-'));
  const args = [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--disable-dev-shm-usage',
    '--hide-scrollbars',
    '--force-device-scale-factor=1',
    '--default-background-color=080f1c',
    `--user-data-dir=${profile}`,
    `--window-size=${width},${height}`,
    `--virtual-time-budget=${budgetMs}`,
    `--screenshot=${file}`,
    url,
  ];
  execFileSync(browser, args, {
    env: { ...process.env, HOME: temp, XDG_CONFIG_HOME: temp, XDG_CACHE_HOME: temp },
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  const size = pngDimensions(file);
  if (size.width !== width || size.height !== height)
    throw Error(`${path.basename(file)} expected ${width}x${height}, got ${size.width}x${size.height}`);
}

function iconMarkup(size, maskable) {
  const pad = maskable ? Math.round(size * 0.21) : Math.round(size * 0.14);
  const inner = size - 2 * pad;
  const radius = maskable ? 0 : Math.round(size * 0.22);
  return `<!doctype html>
<meta charset="utf-8">
<style>
html, body { margin: 0; width: ${size}px; height: ${size}px; overflow: hidden; background: #080f1c; }
svg { display: block; width: ${size}px; height: ${size}px; }
</style>
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs>
    <radialGradient id="sky" cx="38%" cy="30%" r="75%">
      <stop offset="0%" stop-color="#172c4d"/>
      <stop offset="65%" stop-color="#0b1629"/>
      <stop offset="100%" stop-color="#080f1c"/>
    </radialGradient>
  </defs>
  <rect width="${size}" height="${size}" rx="${radius}" fill="url(#sky)"/>
  <svg x="${pad}" y="${pad}" width="${inner}" height="${inner}" viewBox="0 0 42 42" fill="#ffce80">
    ${logoInner}
  </svg>
</svg>`;
}

function main() {
  const browser = findBrowser();
  fs.mkdirSync(outDir, { recursive: true });
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'sternenwetter-pwa-'));
  try {
    const specs = [
      ['icon-192.png', 192, false],
      ['icon-512.png', 512, false],
      ['icon-maskable-512.png', 512, true],
    ];
    for (const [name, size, maskable] of specs) {
      const html = path.join(temp, name + '.html');
      fs.writeFileSync(html, iconMarkup(size, maskable));
      const dest = path.join(outDir, name);
      capture(browser, pathToFileURL(html).href, dest, size, size, temp, 500);
      console.log('icons/' + name);
    }
    const indexUrl = pathToFileURL(path.join(root, 'docs', 'index.html')).href;
    for (const [name, width, height] of [
      ['screenshot-mobile.png', 540, 960],
      ['screenshot-desktop.png', 1280, 720],
    ]) {
      const dest = path.join(outDir, name);
      capture(browser, indexUrl, dest, width, height, temp, 4000);
      console.log('icons/' + name);
    }
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

if (require.main === module) main();
module.exports = { pngDimensions };
