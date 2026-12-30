/* global process, console */
// Mengubah ekspor Stitch (<layar>/code.html) menjadi halaman statis di public/desain.
// Pakai: node scripts/build-design.mjs <folder hasil ekstrak zip Stitch>
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
import forms from '@tailwindcss/forms';
import containerQueries from '@tailwindcss/container-queries';

const source = process.argv[2];
if (!source) throw new Error('Sebutkan folder ekspor Stitch.');
const out = path.join(import.meta.dirname, '..', 'public', 'desain');
mkdirSync(path.join(out, 'img'), { recursive: true });

export const slugOf = (dir) => dir.replace(/_arkela|arkela_/g, '').replace(/_bimbel_cendekia/, '');

let count = 0;
for (const dir of readdirSync(source)) {
  const file = path.join(source, dir, 'code.html');
  if (!existsSync(file)) continue;
  let html = readFileSync(file, 'utf8');
  const slug = slugOf(dir);

  // Konfigurasi Tailwind tiap layar dibaca dari skrip bawaannya.
  const sandbox = { tailwind: {} };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  html = html.replace(/<script\b[^>]*>(?:(?!<\/script>)[\s\S])*?tailwind\.config\s*=[\s\S]*?<\/script>/g, (tag) => {
    vm.runInNewContext(tag.replace(/^<script[^>]*>|<\/script>$/g, ''), sandbox);
    return '';
  });
  html = html.replace(/<script\b[^>]*cdn\.tailwindcss\.com[^>]*><\/script>/g, '');

  const config = { ...sandbox.tailwind.config, content: [{ raw: html, extension: 'html' }], plugins: [forms, containerQueries] };
  const { css } = await postcss([tailwindcss(config)]).process('@tailwind base;@tailwind components;@tailwind utilities;', { from: undefined });

  html = html.replace(/src="images\/([^"]+)"/g, (_, name) => {
    const image = path.join(source, dir, 'images', name);
    if (!existsSync(image)) return `src="images/${name}"`;
    copyFileSync(image, path.join(out, 'img', `${slug}-${name}`));
    return `src="img/${slug}-${name}"`;
  });
  html = html.replace('</head>', () => `<style>${css}</style>\n</head>`).replace(/<\/body>(?![\s\S]*<\/body>)/, () => '<script src="bridge.js"></script>\n</body>');
  writeFileSync(path.join(out, `${slug}.html`), html);
  count += 1;
}
console.log(`${count} layar ditulis ke public/desain`);
