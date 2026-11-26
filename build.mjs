// Inlines the bundle into src/template.html and writes index.html (a single self-contained page).
import { readFileSync, writeFileSync } from 'node:fs';
const t = readFileSync('src/template.html', 'utf8');
const b = readFileSync('dist.js', 'utf8').replaceAll('</script', '<\\/script');
writeFileSync('index.html', t.replace('/*BUNDLE*/', () => b));
