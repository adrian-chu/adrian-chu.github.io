"""Build GitHub Pages output from Markdown. Requires only Python 3 and Pandoc."""
import html
import os
from pathlib import Path
import shutil
import subprocess

ROOT = Path(__file__).resolve().parents[1]
SOURCE, OUT = ROOT / "site", ROOT / "_site"
# Also preserve familiar Google Sites path names on the new host.
ALIASES = {"home-page": "index.html", "the-p-widths-database": "p-widths/index.html",
           "enumerative-differential-geometry": "enumerative/index.html"}
STYLES = {"index.md": "home", "p-widths/index.md": "widths", "enumerative/index.md": "enumerative"}

def main():
    if not shutil.which("pandoc"):
        raise SystemExit("Install Pandoc, then run python3 build/site.py again.")
    if OUT.exists():
        shutil.rmtree(OUT)
    for src in sorted(p for p in SOURCE.rglob("*") if p.is_file()):
        rel = src.relative_to(SOURCE)
        dest = OUT / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        if src.suffix != ".md":
            shutil.copy2(src, dest)
            continue
        prefix = "../" * (len(rel.parts) - 1)
        sheet = STYLES.get(rel.as_posix(), "site")
        subprocess.run(["pandoc", "-f", "markdown+tex_math_dollars+fenced_divs+bracketed_spans+markdown_in_html_blocks",
                        "-t", "html5", "--standalone", "--mathml", "--wrap=none", "--template", str(ROOT / "build/page.html"),
                        "--lua-filter", str(ROOT / "build/links.lua"),
                        *(["--lua-filter", str(ROOT / "build/width-breaks.lua")] if sheet == "widths" else []),
                        "--variable", "prefix=" + prefix, "--variable", "sheet=" + sheet,
                        "--variable", "pageclass=" + ("home" if sheet == "home" else "subpage"),
                        "--output", str(dest.with_suffix(".html")), str(src)], check=True)
    for alias, dest in ALIASES.items():
        p = OUT / alias / "index.html"
        p.parent.mkdir(parents=True, exist_ok=True)
        if p.exists(): continue
        target = html.escape(os.path.relpath(OUT / dest, p.parent), quote=True)
        p.write_text(f'<!doctype html><html lang="en"><meta charset="utf-8"><title>Page moved</title>'
                     f'<meta http-equiv="refresh" content="0;url={target}"><p><a href="{target}">Continue to this page</a></p></html>', encoding="utf-8")
    (OUT / ".nojekyll").touch()
    print(f"Built {sum(1 for _ in SOURCE.rglob('*.md'))} pages in {OUT}")

if __name__ == "__main__":
    main()
