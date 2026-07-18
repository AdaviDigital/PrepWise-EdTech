#!/usr/bin/env node
/**
 * build-includes.js
 * ------------------------------------------------------------------
 * Inlines partials/header.html and partials/footer.html directly into
 * every top-level *.html page, between matching marker comments:
 *
 *   <!-- BEGIN:header --> ... <!-- END:header -->
 *   <!-- BEGIN:footer --> ... <!-- END:footer -->
 *
 * WHY: fetch()-ing the header/footer at runtime breaks when the site
 * is opened directly as a file (file://), which browsers block for
 * security reasons — a very common way people first preview a static
 * site. Inlining at build time means every page works immediately,
 * with zero JavaScript required just to see the nav and footer, on
 * ANY host (or no host at all).
 *
 * WORKFLOW: keep editing partials/header.html and partials/footer.html
 * as the single source of truth, then re-run this script to propagate
 * your changes to all pages:
 *
 *   node build-includes.js
 *
 * This script is idempotent — safe to run as many times as you like.
 * ------------------------------------------------------------------
 */
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const header = fs.readFileSync(path.join(ROOT, 'partials', 'header.html'), 'utf8').trim();
const footer = fs.readFileSync(path.join(ROOT, 'partials', 'footer.html'), 'utf8').trim();

function inject(html, name, content) {
  const re = new RegExp(`<!--\\s*BEGIN:${name}\\s*-->[\\s\\S]*?<!--\\s*END:${name}\\s*-->`, 'm');
  const block = `<!-- BEGIN:${name} -->\n${content}\n<!-- END:${name} -->`;
  if (!re.test(html)) {
    console.warn(`  (skipped: no BEGIN:${name}/END:${name} markers found)`);
    return html;
  }
  return html.replace(re, block);
}

const pages = fs
  .readdirSync(ROOT)
  .filter((f) => f.endsWith('.html') && fs.statSync(path.join(ROOT, f)).isFile());

let changed = 0;
for (const file of pages) {
  const full = path.join(ROOT, file);
  const original = fs.readFileSync(full, 'utf8');
  let updated = inject(original, 'header', header);
  updated = inject(updated, 'footer', footer);
  if (updated !== original) {
    fs.writeFileSync(full, updated, 'utf8');
    changed++;
    console.log(`✓ ${file}`);
  }
}

console.log(`\nDone. Updated ${changed}/${pages.length} page(s) from partials/header.html and partials/footer.html.`);
