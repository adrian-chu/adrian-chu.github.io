"""Build the public blog. Only JSON posts explicitly committed in posts/ become public."""
from __future__ import annotations
import hashlib
import html
import json
import re
import shutil
import subprocess
import xml.etree.ElementTree as ET
from email.utils import formatdate
from pathlib import Path
from blog_theme import home_page, post_page

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "_site"
RESERVED = {"editor", "preview", "assets", "post-data", "posts", "home-page",
            "the-p-widths-database", "enumerative-differential-geometry", "blog-index"}
ALIASES = {"home-page": "/", "the-p-widths-database": "/p-widths/",
           "enumerative-differential-geometry": "/enumerative/"}
SLUG = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*\Z")
KEYS = {"slug", "title", "summary", "body"}

def load_post(path: Path) -> tuple[dict, str]:
    raw = path.read_bytes()
    data = json.loads(raw)
    if not isinstance(data, dict) or set(data) != KEYS or any(not isinstance(v, str) for v in data.values()):
        raise ValueError(f"{path.name}: expected strings for slug, title, summary, and body")
    slug = data["slug"]
    if not SLUG.fullmatch(slug) or len(slug) > 80 or slug in RESERVED or path.stem != slug:
        raise ValueError(f"{path.name}: invalid, reserved, or mismatched slug")
    if not data["title"].strip() or len(data["title"]) > 200 or len(data["summary"]) > 600:
        raise ValueError(f"{path.name}: expected a title up to 200 characters and a summary up to 600")
    if not data["body"].strip() or len(data["body"].encode("utf-8")) > 300000:
        raise ValueError(f"{path.name}: body must contain 1–300,000 UTF-8 bytes")
    sha = hashlib.sha1(b"blob " + str(len(raw)).encode() + b"\0" + raw).hexdigest()
    return data, sha

def order_key(path: Path) -> int:
    # Adding a new post moves it to the front. Editing an older one keeps its place.
    try:
        r = subprocess.run(["git", "log", "-1", "--diff-filter=A", "--format=%ct", "--",
                            str(path.relative_to(ROOT))], cwd=ROOT, capture_output=True, text=True)
        return int(r.stdout.strip() or 0)
    except (OSError, ValueError):
        return 0

def render(post: dict) -> dict:
    result = subprocess.run(["node", "build/render.cjs", "--json"], cwd=ROOT, input=json.dumps(post),
                            text=True, encoding="utf-8", stdout=subprocess.PIPE, check=True)
    return json.loads(result.stdout)

def put(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")

def feeds(index, dates):
    base = "https://adrian-chu.github.io"
    rss = ET.Element("rss", version="2.0")
    channel = ET.SubElement(rss, "channel")
    for key, value in {"title": "Adrian Chu’s Math Blog", "link": base + "/",
                       "description": "Notes on minimal surfaces, min-max theory, and geometric analysis."}.items():
        ET.SubElement(channel, key).text = value
    ns = "http://www.sitemaps.org/schemas/sitemap/0.9"
    urls = ET.Element("urlset", xmlns=ns)
    ET.SubElement(ET.SubElement(urls, "url"), "loc").text = base + "/"
    for row in index:
        url = base + row["url"]
        item = ET.SubElement(channel, "item")
        for key, val in [("title", row["title"]), ("description", row["summary"]), ("link", url)]:
            ET.SubElement(item, key).text = val
        ET.SubElement(item, "guid", isPermaLink="true").text = url
        if dates.get(row["slug"]):
            ET.SubElement(item, "pubDate").text = formatdate(dates[row["slug"]], usegmt=True)
        ET.SubElement(ET.SubElement(urls, "url"), "loc").text = url
    for name, doc in [("feed.xml", rss), ("sitemap.xml", urls)]:
        ET.ElementTree(doc).write(OUT / name, encoding="utf-8", xml_declaration=True)

def main():
    if not (ROOT / "site/assets/math-blog.css").is_file():
        raise SystemExit("Run npm ci and npm run build before python3 build/site.py.")
    paths = list((ROOT / "posts").glob("*.json"))
    dates = {p.stem: order_key(p) for p in paths}
    paths.sort(key=lambda p: (-dates[p.stem], p.stem))
    published = [(p, *load_post(p)) for p in paths]
    if OUT.exists():
        shutil.rmtree(OUT)
    shutil.copytree(ROOT / "site", OUT, ignore=shutil.ignore_patterns(".*", "*.md", "__pycache__"))
    index = []
    display_index = []
    for path, post, sha in published:
        slug = post["slug"]
        dest = OUT / slug / "index.html"
        if dest.exists():
            raise ValueError(f"{slug} conflicts with an existing site page")
        rendered = render(post)
        labels = {"_titleHtml": rendered["titleHtml"], "_summaryHtml": rendered["summaryHtml"]}
        put(dest, post_page(post | labels, rendered["html"]))
        (OUT / "post-data").mkdir(exist_ok=True)
        shutil.copyfile(path, OUT / "post-data" / path.name)
        index.append({k: post[k] for k in ("slug", "title", "summary")} | {"url": f"/{slug}/", "sha": sha})
        display_index.append(index[-1] | labels)
    put(OUT / "index.html", home_page(display_index))
    feeds(index, dates)
    put(OUT / "blog-index.json", json.dumps(index, ensure_ascii=False, indent=2) + "\n")
    for slug, to in ALIASES.items():
        safe = html.escape(to, quote=True)
        put(OUT / slug / "index.html",
            f'<!doctype html><html lang="en"><meta charset="utf-8"><meta name="robots" content="noindex">'
            f'<title>Page moved</title><meta http-equiv="refresh" content="0;url={safe}">'
            f'<a href="{safe}">Continue to the blog</a></html>')
    put(OUT / "404.html", '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" '
        'content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/assets/site.css">'
        '<title>Page not found | Adrian Chu’s Math Blog</title><main style="max-width:40rem;margin:12vh auto;padding:1.25rem">'
        '<h1>Page not found</h1><p><a href="/">Return to the blog</a> or '
        '<a href="https://sites.google.com/view/adrianchu/">visit my personal website</a>.</p></main></html>')
    (OUT / ".nojekyll").touch()
    print(f"Built {len(index)} published posts, the blog homepage, and the editor.")

if __name__ == "__main__":
    main()
