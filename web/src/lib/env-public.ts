/**
 * As variáveis públicas (`NEXT_PUBLIC_*`), sem o zod: este arquivo vai para o navegador em toda página (o banner de
 * cookies, a newsletter, os idiomas), e o zod pesava 31 KB com gzip em cada uma (02/12/2026,
 * docs/seguranca-e-desempenho.md, "Medidas"). As regras são as mesmas de antes: vazio vale como ausente, a URL da API
 * é obrigatória e válida, os idiomas são `pt` e/ou `en` (padrão `pt,en`). As variáveis do servidor e do build
 * continuam no `env.ts`, com o zod.
 */

export type SiteLocale = 'pt' | 'en';

export type PublicEnv = {
  NEXT_PUBLIC_API_URL: string;
  NEXT_PUBLIC_SITE_LOCALES: SiteLocale[];
  NEXT_PUBLIC_TURNSTILE_SITE_KEY?: string;
  /** Google Tag Manager (opcional): sem ele não há o que consentir e o aviso de cookies não aparece. */
  NEXT_PUBLIC_GTM_ID?: string;
  /**
   * Quem mostra o aviso de cookies (revisão da Franccino, 12/11/2026): `site` (o aviso do próprio site, padrão) ou
   * `adopt` (o banner da AdOpt, instalado pelo modelo dela dentro do Tag Manager).
   */
  NEXT_PUBLIC_CONSENT_PROVIDER: 'site' | 'adopt';
};

/** `KEY=` num `.env` chega como `''`: vazio vale como ausente. */
function present(value: string | undefined): string | undefined {
  return value === '' || value === undefined ? undefined : value;
}

function fail(name: string, problem: string): never {
  throw new Error(`Variável de ambiente ${name}: ${problem}.`);
}

export function parseSiteLocales(value: string | undefined): SiteLocale[] {
  const locales = (present(value) ?? 'pt,en')
    .split(',')
    .map((locale) => locale.trim())
    .filter(Boolean);
  if (locales.length === 0) fail('NEXT_PUBLIC_SITE_LOCALES', 'precisa de pelo menos um idioma');
  for (const locale of locales) {
    if (locale !== 'pt' && locale !== 'en')
      fail('NEXT_PUBLIC_SITE_LOCALES', `idioma desconhecido "${locale}"`);
  }
  return locales as SiteLocale[];
}

export function parsePublicEnv(source: Record<string, string | undefined>): PublicEnv {
  const apiUrl = present(source.NEXT_PUBLIC_API_URL);
  if (!apiUrl || !URL.canParse(apiUrl)) fail('NEXT_PUBLIC_API_URL', 'precisa ser uma URL');
  const provider = present(source.NEXT_PUBLIC_CONSENT_PROVIDER) ?? 'site';
  if (provider !== 'site' && provider !== 'adopt')
    fail('NEXT_PUBLIC_CONSENT_PROVIDER', 'tem de ser site ou adopt');

  const env: PublicEnv = {
    NEXT_PUBLIC_API_URL: apiUrl,
    NEXT_PUBLIC_SITE_LOCALES: parseSiteLocales(source.NEXT_PUBLIC_SITE_LOCALES),
    NEXT_PUBLIC_CONSENT_PROVIDER: provider,
  };
  const turnstile = present(source.NEXT_PUBLIC_TURNSTILE_SITE_KEY);
  const gtm = present(source.NEXT_PUBLIC_GTM_ID);
  if (turnstile) env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = turnstile;
  if (gtm) env.NEXT_PUBLIC_GTM_ID = gtm;
  return env;
}

let cachedPublicEnv: PublicEnv | undefined;

// Next only inlines `process.env.NEXT_PUBLIC_*` in the browser bundle when the
// property is accessed by its literal name, so each variable is read out here
// individually instead of spreading `process.env` as a whole object.
export function getPublicEnv(): PublicEnv {
  if (!cachedPublicEnv) {
    cachedPublicEnv = parsePublicEnv({
      NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
      NEXT_PUBLIC_SITE_LOCALES: process.env.NEXT_PUBLIC_SITE_LOCALES,
      NEXT_PUBLIC_TURNSTILE_SITE_KEY: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
      NEXT_PUBLIC_GTM_ID: process.env.NEXT_PUBLIC_GTM_ID,
      NEXT_PUBLIC_CONSENT_PROVIDER: process.env.NEXT_PUBLIC_CONSENT_PROVIDER,
    });
  }
  return cachedPublicEnv;
}

// Not memoized: used directly by the i18n routing config, and tests read it
// repeatedly against different stubbed values within the same module instance.
export function getSiteLocales(): SiteLocale[] {
  return parseSiteLocales(process.env.NEXT_PUBLIC_SITE_LOCALES);
}
