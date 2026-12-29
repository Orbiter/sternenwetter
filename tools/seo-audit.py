"""Audit a disposable Sternenwetter preview without executing the site's scripts."""

import argparse
import json
import os
import re
import subprocess
import sys
import tempfile
from collections import Counter, defaultdict, deque
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit
from xml.etree import ElementTree

PROJECT = Path(__file__).resolve().parents[1]


class Document(HTMLParser):
    def __init__(self, source):
        super().__init__()
        self.fields = defaultdict(list)
        self.text_tag = None
        self.trail = False
        self.crumbs = []
        self.crumb_tag = None
        self.links = []
        self.resources = []
        self.base_href = None
        self.ids = set()
        self.state = None
        self.feed(source)
        self.close()

    def handle_starttag(self, tag, attrs):
        a = {name: value or "" for name, value in attrs}
        if "id" in a:
            self.ids.add(a["id"])
        if "data-calendar-src" in a:
            self.resources.append(a["data-calendar-src"].strip())
        if tag == "nav" and a.get("aria-label") == "Seitenpfad":
            self.trail = True
        elif self.trail and (tag == "a" or a.get("aria-current") == "page"):
            self.crumbs.append([a.get("href", ""), ""])
            self.crumb_tag = tag
        if tag in ("title", "h1") or (tag == "script" and a.get("type") == "application/ld+json"):
            self.text_tag = tag
            self.fields[tag].append("")
        elif tag == "body":
            self.state = a.get("data-state")
        elif tag == "a" and a.get("href") is not None:
            self.links.append(a["href"].strip())
        elif tag == "base" and "href" in a:
            self.base_href = a["href"]
        elif tag == "link" and "canonical" in a.get("rel", "").lower().split():
            self.fields["canonical"].append(a.get("href", ""))
        elif tag == "link" and {"stylesheet", "icon", "preload"}.intersection(
            a.get("rel", "").lower().split()
        ):
            self.resources.append(a.get("href", "").strip())
        elif "src" in a:
            self.resources.append(a["src"].strip())
        elif tag == "meta":
            name = a.get("name", "").lower()
            if name in ("description", "robots", "googlebot"):
                self.fields[name].append(a.get("content", ""))
            prop = a.get("property", "").lower()
            if prop.startswith("og:"):
                self.fields[prop].append(a.get("content", ""))

    def handle_data(self, data):
        if self.text_tag:
            self.fields[self.text_tag][-1] += data
        if self.crumb_tag:
            self.crumbs[-1][1] += data

    def handle_endtag(self, tag):
        if self.text_tag == tag:
            self.text_tag = None
        if tag == self.crumb_tag:
            self.crumb_tag = None
        if tag == "nav":
            self.trail = False


def family(path):
    if path == "index.html":
        return "home"
    if path.startswith("ereignisse/"):
        if path.endswith("/index.html"):
            return {1: "calendar", 2: "year", 3: "month"}.get(path.count("/"), "other")
        return "event"
    return {"orte": "place", "objekte": "object", "wissen": "guide"}.get(path.split("/")[0], "other")


def instant(value):
    dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if dt.tzinfo is None:
        raise ValueError("An explicit time zone is required")
    return dt.astimezone(timezone.utc)


