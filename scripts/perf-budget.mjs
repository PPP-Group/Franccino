#!/usr/bin/env node
/**
 * Orçamento de desempenho do site (docs/seguranca-e-desempenho.md, "Orçamento"): depois do `next build`, soma o
 * JavaScript e o CSS que cada página carrega na primeira visita (com gzip) e falha quando uma página passa do limite
 * gravado em `web/perf-budget.json`, ou quando aparece página nova sem limite.
 *
 *   node scripts/perf-budget.mjs          confere (CI, depois do build)
 *   node scripts/perf-budget.mjs --write  grava os limites: o peso de hoje + 10%. Só de propósito: o aumento aparece no
 *                                         diff e o PR explica por quê.
 *
 * Regra: quando o peso estoura por código novo, a primeira resposta é carregar sob demanda, não subir o limite.
 */
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { gzipSync } from 'node:zlib';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const next = join(root, 'web', '.next');
const budgetPath = join(root, 'web', 'perf-budget.json');
const MARGIN = 1.1;

if (!existsSync(join(next, 'build-manifest.json'))) {
  console.error('Orçamento de desempenho: rode `pnpm --filter web build` antes.');
  process.exit(1);
}

const gzipKb = new Map();
const sizeOf = (file) => {
  if (!gzipKb.has(file)) {
    const path = join(next, file);
    gzipKb.set(file, existsSync(path) ? gzipSync(readFileSync(path), { level: 9 }).length / 1024 : 0);
  }
  return gzipKb.get(file);
};

const buildManifest = JSON.parse(readFileSync(join(next, 'build-manifest.json'), 'utf8'));
const rootFiles = [...(buildManifest.rootMainFiles ?? []), ...(buildManifest.polyfillFiles ?? [])];

/** Os manifestos de cada página do App Router: o que a página e os layouts acima dela carregam. */
function manifests(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...manifests(path));
    else if (name === 'page_client-reference-manifest.js') out.push(path);
  }
  return out;
}

const measured = {};
for (const file of manifests(join(next, 'server', 'app'))) {
  const route = '/' + relative(join(next, 'server', 'app'), file).replace(/\\/g, '/').replace(/\/?page_client-reference-manifest\.js$/, '');
  if (route.startsWith('/_') || route.includes('/api/')) continue;
  const text = readFileSync(file, 'utf8');
  // `globalThis.__RSC_MANIFEST["/rota/page"] = {...};`
  const json = text.match(/\]\s*=\s*(\{[\s\S]*\})\s*;?\s*$/)?.[1] ?? '';
  let manifest;
  try {
    manifest = JSON.parse(json);
  } catch {
    continue;
  }
  const js = new Set(rootFiles);
  const css = new Set();
  // A página e os layouts acima dela (os limites de erro e "não encontrado" só carregam quando acontecem).
  const keep = (key) => /\/(?:layout|page)$/.test(key) && !key.includes('global-error');
  for (const [key, files] of Object.entries(manifest.entryJSFiles ?? {})) if (keep(key)) files.forEach((f) => js.add(f));
  for (const [key, files] of Object.entries(manifest.entryCSSFiles ?? {}))
    if (keep(key)) files.forEach((f) => !f.inlined && css.add(typeof f === 'string' ? f : f.path));
  const sum = (set) => Math.round([...set].reduce((total, f) => total + sizeOf(f), 0));
  measured[route] = { jsKb: sum(js), cssKb: sum(css) };
}

const routes = Object.keys(measured).sort();
if (routes.length === 0) {
  console.error('Orçamento de desempenho: nenhuma página encontrada no build.');
  process.exit(1);
}

if (process.argv.includes('--write')) {
  const budget = Object.fromEntries(
    routes.map((r) => [r, { jsKb: Math.ceil(measured[r].jsKb * MARGIN), cssKb: Math.ceil(measured[r].cssKb * MARGIN) }]),
  );
  writeFileSync(budgetPath, JSON.stringify({ margin: MARGIN, routes: budget }, null, 2) + '\n');
  console.log(`Orçamento gravado (${routes.length} páginas, peso de hoje + 10%) em web/perf-budget.json.`);
  for (const r of routes) console.log(`  ${r}: JS ${measured[r].jsKb} KB, CSS ${measured[r].cssKb} KB`);
  process.exit(0);
}

const budget = existsSync(budgetPath) ? JSON.parse(readFileSync(budgetPath, 'utf8')).routes : {};
const problems = [];
for (const r of routes) {
  const limit = budget[r];
  if (!limit) {
    problems.push(`${r}: página nova sem limite (JS ${measured[r].jsKb} KB, CSS ${measured[r].cssKb} KB); grave com --write`);
    continue;
  }
  if (measured[r].jsKb > limit.jsKb) problems.push(`${r}: JS ${measured[r].jsKb} KB passou do limite de ${limit.jsKb} KB`);
  if (measured[r].cssKb > limit.cssKb) problems.push(`${r}: CSS ${measured[r].cssKb} KB passou do limite de ${limit.cssKb} KB`);
}

if (problems.length > 0) {
  console.error(`Orçamento de desempenho: ${problems.length} problema(s)\n`);
  for (const p of problems) console.error(`- ${p}`);
  console.error('\nPrimeiro tente carregar sob demanda. Subir o limite só de propósito (--write), explicado no PR.');
  process.exit(1);
}
const heaviest = routes.reduce((a, b) => (measured[a].jsKb >= measured[b].jsKb ? a : b));
console.log(`Orçamento de desempenho: ok (${routes.length} páginas; a mais pesada, ${heaviest}, com ${measured[heaviest].jsKb} KB de JS).`);
