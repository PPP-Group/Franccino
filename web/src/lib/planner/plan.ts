import type { QuoteItemInput } from '@/lib/quote/types';
import { centerPlacement, countByProduct, nextUid } from './geometry';
import {
  DEFAULT_ROOM,
  MAX_PIECES,
  ROOM_MAX_CM,
  ROOM_MIN_CM,
  type PlacedPiece,
  type Plan,
  type PlannerProduct,
  type Room,
} from './types';

/** Sala vazia: não inventamos composição (conflito C17). */
export const EMPTY_PLAN: Plan = { room: DEFAULT_ROOM, pieces: [], products: {} };

export function addPiece(plan: Plan, product: PlannerProduct): Plan {
  if (plan.pieces.length >= MAX_PIECES) {
    return plan;
  }
  const { x, y } = centerPlacement(plan.room, product);
  return {
    ...plan,
    products: { ...plan.products, [String(product.id)]: product },
    pieces: [...plan.pieces, { uid: nextUid(plan.pieces), productId: product.id, x, y, r: 0 }],
  };
}

export function updatePiece(
  plan: Plan,
  uid: number,
  patch: Partial<Pick<PlacedPiece, 'x' | 'y' | 'r'>>,
): Plan {
  return {
    ...plan,
    pieces: plan.pieces.map((piece) => (piece.uid === uid ? { ...piece, ...patch } : piece)),
  };
}

export function removePiece(plan: Plan, uid: number): Plan {
  const pieces = plan.pieces.filter((piece) => piece.uid !== uid);
  const used = new Set(pieces.map((piece) => String(piece.productId)));
  const products = Object.fromEntries(Object.entries(plan.products).filter(([id]) => used.has(id)));
  return { ...plan, pieces, products };
}

export function setRoom(plan: Plan, room: Room): Plan {
  return { ...plan, room };
}

export type PlanEntry = { piece: PlacedPiece; product: PlannerProduct };

/**
 * Atualiza a foto e o nome das peças salvas no navegador com os dados atuais do catálogo (retorno de 07/11/2026: a
 * planta guardava o endereço da foto, e a troca de capas apagou as fotos antigas, deixando os quadrados vazios).
 * Devolve o mesmo objeto quando nada mudou, para não salvar à toa.
 */
export function refreshPlanProducts(plan: Plan, fresh: PlannerProduct[]): Plan {
  let changed = false;
  const products = { ...plan.products };
  for (const item of fresh) {
    const saved = products[String(item.id)];
    if (
      saved &&
      (saved.image?.src !== item.image?.src ||
        saved.topView?.src !== item.topView?.src ||
        saved.name !== item.name)
    ) {
      products[String(item.id)] = {
        ...saved,
        image: item.image,
        topView: item.topView ?? null,
        name: item.name,
      };
      changed = true;
    }
  }
  return changed ? { ...plan, products } : plan;
}

export function planEntries(plan: Plan): PlanEntry[] {
  return plan.pieces.flatMap((piece) => {
    const product = plan.products[String(piece.productId)];
    return product ? [{ piece, product }] : [];
  });
}

/** Uma linha por peça, com a quantidade na sala e a medida do ambiente como observação. */
export function planToQuoteInputs(plan: Plan, note: string): QuoteItemInput[] {
  return countByProduct(plan.pieces).flatMap(({ productId, count }) => {
    const product = plan.products[String(productId)];
    return product
      ? [
          {
            productId: product.id,
            slug: product.slug,
            locale: product.locale,
            name: product.name,
            image: product.image,
            finishes: [],
            quantity: count,
            note,
          },
        ]
      : [];
  });
}

/* Sem o zod (02/12/2026): era a última página que o levava ao navegador. A conferência é a mesma do esquema antigo. */
const isInt = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value);
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const isString = (value: unknown): value is string => typeof value === 'string';
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => isString(value) && value.length > 0;

function toImage(value: unknown): PlannerProduct['image'] | undefined {
  if (value === null) return null;
  return isRecord(value) && isString(value.src) && isString(value.alt)
    ? { src: value.src, alt: value.alt }
    : undefined;
}

function toProduct(value: unknown): PlannerProduct | null {
  if (!isRecord(value)) return null;
  const { id, slug, locale, name, category, width, depth, shape } = value;
  const image = toImage(value.image);
  const topView = value.topView === undefined ? undefined : toImage(value.topView);
  if (!isInt(id) || id <= 0 || !isText(slug) || !isText(name) || !isString(category)) return null;
  if (locale !== 'pt' && locale !== 'en') return null;
  if (!isNumber(width) || width <= 0 || !isNumber(depth) || depth <= 0) return null;
  if (shape !== 'rect' && shape !== 'round') return null;
  if (image === undefined || (value.topView !== undefined && topView === undefined)) return null;
  const product: PlannerProduct = { id, slug, locale, name, category, width, depth, shape, image };
  return value.topView === undefined ? product : { ...product, topView };
}

function toPiece(value: unknown): PlacedPiece | null {
  if (!isRecord(value)) return null;
  const { uid, productId, x, y, r } = value;
  if (!isInt(uid) || uid <= 0 || !isInt(productId) || productId <= 0) return null;
  if (!isNumber(x) || !isNumber(y) || (r !== 0 && r !== 90 && r !== 180 && r !== 270)) return null;
  return { uid, productId, x, y, r };
}

const isSide = (value: unknown): value is number =>
  isNumber(value) && value >= ROOM_MIN_CM && value <= ROOM_MAX_CM;

/** A planta salva, só com os campos conhecidos, ou `null` quando alguma parte não confere. */
function toPlan(value: unknown): Plan | null {
  if (
    !isRecord(value) ||
    !isRecord(value.room) ||
    !Array.isArray(value.pieces) ||
    !isRecord(value.products)
  ) {
    return null;
  }
  const { w, d } = value.room;
  if (!isSide(w) || !isSide(d) || value.pieces.length > MAX_PIECES) return null;
  const pieces: PlacedPiece[] = [];
  for (const entry of value.pieces) {
    const piece = toPiece(entry);
    if (!piece) return null;
    pieces.push(piece);
  }
  const products: Record<string, PlannerProduct> = {};
  for (const [key, entry] of Object.entries(value.products)) {
    const product = toProduct(entry);
    if (!product) return null;
    products[key] = product;
  }
  return { room: { w, d }, pieces, products };
}

export function parsePlan(raw: string | null): Plan {
  if (!raw) {
    return EMPTY_PLAN;
  }
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return EMPTY_PLAN;
  }
  const plan = toPlan(data);
  if (!plan) {
    return EMPTY_PLAN;
  }
  return { ...plan, pieces: plan.pieces.filter((piece) => plan.products[String(piece.productId)]) };
}
