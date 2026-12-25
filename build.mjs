// Сборка: node build.mjs → dist/index.html (один самодостаточный файл)
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
// Адрес сервера комнат для APK и отдельного файла: {"url": "https://…"}. Без него онлайн есть только на странице самого сервера
const url = existsSync('online.json') ? String(JSON.parse(readFileSync('online.json', 'utf8')).url || '').replace(/\/+$/, '') : '';
if (url && !/^https:\/\/[\w.-]+$/.test(url)) throw Error('online.json: нужен адрес вида https://имя');
const r = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', target: ['chrome90', 'safari15'], write: false, legalComments: 'eof', define: { ONLINE: JSON.stringify(url) } });
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script'), css = readFileSync('src/style.css', 'utf8');
mkdirSync('dist', { recursive: true });
const html = readFileSync('src/index.html', 'utf8').replace('/*CSS*/', () => css).replace('/*JS*/', () => js);
writeFileSync('dist/index.html', html); console.log('dist/index.html', (html.length / 1024).toFixed(0) + ' КБ');
