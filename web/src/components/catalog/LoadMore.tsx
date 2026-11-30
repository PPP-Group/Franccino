'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useLayoutEffect, useRef, useState, useTransition } from 'react';
import { PLATE_SIZES, ProductPlate } from '@/components/products/ProductPlate';
import { type AppHref, Link } from '@/i18n/navigation';
import type { ProductListParams } from '@/lib/api/catalog';
import type { Paginated, ProductCard } from '@/lib/api/types';
import { buildSrcSet } from '@/lib/images/srcset';
import { loadMorePieces } from '@/lib/catalog/actions';
import { loadMoreAction, type LoadMoreState, previousStart } from '@/lib/catalog/load-more';

type LoadMoreProps = {
  /** Filtros da listagem (os mesmos da primeira página). */
  query: ProductListParams;
  page: number;
  lastPage: number;
  total: number;
  /** Peças já na tela vindas do servidor (a primeira página). */
  shown: number;
  perPage: number;
  /** Endereço de cada página da lista (índice = número da página), para "Ver as peças anteriores". */
  pageHrefs: Record<number, AppHref>;
};

type Saved = LoadMoreState & { items: ProductCard[]; entry?: string | null };

function storageKey() {
  return `franccino:more:${window.location.pathname}${window.location.search}`;
}

/** Entrada do histórico em que a pessoa está (API Navigation), quando o navegador a tem. */
function historyEntry(): string | null {
  const navigation = (window as Window & { navigation?: { currentEntry?: { key?: string } | null } })
    .navigation;
  return navigation?.currentEntry?.key ?? null;
}

// Hora do último "voltar"/"avançar" do navegador, para quem não tem a API Navigation.
let lastTraversal = 0;
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    lastTraversal = Date.now();
  });
}
const TRAVERSAL_MS = 10000;

/**
 * As peças somadas só voltam quando a pessoa volta a esta mesma entrada do histórico (o "voltar" da página de uma peça).
 * Abrir a lista de novo por um link começa do zero (retorno de 16/11/2026: a página seguinte abria com as quatro somas
 * de uma visita antiga, sem "Ver mais").
 */
function canRestore(saved: Saved): boolean {
  const entry = historyEntry();
  if (entry && saved.entry) return entry === saved.entry;
  return Date.now() - lastTraversal < TRAVERSAL_MS;
}

/** Baixa de antemão as capas das peças (na largura que o card vai pedir), para elas entrarem já prontas. */
function warmCovers(products: ProductCard[]) {
  for (const product of products) {
    if (!product.cover) continue;
    const image = new window.Image();
    image.sizes = PLATE_SIZES;
    image.srcset = buildSrcSet(product.cover);
    image.src = product.cover.src;
  }
}

/**
 * "Ver mais" das listagens (revisão da Franccino, 12/11/2026, item 11): no lugar de "Próxima", o botão soma as peças da
 * página seguinte embaixo das que já estão na tela, com a contagem ("24 de 213 peças"). Desde 30/11/2026 a lista segue
 * até o fim (a Franccino pediu a página grande, como no site antigo): o próximo grupo entra sozinho quando a pessoa
 * chega perto do fim da grade, e o botão fica para o teclado e para quando a rede falha. As peças somadas ficam
 * guardadas na aba: ao voltar de uma peça, a lista volta inteira e a rolagem cai no mesmo lugar. "Ver as peças anteriores" abre o trecho de antes, sem
 * depender da seta do navegador (o "Ver menos" saiu a pedido da Franccino, 18/11/2026).
 */
