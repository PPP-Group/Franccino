/**
 * Browser-side form submitters. These call the Laravel API directly from the
 * browser (CORS is only open for `FRONTEND_URL`), so rate limiting and
 * Turnstile see the visitor's real IP — see `docs/api.md` ("Escrita").
 *
 * Uses `getPublicEnv()` (not `serverEnv()`), since this module runs in the
 * browser and only `NEXT_PUBLIC_*` variables are available there.
 */

import type { Locale } from '@/i18n/config';
import { getPublicEnv } from '@/lib/env-public';
// Imported from `./errors`, not `./client`: `client.ts` imports `serverEnv`
// from `@/lib/env` at module scope, which must never enter the browser
// bundle that "use client" components importing from this file pull in.
import { ApiError } from './errors';

/** Item da lista de orçamento (`docs/api.md`, POST /contact, `items`: até 50). */
export type ContactItem = {
  product_id: number;
  /** 1–99. */
  quantity: number;
  /** Ids de acabamentos existentes, até 10. */
  finish_ids?: number[];
  /** Até 500 caracteres. */
  note?: string;
};

export type ContactPayload = {
  type: 'quote' | 'assistance' | 'partnership' | 'press' | 'other';
  name: string;
  email: string;
  phone: string | null;
  company?: string | null;
  profession?: string | null;
  city?: string | null;
  state?: string | null;
  message: string;
  product_id?: number;
  items?: ContactItem[];
  locale: Locale;
  source_url: string;
  consent: boolean;
  turnstile_token?: string;
};

export type NewsletterPayload = {
  email: string;
  name?: string;
  locale: Locale;
  source?: string;
  consent: boolean;
  turnstile_token?: string;
};

export type ConsentPayload = {
  visitor_id: string;
  choice: 'granted' | 'denied';
  policy_version: string;
  locale: Locale;
};

export type FormResult =
  { ok: true } | { ok: false; status: number; fieldErrors: Record<string, string>; message?: string };

type ErrorBody = { message?: string; errors?: Record<string, string[]> } | null | undefined;

/** Keeps only the first validation message per field from an error envelope. */
export function mapValidationErrors(body: ErrorBody): Record<string, string> {
  const result: Record<string, string> = {};
  const errors = body?.errors;

  if (!errors) {
    return result;
  }

  for (const [field, messages] of Object.entries(errors)) {
    const [first] = messages;
    if (first !== undefined) {
      result[field] = first;
    }
  }

  return result;
}

async function readJsonBody(response: Response): Promise<ErrorBody> {
  try {
    return (await response.json()) as ErrorBody;
  } catch {
    return null;
  }
}

function apiUrl(path: string): string {
  return `${getPublicEnv().NEXT_PUBLIC_API_URL}/api/v1${path}`;
}

async function postJson(path: string, payload: unknown): Promise<Response> {
  return fetch(apiUrl(path), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload),
  });
}

async function toFormResult(response: Response): Promise<FormResult> {
  if (response.ok) {
    return { ok: true };
  }

  const body = await readJsonBody(response);

  return {
    ok: false,
    status: response.status,
    fieldErrors: mapValidationErrors(body),
    message: body?.message,
  };
}

/** `POST /contact`. `201` on success. */
export async function submitContact(payload: ContactPayload): Promise<FormResult> {
  const response = await postJson('/contact', payload);
  return toFormResult(response);
}

/**
 * `POST /newsletter`. Responds `{ data: { subscribed: true } }` on both
 * `201` (first subscription) and `200` (email already subscribed) — either
 * way this resolves to `{ ok: true }`.
 */
export async function subscribeNewsletter(payload: NewsletterPayload): Promise<FormResult> {
  const response = await postJson('/newsletter', payload);
  return toFormResult(response);
}

/** `POST /consents` (registro do aceite de cookies). `201` on success. */
export async function recordConsent(payload: ConsentPayload): Promise<FormResult> {
  const response = await postJson('/consents', payload);
  return toFormResult(response);
}

/**
 * `POST /downloads/{file}/link`. Returns the temporary download URL, or
 * throws `ApiError` (e.g. `404` for a missing/unpublished file).
 */
