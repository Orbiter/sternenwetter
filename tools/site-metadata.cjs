// Only static publication data belongs in these annotations. Never read a
// visitor's URL, station, forecast or the current target of an evergreen guide.
const fs = require('node:fs');
const path = require('node:path');
const { publicUrl } = require('./site-urls.cjs');
const { escapeHTML: esc } = require('./event-paths.cjs');
const { topicCards } = require('./event-cards.cjs');

function jsonLd(data) {
  const json = JSON.stringify({ '@context': 'https://schema.org', ...data }).replaceAll('<', '\\u003c');
  return `<script type="application/ld+json">${json}</script>`;
}

function pageMetadata(file, fields, base, output) {
  const url = publicUrl(file, base);
  if (file === 'index.html') return jsonLd({ '@type': 'WebSite', name: 'Sternenwetter', url });
  const head = [];
  if (fields.trail) {
    head.push(jsonLd({
      '@type': 'BreadcrumbList',
      itemListElement: fields.trail.map(({ name, target }, i) => ({
        '@type': 'ListItem', position: i + 1, name, item: publicUrl(target, base),
      })),
    }));
  }

  const image = fields.preview || topicCards[file.split('/')[0]];
  if (!image) return head.join('\n');
  // Title and description are the already escaped template fields.
  const tags = [
    ['og:type', 'website'],
    ['og:site_name', 'Sternenwetter'],
    ['og:locale', 'de_DE'],
    ['og:title', fields.title],
    ['og:description', fields.socialDescription || fields.description],
    ['og:url', esc(url)],
  ];
  if (fs.existsSync(path.join(output, image.file))) {
    tags.push(
      ['og:image', esc(publicUrl(image.file, base))],
      ['og:image:type', 'image/jpeg'],
      ['og:image:width', '1200'],
      ['og:image:height', '630'],
      ['og:image:alt', esc(image.alt || image.title + ' · ' + image.date + ' · Sternenwetter')],
    );
    head.push('<meta name="twitter:card" content="summary_large_image">');
  } else console.warn('Missing preview image for ' + (fields.eventId || file) + '. Run node tools/event-cards.cjs ' +
      (fields.eventId ? '--missing' : '--topics'));
  return head.concat(tags.map(([property, value]) => `<meta property="${property}" content="${value}">`)).join('\n');
}

module.exports = { pageMetadata };
