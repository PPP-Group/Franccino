import type { ReactNode } from 'react';

// WhatsApp: o símbolo oficial (Tabler Icons, brand-whatsapp, MIT), nunca um balão desenhado à mão (retorno de
// 06/11/2026). Para marcas, prefira `<BrandIcon name="whatsapp" />`; `chat` fica como apelido do mesmo desenho para
// quem ainda usa `<Icon name="chat" />`.
const WHATSAPP = (
  <>
    <path d="M3 21l1.65 -3.8a9 9 0 1 1 3.4 2.9l-5.05 .9" />
    <path d="M9 10a.5 .5 0 0 0 1 0v-1a.5 .5 0 0 0 -1 0v1a5 5 0 0 0 5 5h1a.5 .5 0 0 0 0 -1h-1a.5 .5 0 0 0 0 1" />
  </>
);

const PATHS = {
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </>
  ),
  list: (
    <>
      <path d="M9 5h11M9 12h11M9 19h11" />
      <path d="M4 5h.01M4 12h.01M4 19h.01" />
    </>
  ),
  // Sacola de compras (Tabler Icons, shopping-bag, MIT): o ícone da lista de desejos (revisão da Franccino, 12/11/2026).
  bag: (
    <>
      <path d="M6.331 8h11.339a2 2 0 0 1 1.977 2.304l-1.255 8.152a3 3 0 0 1 -2.966 2.544h-6.852a3 3 0 0 1 -2.965 -2.544l-1.255 -8.152a2 2 0 0 1 1.977 -2.304z" />
      <path d="M9 11v-5a3 3 0 0 1 6 0v5" />
    </>
  ),
  // Setas das medidas na página da peça (revisão da Franccino, 12/11/2026, item 20; Tabler Icons, MIT).
  'measure-width': <path d="M7 8l-4 4l4 4M17 8l4 4l-4 4M3 12h18" />,
  'measure-depth': <path d="M16 4h4v4M14 10l6 -6M8 20h-4v-4M4 20l6 -6" />,
  'measure-height': <path d="M8 7l4 -4l4 4M8 17l4 4l4 -4M12 3v18" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  link: (
    <path d="M9 15l6 -6M11 6l.463 -.536a5 5 0 0 1 7.071 7.072l-.534 .464M13 18l-.397 .534a5.068 5.068 0 0 1 -7.127 0a4.972 4.972 0 0 1 0 -7.071l.524 -.463" />
  ),
  close: <path d="M6 6l12 12M18 6 6 18" />,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  chat: WHATSAPP,
  whatsapp: WHATSAPP,
  pin: (
    <>
      <path d="M12 21s-6.5-5.4-6.5-11a6.5 6.5 0 0 1 13 0c0 5.6-6.5 11-6.5 11Z" />
      <circle cx="12" cy="10" r="2.3" />
    </>
  ),
  download: <path d="M12 4v11M7 10.5l5 5 5-5M5 20h14" />,
  cube: (
    <>
      <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9Z" />
      <path d="m4 7.5 8 4.5 8-4.5M12 12v9" />
    </>
  ),
  photo: (
    <>
      <rect x="3.5" y="5" width="17" height="14" />
      <circle cx="9" cy="10" r="1.6" />
      <path d="m20.5 16-5-5-8 8" />
    </>
  ),
  rotate: (
    <>
      <path d="M20 12a8 8 0 1 1-2.3-5.6" />
      <path d="M20 4v5h-5" />
    </>
  ),
  trash: <path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13" />,
  table: (
    <>
      <rect x="3.5" y="4.5" width="17" height="15" />
      <path d="M3.5 9.5h17M3.5 14.5h17M9.5 9.5v10" />
    </>
  ),
  grid: (
    <>
      <rect x="4" y="4" width="7" height="7" />
      <rect x="13" y="4" width="7" height="7" />
      <rect x="4" y="13" width="7" height="7" />
      <rect x="13" y="13" width="7" height="7" />
    </>
  ),
  ruler: (
    <>
      <path d="M3 17 17 3l4 4L7 21Z" />
      <path d="m7 13 2 2M10 10l2 2M13 7l2 2" />
    </>
  ),
  chevron: <path d="m6 9 6 6 6-6" />,
  // Ampliar a foto da peça (Tabler Icons, arrows-maximize, MIT).
  expand: <path d="M16 4h4v4M14 10l6 -6M8 20h-4v-4M4 20l6 -6M16 20h4v-4M14 14l6 6M8 4h-4v4M4 4l6 6" />,
  // Botão "Filtros" do catálogo no celular (Tabler Icons, adjustments-horizontal, MIT).
  filters: (
    <>
      <circle cx="14" cy="6" r="2" />
      <circle cx="8" cy="12" r="2" />
      <circle cx="17" cy="18" r="2" />
      <path d="M4 6h8M16 6h4M4 12h2M10 12h10M4 18h11M19 18h1" />
    </>
  ),
  pause: <path d="M9 5v14M15 5v14" />,
  play: <path d="M7 5v14l11-7Z" />,
  // Som do player de vídeo (Tabler Icons, volume e volume-off, MIT).
  volume: (
    <>
      <path d="M15 8a5 5 0 0 1 0 8M17.7 5a9 9 0 0 1 0 14" />
      <path d="M6 15h-2a1 1 0 0 1 -1 -1v-4a1 1 0 0 1 1 -1h2l3.5 -4.5a.8 .8 0 0 1 1.5 .5v14a.8 .8 0 0 1 -1.5 .5l-3.5 -4.5" />
    </>
  ),
  muted: (
    <>
      <path d="M6 15h-2a1 1 0 0 1 -1 -1v-4a1 1 0 0 1 1 -1h2l3.5 -4.5a.8 .8 0 0 1 1.5 .5v14a.8 .8 0 0 1 -1.5 .5l-3.5 -4.5" />
      <path d="M16 10l4 4m0 -4l-4 4" />
    </>
  ),
  // Sair da tela cheia (Tabler Icons, arrows-minimize, MIT).
  shrink: <path d="M5 9h4v-4M3 3l6 6M5 15h4v4M3 21l6 -6M19 9h-4v-4M15 9l6 -6M19 15h-4v4M15 15l6 6" />,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof PATHS;

/** Ícone de traço único (1,5), sempre decorativo: o rótulo acessível fica no controle. */
export function Icon({ name, className }: { name: IconName; className?: string }) {
  return (
    <svg
      className={className ? `icon ${className}` : 'icon'}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      {PATHS[name]}
    </svg>
  );
}