/** Cadastro antes de baixar (revisão da Franccino, 12/11/2026, item 22): `POST /download-leads`. */
export type DownloadLeadPayload = {
  profile: 'professional' | 'client';
  first_name: string;
  last_name: string;
  email: string;
  interest?: string;
  phone?: string;
  locale: string;
  consent: boolean;
  turnstile_token?: string;
};

/** `POST /download-leads`. `201` com o token que vai em cada pedido de link. */
export async function registerDownloadLead(
  payload: DownloadLeadPayload,
): Promise<{ ok: true; token: string } | Extract<FormResult, { ok: false }>> {
  const response = await postJson('/download-leads', payload);
  if (!response.ok) {
    return (await toFormResult(response)) as Extract<FormResult, { ok: false }>;
  }
  const json = (await response.json()) as { data: { token: string } };
  return { ok: true, token: json.data.token };
}

/**
 * `POST /downloads/{file}/link` com o token do cadastro; sem cadastro válido, a API responde `422`. `inline`: num PDF,
 * o link abre o arquivo no navegador em vez de baixar.
 */
export async function requestDownloadLink(
  fileId: number,
  leadToken: string | null = null,
  options: { inline?: boolean } = {},
): Promise<{ url: string; expires_at: string }> {
  const response = await fetch(apiUrl(`/downloads/${fileId}/link`), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ lead_token: leadToken, ...(options.inline ? { inline: true } : {}) }),
  });

  if (!response.ok) {
    const body = await readJsonBody(response);
    throw new ApiError(
      response.status,
      body,
      `A API respondeu ${response.status} para /downloads/${fileId}/link.`,
    );
  }

  const json = (await response.json()) as { data: { url: string; expires_at: string } };
  return json.data;
}

/**
 * `POST /products/{slug}/model-3d/link` (contrato 13.2): link temporário do GLB, pedido quando o visitante abre o 3D.
 * A página é estática, então a URL assinada nunca vai no HTML.
 */
export async function requestModelLink(
  slug: string,
  locale: string,
): Promise<{ url: string; expires_at: string }> {
  const path = `/products/${encodeURIComponent(slug)}/model-3d/link?locale=${encodeURIComponent(locale)}`;
  const response = await fetch(apiUrl(path), { method: 'POST', headers: { Accept: 'application/json' } });

  if (!response.ok) {
    throw new ApiError(
      response.status,
      await readJsonBody(response),
      `A API respondeu ${response.status} para ${path}.`,
    );
  }

  const json = (await response.json()) as { data: { url: string; expires_at: string } };
  return json.data;
}

/**
 * `POST /collections/{slug}/download` (revisão de 18/11/2026): todos os arquivos da coleção num zip. Zip ainda sendo
 * montado: `{ status: 'preparing' }` (pergunte de novo em alguns segundos); pronto: o link temporário.
 */
export async function requestCollectionZip(
  slug: string,
  locale: string,
  leadToken: string | null,
): Promise<{ status: 'preparing' } | { status: 'ready'; url: string; expires_at: string }> {
  const path = `/collections/${encodeURIComponent(slug)}/download?locale=${encodeURIComponent(locale)}`;
  const response = await fetch(apiUrl(path), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ lead_token: leadToken }),
  });

  if (!response.ok) {
    throw new ApiError(
      response.status,
      await readJsonBody(response),
      `A API respondeu ${response.status} para ${path}.`,
    );
  }

  const json = (await response.json()) as {
    data: { status: 'preparing' } | { status: 'ready'; url: string; expires_at: string };
  };
  return json.data;
}

/**
 * `POST /quote-lists`: guarda a lista de desejos e devolve o código do link (`/pt/lista/{code}`), que vai no WhatsApp
 * no lugar de uma linha por peça (retorno de 12/11/2026).
 */
export async function createSharedList(
  items: ContactItem[],
  locale: string,
): Promise<{ code: string; expires_at: string }> {
  const response = await postJson('/quote-lists', { items, locale });
  if (!response.ok) {
    throw new ApiError(
      response.status,
      await readJsonBody(response),
      `A API respondeu ${response.status} para /quote-lists.`,
    );
  }
  const json = (await response.json()) as { data: { code: string; expires_at: string } };
  return json.data;
}
