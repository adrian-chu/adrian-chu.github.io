#!/usr/bin/env node
const fs = require('node:fs');
const { renderPost } = require('../frontend/renderer.cjs');
try {
  const input = fs.readFileSync(0, 'utf8');
  if (input.length > 2000000) throw new Error('The render request is too large.');
  const post = JSON.parse(input);
  const result = renderPost(post);
  process.stdout.write(process.argv.includes('--json') ? JSON.stringify({ html: result.html, titleHtml: result.titleHtml, summaryHtml: result.summaryHtml }) : result.html);
} catch (error) {
  process.stderr.write(`Markdown/LaTeX: ${error.message || error}\n`);
  process.exitCode = 1;
}
