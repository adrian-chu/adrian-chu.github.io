# Adrian Chun-Pong Chu’s website

The three public pages from the Google Site are editable here. The layout follows the original at desktop, tablet and phone widths. To change text or a formula, edit the corresponding Markdown file. The publishing workflow turns LaTeX into MathML in the page. Visitors do not need a plugin.

| Page | File to edit |
| --- | --- |
| Homepage, research, publications and slides | `site/index.md` |
| Enumerative differential geometry and the lecture notes | `site/enumerative/index.md` |
| The p-widths Database | `site/p-widths/index.md` |

The portrait is `site/assets/profile.png`. The original lecture-note PDF is `site/enumerative/lecture-notes.pdf`. Paper, collaborator and talk-slide links keep their public destinations. The talk slides still live on Google Drive. Keep those files shared with readers unless you later move them into the repository.

## Make a first edit

Open a Markdown file on GitHub, click the pencil and change the text. You can type LaTeX directly. For instance, write this in a paragraph:

```text
The Einstein equation is $\operatorname{Ric}(g)=\lambda g$.
```

For a displayed equation, put the opening and closing `$$` on separate lines. Use a blank line before and after the display.

```text
$$
\int_M R_g\,dV_g
$$
```

Click **Commit changes**. A commit to the `main` branch starts the build. To review before publishing, make the edit on a new branch. Merge it into `main` when ready.

Formatting around the source text preserves the original homepage disclosures, grid and table cells. When editing the words and equations, leave the surrounding tags and lines beginning with `:::` in place. The site uses Pandoc's math support. It can handle common symbols and expressions, but it does not compile a LaTeX preamble or arbitrary TeX packages.

## Set up GitHub Pages

If you are starting from the migration download, unzip it. Open `Preview/index.html` to see the working local copy. Use the files inside `Repository` for publishing.

1. Sign in and open [Create a new repository](https://github.com/new). For a personal site at `https://USERNAME.github.io/`, name the repository `USERNAME.github.io`, substituting your actual username in lowercase. On GitHub Free, choose **Public**. Initialize with a README so the `main` branch exists. If you already use this address, compare the changes on a new branch before replacing any files.
2. In the repository choose **Settings → Pages → Build and deployment → Source → GitHub Actions**.
3. With the new repository's `main` branch selected, choose **Add file → Upload files**. Drag the `site` and `build` folders from inside `Repository` onto the upload page, then commit. These folders should end up as `site/index.md` and `build/site.py` at the root. Do not upload the ZIP or its enclosing folder.
4. Choose **Add file → Create new file**. Enter `.github/workflows/pages.yml` as the filename. Paste in the contents of `Setup/publish-workflow.txt` from the download and commit. This step makes the workflow available even when Finder hides the `.github` directory. If using Git or GitHub Desktop, you can instead commit the entire contents of `Repository`, including the already-prepared `.github/workflows/pages.yml`, in one push.
5. Open the **Actions** tab, select **Publish website**, and wait for a successful deployment. The finished link is under **Settings → Pages → Visit site**. If the initial build ran before Pages was enabled, open **Actions → Publish website → Run workflow** and choose `main`.
6. Check the new public homepage, its photo, the three collapsible sections, the paper/slide links and both expository pages. Read a few formulas on your phone and tablet. Then add a prominent link to the new address on the old Google homepage and update your Cornell profile, CV and other profiles you maintain. Keep the old site online so old links still lead somewhere useful.

An optional [Google Takeout](https://takeout.google.com/) export can back up your own site and Drive material before you change the old site. This migration was based on the public pages. It does not include unpublished Google Sites drafts, revision history or private Drive material.

## Build a local copy from source

Install [Pandoc](https://pandoc.org/installing.html) and Python 3. In this directory run:

```sh
python3 build/site.py
```

Open `_site/index.html` in a browser. To serve it locally, run `python3 -m http.server 8000 --directory _site` and visit `http://localhost:8000/`. The build recreates only the generated `_site` directory.

## Layout and compatibility

Body text uses Twentieth Century when the browser can access a locally installed copy, including one named Tw Cen MT. Other readers see Jost, bundled with the site under the [SIL Open Font License](site/assets/fonts/Jost-OFL.txt). Its single-storey “a”, adjusted scale, and true italics bring its appearance closer to the Google Site. The site name keeps the original Lato Light via Google Fonts. Mathematics is part of the document. Text and the table follow the height they need as the window changes size. Browser math fonts can make formulas and line breaks look slightly different from the original, especially in the database. Very long new formulas may need explicit line breaks.

The name at the top links to the homepage. The original Google Sites publishing interface and its branded information/report controls are omitted. Familiar page paths on the new host have small forwarding pages. The repository cannot redirect traffic at the old `sites.google.com` address.

See [GitHub's Pages setup guide](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site), [the workflow guide](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages), and [editing files in a browser](https://docs.github.com/en/repositories/working-with-files/managing-files/editing-files).