def audit(root, base, now):
    files = {f.relative_to(root).as_posix() for f in root.rglob("*") if f.is_file()}
    docs = {f: Document((root / f).read_text(encoding="utf-8")) for f in sorted(files) if f.endswith(".html")}
    # Derive the expected address independently of the canonical declared in the document.
    urls = {
        f: urljoin(base, f.removesuffix("index.html") if Path(f).name == "index.html" else f) for f in docs
    }
    expected_urls = set(urls.values())
    sitemap = ElementTree.parse(root / "sitemap.xml")
    listed = Counter((loc.text or "").strip() for loc in sitemap.findall("{*}url/{*}loc"))
    errors = []

    def error(kind, source, target):
        errors.append({"issue": kind, "source": source, "target": target})

    if "index.html" not in docs:
        error("missing-home", "index.html", base)
    robots_map = urljoin(base, "sitemap.xml")
    if "robots.txt" not in files:
        error("missing-robots", "robots.txt", robots_map)
    else:
        # Check the generator's open policy independently of page-level noindex directives.
        lines = (root / "robots.txt").read_text(encoding="utf-8").splitlines()
        rules = [line.strip() for line in lines if line.strip() and not line.startswith("#")]
        if rules != ["User-agent: *", "Allow: /", "Sitemap: " + robots_map]:
            error("wrong-robots", "robots.txt", rules)
    if not listed:
        error("empty-sitemap", "sitemap.xml", base)
    for target, count in sorted(listed.items()):
        if count > 1:
            error("duplicate-sitemap-url", "sitemap.xml", target)
        if target not in expected_urls:
            error("unknown-sitemap-url", "sitemap.xml", target)

    def structured_data(file, doc):
        # Compare with actual visible links, including the current-page span.
        expected = []
        if file == "index.html":
            expected.append({"@context": "https://schema.org", "@type": "WebSite",
                             "name": "Sternenwetter", "url": urls[file]})
        if doc.crumbs:
            items = []
            for i, (href, label) in enumerate(doc.crumbs, 1):
                target = urljoin(urls[file], href)
                if target.endswith("/index.html"):
                    target = target.removesuffix("index.html")
                items.append({"@type": "ListItem", "position": i, "name": label.strip(), "item": target})
            expected.append({"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": items})
        try:
            blocks = [json.loads(source) for source in doc.fields["script"]]
        except ValueError:
            error("invalid-json-ld", file, "application/ld+json")
            return None
        if blocks != expected:
            error("wrong-structured-data", file, blocks)
            return None
        return blocks[0]["@type"] if blocks else None

    def metadata(file, doc):
        values = {}
        for key in ("title", "description", "h1", "canonical"):
            entries = doc.fields[key]
            if key == "description" and doc.state == "moved" and not entries:
                values[key] = None
                continue
            if len(entries) != 1 or not entries[0].strip():
                error("missing-or-multiple-" + key, file, entries)
            values[key] = " ".join(entries[0].split()) if entries else ""
        if values["canonical"] != urls[file]:
            error("wrong-canonical", file, values["canonical"])
        values["structuredData"] = structured_data(file, doc)
        social = doc.fields["og:url"]
        if social or (family(file) in ("event", "place", "object", "guide")
                      and doc.state != "moved" and not file.endswith("/index.html")):
            if social != [urls[file]] or social != [values["canonical"]]:
                error("wrong-og-url", file, social)
            values["ogUrl"] = social[0] if social else None
            if doc.fields["og:title"] != [values["title"].removesuffix(" · Sternenwetter")]:
                error("wrong-og-title", file, doc.fields["og:title"])
            images = doc.fields["og:image"]
            image = images[0] if len(images) == 1 else ""
            if not image.startswith(base) or unquote(image[len(base):]) not in files:
                error("missing-og-image", file, images)
            values["ogImage"] = image
        rules = ", ".join(doc.fields["robots"] + doc.fields["googlebot"])
        blocked = bool(re.search(r"\b(noindex|none)\b", rules, re.I))
        for expiry in re.findall(r"unavailable_after:\s*([^,]+)", rules, re.I):
            try:
                blocked |= instant(expiry.strip()) <= now
            except ValueError:
                error("invalid-expiry", file, expiry)
        if blocked and urls[file] in listed:
            error("blocked-in-sitemap", file, urls[file])
        if not blocked and urls[file] not in listed:
            error("missing-from-sitemap", file, urls[file])
        return dict(values, robots=rules, indexable=not blocked, listed=urls[file] in listed)

    graph = defaultdict(set)
    aliases = Counter()
    origin = urlsplit(base)
    site_hosts = {origin.hostname, "sternenwetter.de", "www.sternenwetter.de"}

    def links(file, doc):
        variants = Counter()
        if doc.base_href is not None:
            error("overridden-document-base", file, doc.base_href)
        for index, href in enumerate(doc.links + doc.resources):
            try:
                ref = urlsplit(href)
                target = urlsplit(urljoin(urls[file], href))
            except ValueError:
                error("invalid-link", file, href)
                continue
            # A hosted URL can resolve correctly while leaving a downloaded copy.
            if href.startswith(("/", "\\")) or ref.scheme == "file" or ref.hostname in site_hosts:
                error("non-relative-reference", file, href)
                continue
            if target.hostname != origin.hostname or target.scheme not in ("http", "https"):
                continue
            if not target.path.startswith(origin.path):
                error("outside-base", file, href)
                continue
            path = unquote(target.path[len(origin.path) :])
            dest = path + "index.html" if not path or path.endswith("/") else path
            if ref.path and dest != path:
                error("directory-without-filename", file, href)
            if dest not in files:
                error("broken-link", file, href)
                continue
            if dest not in docs or index >= len(doc.links):
                continue
            if target.fragment and unquote(target.fragment) not in docs[dest].ids:
                error("missing-anchor", file, href)
            graph[file].add(dest)
            if href.startswith("#"):
                variants["fragment"] += 1
            elif path.split("/")[-1] == "index.html":
                variants["index.html"] += 1
                aliases[path] += 1
            elif dest != path:
                variants["directory"] += 1
            else:
                variants["html"] += 1
        return dict(variants)

    pages = {}
    for file, doc in docs.items():
        pages[file] = dict(
            type=family(file), url=urls[file], state=doc.state, **metadata(file, doc), links=links(file, doc)
        )

    # Only the home page seeds the crawl. The sitemap cannot rescue an orphan.
    depth = {"index.html": 0}
    queue = deque(depth)
    while queue:
        file = queue.popleft()
        for dest in sorted(graph[file]):
            if dest not in depth:
                depth[dest] = depth[file] + 1
                queue.append(dest)

    groups = defaultdict(Counter)
    repeated = {}
    for file, page in pages.items():
        page["depth"] = depth.get(file)
        if page["listed"] and file not in depth:
            error("unreachable", "index.html", page["url"])
        group = groups[page["type"]]
        group.update(
            pages=1,
            indexable=int(page["indexable"]),
            listed=int(page["listed"]),
            reachable=int(file in depth),
        )
        group.update(page["links"])
    for key in ("title", "description", "h1"):
        by_value = defaultdict(list)
        for file, page in pages.items():
            if page["indexable"] and page[key]:
                by_value[page[key]].append(file)
        repeated[key] = {value: sources for value, sources in by_value.items() if len(sources) > 1}

    return {
        "at": now.isoformat(timespec="milliseconds").replace("+00:00", "Z"),
        "base": base,
        "summary": {
            "pages": len(pages),
            "sitemap": sum(listed.values()),
            "ogUrls": sum(bool(p.get("ogUrl")) for p in pages.values()),
            "ogImages": len({p["ogImage"] for p in pages.values() if p.get("ogImage")}),
            "structuredData": dict(Counter(p["structuredData"] for p in pages.values() if p["structuredData"])),
            "indexable": sum(p["indexable"] for p in pages.values()),
            "reachable": sum(f in depth for f in pages),
            "listedByDepth": dict(
                Counter(p["depth"] for p in pages.values() if p["listed"] and p["depth"] is not None)
            ),
            "indexLinks": sum(aliases.values()),
            "indexTargets": len(aliases),
        },
        "byType": groups,
        "indexAliases": aliases,
        "duplicates": repeated,
        "errors": errors,
        "pages": pages,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--at", type=instant, help="Freeze the build and audit at an ISO timestamp")
    parser.add_argument("--site", type=Path, help="Inspect an existing directory instead of building")
    parser.add_argument("--mobile", type=Path, help="Also capture the three pilots in a new directory")
    args = parser.parse_args()
    base = os.environ.get("SITE_URL", "https://sternenwetter.de/")
    origin = urlsplit(base)
    if (
        not origin.path.endswith("/")
        or origin.scheme not in ("https", "http")
        or not origin.hostname
        or origin.username
        or origin.password
        or origin.query
        or origin.fragment
    ):
        parser.error("SITE_URL must be an absolute site root ending in /")
    if args.mobile and args.mobile.exists():
        parser.error("--mobile requires a new output directory")
    now = args.at or datetime.now(timezone.utc)
    at = now.isoformat(timespec="milliseconds").replace("+00:00", "Z")
    with tempfile.TemporaryDirectory() as tmp:
        root = args.site
        if not root:
            preview = subprocess.check_output(
                ["node", "tools/build.cjs", "--at", at],
                cwd=PROJECT,
                text=True,
                env={**os.environ, "TMPDIR": tmp, "TEMP": tmp, "TMP": tmp},
            )
            root = Path(preview.strip())
        try:
            report = audit(root, base, now)
        except (OSError, ElementTree.ParseError) as exc:
            parser.error(str(exc))
        if args.mobile and not report["errors"]:
            mobile = subprocess.check_output(
                ["node", "tools/seo-mobile.cjs", root.resolve(), at, args.mobile.resolve()],
                cwd=PROJECT,
                text=True,
            )
            report["mobile"] = json.loads(mobile)
        print(json.dumps(report, indent=2, ensure_ascii=False, sort_keys=True))
        for issue in report["errors"]:
            print(issue["issue"], issue["source"], "->", issue["target"], file=sys.stderr)
        return int(bool(report["errors"]))


if __name__ == "__main__":
    try:
        sys.exit(main())
    except subprocess.CalledProcessError as exc:
        sys.exit(exc.returncode)
