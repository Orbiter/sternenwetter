// Check the complete, isolated output before it can become a Pages artifact.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { Script } = require('node:vm');
const { card, topicCards } = require('./event-cards.cjs');
const { escapeHTML } = require('./event-paths.cjs');
const { siteRoot, publicUrl, robotsText } = require('./site-urls.cjs');

function verifySite(root, registry, catalog, report, base = siteRoot()) {
  const errors = new Set();
  const files = new Set();
  const digest = createHash('sha256');
  const expectedFiles = {};
  const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
  for (const file of fs.readdirSync(root, { recursive: true }).sort()) {
    const name = path.join(root, file);
    const stat = fs.lstatSync(name);
    if (stat.isDirectory()) continue;
    if (!stat.isFile() || !stat.size) {
      errors.add(file + ' missing content or not a regular file');
      continue;
    }
    files.add(file);
    const bytes = fs.readFileSync(name);
    digest.update(JSON.stringify([file, bytes.length])).update(bytes);
    // Keep the exact documents checked against this month's entries for the post-deploy check.
    if (file.endsWith('.html') || file === 'sitemap.xml' || file === 'robots.txt' ||
        file === 'manifest.webmanifest' || file === 'js/event-pages.js' ||
        (/^(ereignisse|vorschau)\//.test(file) && file.endsWith('.jpg')))
      expectedFiles[file] = createHash('sha256').update(bytes).digest('hex');
    if (file.endsWith('.js')) {
      try {
        new Script(bytes.toString(), { filename: file });
      } catch (error) {
        errors.add(file + ' ' + error.message);
      }
    }
  }

  function requireFile(file, from) {
    if (files.has(file)) return true;
    errors.add(from + ' → ' + file + ' missing');
    return false;
  }
  const siteHosts = new Set([new URL(base).hostname, 'sternenwetter.de', 'www.sternenwetter.de']);
  function links(file, matches) {
    for (const [, url] of matches) {
      if (/^(?:[/\\]|file:)/i.test(url) || (/^https?:/i.test(url) && siteHosts.has(new URL(url).hostname))) {
        errors.add(file + ' internal reference must be relative: ' + url);
        continue;
      }
      if (/^(?:#|https?:|data:)/.test(url)) continue;
      const link = path.posix.join(path.posix.dirname(file), url.split(/[?#]/)[0]);
      requireFile(link, file);
    }
  }
  function assignment(file, name) {
    const prefix = 'globalThis.' + name + ' = ';
    const text = read(file).trim();
    if (text.startsWith(prefix) && text.endsWith(';')) {
      try {
        return JSON.parse(text.slice(prefix.length, -1));
      } catch {}
    }
    throw Error(file + ' invalid generated data');
  }
  for (const station of assignment('js/catalog.js', 'Catalog'))
    requireFile('weather/' + station.stationId + '.js', 'js/catalog.js');
  requireFile('js/satellite-worker.js', 'js/satellite-panel.js');
  requireFile('vendor/cloud-film.js', 'js/observation-clouds.js');
  for (const ext of ['css', 'js'])
    requireFile('vendor/maplibre/maplibre-gl.' + ext, 'js/observation-basemap.js');
  if (requireFile('manifest.webmanifest', 'site')) {
    try {
      const manifest = JSON.parse(read('manifest.webmanifest'));
      const ref = (url) => path.posix.normalize(String(url || '').split(/[?#]/)[0]);
      requireFile(ref(manifest.start_url), 'manifest.webmanifest');
      const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      const images = [
        ...(manifest.icons || []),
        ...(manifest.screenshots || []),
        ...(manifest.shortcuts || []).flatMap((s) => {
          requireFile(ref(s.url), 'manifest.webmanifest');
          return s.icons || [];
        }),
      ];
      for (const img of images) {
        const asset = ref(img.src);
        if (!requireFile(asset, 'manifest.webmanifest')) continue;
        if (img.type === 'image/png' && /^\d+x\d+$/.test(img.sizes || '')) {
          const [w, h] = img.sizes.split('x').map(Number);
          const buf = fs.readFileSync(path.join(root, asset));
          if (buf.length < 24 || !buf.subarray(0, 8).equals(pngSig) ||
              buf.subarray(12, 16).toString('ascii') !== 'IHDR' ||
              buf.readUInt32BE(16) !== w || buf.readUInt32BE(20) !== h)
            errors.add(asset + ' invalid PNG or size mismatch for manifest.webmanifest');
        }
      }
    } catch (error) {
      errors.add('manifest.webmanifest ' + error.message);
    }
  }
  const pages = assignment('js/event-pages.js', 'EventPages');
  if (Object.keys(pages).length !== registry.events.length) errors.add('js/event-pages.js incorrect page count');
  if (read('js/event-data.js') !== 'globalThis.EventData = ' + JSON.stringify(catalog) + ';\n')
    errors.add('js/event-data.js differs from events/catalog.json');

  // Compute expected documents and index eligibility from the report, independently of the HTML.
  const expected = new Map();
  const groups = new Map([['ereignisse/index.html', new Map()]]);
  for (const [month, list] of Object.entries(report.months)) {
    const entries = [...list.open, ...list.unconfirmed, ...list.archived];
    for (const key of ['', month.slice(0, 4) + '/', month + '/']) {
      const file = 'ereignisse/' + key + 'index.html';
      if (!groups.has(file)) groups.set(file, new Map());
      for (const entry of entries) {
        groups.get(file).set(entry.id, entry);
        expected.set(entry.path, entry.state);
      }
    }
    for (const { path } of list.moved) expected.set(path, 'moved');
  }
  for (const [file, group] of groups) {
    const states = [...group.values()].map((item) => item.state);
    expected.set(file, states.some((s) => ['upcoming', 'ongoing'].includes(s)) ? 'current'
      : states.includes('unconfirmed') ? 'unconfirmed' : 'archived');
  }
  for (const file of expected.keys()) requireFile(file, 'events/published.json');
  for (const [file, target] of Object.entries(report.guides)) {
    if (!requireFile(file, 'event guides')) continue;
    const series = path.basename(file, '.html');
    const html = read(file);
    if (!html.includes('<body data-state="guide">') ||
        !html.includes(`data-series="${series}" href="../${target}"`))
      errors.add(file + ' must point to ' + target);
  }
  const images = new Map(registry.events.map((record) => [record.path, card(record).file]));
  const checkedImages = new Set();
  function verifyCard(file, html, image) {
    const tag = `property="og:image" content="${escapeHTML(publicUrl(image, base))}"`;
    if (!html.includes(tag) || html.match(/property="og:image"/g)?.length !== 1)
      errors.add(file + ' incorrect og:image');
    const title = html.match(/<title>(.*?) · Sternenwetter<\/title>/)?.[1];
    if (!title || !html.includes(`property="og:title" content="${title}"`) ||
        !/property="og:description" content="[^"]+"/.test(html) ||
        !/property="og:image:alt" content="[^"]+"/.test(html))
      errors.add(file + ' incorrect preview text');
    if (checkedImages.has(image) || !requireFile(image, file)) return;
    checkedImages.add(image);
    const jpeg = fs.readFileSync(path.join(root, image));
    const frame = jpeg.indexOf(Buffer.from([0xff, 0xc0]));
    if (frame < 2 || frame + 9 > jpeg.length || jpeg.readUInt16BE() !== 0xffd8 ||
        jpeg.readUInt16BE(frame + 5) !== 630 || jpeg.readUInt16BE(frame + 7) !== 1200 ||
        jpeg.readUInt16BE(jpeg.length - 2) !== 0xffd9) errors.add(image + ' invalid preview card');
  }
  for (const p of registry.events) {
    if (!files.has(p.path)) continue;
    const html = read(p.path);
    const page = pages[p.catalogIds[0]];
    const active = ['upcoming', 'ongoing'].includes(expected.get(p.path));
    if (page?.id !== p.id || page.path !== p.path || page.verified !== active || !html.includes('data-event="' + p.id + '"'))
      errors.add(p.path + ' disagrees with js/event-pages.js');
    if (active && !html.includes('unavailable_after: ' + p.windows.at(-1).endsAt))
      errors.add(p.path + ' incorrect expiry');
    if (html.includes('id="eventSource"') !== active)
      errors.add(p.path + ' inconsistent planning data');
    for (const old of p.previousPaths) {
      if (files.has(old) && !read(old).includes('href="' + path.posix.relative(path.posix.dirname(old), p.path) + '"'))
        errors.add(old + ' must link to ' + p.path);
    }
  }

  const urls = new Set();
  requireFile('index.html', 'site');
  requireFile('impressum.html', 'site');
  if (requireFile('robots.txt', 'site') && read('robots.txt') !== robotsText(base))
    errors.add('robots.txt must allow crawling and point to ' + publicUrl('sitemap.xml', base));
  for (const file of files) {
    if (file.endsWith('.css')) links(file, read(file).matchAll(/url\(['"]?([^)'"]+)['"]?\)/g));
    if (!file.endsWith('.html')) continue;
    const html = read(file);
    const canonical = escapeHTML(publicUrl(file, base));
    const state = expected.get(file);
    const active = file !== 'impressum.html' && (!state || ['current', 'upcoming', 'ongoing'].includes(state));
    if (active) urls.add(canonical);
    if (html.includes('@@') || html.match(/<h1>/g)?.length !== 1 || !html.trimEnd().endsWith('</html>'))
      errors.add(file + ' incomplete HTML');
    const canonicalTag = `<link rel="canonical" href="${canonical}">`;
    if (html.match(/rel="canonical"/g)?.length !== 1 || !html.includes(canonicalTag))
      errors.add(file + ' incorrect canonical URL');
    const hasTrail = (state && state !== 'moved') || report.guides[file];
    const schema = file === 'index.html' ? 'WebSite' : hasTrail ? 'BreadcrumbList' : null;
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    try {
      if (blocks.length !== (schema ? 1 : 0) || (schema && JSON.parse(blocks[0][1])['@type'] !== schema))
        errors.add(file + ' unexpected structured data');
    } catch {
      errors.add(file + ' invalid JSON-LD');
    }
    const image = images.get(file) || topicCards[file.split('/')[0]]?.file;
    if (image) verifyCard(file, html, image);
    const social = html.match(/<meta\b[^>]*\bproperty=["']og:url["'][^>]*>/gi) || [];
    if ((social.length || image) &&
        (social.length !== 1 || !social[0].includes(`content="${canonical}"`)))
      errors.add(file + ' incorrect og:url');
    if (file.startsWith('ereignisse/') && (!state || !html.includes('<body data-state="' + state + '">')))
      errors.add(file + ' unexpected event state');
    if (html.includes('content="noindex"') === active) errors.add(file + ' incorrect robots directive');
    if (groups.has(file)) {
      const group = groups.get(file);
      if ((html.match(/data-entry="/g) || []).length !== group.size) errors.add(file + ' incorrect entry count');
      const prefix = '../'.repeat(file.split('/').length - 1);
      for (const item of group.values())
        if (!html.includes(`data-state="${item.state}" data-entry="${item.id}" href="${prefix}${item.path}"`))
          errors.add(file + ' incorrect entry for ' + item.path);
    }
    links(file, html.replace(canonicalTag, '').matchAll(/(?:src|href)="([^"]+)"/g));
  }
  const sitemap = read('sitemap.xml');
  if (!sitemap.trimEnd().endsWith('</urlset>')) errors.add('sitemap.xml incomplete');
  for (const [, url] of sitemap.matchAll(/<loc>(.*?)<\/loc>/g))
    if (!urls.delete(url)) errors.add('sitemap.xml unexpected or repeated ' + url);
  for (const url of urls) errors.add('sitemap.xml missing ' + url);
  if (errors.size) throw Error([...errors].join('\n'));
  return { digest: digest.digest('hex'), expectedFiles };
}

module.exports = { verifySite };
