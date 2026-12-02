import {
  MAX_FINISHES,
  MAX_NOTE_LENGTH,
  MAX_QUANTITY,
  MAX_QUOTE_ITEMS,
  type QuoteItem,
  type QuoteItemInput,
} from './types';

export type AddStatus = 'added' | 'merged' | 'full';
export type AddResult = { items: QuoteItem[]; status: AddStatus };

/** Mesma peça com os mesmos acabamentos (em qualquer ordem) é o mesmo item. */
export function quoteItemKey(item: Pick<QuoteItem, 'productId' | 'finishes'>): string {
  const ids = item.finishes.map((finish) => finish.id).sort((a, b) => a - b);
  return `${item.productId}:${ids.join(',')}`;
}

export function clampQuantity(value: number): number {
  if (!Number.isFinite(value)) {
    return 1;
  }
  return Math.min(MAX_QUANTITY, Math.max(1, Math.trunc(value)));
}

export function addItem(items: QuoteItem[], input: QuoteItemInput): AddResult {
  const finishes = input.finishes.slice(0, MAX_FINISHES);
  const quantity = clampQuantity(input.quantity ?? 1);
  const note = (input.note ?? '').trim().slice(0, MAX_NOTE_LENGTH);
  const key = quoteItemKey({ productId: input.productId, finishes });
  const index = items.findIndex((item) => quoteItemKey(item) === key);

  if (index >= 0) {
    return {
      status: 'merged',
      items: items.map((item, i) =>
        i === index
          ? { ...item, quantity: clampQuantity(item.quantity + quantity), note: note || item.note }
          : item,
      ),
    };
  }

  if (items.length >= MAX_QUOTE_ITEMS) {
    return { items, status: 'full' };
  }

  const added: QuoteItem = {
    productId: input.productId,
    slug: input.slug,
    locale: input.locale,
    name: input.name,
    image: input.image,
    finishes,
    quantity,
    note,
  };
  return { status: 'added', items: [...items, added] };
}

export function setItemQuantity(items: QuoteItem[], key: string, quantity: number): QuoteItem[] {
  return items.map((item) =>
    quoteItemKey(item) === key ? { ...item, quantity: clampQuantity(quantity) } : item,
  );
}

export function removeItem(items: QuoteItem[], key: string): QuoteItem[] {
  return items.filter((item) => quoteItemKey(item) !== key);
}

export function totalQuantity(items: QuoteItem[]): number {
  return items.reduce((sum, item) => sum + item.quantity, 0);
}

/*
 * Sem o zod aqui (02/12/2026): este arquivo vai para o navegador em toda página (o contador da lista fica no
 * cabeçalho), e o zod pesava 31 KB com gzip em cada uma (docs/seguranca-e-desempenho.md, "Medidas"). A conferência é a
 * mesma do esquema antigo: tipos, limites e só os campos conhecidos.
 */
const isInt = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value);
const isString = (value: unknown): value is string => typeof value === 'string';
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A entrada salva, só com os campos conhecidos, ou `null` quando não confere. */
function toQuoteItem(entry: unknown): QuoteItem | null {
  if (!isRecord(entry)) return null;
  const { productId, slug, locale, name, image, finishes, quantity, note } = entry;
  if (!isInt(productId) || productId <= 0) return null;
  if (!isString(slug) || slug.length < 1 || !isString(name) || name.length < 1) return null;
  if (locale !== 'pt' && locale !== 'en') return null;
  if (image !== null && !(isRecord(image) && isString(image.src) && isString(image.alt))) return null;
  if (!Array.isArray(finishes) || finishes.length > MAX_FINISHES) return null;
  const cleanFinishes: QuoteItem['finishes'] = [];
  for (const finish of finishes) {
    if (!isRecord(finish) || !isInt(finish.id) || !isString(finish.group) || !isString(finish.name))
      return null;
    if (finish.code !== null && !isString(finish.code)) return null;
    cleanFinishes.push({ id: finish.id, group: finish.group, name: finish.name, code: finish.code });
  }
  if (!isInt(quantity) || quantity < 1 || quantity > MAX_QUANTITY) return null;
  if (!isString(note) || note.length > MAX_NOTE_LENGTH) return null;
  return {
    productId,
    slug,
    locale,
    name,
    image: image === null ? null : { src: image.src as string, alt: image.alt as string },
    finishes: cleanFinishes,
    quantity,
    note,
  };
}

/** Lê o que está salvo, descartando entradas inválidas (inclusive o formato do protótipo). */
export function parseStoredItems(raw: string | null): QuoteItem[] {
  if (!raw) {
    return [];
  }
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) {
    return [];
  }
  const items: QuoteItem[] = [];
  for (const entry of data) {
    const item = toQuoteItem(entry);
    if (item) {
      items.push(item);
    }
  }
  return items.slice(0, MAX_QUOTE_ITEMS);
}
