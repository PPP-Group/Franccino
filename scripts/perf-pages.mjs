#!/usr/bin/env node
/**
 * Tempo das páginas num celular lento (docs/seguranca-e-desempenho.md, "Orçamento"): o Chrome instalado na máquina, sem
 * dependência nova, com a CPU 4x mais lenta e 4G lenta (150 ms, 1,6 Mbps). Três visitas por página, sem cache, e a
 * mediana. Falha com erro de JavaScript em qualquer visita ou acima do limite de `web/perf-pages.json`.
 *
 *   node scripts/perf-pages.mjs http://localhost:3000 [--write]
 *
 * `PERF_BASIC_AUTH=usuario:senha` para um site com senha; `CHROME_PATH` para outro Chrome. `--write` grava os limites:
 * tempo com folga de 2x (as máquinas variam), pedidos com 10%. Nunca subir o limite para passar: se todas as páginas
 * ficaram lentas de uma vez, a máquina estava ocupada; se só a mudada, a causa é o código.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const base = (process.argv[2] ?? 'http://localhost:3000').replace(/\/$/, '');
const write = process.argv.includes('--write');
const limitsPath = join(fileURLToPath(new URL('..', import.meta.url)), 'web', 'perf-pages.json');
const RUNS = 3;
const PAGES = ['/pt', '/pt/produtos', '/pt/colecoes', '/pt/lojas', '/pt/sala-para-montar'];
const chrome =
  process.env.CHROME_PATH ??
  ['/usr/bin/google-chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find((p) => existsSync(p));
if (!chrome) throw new Error('Chrome não encontrado: defina CHROME_PATH.');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const auth = process.env.PERF_BASIC_AUTH
  ? { Authorization: `Basic ${Buffer.from(process.env.PERF_BASIC_AUTH).toString('base64')}` }
  : {};

const profile = mkdtempSync(join(tmpdir(), 'perf-'));
const browser = spawn(chrome, [
  '--headless=new',
  '--remote-debugging-port=9333',
  `--user-data-dir=${profile}`,
  '--no-first-run',
  '--no-sandbox',
  '--disable-extensions',
  'about:blank',
]);

async function endpoint(path, init) {
  for (let i = 0; i < 60; i++) {
    try {
      const response = await fetch(`http://127.0.0.1:9333${path}`, init);
      if (response.ok) return await response.json();
    } catch {
      // O Chrome ainda está abrindo.
    }
    await sleep(500);
  }
  throw new Error('O Chrome não abriu.');
}

/** Uma visita numa aba nova, sem cache. */
async function visit(path) {
  const tab = await endpoint('/json/new?about:blank', { method: 'PUT' });
  const socket = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  let id = 0;
  const pending = new Map();
  const errors = [];
  let requests = 0;
  let loaded;
  const load = new Promise((resolve) => (loaded = resolve));
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      pending.get(message.id)?.(message);
      pending.delete(message.id);
    } else if (message.method === 'Runtime.exceptionThrown') {
      const detail = message.params.exceptionDetails;
      errors.push(detail.exception?.description?.split('\n')[0] ?? detail.text);
    } else if (message.method === 'Network.requestWillBeSent') {
      requests += 1;
    } else if (message.method === 'Page.loadEventFired') {
      loaded();
    }
  };
  const send = (method, params = {}) =>
    new Promise((resolve) => {
      id += 1;
      pending.set(id, resolve);
      socket.send(JSON.stringify({ id, method, params }));
    });

  await Promise.all(['Page.enable', 'Runtime.enable', 'Network.enable'].map((method) => send(method)));
  await send('Network.setCacheDisabled', { cacheDisabled: true });
  await send('Network.setExtraHTTPHeaders', { headers: auth });
  await send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 150,
    downloadThroughput: (1.6 * 1024 * 1024) / 8,
    uploadThroughput: (750 * 1024) / 8,
  });
  await send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `window.__perf = { lcp: 0, cls: 0, long: 0 };
      new PerformanceObserver((l) => l.getEntries().forEach((e) => (window.__perf.lcp = e.startTime))).observe({ type: 'largest-contentful-paint', buffered: true });
      new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (!e.hadRecentInput) window.__perf.cls += e.value; })).observe({ type: 'layout-shift', buffered: true });
      new PerformanceObserver((l) => l.getEntries().forEach((e) => (window.__perf.long += Math.max(0, e.duration - 50)))).observe({ type: 'longtask', buffered: true });`,
  });
  const navigation = await send('Page.navigate', { url: base + path });
  if (navigation.result?.errorText) throw new Error(`${path}: ${navigation.result.errorText}`);
  await Promise.race([load, sleep(60_000)]);
  const atLoad = requests;
  await sleep(3000);
  const evaluated = await send('Runtime.evaluate', {
    returnByValue: true,
    expression: `({ ...window.__perf, status: performance.getEntriesByType('navigation')[0].responseStatus, load: performance.getEntriesByType('navigation')[0].loadEventEnd })`,
  });
  socket.close();
  await fetch(`http://127.0.0.1:9333/json/close/${tab.id}`);
  const value = evaluated.result?.result?.value;
  if (!value) throw new Error(`${path}: a página não respondeu à medida.`);
  if (value.status !== 200) throw new Error(`${path}: respondeu ${value.status}.`);
  return { ...value, requests: atLoad, errors };
}

