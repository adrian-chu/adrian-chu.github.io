# Adrian Chu’s Math Blog

[Read the blog](https://adrian-chu.github.io/) · [Open the editor](https://adrian-chu.github.io/editor/) · [Writing guide](https://adrian-chu.github.io/editor/guide/) · [Personal Google Site](https://sites.google.com/view/adrianchu/)

## Edit the home page

Open [Home page in the studio](https://adrian-chu.github.io/editor/?page=home), or choose **Home page** in the studio sidebar. On a phone, open the sidebar from the top left. Edit the title, subtitle, and optional introduction. The introduction accepts Markdown and LaTeX. The list underneath updates automatically when posts are published. Preview your changes, then choose **Review & publish** when ready.

## Write a post

Open the editor to start a new draft or select an existing post. Type paragraphs and LaTeX together. Use `$...$` for inline math and `$$` on their own lines for display math. For example, write `The metric satisfies $\operatorname{Ric}_g = \lambda g$.`

Click a paragraph in the live preview to jump to its source. Open **Sections** to rearrange whole sections. Use the device controls to check the article at different screen widths. The editor saves drafts in this browser's local storage. Readers cannot see them through the website. Export important drafts before clearing browser data or switching devices. Previewing or saving a local draft does not write to GitHub.

The body uses 14 pt Twentieth Century with 1.2 line spacing. To override the default, select a passage in the writing area and choose **Font size** in the toolbar. With no selection, the control applies to the current paragraph or block. Press **Shift+Enter** to start a new line in the same paragraph, or leave a blank line to start a new paragraph.

## Publish

Choose **Review & publish** on the homepage or post you are editing. The editor supports two methods.

* The GitHub website method copies the page source for you. Paste it into the linked GitHub file editor, review the changes, then commit to `main`. It uses your normal GitHub sign-in.
* The direct method sends the reviewed page to GitHub's Contents API after you enter a fine-grained token restricted to `adrian-chu/adrian-chu.github.io` with **Contents** read and write access. The editor keeps the token in memory only. It checks the original file revision before updating it. Never put a token in source control, an article, a chat message, or an issue.

Only an authorized GitHub writer can change the repository. An accepted commit starts the Pages workflow. New posts appear on the home page automatically when the build completes. Published files and their Git history are public. Subsequent local changes remain drafts until you choose to publish again.

## Content

The source for each post is `posts/<slug>.json`. It contains four strings named `slug`, `title`, `summary`, and `body`. The body uses Markdown with KaTeX math. Keep the slug unchanged when revising an existing post so citations continue working. The homepage content lives in `pages/home.json`. Use the GitHub file history to review earlier published versions.

The initial articles keep their familiar links at `/enumerative/` and `/p-widths/`. The lecture PDF remains at `/enumerative/lecture-notes.pdf`. Blog posts use the supplied Twentieth Century regular and bold fonts. Prose emphasis is displayed upright. Mathematical variables keep their usual typesetting.

The personal site on Google Sites is maintained separately. Publishing this blog does not change it.

## Local build

Use Node 24, npm, and Python 3.10 or newer.

```sh
npm ci
npm test
npm run build
python3 build/site.py
python3 -m http.server 8000 --directory _site
```

Visit `http://localhost:8000/` and `http://localhost:8000/editor/`. The reader pages are pre-rendered HTML with accessible math. Draft preview uses the same renderer in a sandboxed iframe. The Pages build copies only the public website and committed posts. Browser drafts and tokens are never inputs to the build.

The last pre-blog version of the former academic homepage remains in the repository history at commit `c4c12917096a02b712dc617bfd28bd28a9f9f1e3`.
