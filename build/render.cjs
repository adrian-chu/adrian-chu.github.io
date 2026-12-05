#!/usr/bin/env node
const fs = require('node:fs');
const { renderHome } = require('../frontend/home.cjs');
const { renderPost } = require('../frontend/renderer.cjs');
try {
  const input = fs.readFileSync(0, 'utf8');
  if (input.length > 2000000) throw new Error('The render request is too large.');
  const data = JSON.parse(input);
  const result = process.argv.includes('--home') ? renderHome(data.home, data.posts) : renderPost(data);
  process.stdout.write(process.argv.includes('--json') ? JSON.stringify({ html: result.html, titleHtml: result.titleHtml, summaryHtml: result.summaryHtml, entriesHtml: result.entriesHtml }) : result.html);
} catch (error) {
  process.stderr.write(`Markdown/LaTeX: ${error.message || error}\n`);
  process.exitCode = 1;
}
