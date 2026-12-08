/**
 * Generates a local full-text search index from the published Markdown docs.
 *
 * Runs before the Docusaurus production build and writes
 * `static/search-index.json`, which is copied to the build root and fetched by
 * the client-side search modal. No external search service is required.
 *
 * Each entry:
 *   id    - stable unique identifier
 *   title - page title (from frontmatter or first H1)
 *   path  - navigable route (custom `slug` frontmatter, else /docs/<id>)
 *   content - plain-text body (markdown stripped) used for indexing & snippets
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DOCS_DIR = path.join(ROOT, 'docs');
const OUT_FILE = path.join(ROOT, 'static', 'search-index.json');

function readDirFiles(dir, extFilter) {
  const results = [];
  (function walk(current) {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (extFilter.test(entry.name)) {
        results.push(full);
      }
    }
  })(dir);
  return results;
}

function parseFrontmatter(text) {
  const match = text.match(/^---\n([\s\S]*?)\n---\n/);
  if (!match) return { body: text };
  const fm = {};
  for (const line of match[1].split('\n')) {
    const sep = line.indexOf(':');
    if (sep > 0) {
      const key = line.slice(0, sep).trim();
      let val = line.slice(sep + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      fm[key] = val;
    }
  }
  return { ...fm, body: text.slice(match[0].length) };
}

function stripMarkdown(text) {
  let t = text;
  // Remove code blocks
  t = t.replace(/```[\s\S]*?```/g, ' ');
  // Remove inline code
  t = t.replace(/`[^`]*`/g, ' ');
  // Images: ![alt](url) -> alt
  t = t.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1');
  // Links: [text](url) -> text
  t = t.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');
  // Reference-style links: [text][id] -> text
  t = t.replace(/\[([^\]]*)\]\[[^\]]*\]/g, '$1');
  // Headings
  t = t.replace(/^#{1,6}\s+/gm, ' ');
  // Blockquotes
  t = t.replace(/^>\s+/gm, ' ');
  // List markers
  t = t.replace(/^[\s]*[-*+]\s+/gm, ' ');
  t = t.replace(/^[\s]*\d+\.\s+/gm, ' ');
  // Horizontal rules / emphasis markers
  t = t.replace(/^[-*_]{3,}\s*$/gm, ' ');
  t = t.replace(/[*_~]+/g, '');
  // HTML tags
  t = t.replace(/<[^>]*>/g, ' ');
  // Collapse whitespace
  t = t.replace(/\s+/g, ' ').trim();
  return t;
}

function computePath(relativePath, slug) {
  if (slug) return slug;
  let p = relativePath.replace(/\.mdx?$/, '');
  return '/docs/' + p;
}

function main() {
  if (!fs.existsSync(DOCS_DIR)) {
    console.error(`[generate-search-index] docs directory not found: ${DOCS_DIR}`);
    process.exit(1);
  }

  const files = readDirFiles(DOCS_DIR, /\.mdx?$/);
  const index = [];

  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8');
    const { title, slug, ...frontmatter } = parseFrontmatter(text);
    const body = frontmatter.body || text;

    // Relative path from docs dir (posix separators)
    const relativePath = path.relative(DOCS_DIR, file).split(path.sep).join('/');

    // Title: frontmatter title, else first H1, else filename
    let pageTitle = title;
    if (!pageTitle) {
      const h1Match = body.match(/^#\s+(.+)$/m);
      pageTitle = h1Match ? h1Match[1].trim() : path.basename(relativePath);
    }

    const content = stripMarkdown(body);
    const id = relativePath;

    index.push({
      id,
      title: pageTitle,
      path: computePath(relativePath, slug),
      content,
    });
  }

  index.sort((a, b) => a.title.localeCompare(b.title));

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify(index, null, 2), 'utf8');

  console.log(
    `[generate-search-index] Wrote ${index.length} doc(s) to ${OUT_FILE}`,
  );
}

main();
