// Сборка: node build.mjs → dist/index.html (один самодостаточный файл)
import { build, transform } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
// Адрес сервера комнат для APK и отдельного файла: {"url": "https://…"}. Без него онлайн есть только на странице самого сервера
const url = existsSync('online.json') ? String(JSON.parse(readFileSync('online.json', 'utf8')).url || '').replace(/\/+$/, '') : '';
if (url && !/^https:\/\/[\w.-]+$/.test(url)) throw Error('online.json: нужен адрес вида https://имя');
// WebView на старых телефонах бывает намного старше Chrome с Google Play: в эмуляторе Android 11 стоит версия 83
const OLD = ['chrome80', 'safari15'];
const r = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', target: OLD, write: false, legalComments: 'eof', define: { ONLINE: JSON.stringify(url) } });
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script'), css = (await transform(readFileSync('src/style.css', 'utf8'), { loader: 'css', target: OLD, minifyWhitespace: true })).code;
mkdirSync('dist', { recursive: true });
const html = readFileSync('src/index.html', 'utf8').replace('/*CSS*/', () => css).replace('/*JS*/', () => js);
writeFileSync('dist/index.html', html); console.log('dist/index.html', (html.length / 1024).toFixed(0) + ' КБ');
