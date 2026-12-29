// Public annotations and release checks only. Navigation uses relative filenames.
function siteRoot(value = process.env.SITE_URL || 'https://sternenwetter.de/') {
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
      !url.pathname.endsWith('/') || url.search || url.hash)
    throw Error('SITE_URL must be an HTTP(S) site root ending in / without credentials, query or fragment');
  return url;
}

function publicUrl(file, base) {
  return new URL(file.replace(/(^|\/)index\.html$/, '$1'), base).href;
}

function robotsText(base) {
  return 'User-agent: *\nAllow: /\n\nSitemap: ' + publicUrl('sitemap.xml', base) + '\n';
}

module.exports = { siteRoot, publicUrl, robotsText };