export function LoadMore({ query, page, lastPage, total, shown, perPage, pageHrefs }: LoadMoreProps) {
  const t = useTranslations('catalog.loadMore');
  const locale = useLocale();
  const [state, setState] = useState<Saved>({ page, loads: 0, items: [] });
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);
  const bar = useRef<HTMLDivElement>(null);
  const groups = useRef<HTMLDivElement>(null);
  // Páginas da API já pedidas (ou a caminho), para o "Ver mais" mostrar as peças na hora (retorno de 16/11/2026: o
  // clique esperava a API e as fotos, 2 a 3 s no preview).
  const ahead = useRef(new Map<number, Promise<Paginated<ProductCard> | null>>());

  // Antes da primeira pintura, para a rolagem guardada da volta encontrar a lista inteira.
  useLayoutEffect(() => {
    try {
      const raw = sessionStorage.getItem(storageKey());
      const saved = raw ? (JSON.parse(raw) as Saved) : null;
      if (saved && saved.page > page && Array.isArray(saved.items) && canRestore(saved)) {
        // Restaura uma vez, antes da pintura; ler a aba no primeiro render daria outra lista no servidor e no navegador.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setState(saved);
      }
    } catch {
      // Sem sessionStorage: a lista começa da primeira página.
    }
  }, [page]);

  function fetchPage(next: number): Promise<Paginated<ProductCard> | null> {
    const known = ahead.current.get(next);
    if (known) return known;
    const request = loadMorePieces(locale, query, next).then((result) => {
      if (result) warmCovers(result.data);
      else ahead.current.delete(next);
      return result;
    });
    ahead.current.set(next, request);
    return request;
  }

  function loadNext() {
    const next = state.page + 1;
    setFailed(false);
    startTransition(async () => {
      const result = await fetchPage(next);
      if (!result) {
        setFailed(true);
        return;
      }
      const updated: Saved = {
        page: result.meta.current_page,
        loads: state.loads + 1,
        items: [...state.items, ...result.data],
      };
      setState(updated);
      save(updated);
    });
  }

  function save(next: Saved) {
    try {
      sessionStorage.setItem(storageKey(), JSON.stringify({ ...next, entry: historyEntry() }));
    } catch {
      // Sem sessionStorage: só não volta inteira depois.
    }
  }

  const action = loadMoreAction(state, lastPage);
  const nextApiPage = state.page + 1;
  // O próximo grupo começa a vir assim que a lista está na tela, e de novo depois de cada "Ver mais".
  useEffect(() => {
    if (action !== 'button') return undefined;
    const idle = window.setTimeout(() => void fetchPage(nextApiPage), 300);
    return () => window.clearTimeout(idle);
    // `fetchPage` lê o idioma e os filtros desta lista, que não mudam sem remontar o componente.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [action, nextApiPage]);
  // Carrega sozinho quando o fim da grade chega a ~1 tela de distância (30/11/2026). Uma soma por vez; depois de uma
  // falha, só pelo botão.
  const loadRef = useRef(loadNext);
  useLayoutEffect(() => {
    loadRef.current = loadNext;
  });
  useEffect(() => {
    const target = bar.current;
    if (action !== 'button' || pending || failed || !target || !('IntersectionObserver' in window)) {
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          loadRef.current();
        }
      },
      { rootMargin: '0px 0px 100% 0px' },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [action, pending, failed, nextApiPage]);
  const previous = previousStart(page);
  const previousHref = previous ? pageHrefs[previous] : undefined;
  // Peças até aqui na lista inteira (quem abriu a página 5 já passou pelas 4 primeiras).
  const visible = (page - 1) * perPage + shown + state.items.length;
  return (
    <>
      {state.items.length > 0 ? (
        // Um grupo por "Ver mais" (o "Ver menos" saiu a pedido da Franccino, 18/11/2026).
        <div ref={groups}>
          {Array.from({ length: Math.ceil(state.items.length / perPage) }, (_, group) => (
            <div key={group} className="grid-plates load-more__grid" data-load-group={group}>
              {state.items.slice(group * perPage, (group + 1) * perPage).map((product) => (
                <ProductPlate key={product.id} product={product} showNew />
              ))}
            </div>
          ))}
        </div>
      ) : null}
      {total > 0 ? (
        <div ref={bar} className="load-more" aria-live="polite">
          <p className="meta num">{t('count', { shown: visible, total })}</p>
          <div className="load-more__actions">
            {action === 'button' ? (
              <button
                type="button"
                className="btn btn--ghost"
                onClick={loadNext}
                disabled={pending}
                aria-busy={pending}
              >
                {pending ? t('loading') : t('button')}
              </button>
            ) : null}
          </div>
          {previousHref ? (
            <Link className="link-arrow" href={previousHref} prefetch>
              {t('previousPage')}
            </Link>
          ) : null}
          {failed ? <p className="meta">{t('error')}</p> : null}
        </div>
      ) : null}
    </>
  );
}
