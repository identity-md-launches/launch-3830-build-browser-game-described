// Adds the share metadata (title, description, favicon, og:title, og:image) to the built
// dist/index.html after `npm run build`. The root index.html is protected platform code and
// stays untouched; the publisher rebuilds from src/game and ignores this export.
//
//   node tools/share-meta.mjs
import fs from 'node:fs';

const file = 'dist/index.html';
let html = fs.readFileSync(file, 'utf8');
if (html.includes('og:title')) {
  console.log('share metadata already present');
  process.exit(0);
}
const icon = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%230b0818'/%3E%3Ccircle cx='32' cy='32' r='22' fill='none' stroke='%233ef2ff' stroke-width='4'/%3E%3Ccircle cx='32' cy='36' r='11' fill='%232f57d8'/%3E%3Ccircle cx='28' cy='32' r='3' fill='%23eef4ff'/%3E%3C/svg%3E";
const desc = 'Gutter Ball: steer a marble down an endless neon storm drain. Dodge grates, jump gaps, graze close for a multiplier and beat your best score.';
const head = [
  '<title>Gutter Ball</title>',
  `<meta name="description" content="${desc}" />`,
  `<link rel="icon" type="image/svg+xml" href="${icon}" />`,
  '<meta property="og:title" content="Gutter Ball" />',
  `<meta property="og:description" content="${desc}" />`,
  `<meta property="og:image" content="${icon}" />`,
  '<meta property="og:type" content="website" />',
  '<meta name="theme-color" content="#0b0818" />',
].join('\n    ');
html = html.replace(/<title>[^<]*<\/title>/, head);
fs.writeFileSync(file, html);
console.log('share metadata added to dist/index.html');