const results = {};
const problems = [];
try {
  // A primeira peça do catálogo também entra.
  const html = await fetch(`${base}/pt/produtos`, { headers: auth }).then((r) => r.text());
  const product = html.match(/href="(\/pt\/produtos\/[a-z0-9-]+)"/)?.[1];
  const pages = product ? [...PAGES, product] : PAGES;
  for (const path of pages) {
    const runs = [];
    for (let i = 0; i < RUNS; i++) runs.push(await visit(path));
    const key = path === product ? '/pt/produtos/[slug]' : path;
    results[key] = {
      lcp: Math.round(median(runs.map((r) => r.lcp))),
      load: Math.round(median(runs.map((r) => r.load))),
      blocked: Math.round(median(runs.map((r) => r.long))),
      cls: Number(median(runs.map((r) => r.cls)).toFixed(3)),
      requests: median(runs.map((r) => r.requests)),
    };
    for (const error of new Set(runs.flatMap((r) => r.errors))) problems.push(`${key}: erro de JavaScript: ${error}`);
    const r = results[key];
    console.log(`${key}: LCP ${r.lcp} ms, carga ${r.load} ms, travado ${r.blocked} ms, CLS ${r.cls}, ${r.requests} pedidos`);
  }
} finally {
  browser.kill();
  await sleep(500);
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}

if (write) {
  const limits = Object.fromEntries(
    Object.entries(results).map(([key, r]) => [
      key,
      {
        lcp: Math.ceil((r.lcp * 2) / 100) * 100,
        load: Math.ceil((r.load * 2) / 100) * 100,
        blocked: Math.max(600, Math.ceil((r.blocked * 2) / 100) * 100),
        cls: 0.1,
        requests: Math.ceil(r.requests * 1.1) + 2,
      },
    ]),
  );
  writeFileSync(limitsPath, JSON.stringify(limits, null, 2) + '\n');
  console.log(`Limites gravados em web/perf-pages.json (${Object.keys(limits).length} páginas).`);
} else {
  const limits = existsSync(limitsPath) ? JSON.parse(readFileSync(limitsPath, 'utf8')) : {};
  for (const [key, measured] of Object.entries(results)) {
    for (const [name, limit] of Object.entries(limits[key] ?? {})) {
      if (measured[name] > limit) problems.push(`${key}: ${name} ${measured[name]} passou do limite de ${limit}`);
    }
  }
}
if (problems.length > 0) {
  console.error(`\nTempo das páginas: ${problems.length} problema(s)\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log('Tempo das páginas: ok.');
