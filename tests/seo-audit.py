"""Regression tests for the static SEO inventory. No browser or network required."""

import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

PROJECT = Path(__file__).resolve().parents[1]
BASE = "https://example.org/sternenwetter/"
AT = "2026-12-29T10:00:00Z"
ROBOTS = f"User-agent: *\nAllow: /\n\nSitemap: {BASE}sitemap.xml\n"


class SeoAudit(unittest.TestCase):
    def run_audit(self, *args, at=AT, code=0):
        proc = subprocess.run(
            [sys.executable, "tools/seo-audit.py", "--at", at, *args],
            cwd=PROJECT,
            env={**os.environ, "SITE_URL": BASE},
            text=True,
            capture_output=True,
        )
        self.assertEqual(proc.returncode, code, proc.stderr)
        return proc

    def test_two_independent_previews_match(self):
        first = self.run_audit()
        self.assertEqual(first.stdout, self.run_audit().stdout)
        data = json.loads(first.stdout)
        self.assertFalse(data["errors"])
        self.assertEqual(data["summary"]["sitemap"], data["summary"]["indexable"])
        self.assertEqual(data["summary"]["sitemap"], sum(data["summary"]["listedByDepth"].values()))
        self.assertEqual(data["pages"]["index.html"]["depth"], 0)
        self.assertEqual(data["pages"]["orte/berlin.html"]["type"], "place")
        events = [p for p in data["pages"].values() if p["type"] == "event" and p["state"] != "moved"]
        self.assertTrue(events)
        self.assertTrue(all(p["ogUrl"] == p["canonical"] for p in events))
        topics = [p for p in data["pages"].values() if p["type"] in ("place", "object", "guide")]
        trails = sum(p["state"] is not None and p["state"] != "moved" for p in data["pages"].values())
        self.assertEqual(data["summary"]["structuredData"], {"BreadcrumbList": trails, "WebSite": 1})
        self.assertEqual(data["summary"]["ogUrls"], len(events) + len(topics))
        self.assertEqual(data["summary"]["ogImages"], len(events) + 3)
        for page in topics:
            family = {"place": "orte", "object": "objekte", "guide": "wissen"}[page["type"]]
            self.assertEqual(page["ogImage"], BASE + "vorschau/" + family + ".jpg")
        for page in data["pages"].values():
            if "ogUrl" in page:
                self.assertEqual(page["ogUrl"], page["canonical"])

    def test_errors_in_a_disposable_preview(self):
        with tempfile.TemporaryDirectory() as work:
            folder = subprocess.check_output(
                ["node", "tools/build.cjs", "--at", AT],
                text=True,
                cwd=PROJECT,
                env={**os.environ, "SITE_URL": BASE, "TMPDIR": work, "TEMP": work, "TMP": work},
            )
            root = Path(folder.strip())
            self.assertEqual((root / "robots.txt").read_text(), ROBOTS)
            (root / "robots.txt").write_text(ROBOTS.replace(BASE, "https://example.org/"))
            source = "orte/berlin.html"
            file = root / source
            wrong = BASE + "orte/falsch.html"
            broken = "../wissen/fehlt.html#ziel"
            html = file.read_text().replace(BASE + source, wrong)
            file.write_text(html.replace("</main>", f'<a href="{broken}">Test</a></main>'))
            month = root / "ereignisse/2027/08/index.html"
            month.write_text(month.read_text().replace('>2027</a>', '>2026</a>'))
            guide = root / "wissen/perseiden.html"
            guide.write_text(guide.read_text().replace('"BreadcrumbList"', '{'))
            (root / "vorschau/objekte.jpg").unlink()
            proc = self.run_audit("--site", root, code=1)
            errors = json.loads(proc.stdout)["errors"]
            failures = {(e["issue"], e["source"]) for e in errors}
            self.assertIn(("wrong-structured-data", "ereignisse/2027/08/index.html"), failures)
            self.assertIn(("invalid-json-ld", "wissen/perseiden.html"), failures)
            self.assertIn(("missing-og-image", "objekte/jupiter.html"), failures)
            self.assertIn("wrong-robots", {e["issue"] for e in errors})
            self.assertIn({"issue": "wrong-og-url", "source": source, "target": [wrong]}, errors)
            for issue, target in [("broken-link", broken), ("wrong-canonical", wrong)]:
                self.assertIn({"issue": issue, "source": source, "target": target}, errors)
                self.assertIn(f"{source} -> {target}", proc.stderr)

    def test_internal_links_and_assets_must_work_from_disk(self):
        with tempfile.TemporaryDirectory() as work:
            root = Path(work)
            (root / "robots.txt").write_text(ROBOTS)
            (root / "sitemap.xml").write_text(f"<urlset><url><loc>{BASE}</loc></url></urlset>")
            (root / "index.html").write_text(
                f'<title>Test</title><link rel="canonical" href="{BASE}">'
                '<meta name="description" content="Test"><h1 id="top">Test</h1>'
                '<a href="./index.html?ort=berlin#top">OK</a>'
                '<a href="https://laufwetter.de/">Quelle</a>'
                f'<a href="{BASE}index.html">Absolute</a>'
                '<a href="https://sternenwetter.de/">Public</a>'
                '<a href="/index.html">Root</a><a href="file:///tmp/index.html">Disk</a>'
                '<script src="/js/app.js"></script><link rel="stylesheet" href="//sternenwetter.de/style.css">'
                '<base href="/">'
            )
            data = json.loads(self.run_audit("--site", root, code=1).stdout)
            self.assertEqual(data["pages"]["index.html"]["links"], {"index.html": 1})
            self.assertEqual(
                [e["target"] for e in data["errors"] if e["issue"] == "non-relative-reference"],
                [
                    BASE + "index.html",
                    "https://sternenwetter.de/",
                    "/index.html",
                    "file:///tmp/index.html",
                    "/js/app.js",
                    "//sternenwetter.de/style.css",
                ],
            )
            self.assertIn("overridden-document-base", {e["issue"] for e in data["errors"]})

    def test_graph_uses_links_not_sitemap_and_normalizes_variants(self):
        with tempfile.TemporaryDirectory() as work:
            root = Path(work)

            def page(file, url, body="", robots=""):
                dest = root / file
                dest.parent.mkdir(exist_ok=True)
                if file == "index.html":
                    site = {"@context": "https://schema.org", "@type": "WebSite", "name": "Sternenwetter", "url": BASE}
                    body += f'<script type="application/ld+json">{json.dumps(site)}</script>'
                dest.write_text(
                    f'<title>{file}</title><link href="{BASE}{url}" rel="canonical">'
                    f'<meta name="description" content="A &amp; B"><meta name="robots" content="{robots}">'
                    f'<h1 id="top">A <span>test</span></h1>{body}'
                )

            page(
                "index.html",
                "",
                '<a href="wissen/?ort=berlin#top">A</a>'
                '<a href="wissen/index.html">B</a><a href="https://elsewhere.example/">C</a>'
                "<script>const text = '<a href=\"orphan.html\">D</a>'</script>",
            )
            page("wissen/index.html", "wissen/", '<a href="../index.html#bad">Back</a>')
            page("orphan.html", "orphan.html")
            page("expired.html", "expired.html", robots="unavailable_after: " + AT)
            page("archive.html", "archive.html", robots="noindex, follow")
            (root / "sitemap.xml").write_text(
                '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
                + "".join(
                    f"<url><loc>{BASE}{u}</loc></url>"
                    for u in ["", "expired.html", "orphan.html", "unknown.html", "orphan.html"]
                )
                + "</urlset>"
            )
            data = json.loads(self.run_audit("--site", root, code=1).stdout)
            self.assertEqual(data["pages"]["wissen/index.html"]["depth"], 1)
            self.assertIsNone(data["pages"]["orphan.html"]["depth"])
            self.assertEqual(data["pages"]["index.html"]["links"], {"directory": 1, "index.html": 1})
            self.assertEqual(data["pages"]["index.html"]["description"], "A & B")
            self.assertEqual(data["pages"]["index.html"]["h1"], "A test")
            self.assertFalse(data["pages"]["expired.html"]["indexable"])
            self.assertFalse(data["pages"]["archive.html"]["listed"])
            self.assertEqual(
                {e["issue"] for e in data["errors"]},
                {
                    "unreachable",
                    "missing-from-sitemap",
                    "blocked-in-sitemap",
                    "missing-anchor",
                    "unknown-sitemap-url",
                    "missing-robots",
                    "duplicate-sitemap-url",
                    "directory-without-filename",
                },
            )

    def test_archive_changes_the_sitemap_not_the_address(self):
        path = "ereignisse/2027/01/quadrantiden.html"
        before = json.loads(self.run_audit(at="2027-01-04T06:29:02.444Z").stdout)
        after = json.loads(self.run_audit(at="2027-01-04T06:29:02.445Z").stdout)
        self.assertTrue(before["pages"][path]["listed"])
        self.assertFalse(after["pages"][path]["listed"])
        self.assertEqual(after["pages"][path]["state"], "archived")
        self.assertEqual(after["pages"][path]["canonical"], BASE + path)


if __name__ == "__main__":
    unittest.main()
