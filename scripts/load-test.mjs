#!/usr/bin/env node
/**
 * Teste de carga pequeno, sem dependência (docs/seguranca-e-desempenho.md, "Carga"): só contra containers descartáveis
 * (o CI das imagens ou o computador local), nunca contra o preview nem a produção. 20 visitantes ao mesmo tempo, por 10
 * segundos, em cada endereço. Falha se alguma resposta não for 2xx; a velocidade é só informada, porque depende da
 * máquina.
 *
 *   FRONTEND_API_KEY=... PERF_BASIC_AUTH=usuario:senha node scripts/load-test.mjs http://localhost:3000 http://localhost:8000
 */
const [site, api] = process.argv.slice(2);
const local = (url) => ['localhost', '127.0.0.1'].includes(new URL(url).hostname);
if (!site || !api || !local(site) || !local(api)) {
  console.error('Uso: load-test.mjs http://localhost:3000 http://localhost:8000 (só endereços locais).');
  process.exit(1);
}

const CLIENTS = 20;
const SECONDS = 10;
const siteHeaders = process.env.PERF_BASIC_AUTH
  ? { Authorization: `Basic ${Buffer.from(process.env.PERF_BASIC_AUTH).toString('base64')}` }
  : {};
const apiHeaders = { Accept: 'application/json', 'X-Frontend-Key': process.env.FRONTEND_API_KEY ?? '' };

const TARGETS = [
  ['site: home', `${site}/pt`, siteHeaders],
  ['site: lista de produtos', `${site}/pt/produtos`, siteHeaders],
  ['api: lista de produtos', `${api}/api/v1/products?locale=pt&per_page=24`, apiHeaders],
  ['api: filtros', `${api}/api/v1/products/facets?locale=pt`, apiHeaders],
];

let failed = false;
for (const [name, url, headers] of TARGETS) {
  const times = [];
  const bad = {};
  const end = performance.now() + SECONDS * 1000;
  await Promise.all(
    Array.from({ length: CLIENTS }, async () => {
      while (performance.now() < end) {
        const start = performance.now();
        try {
          const response = await fetch(url, { headers, signal: AbortSignal.timeout(30_000) });
          await response.arrayBuffer();
          if (response.ok) times.push(performance.now() - start);
          else bad[response.status] = (bad[response.status] ?? 0) + 1;
        } catch (error) {
          bad[error.name] = (bad[error.name] ?? 0) + 1;
        }
      }
    }),
  );
  times.sort((a, b) => a - b);
  const at = (share) => Math.round(times[Math.min(times.length - 1, Math.floor(times.length * share))] ?? 0);
  const problems = Object.entries(bad).map(([status, count]) => `${status} × ${count}`);
  failed ||= problems.length > 0 || times.length === 0;
  console.log(
    `${name}: ${Math.round(times.length / SECONDS)} por segundo, metade em até ${at(0.5)} ms, 95% em até ${at(0.95)} ms` +
      (problems.length > 0 ? `, FALHAS: ${problems.join(', ')}` : ''),
  );
}
if (failed) process.exit(1);
console.log(`Carga: ok (${CLIENTS} visitantes ao mesmo tempo, sem erro).`);
