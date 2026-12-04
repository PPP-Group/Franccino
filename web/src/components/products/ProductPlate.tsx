import { useTranslations } from 'next-intl';
import type { CSSProperties } from 'react';
import { ApiImage } from '@/components/media/ApiImage';
import { MorphImage } from '@/components/media/MorphImage';
import { Link } from '@/i18n/navigation';
import type { ProductCard } from '@/lib/api/types';
import { morphName, morphTypes } from '@/lib/ui/morph';
import { colorCovers } from '@/lib/catalog/technical';
import { PlatePeek } from './PlatePeek';
import { QuickAddButton } from './QuickAddButton';

/** Quantas miniaturas de outras cores o card mostra no celular. */
const PLATE_COLORS = 3;

/** O que o card usa: foto, nome e o sinal de lançamento (também serve às peças guardadas em "Peças que você viu"). */
export type PlateProduct = Pick<ProductCard, 'id' | 'slug' | 'name' | 'cover' | 'is_new'> &
  Partial<Pick<ProductCard, 'colors'>>;

/**
 * Nome da transição que leva a foto do card até a foto grande da página da peça e de volta (banco de ideias, ideia
 * 10: "você clica e a imagem vai crescendo"; regras em `lib/ui/morph.ts`). A primeira foto de `ProductStage` começa
 * com o mesmo nome.
 */
export function productMorphName(slug: string): string {
  return morphName('product', slug);
}

/**
 * Largura real da foto na grade (`.grid-plates`, plates.css), com folga para o zoom de 5% do hover (`.hover-zoom`):
 * 2 colunas até 73,75rem (celular e tablet), 3 no desktop e no máximo ~473 px (450 px de coluna) quando a página chega
 * à largura máxima (`--max`).
 */
export const PLATE_SIZES = '(max-width: 73.75rem) 48vw, (min-width: 97.5rem) 473px, 30vw';

type ProductPlateProps = {
  product: PlateProduct;
  showNew?: boolean;
  sizes?: string;
  priority?: boolean;
  /** Esteira ou bloco em que o card está: o nome da transição fica único na página (`ProductRail`). */
  morphScope?: string;
  /** Nome exato da transição (a peça que entra em primeiro na lista, `LeadPlate`). */
  morph?: string;
  className?: string;
};

/**
 * Card do produto no visual "clean" pedido pelo cliente (06/10/2026): só a foto e o nome, solto sobre o fundo branco,
 * sem caixa, borda nem sombra. No hover (retorno de 06/11/2026) a foto aproxima dentro do próprio quadro
 * (`.hover-zoom`) e o nome ganha o preto cheio; nada sai do quadro, então nada é cortado nas esteiras. O sinal de
 * lançamento é um rótulo discreto abaixo do nome, na cor madeira, sem caixa.
 */
export function ProductPlate({
  product,
  showNew = false,
  sizes = PLATE_SIZES,
  priority = false,
  morphScope,
  morph: morphOverride,
  className,
}: ProductPlateProps) {
  const morph =
    morphOverride ??
    (morphScope ? morphName('piece', `${morphScope}-${product.slug}`) : productMorphName(product.slug));
  const t = useTranslations('catalog');
  const cover = product.cover;
  // A foto nunca passa da própria largura: as originais do catálogo são pequenas, e ampliar borra.
  const mediaStyle = cover?.width ? ({ '--plate-img-max': `${cover.width}px` } as CSSProperties) : undefined;
  const colors = colorCovers(product);
  return (
    <article className={className ? `plate ${className}` : 'plate'} data-slug={product.slug}>
      <Link
        className="plate__link"
        href={{ pathname: '/products/[slug]', params: { slug: product.slug } }}
        transitionTypes={cover ? morphTypes(morph) : undefined}
        data-morph-link={cover ? morph : undefined}
      >
        <div
          className={cover ? 'plate__media hover-zoom' : 'plate__media plate__media--empty'}
          style={mediaStyle}
        >
          {cover ? (
            <MorphImage
              name={morph}
              image={cover}
              sizes={sizes}
              priority={priority}
              fit="contain"
              lead={className === 'plate--lead'}
            />
          ) : null}
          {/*
            Celular e tablet (sem o hover das outras cores): miniaturas das outras cores no canto da foto (pedido de
            04/12/2026). Com mouse, somem (plates.css), e vale o PlatePeek.
          */}
          {colors.length > 0 ? (
            <span className="plate__colors" aria-hidden="true">
              {colors.slice(0, PLATE_COLORS).map((image) => (
                <span key={image.id} className="plate__color">
                  <ApiImage image={image} sizes="32px" />
                </span>
              ))}
            </span>
          ) : null}
        </div>
        <div className="plate__body">
          <h3 className="plate__name">{product.name}</h3>
          {showNew && product.is_new ? <p className="plate__flag">{t('newTag')}</p> : null}
        </div>
      </Link>
      {/* "+" no canto da foto, no hover: põe a peça na lista sem abrir a página (retorno de 09/11/2026). */}
      <QuickAddButton product={product} variant="plate" />
      {/* Peça em outras cores: as capas delas flutuam ao lado do ponteiro no hover (16/11/2026). */}
      {colors.length > 0 ? <PlatePeek colors={colors} /> : null}
    </article>
  );
}
