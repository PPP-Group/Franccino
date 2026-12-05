'use client';

import { useTranslations } from 'next-intl';
import {
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useRef,
  useState,
} from 'react';
import { RowPeek, type RowPeekItem } from '@/components/catalog/RowPeek';
import { Icon } from '@/components/ui/Icon';
import { usePathname as useUrlPathname } from 'next/navigation';
import { Link, usePathname } from '@/i18n/navigation';
import type { AreaMenuCategory, AreaMenuKey, NavMenuKey, NavMenus, NavTabImages } from './area-menu';
import { HeaderSearch } from './HeaderSearch';
import { LanguageSwitcher } from './LanguageSwitcher';
import { activeNavKey, NAV_ITEMS } from './nav';
import { QuoteListLink } from './QuoteListLink';

// Mesmo corte do menu recolhido em `styles/chrome.css` (`@media (max-width: 1239px)`).
const COLLAPSED_NAV_QUERY = '(max-width: 1239px)';

function isMenuKey(key: string): key is NavMenuKey {
  return key === 'products' || key === 'indoor' || key === 'outdoor' || key === 'collections';
}

/** As duas colunas do painel de Produtos, na ordem da referência da Franccino (Área interna, Área externa). */
const PRODUCT_AREAS: AreaMenuKey[] = ['indoor', 'outdoor'];

/** Ids da prévia de foto no painel de Produtos: categorias da área externa depois das da interna, e as capas das áreas. */
const OUTDOOR_PEEK_OFFSET = 1_000;
const AREA_PEEK_IDS: Record<AreaMenuKey, number> = { indoor: 10_001, outdoor: 10_002 };

/**
 * Fotos que flutuam no hover dos itens do painel (retorno de 17/11/2026, como nos filtros): a capa de cada categoria,
 * coleção e área. Item sem capa fica sem foto.
 */
function panelPeeks(entries: AreaMenuCategory[], offset = 0): RowPeekItem[] {
  return entries.flatMap((entry, index) =>
    entry.image ? [{ id: offset + index, images: [entry.image] }] : [],
  );
}

function productsPeeks(menus: NavMenus, tabs: NavTabImages): RowPeekItem[] {
  const items = [...panelPeeks(menus.indoor), ...panelPeeks(menus.outdoor, OUTDOOR_PEEK_OFFSET)];
  for (const area of PRODUCT_AREAS) {
    const image = tabs[area];
    if (image) items.push({ id: AREA_PEEK_IDS[area], images: [image] });
  }
  return items;
}

function categoryHref(area: AreaMenuKey, category: string) {
  return area === 'outdoor'
    ? ({ pathname: '/outdoor/[category]', params: { category } } as const)
    : ({ pathname: '/indoor/[category]', params: { category } } as const);
}

function entryHref(menu: NavMenuKey, slug: string) {
  if (menu === 'collections') return { pathname: '/collections/[slug]', params: { slug } } as const;
  // Produtos sem aba escolhida: a categoria com as peças das duas linhas.
  if (menu === 'products') return { pathname: '/products', query: { category: slug } } as const;
  return categoryHref(menu, slug);
}

/** Papel do menu recolhido: o menu inteiro, com um furo arredondado em cada caixa de submenu aberta (o vidro). */
type NavPaper = {
  width: number;
  height: number;
  color: string;
  holes: { x: number; y: number; w: number; h: number; r: number }[];
};

