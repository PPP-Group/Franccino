import type { ProductListParams } from '@/lib/api/catalog';

const KEYS = [
  'area',
  'category',
  'designer',
  'collection',
  'line',
  'finish',
  'room',
  'launch',
  'q',
  'sort',
] as const;

/**
 * Filtros aceitos pelo "Ver mais" (entrada do navegador): só os da listagem, como texto curto. A página e o tamanho
 * da página vêm do servidor.
 */
export function sanitizeListQuery(query: unknown): ProductListParams {
  const source = query && typeof query === 'object' ? (query as Record<string, unknown>) : {};
  const clean: Record<string, string> = {};
  for (const key of KEYS) {
    const value = source[key];
    if ((typeof value === 'string' || typeof value === 'number') && String(value).length <= 120) {
      clean[key] = String(value);
    }
  }
  return clean as ProductListParams;
}

export type LoadMoreState = {
  /** Até qual página da API as peças já estão na tela. */
  page: number;
  /** Quantas vezes o botão já somou peças nesta página. */
  loads: number;
};

/**
 * O que mostrar embaixo da grade: o botão enquanto houver peças, ou nada. A Franccino pediu (30/11/2026) que a lista
 * siga carregando até o fim, sem virar o link da página seguinte depois de algumas somas.
 */
export function loadMoreAction(state: LoadMoreState, lastPage: number): 'button' | 'none' {
  return state.page >= lastPage ? 'none' : 'button';
}

/**
 * Página anterior à aberta, para quem chegou por um endereço antigo com `?page=` (sem a página 1 na tela). Na página 1,
 * `null`.
 */
export function previousStart(page: number): number | null {
  return page <= 1 ? null : page - 1;
}

/**
 * "Ver menos": desfaz o último "Ver mais", tirando as peças que ele somou (cada soma traz uma página inteira, menos
 * talvez a última da lista, que fica no fim). Sem soma, nada muda.
 */
export function undoLoad<T>(
  state: LoadMoreState & { items: T[] },
  perPage: number,
): LoadMoreState & { items: T[] } {
  if (state.loads === 0) return state;
  return {
    page: state.page - 1,
    loads: state.loads - 1,
    items: state.items.slice(0, (state.loads - 1) * perPage),
  };
}
