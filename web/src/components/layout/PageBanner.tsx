import { useTranslations } from 'next-intl';
import type { CSSProperties, ReactNode } from 'react';
import { PageHead } from '@/components/layout/PageHead';
import { MorphImage } from '@/components/media/MorphImage';
import { PhotoPoints } from '@/components/media/PhotoPoints';
import { HeroVideo } from '@/components/home/HeroVideo';
import { TrailCrumbs, type BreadcrumbItem } from '@/components/ui/Breadcrumbs';
import type { Image, ImagePoints } from '@/lib/api/types';
import { aspectRatio, isWideArt } from '@/lib/images/cover';
import { pageBannerSizes } from '@/lib/images/cover-sizes';

type PageBannerProps = {
  image: Image | null;
  title: string;
  lead?: string | null;
  /** Níveis do caminho (breadcrumb) quando o título vai no cabeçalho de texto (sem foto ou com arte larga). */
  trail?: BreadcrumbItem[];
  /**
   * Coluna da direita do cabeçalho de texto (sem foto ou com arte larga), para ele não ficar com metade vazia: a peça
   * em destaque. No banner com foto o título fica sobre a foto, e ela não aparece.
   */
  aside?: ReactNode;
  /** Nome do movimento (`morphName`): a foto do card que abriu a página cresce até o banner (ideia 10). */
  morph?: string;
  /** Pontos clicáveis sobre a foto (retorno de 13/11/2026). */
  points?: ImagePoints | null;
  /** MP4 curto em loop sobre a foto (`cover_video` da página). */
  video?: string | null;
  /** Sem o caminho sobre a foto: a página o mostra logo abaixo do banner (listas do catálogo, 01/12/2026). */
  showTrail?: boolean;
};

/**
 * Arte larga no topo da página (faixa do WordPress, capa da coleção): segue a proporção da imagem, sem recorte nem
 * ampliação (limitada a 72% da tela). Como o banner com foto, fica parada enquanto a página sobe por cima dela
 * (`.page-banner-art` em `styles/pages.css`); a proporção vai em `--art-ratio` para a caixa ter a altura certa antes da
 * imagem chegar.
 */
export function PageCoverArt({
  image,
  morph,
  points = null,
}: {
  image: Image;
  morph?: string;
  points?: ImagePoints | null;
}) {
  const ratio = aspectRatio(image);
  const style = ratio
    ? ({ '--art-ratio': String(Math.round(ratio * 1000) / 1000) } as CSSProperties)
    : undefined;
  return (
    <div className={ratio ? 'page-banner-art page-banner-art--fixed' : 'page-banner-art'} style={style}>
      {/* A capa recebe a foto do bloco que abriu a página (ideia 10, `MorphImage`). */}
      <MorphImage name={morph ?? `cover-${image.id}`} image={image} sizes="100vw" priority hero />
      <PhotoPoints points={points} image={image} />
    </div>
  );
}

/**
 * Banner com foto no topo da página, no estilo da "versão do Marcelo" (ajustes do cliente, 06/10/2026):
 * a foto ocupa a largura toda e o título fica sobre ela. A foto é a capa da página no painel
 * (Páginas > capa). Sem foto, a página abre com o cabeçalho de texto de sempre.
 *
 * Arte larga (faixa do WordPress, ~1920×500, quase sempre com texto na própria arte): o banner segue a proporção
 * da imagem, sem recorte nem ampliação, e o título vai no cabeçalho de texto logo abaixo (revisão de 06/11/2026).
 *
 * Rodada 3: a foto fica parada no topo e a página sobe por cima dela, como no banner da home (só sem movimento
 * reduzido).
 */
export function PageBanner({
  image,
  title,
  lead = null,
  trail = [],
  aside = null,
  morph,
  points = null,
  video = null,
  showTrail = true,
}: PageBannerProps) {
  const common = useTranslations('common');
  if (!image) {
    return (
      <div className="wrap">
        <PageHead title={title} lead={lead} trail={trail} aside={aside} />
      </div>
    );
  }
  if (isWideArt(image)) {
    return (
      <>
        <PageCoverArt image={image} morph={morph} points={points} />
        <div className="wrap">
          <PageHead title={title} lead={lead} trail={trail} aside={aside} />
        </div>
      </>
    );
  }
  return (
    <header className="page-banner">
      <MorphImage
        name={morph ?? `cover-${image.id}`}
        image={image}
        sizes={pageBannerSizes(image)}
        priority
        className="page-banner__img"
        hero
      />
      {/* Vídeo curto em loop por cima da capa (01/12/2026, o filme da Fábrica), como no banner da home. */}
      {video ? <HeroVideo src={video} /> : null}
      <PhotoPoints points={points} image={image} />
      <div className="wrap page-banner__copy">
        {showTrail ? (
          <TrailCrumbs
            label={common('breadcrumb')}
            items={[{ label: common('home'), href: '/' }, ...trail]}
            className="crumbs--on-photo"
          />
        ) : null}
        <h1 className="page-banner__title">{title}</h1>
        {lead ? <p className="page-banner__lead">{lead}</p> : null}
      </div>
    </header>
  );
}
