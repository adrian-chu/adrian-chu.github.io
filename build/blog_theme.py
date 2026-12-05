"""HTML shells for the public blog. The Markdown renderer supplies the article body."""
from collections.abc import Mapping
from html import escape
from urllib.parse import quote
import re

TITLE = "Adrian Chu’s Math Blog"
PERSONAL = "https://sites.google.com/view/adrianchu/"
_SLUG = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*\Z")

def _read(post, key):
    value = post[key] if isinstance(post, Mapping) else getattr(post, key)
    return str(value)

def _inline(post, key, rendered_key):
    """Use the validated renderer's inline fragment, or escape the plain field."""
    fragment = post.get(rendered_key) if isinstance(post, Mapping) else getattr(post, rendered_key, None)
    return fragment if isinstance(fragment, str) else escape(_read(post, key))

def _slug(post):
    value = _read(post, "slug")
    if not _SLUG.fullmatch(value):
        raise ValueError(f"Invalid blog slug {value!r}")
    return value

def _head(title, description):
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#fcfbf8">
<title>{escape(title)}</title>
<meta name="description" content="{escape(description, quote=True)}">
<link rel="alternate" type="application/rss+xml" title="Adrian Chu’s Math Blog" href="/feed.xml">
<link rel="stylesheet" href="/assets/site.css">
<link rel="stylesheet" href="/assets/math-blog.css">
<link rel="stylesheet" href="/assets/blog.css">
</head>'''

def _navigation():
    return f'''<a class="skip" href="#main">Skip to content</a>
<header class="notebook-header"><div class="notebook-header-inner">
<a href="/" class="notebook-wordmark" aria-label="{escape(TITLE, quote=True)} home"><span class="notebook-symbol" aria-hidden="true">∂</span>Adrian Chu</a>
<nav aria-label="Site"><a href="{PERSONAL}">Personal website <svg aria-hidden="true" focusable="false" viewBox="0 0 16 16" fill="none"><path d="M3.5 12.5l9-9m-7 0h7v7" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg></a></nav>
</div></header>'''

def _footer(slug=None):
    edit_url = "/editor/" if slug is None else "/editor/?post=" + quote(slug, safe="")
    return f'''<footer class="notebook-footer"><div class="notebook-footer-inner">
<a href="/">{escape(TITLE)}</a><span class="notebook-tools"><a href="/feed.xml">RSS</a><a href="{edit_url}">Open editor</a></span>
</div></footer>'''

def home_page(posts):
    intro = "Notes on minimal surfaces, min-max theory, and geometric analysis."
    rows = []
    for post in posts:
        slug = _slug(post)
        title = _inline(post, "title", "_titleHtml")
        summary = _inline(post, "summary", "_summaryHtml").strip()
        summary_line = f'<p>{summary}</p>' if summary else ''
        rows.append(f'''<li class="notebook-entry"><a href="/{slug}/"><span>{title}</span>
<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none"><path d="M4 12h15m-6-6 6 6-6 6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg></a>{summary_line}</li>''')
    return _head(TITLE, intro) + f'''
<body class="notebook">
{_navigation()}
<main id="main" class="notebook-index">
<header class="notebook-intro"><h1>{escape(TITLE)}</h1><p>{intro}</p></header>
<section class="notebook-contents" aria-labelledby="post-list-title">
<h2 id="post-list-title">Posts</h2>
<ul>{''.join(rows)}</ul>
</section></main>
{_footer()}
</body></html>
'''

def post_page(post, rendered_body):
    slug = _slug(post)
    title = _read(post, "title")
    summary = _read(post, "summary")
    rendered_title = _inline(post, "title", "_titleHtml")
    rendered_summary = _inline(post, "summary", "_summaryHtml").strip()
    summary_line = f'<p>{rendered_summary}</p>' if rendered_summary else ''
    return _head(f"{title} | {TITLE}", summary) + f'''
<body class="notebook">
{_navigation()}
<main id="main" class="notebook-reader">
<article><header class="notebook-post-intro">
<a class="notebook-back" href="/"><span aria-hidden="true">←</span> All posts</a>
<h1>{rendered_title}</h1>
{summary_line}
</header>
<div class="math-blog-content post-content">
{rendered_body}
</div></article>
</main>
{_footer(slug)}
</body></html>
'''