function paperPath({ width, height, holes }: Pick<NavPaper, 'width' | 'height' | 'holes'>): string {
  let d = `M0 0H${width}V${height}H0Z`;
  for (const { x, y, w, h, r } of holes) {
    d +=
      `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}` +
      `A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}` +
      `V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;
  }
  return d;
}

/** Mede o papel do menu: tamanho do conteúdo e as caixas de submenu à vista, nas coordenadas do conteúdo. */
function measurePaper(nav: HTMLElement): NavPaper {
  const base = nav.getBoundingClientRect();
  const left = base.left + nav.clientLeft;
  const top = base.top + nav.clientTop - nav.scrollTop;
  const holes = Array.from(nav.querySelectorAll<HTMLElement>('.nav-panel__inner'))
    .filter((box) => box.getClientRects().length > 0)
    .map((box) => {
      const rect = box.getBoundingClientRect();
      const r = Number.parseFloat(getComputedStyle(box).borderTopLeftRadius) || 0;
      return { x: rect.left - left, y: rect.top - top, w: rect.width, h: rect.height, r };
    });
  const color = getComputedStyle(nav).getPropertyValue('--paper').trim() || '#fff';
  return { width: nav.clientWidth, height: nav.scrollHeight, color, holes };
}

/*
  O papel vai como imagem de fundo de um div, não como <svg> na página: o Chrome não roda no fio de rolagem a animação
  de um elemento SVG, e o furo escorregava da caixa no começo e no fim da rolagem (retorno de 05/12/2026).
*/
function paperImage(paper: NavPaper): string {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${paper.width}" height="${paper.height}">` +
    `<path fill="${paper.color}" fill-rule="evenodd" d="${paperPath(paper)}"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

export function HeaderNav({ menus, tabImages }: { menus: NavMenus; tabImages: NavTabImages }) {
  const t = useTranslations('header');
  const nav = useTranslations('nav');
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  // Painel aberto (Casa, Giardini ou Coleções). Retorno do tech lead (06/11/2026): o clique no nome leva direto à
  // lista completa; o painel abre só ao passar o mouse (com a intenção de hover) ou pela seta ao lado do nome (teclado,
  // toque e leitor de tela; a seta para baixo no nome também abre). No menu recolhido, a seta abre a sanfona.
  const [panel, setPanel] = useState<NavMenuKey | null>(null);
  const toggleRef = useRef<HTMLButtonElement | null>(null);
  const navRef = useRef<HTMLElement | null>(null);
  const paperRef = useRef<HTMLDivElement | null>(null);
  const [paper, setPaper] = useState<NavPaper | null>(null);
  // Aberto pela seta (ou pelo teclado): fica aberto quando o mouse sai, até Esc, clique fora ou outro clique.
  const pinned = useRef(false);
  const closeTimer = useRef<number | null>(null);
  const openTimer = useRef<number | null>(null);
  // Painel a focar no primeiro link assim que abrir (seta para baixo no nome).
  const focusFirst = useRef<NavMenuKey | null>(null);
  const active = activeNavKey(pathname);

  function cancelClose() {
    if (closeTimer.current !== null) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  }

  function cancelOpen() {
    if (openTimer.current !== null) {
      window.clearTimeout(openTimer.current);
      openTimer.current = null;
    }
  }

  function closePanel() {
    cancelClose();
    cancelOpen();
    pinned.current = false;
    setPanel(null);
  }

  // Desmontar com a abertura ou o fechamento agendado: cancela os timers.
  useEffect(() => {
    const timers = [closeTimer, openTimer];
    return () => {
      for (const timer of timers) {
        if (timer.current !== null) {
          window.clearTimeout(timer.current);
        }
      }
    };
  }, []);

  // Seta para baixo no nome: o painel abre e o foco vai para o primeiro link dele.
  useEffect(() => {
    if (!panel || focusFirst.current !== panel) {
      return;
    }
    focusFirst.current = null;
    navRef.current?.querySelector<HTMLElement>(`#nav-panel-${panel} a`)?.focus();
  }, [panel]);

  // Trocar de página fecha o menu e o painel. Pelo endereço de verdade: o `pathname` acima é o modelo da rota, igual de
  // uma coleção (ou categoria) para outra (02/12/2026).
  const url = useUrlPathname();
  const [lastPathname, setLastPathname] = useState(url);
  if (url !== lastPathname) {
    setLastPathname(url);
    setOpen(false);
    setPanel(null);
  }

  // O botão fica depois do <nav> no DOM (dentro de `.tools`, ao lado da busca
  // e do idioma) — mover o <nav> para antes dele mudaria a grade de 3
  // colunas do cabeçalho (`site-header__bar`) e a seleção `.tools
  // .menu-toggle` do CSS. Em vez de reordenar o DOM, o Esc é ouvido no
  // `document` (funciona mesmo com o foco ainda no botão que abriu o menu) e
  // a abertura leva o foco para o primeiro link do menu. Com o painel de
  // categorias aberto, o Esc fecha só o painel e devolve o foco a Casa/Giardini.
  useEffect(() => {
    if (!open && !panel) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') {
        return;
      }
      if (panel) {
        const trigger = navRef.current?.querySelector<HTMLElement>(`[data-panel-trigger="${panel}"]`);
        pinned.current = false;
        setPanel(null);
        trigger?.focus();
        return;
      }
      setOpen(false);
      toggleRef.current?.focus();
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, panel]);

  // Clique fora do cabeçalho fecha o painel de categorias.
  useEffect(() => {
    if (!panel) {
      return;
    }
    function handlePointerDown(event: PointerEvent) {
      const header = navRef.current?.closest('.site-header');
      if (header && event.target instanceof Node && !header.contains(event.target)) {
        pinned.current = false;
        setPanel(null);
      }
    }
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [panel]);

  useEffect(() => {
    if (!open) {
      return;
    }
    navRef.current?.querySelector<HTMLElement>('a, button')?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }
    // Trava a rolagem no `html`, não no `body`: com `overflow: hidden` o `body` vira o contêiner de rolagem, o
    // cabeçalho `sticky` passa a grudar nele e volta ao topo do documento; no meio da página, abrir o menu levava a
    // pessoa lá para cima (retorno de 17/11/2026).
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    root.style.overflow = 'hidden';
    return () => {
      root.style.overflow = previousOverflow;
    };
  }, [open]);

  /*
    O degradê do topo do menu recolhido fica parado e as linhas passam por ele (chrome.css, `.nav__paper`). A camada do
    papel é presa no topo do menu (sticky) e leva a máscara da faixa; o papel dentro dela anda com a rolagem por uma
    animação ligada à rolagem. As duas rodam no fio de rolagem do navegador e acompanham a rolagem rápida (retorno de
    05/12/2026: com o script a cada rolagem, o vidro ficava para trás alguns quadros ao subir depressa). O script só
    mede o papel quando o tamanho muda (submenu abre ou fecha, tela gira).
  */
  useEffect(() => {
    const nav = navRef.current;
    if (!open || !nav) {
      setPaper(null);
      return;
    }
    const timeline = typeof CSS !== 'undefined' && CSS.supports('animation-timeline: scroll()');
    let frame = 0;
    function follow() {
      if (!timeline && nav && paperRef.current) {
        paperRef.current.style.transform = `translateY(${-nav.scrollTop}px)`;
      }
    }
    function measure() {
      frame = 0;
      if (!nav) {
        return;
      }
      nav.style.setProperty('--nav-view', `${nav.clientHeight}px`);
      nav.style.setProperty('--nav-range', `${Math.max(0, nav.scrollHeight - nav.clientHeight)}px`);
      const next = measurePaper(nav);
      setPaper((previous) =>
        previous &&
        paperPath(previous) === paperPath(next) &&
        previous.height === next.height &&
        previous.color === next.color
          ? previous
          : next,
      );
      follow();
    }
    function schedule() {
      if (!frame) {
        frame = requestAnimationFrame(measure);
      }
    }
    measure();
    nav.addEventListener('scroll', follow, { passive: true });
    const resize = new ResizeObserver(schedule);
    resize.observe(nav);
    for (const row of Array.from(nav.children)) {
      resize.observe(row);
    }
    return () => {
      cancelAnimationFrame(frame);
      nav.removeEventListener('scroll', follow);
      resize.disconnect();
      nav.style.removeProperty('--nav-view');
      nav.style.removeProperty('--nav-range');
    };
  }, [open]);

  // Ao passar para a largura de desktop (girar o tablet, redimensionar) o botão
  // some; fechar o menu libera a rolagem que o bloqueio acima prendeu.
  useEffect(() => {
    if (!open) {
      return;
    }
    const collapsed = window.matchMedia(COLLAPSED_NAV_QUERY);
    function handleChange(event: MediaQueryListEvent) {
      if (!event.matches) {
        setOpen(false);
      }
    }
    collapsed.addEventListener('change', handleChange);
    return () => {
      collapsed.removeEventListener('change', handleChange);
    };
  }, [open]);

  // Produtos no computador (revisão v3 da Franccino, 01/12/2026): o painel abre ao passar o mouse e fecha um instante
  // depois de o mouse sair; o clique no nome leva a todos os produtos. No menu recolhido (toque), o toque abre o painel,
  // que tem "Ver todos os produtos".
  function hoverOpen(key: NavMenuKey, event: ReactPointerEvent) {
    if (event.pointerType !== 'mouse' || window.matchMedia(COLLAPSED_NAV_QUERY).matches) {
      return;
    }
    cancelClose();
    cancelOpen();
    openTimer.current = window.setTimeout(() => setPanel(key), 120);
  }

  function hoverLeave(event: ReactPointerEvent) {
    if (event.pointerType !== 'mouse' || pinned.current) {
      return;
    }
    cancelOpen();
    cancelClose();
    closeTimer.current = window.setTimeout(() => setPanel(null), 220);
  }

  // Clique no nome: abre o painel; no painel aberto, fecha.
  function clickTrigger(key: NavMenuKey) {
    cancelClose();
    cancelOpen();
    if (panel === key && pinned.current) {
      closePanel();
      return;
    }
    pinned.current = true;
    setPanel(key);
  }

  // Seta para baixo no nome (ou na seta): abre o painel e leva o foco ao primeiro link.
  function keyDownTrigger(key: NavMenuKey, event: ReactKeyboardEvent) {
    if (event.key !== 'ArrowDown') {
      return;
    }
    event.preventDefault();
    cancelClose();
    cancelOpen();
    pinned.current = true;
    if (panel === key) {
      navRef.current?.querySelector<HTMLElement>(`#nav-panel-${key} a`)?.focus();
      return;
    }
    focusFirst.current = key;
    setPanel(key);
  }

  return (
    <>
      <nav ref={navRef} id="site-nav" className={open ? 'nav is-open' : 'nav'} aria-label={t('navLabel')}>
        {open ? (
          <div className="nav__paper" aria-hidden="true">
            {paper ? (
              <div
                ref={paperRef}
                className="nav__paper-fill"
                style={{ width: paper.width, height: paper.height, backgroundImage: paperImage(paper) }}
              />
            ) : null}
          </div>
        ) : null}
        {NAV_ITEMS.map((item) => {
          const area = isMenuKey(item.key) ? item.key : null;
          const entries = area ? menus[area] : [];
          if (!area || entries.length === 0) {
            return (
              <Link
                key={item.key}
                href={item.href}
                aria-current={item.key === active ? 'page' : undefined}
                onClick={() => setOpen(false)}
              >
                {nav(item.key)}
              </Link>
            );
          }
          const panelId = `nav-panel-${area}`;
          const expanded = panel === area;
          // Produtos abre por clique, não pelo hover (reunião com a Franccino, 18/11/2026, como na breton.co): o nome
          // é um botão que abre o painel com a Área interna e a Área externa lado a lado.
          if (area === 'products') {
            return (
              <div
                key={area}
                className={expanded ? 'nav-area nav-area--click is-open' : 'nav-area nav-area--click'}
                onPointerEnter={(event) => hoverOpen(area, event)}
                onPointerLeave={hoverLeave}
              >
                <Link
                  href="/products"
                  className="nav-area__trigger"
                  data-panel-trigger={area}
                  data-active={area === active ? 'true' : undefined}
                  aria-expanded={expanded}
                  aria-controls={panelId}
                  onKeyDown={(event) => keyDownTrigger(area, event)}
                  onClick={(event) => {
                    // No menu recolhido o toque abre a lista de categorias; no computador o link segue para Produtos.
                    if (window.matchMedia(COLLAPSED_NAV_QUERY).matches) {
                      event.preventDefault();
                      clickTrigger(area);
                    }
                  }}
                >
                  {nav(area)}
                  <Icon name="chevron" />
                </Link>
                <div id={panelId} className="nav-panel" hidden={!expanded}>
                  <div className="wrap nav-panel__inner nav-panel__areas">
                    {PRODUCT_AREAS.filter((line) => menus[line].length > 0).map((line) => (
                      <div key={line} className="nav-panel__area">
                        <p className="nav-panel__heading">{nav(line)}</p>
                        <Link
                          className="nav-panel__see-all"
                          href={line === 'outdoor' ? '/outdoor' : '/indoor'}
                          data-row-id={tabImages[line] ? AREA_PEEK_IDS[line] : undefined}
                          onClick={() => {
                            closePanel();
                            setOpen(false);
                          }}
                        >
                          {t('seeAllLine')}
                        </Link>
                        <ul className="nav-panel__list">
                          {menus[line].map((entry, index) => (
                            <li key={entry.slug}>
                              <Link
                                data-row-id={
                                  entry.image
                                    ? index + (line === 'outdoor' ? OUTDOOR_PEEK_OFFSET : 0)
                                    : undefined
                                }
                                href={categoryHref(line, entry.slug)}
                                onClick={() => {
                                  closePanel();
                                  setOpen(false);
                                }}
                              >
                                {entry.name}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                    {/* Reunião de 27/11/2026: além das duas áreas, um caminho para todas as peças juntas. */}
                    <p className="nav-panel__everything">
                      <Link
                        className="nav-panel__heading"
                        href="/products"
                        onClick={() => {
                          closePanel();
                          setOpen(false);
                        }}
                      >
                        {t('allProducts')}
                        <Icon name="arrow" />
                      </Link>
                    </p>
                  </div>
                  {expanded ? (
                    <RowPeek
                      items={productsPeeks(menus, tabImages)}
                      container=".nav-panel__inner"
                      className="row-peek--top"
                      natural
                    />
                  ) : null}
                </div>
              </div>
            );
          }
          return (
            // Coleções como Produtos (revisão v3, 01/12/2026): abre ao passar o mouse e o clique leva à página das
            // coleções; no menu recolhido, o toque abre a lista (com "Ver todas as coleções").
            <div
              key={area}
              className={expanded ? 'nav-area nav-area--click is-open' : 'nav-area nav-area--click'}
              onPointerEnter={(event) => hoverOpen(area, event)}
              onPointerLeave={hoverLeave}
            >
              <Link
                href={item.href}
                className="nav-area__trigger"
                data-panel-trigger={area}
                data-active={area === active ? 'true' : undefined}
                aria-expanded={expanded}
                aria-controls={panelId}
                onKeyDown={(event) => keyDownTrigger(area, event)}
                onClick={(event) => {
                  if (window.matchMedia(COLLAPSED_NAV_QUERY).matches) {
                    event.preventDefault();
                    clickTrigger(area);
                  }
                }}
              >
                {nav(area)}
                <Icon name="chevron" />
              </Link>
              <div id={panelId} className="nav-panel" hidden={!expanded}>
                <div className="wrap nav-panel__inner">
                  <Link
                    className="nav-panel__all"
                    href={item.href}
                    aria-current={area === active ? 'page' : undefined}
                    onClick={() => setOpen(false)}
                  >
                    {area === 'collections' ? t('collectionsAll') : t('areaAll', { area: nav(area) })}
                  </Link>
                  <ul className="nav-panel__list">
                    {entries.map((entry, index) => (
                      <li key={entry.slug}>
                        <Link
                          data-row-id={entry.image ? index : undefined}
                          href={entryHref(area, entry.slug)}
                          onClick={() => setOpen(false)}
                        >
                          {entry.name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
                {/* Ao lado do conteúdo do painel (a prévia procura `.nav-panel__inner` entre os irmãos). */}
                {expanded ? (
                  <RowPeek
                    items={panelPeeks(entries)}
                    container=".nav-panel__inner"
                    className="row-peek--top"
                    natural
                  />
                ) : null}
              </div>
            </div>
          );
        })}
        {/* No celular o PT/EN some da barra (não cabe); ele aparece no fim do menu aberto. */}
        <div className="nav__lang">
          <LanguageSwitcher />
        </div>
      </nav>
      <div className="tools">
        <HeaderSearch />
        <LanguageSwitcher />
        <QuoteListLink />
        <button
          ref={toggleRef}
          type="button"
          className="menu-toggle"
          aria-controls="site-nav"
          aria-expanded={open}
          aria-label={open ? t('closeMenu') : t('openMenu')}
          onClick={() => setOpen((value) => !value)}
        >
          <Icon name={open ? 'close' : 'menu'} />
        </button>
      </div>
    </>
  );
}
