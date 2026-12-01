#!/usr/bin/env node
/**
 * Portão de segurança (docs/seguranca-e-desempenho.md, "O portão"): roda no CI em todo PR e localmente com
 * `pnpm check:security`. Falha quando:
 *
 * 1. um arquivo versionado parece segredo (`.env`, chave privada, certificado) ou tem cara de chave de serviço;
 * 2. faltam cabeçalhos de segurança no site (next.config.ts) ou na API (SecurityHeaders);
 * 3. a CSP do site perde `object-src 'none'`, `frame-ancestors`, `base-uri` ou ganha `unsafe-eval` fora do dev;
 * 4. o código chama `eval`/`new Function` (site) ou `eval`/`dd`/`dump` (API).
 *
 * Com `--history`, varre também todos os commits (git log -p), para a auditoria.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const root = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 512 * 1024 * 1024 });
const read = (path) => readFileSync(`${root}/${path}`, 'utf8');

/** Padrões de chave (nunca os valores; só o formato de cada provedor). */
const SECRET_PATTERNS = [
  ['chave privada PEM', /-----BEGIN (?:RSA |EC |OPENSSH |DSA |ENCRYPTED )?PRIVATE KEY-----/],
  ['chave da AWS', /\bAKIA[0-9A-Z]{16}\b/],
  ['token do GitHub', /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36}\b|\bgithub_pat_[A-Za-z0-9_]{60,}\b/],
  ['chave secreta do Stripe', /\bsk_live_[A-Za-z0-9]{20,}\b/],
  ['token do Slack', /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/],
  ['chave do Google', /\bAIza[0-9A-Za-z_-]{35}\b/],
  ['chave do Resend', /\bre_[A-Za-z0-9]{8}_[A-Za-z0-9]{20,}\b/],
  ['chave da API de gestão', /\bfcc_[0-9a-f]{48}\b/],
  ['token do conector', /\bfcc[ar]_[0-9a-f]{40,}\b/],
  ['APP_KEY do Laravel', /\bAPP_KEY=base64:[A-Za-z0-9+/]{40,}={0,2}/],
  ['senha em URL de banco', /\b(?:mysql|postgres(?:ql)?|redis):\/\/[^:\s/]+:[^@\s]{6,}@/],
];

/** Arquivos que nunca entram no git. `.env.example` e afins são modelos sem valor. */
const FORBIDDEN_FILE = /(?:^|\/)(?:\.env(?:\.(?![\w.-]*example$)[\w.-]+)?|[^/]+\.(?:pem|p12|pfx|key|keystore|jks)|id_(?:rsa|ed25519|ecdsa))$/;

/** Arquivos de teste e documentos podem citar o formato (ex.: `fcc_` + 48 hex em exemplo); só valores reais contam. */
const SCAN_SKIP = /(?:^|\/)(?:pnpm-lock\.yaml|composer\.lock|.*\.(?:png|jpe?g|webp|gif|ico|woff2?|ttf|glb|pdf|zip|sqlite|mp4))$/;

const problems = [];

function scanText(where, text) {
  for (const [label, pattern] of SECRET_PATTERNS) {
    const match = text.match(pattern);
    if (match) {
      problems.push(`${where}: parece ${label} (${match[0].slice(0, 8)}…)`);
    }
  }
}

// 1. Segredos e arquivos proibidos nos arquivos versionados.
const files = git('ls-files', '-z').split('\0').filter(Boolean);
for (const file of files) {
  if (FORBIDDEN_FILE.test(file)) {
    problems.push(`${file}: arquivo que nunca pode estar no repositório`);
    continue;
  }
  if (SCAN_SKIP.test(file)) continue;
  let text;
  try {
    text = read(file);
  } catch {
    continue;
  }
  scanText(file, text);
}

// 1b. O histórico inteiro, na auditoria.
if (process.argv.includes('--history')) {
  const log = git('log', '-p', '--all', '--no-color', '--format=commit %H');
  let commit = '';
  for (const line of log.split('\n')) {
    if (line.startsWith('commit ')) {
      commit = line.slice(7, 15);
      continue;
    }
    if (line.startsWith('+') && !line.startsWith('+++')) {
      scanText(`histórico ${commit}`, line);
    }
  }
}

// 2. Cabeçalhos do site e da API.
const nextConfig = read('web/next.config.ts');
for (const header of ['Strict-Transport-Security', 'X-Content-Type-Options', 'Referrer-Policy', 'X-Frame-Options', 'Permissions-Policy', 'Content-Security-Policy']) {
  if (!nextConfig.includes(`'${header}'`)) problems.push(`web/next.config.ts: falta o cabeçalho ${header}`);
}
if (!/poweredByHeader:\s*false/.test(nextConfig)) problems.push('web/next.config.ts: o X-Powered-By tem de ficar desligado');

const apiHeaders = read('api/app/Http/Middleware/SecurityHeaders.php');
for (const header of ['X-Content-Type-Options', 'Referrer-Policy', 'X-Frame-Options', 'Strict-Transport-Security']) {
  if (!apiHeaders.includes(header)) problems.push(`api/app/Http/Middleware/SecurityHeaders.php: falta o cabeçalho ${header}`);
}

// 3. A CSP do site.
const csp = read('web/src/lib/security/csp.ts');
for (const directive of ["'object-src'", "'frame-ancestors'", "'base-uri'", "'form-action'"]) {
  if (!csp.includes(directive)) problems.push(`web/src/lib/security/csp.ts: falta a diretiva ${directive}`);
}
if (/'script-src'[^\]]*"'unsafe-eval'"(?![^\]]*dev \?)/s.test(csp.replace(/\.\.\.\(dev \? \["'unsafe-eval'"\] : \[\]\)/, ''))) {
  problems.push("web/src/lib/security/csp.ts: 'unsafe-eval' no script-src fora do modo de desenvolvimento");
}
if (/'script-src'[^\]]*['"]\*['"]/s.test(csp)) problems.push("web/src/lib/security/csp.ts: '*' no script-src");

// 4. Código perigoso.
const code = files.filter((f) => /^(?:web\/src|api\/app|api\/routes|api\/config)\/.*\.(?:tsx?|php)$/.test(f) && !/\.test\.tsx?$/.test(f));
for (const file of code) {
  const text = read(file);
  if (file.startsWith('web/') && /(?<![\w.])eval\s*\(|new\s+Function\s*\(/.test(text)) problems.push(`${file}: eval ou new Function`);
  if (file.startsWith('api/') && /(?<![\w>$:])(?:eval|dd|dump|var_dump|phpinfo)\s*\(/.test(text)) problems.push(`${file}: eval, dd, dump ou phpinfo`);
}

if (problems.length > 0) {
  console.error(`Portão de segurança: ${problems.length} problema(s)\n`);
  for (const problem of problems) console.error(`- ${problem}`);
  process.exit(1);
}
console.log(`Portão de segurança: ok (${files.length} arquivos${process.argv.includes('--history') ? ' e o histórico' : ''}).`);
