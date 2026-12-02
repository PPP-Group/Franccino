import { z } from 'zod';

// As públicas ficam no env-public.ts, sem o zod (vão para o navegador); reexportadas aqui para o servidor.
export { getPublicEnv, getSiteLocales, parsePublicEnv, type PublicEnv, type SiteLocale } from './env-public';

/**
 * `KEY=` in a `.env` file (an empty value, not a missing key) sets the
 * process env var to `''`, not `undefined`. Without this, an empty optional
 * key fails its own `.min(1)` check instead of falling through to
 * `.optional()`/`.default()` — every optional or defaulted field below runs
 * through this first so a blank value is treated the same as an absent one.
 */
function emptyToUndefined(value: unknown): unknown {
  return value === '' ? undefined : value;
}

/** `z.preprocess` helper for an optional, non-empty-when-present string env var. */
function optionalString() {
  return z.preprocess(emptyToUndefined, z.string().min(1).optional());
}

const bool = z
  .preprocess(emptyToUndefined, z.enum(['true', 'false', '1', '0']).optional())
  .transform((value) => value === 'true' || value === '1');

const serverSchema = z.object({
  API_URL: z.url(),
  FRONTEND_API_KEY: optionalString(),
  SITE_URL: z.url(),
  SITE_ENV: z.preprocess(emptyToUndefined, z.enum(['local', 'staging', 'production']).default('local')),
  REVALIDATE_SECRET: optionalString(),
  /** O cabeçalho em que a borda confiável põe o IP do visitante (`cf-connecting-ip` atrás da Cloudflare). */
  CLIENT_IP_HEADER: optionalString(),
  STAGING_BASIC_AUTH_USER: optionalString(),
  STAGING_BASIC_AUTH_PASSWORD: optionalString(),
  ALLOW_BUILD_WITHOUT_API: bool,
});

/** Read once by `next.config.ts` for the CSP: a wrong value fails the build instead of shipping a broken policy. */
const buildSchema = z.object({
  CSP_ENFORCE: bool,
  NEXT_PUBLIC_MEDIA_URL: z.preprocess(emptyToUndefined, z.url().optional()),
  NEXT_PUBLIC_DOWNLOADS_URL: z.preprocess(emptyToUndefined, z.url().optional()),
});

export type ServerEnv = z.infer<typeof serverSchema>;
export type BuildEnv = z.infer<typeof buildSchema>;

export function parseServerEnv(source: Record<string, string | undefined>): ServerEnv {
  return serverSchema.parse(source);
}

export function parseBuildEnv(source: Record<string, string | undefined>): BuildEnv {
  return buildSchema.parse(source);
}

export function serverEnv(): ServerEnv {
  return parseServerEnv(process.env);
}
