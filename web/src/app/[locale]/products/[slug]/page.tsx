import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound, redirect } from 'next/navigation';
import { RichText } from '@/components/content/RichText';
import { ContactForm } from '@/components/forms/ContactForm';
import { BackLink } from '@/components/products/BackLink';
import { DesignerStrip } from '@/components/products/DesignerStrip';
import { DimensionsBlock } from '@/components/products/DimensionsBlock';
import { DimensionsInline } from '@/components/products/DimensionsInline';
import { FinishZoom } from '@/components/catalog/FinishZoom';
import { PhotoPoints } from '@/components/media/PhotoPoints';
import { pullQuote } from '@/lib/product/pull-quote';
import type { CSSProperties } from 'react';
import { ApiImage } from '@/components/media/ApiImage';
import { ProductConfigurator } from '@/components/products/ProductConfigurator';
import { ProductRail } from '@/components/products/ProductRail';
import { ProductStage } from '@/components/products/ProductStage';
import { ProductColors } from '@/components/products/ProductColors';
import { ProductVariants } from '@/components/products/ProductVariants';
import { RecentlyViewed } from '@/components/recent/RecentlyViewed';
import { TrackView } from '@/components/recent/TrackView';
import { JsonLd } from '@/components/seo/JsonLd';
import { AreaDot } from '@/components/ui/AreaDot';
import { Breadcrumbs, type BreadcrumbItem } from '@/components/ui/Breadcrumbs';
import { Icon } from '@/components/ui/Icon';
import { FileDownloads } from '@/components/downloads/FileDownloads';
import { programOf, TechnicalLibrary } from '@/components/downloads/TechnicalLibrary';
import { MediaLinks } from '@/components/media/MediaLinks';
import { LeadSource } from '@/components/products/LeadSource';
import { locales, type Locale } from '@/i18n/config';
import { getPathname, Link, type AppHref } from '@/i18n/navigation';
import { getAllProductSlugs, getProduct } from '@/lib/api/catalog';
import { getCollection, getDesigner, getImagePointsFor, getSettings } from '@/lib/api/content';
import type { ProductDetail } from '@/lib/api/types';
import { areaPath } from '@/lib/catalog/area';
import { toProductCard } from '@/lib/catalog/card';
import { galleryImages } from '@/lib/product/gallery';
import { breadcrumbJsonLd, productJsonLd } from '@/lib/seo/jsonld';
import { absoluteUrl, alternateHrefs, buildMetadata, type Href } from '@/lib/seo/metadata';
import { productMorphName } from '@/components/products/ProductPlate';

type Props = { params: Promise<{ locale: string; slug: string }> };

/**
 * Endereços das listagens que contêm a peça: um link para qualquer uma delas, na página da peça, leva a foto até o
 * primeiro lugar da lista (retorno de 13/11/2026).
 */
function leadPaths(product: ProductDetail, locale: Locale): string[] {
  const hrefs: AppHref[] = [
    areaPath(product.area.key),
    categoryHref(product),
    '/products',
    ...product.collections.map(
      (collection) => ({ pathname: '/collections/[slug]', params: { slug: collection.slug } }) as const,
    ),
    ...(product.designer
      ? [{ pathname: '/designers/[slug]', params: { slug: product.designer.slug } } as const]
      : []),
    ...(product.is_new ? ['/launches' as const] : []),
  ];
  const all = getPathname({ href: '/products', locale });
  // A lista de todas as peças filtrada pela categoria da peça (o menu Produtos do topo leva para ela).
  const byCategory = `${all}?category=${encodeURIComponent(product.category.slug)}`;
  return [...hrefs.map((href) => getPathname({ href: href as Href, locale })), byCategory];
}

const productHref = (slug: string) => ({ pathname: '/products/[slug]', params: { slug } }) as const;

/**
 * O endereço da peça neste idioma quando `slug` é o endereço dela em outro idioma (o `/en` recebia o link em português
 * de "Peças que você viu" e abria uma página de erro; retorno de 16/11/2026).
 */
async function localizedSlug(slug: string, locale: Locale): Promise<string | null> {
  for (const other of locales.filter((item) => item !== locale)) {
    const found = await getProduct(other, slug);
    const target = found?.slugs[locale];
    if (target && target !== slug) return target;
  }
  return null;
}

function categoryHref(product: ProductDetail): AppHref {
  const params = { category: product.category.slug };
  return product.area.key === 'outdoor'
    ? { pathname: '/outdoor/[category]', params }
    : { pathname: '/indoor/[category]', params };
}

export async function generateStaticParams({ params }: { params: { locale: string } }) {
  const slugs = await getAllProductSlugs(params.locale as Locale);
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const product = await getProduct(locale as Locale, slug);
  if (!product) {
    return {};
  }
  return buildMetadata({
    locale: locale as Locale,
    href: productHref(slug),
    title: product.seo.title ?? product.name,
    description: product.seo.description ?? product.tagline,
    image: product.seo.image ?? product.cover,
    alternates: alternateHrefs(product.slugs, productHref),
  });
}

export default async function ProductPage({ params }: Props) {
  const { locale: raw, slug } = await params;
  const locale = raw as Locale;
  setRequestLocale(locale);
  const product = await getProduct(locale, slug);
  if (!product) {
    // Endereço da peça no outro idioma (um link salvo antes da troca de idioma): leva ao endereço deste idioma.
    const localized = await localizedSlug(slug, locale);
    if (localized) redirect(getPathname({ href: productHref(localized), locale }));
    notFound();
  }
  const designerRef = product.designer;
  // A coleção da peça (02/12/2026: a página falava da linha, do designer e da categoria, nunca da coleção).
  const collectionRef = product.collections[0] ?? null;
  const [t, common, nav, settings, designer, collection] = await Promise.all([
    getTranslations({ locale, namespace: 'product' }),
    getTranslations({ locale, namespace: 'common' }),
    getTranslations({ locale, namespace: 'nav' }),
    getSettings(locale),
    designerRef ? getDesigner(locale, designerRef.slug) : Promise.resolve(null),
    collectionRef ? getCollection(locale, collectionRef.slug) : Promise.resolve(null),
  ]);

  const crumbs: BreadcrumbItem[] = [
    { label: common('home'), href: '/' },
    { label: nav(product.area.key), href: areaPath(product.area.key) },
    { label: product.category.name, href: categoryHref(product) },
    { label: product.name },
  ];
  const url = absoluteUrl(getPathname({ href: productHref(slug), locale }));
  const breadcrumb = breadcrumbJsonLd(
    crumbs.map((crumb) => ({
      name: crumb.label,
      url: crumb.href ? absoluteUrl(getPathname({ href: crumb.href as Href, locale })) : url,
    })),
  );
  // Cada peça aparece uma vez só na página: a foto dela é o alvo da transição do card (ideia 10), e dois cards com o
  // mesmo nome cancelariam a transição.
  const shown = new Set([product.id, ...product.line_products.map((item) => item.id)]);
  const related = product.related.filter((item) => !shown.has(item.id));
  // "Peças que você viu" no fim não repete a peça aberta nem as das esteiras acima.
  // Outras peças do designer, numa esteira própria (a versão 1 tem "Da mesma designer" no fim).
  const designerPieces = (designer?.products ?? []).filter((item) => item.id !== product.id).slice(0, 8);
  // Outras peças da coleção, numa esteira própria, com o link para a página da coleção.
  const collectionPieces = (collection?.products ?? []).filter((item) => item.id !== product.id).slice(0, 8);
  const onPage = [
    ...shown,
    ...related.map((item) => item.id),
    ...designerPieces.map((item) => item.id),
    ...collectionPieces.map((item) => item.id),
  ];
  const card = toProductCard(product);
  // Conteúdo sem tradução volta em português (locale_fallback): marcar o idioma para leitores de tela.
  const contentLang = product.locale_fallback && locale !== 'pt' ? 'pt-BR' : undefined;

  const ambient = product.ambient_photos ?? [];
  const [heroAmbient, ...moreAmbient] = ambient;
  const allAmbientPoints = await getImagePointsFor(
    locale,
    ambient.map((photo) => photo.image),
  );
  // Na página da própria peça, o ponto dela levaria para a mesma página (retorno de 01/12/2026): ficam só os pontos
  // das outras peças da foto.
  const ambientPoints = Object.fromEntries(
    Object.entries(allAmbientPoints).map(([id, points]) => [
      id,
      points
        ? {
            ...points,
            hotspots: points.hotspots.filter((spot) => spot.product.id !== product.id),
          }
        : points,
    ]),
  ) as typeof allAmbientPoints;
  const quote = pullQuote(product.description, product.name);
  const swatches = product.finishes.flatMap((group) => group.items).filter((item) => item.swatch);
  const hasFiles = product.files.length > 0;

  /*
    Página da peça, versão 1 da prévia de 19/11/2026, escolhida pela Franccino em 27/11/2026, revista em 01/12/2026:
    o nome em destaque em cima; a esteira de fotos de ponta a ponta; a ficha à esquerda e "Sobre a peça" à direita; a
    peça em ambiente (foto grande com os pontos clicáveis, uma frase do texto e mais fotos); a ficha técnica em três
    colunas (medidas com o desenho da fábrica, materiais com as amostras que abrem em tela cheia, arquivos); o designer
    com a assinatura e as peças dele juntos; e as esteiras, com o fundo alternando branco e areia.
  */
  return (
    <main className="pdp">
      <JsonLd data={productJsonLd(product, url)} />
      <JsonLd data={breadcrumb} />
      <TrackView product={card} locale={locale} slugs={product.slugs} />
      <div className="wrap">
        <div className="product-top">
          <BackLink fallback={categoryHref(product)} />
          <Breadcrumbs label={common('breadcrumb')} items={crumbs} />
        </div>
        <header className="pdp-title">
          <p className="pdp-title__eyebrow">
            {[product.collections[0]?.name, product.area.brand_name].filter(Boolean).join(' · ')}
          </p>
          <h1>{product.name}</h1>
        </header>
        {product.cover ? (
          <LeadSource card={card} morph={productMorphName(product.slug)} paths={leadPaths(product, locale)} />
        ) : null}
        <ProductStage
          images={galleryImages(product)}
          name={product.name}
          slug={product.slug}
          model={product.model_3d}
          strip
        />

        <div className="pdp-info">
          <div className="pdp-summary">
            {product.tagline ? (
              <p className="lead" lang={contentLang}>
                {product.tagline}
              </p>
            ) : null}
            {contentLang ? <p className="meta">{t('fallbackNotice')}</p> : null}
            <dl className="pdp-facts">
              {designerRef ? (
                <div>
                  <dt>{t('pdp.designer')}</dt>
                  <dd>
                    <Link href={{ pathname: '/designers/[slug]', params: { slug: designerRef.slug } }}>
                      {designerRef.name}
                    </Link>
                  </dd>
                </div>
              ) : null}
              {product.collections.length > 0 ? (
                <div>
                  <dt>{t('pdp.collection')}</dt>
                  <dd>
                    {product.collections.map((item, index) => (
                      <span key={item.id}>
                        {index > 0 ? ', ' : null}
                        <Link href={{ pathname: '/collections/[slug]', params: { slug: item.slug } }}>
                          {item.name}
                        </Link>
                      </span>
                    ))}
                  </dd>
                </div>
              ) : null}
              {product.line ? (
                <div>
                  <dt>{t('pdp.line')}</dt>
                  <dd>{product.line.name}</dd>
                </div>
              ) : null}
              <div>
                <dt>{product.category.singular_name}</dt>
                <dd>
                  <AreaDot area={product.area.key} />
                  {product.area.brand_name}
                </dd>
              </div>
              {product.sku ? (
                <div>
                  <dt>{t('pdp.sku')}</dt>
                  <dd className="num">{product.sku}</dd>
                </div>
              ) : null}
            </dl>
            <DimensionsInline dimensions={product.dimensions} />

            <ProductColors product={card} />
            <ProductVariants variants={product.variants ?? []} />

            <ProductConfigurator
              product={{ ...card, finishes: product.finishes }}
              whatsapp={settings.quotes_whatsapp}
              finishesNote={null}
              finishFallback={false}
              quoteForm={<ContactForm type="quote" productId={product.id} submitLabel={t('sendQuote')} />}
            />
          </div>

          {/* Só "Sobre a peça" ao lado da ficha (01/12/2026): materiais, medidas e arquivos ficam na ficha técnica. */}
          <section className="pdp-about" aria-labelledby="pdp-about-title">
            <h2 id="pdp-about-title" className="pdp-label">
              {t('about')}
            </h2>
            {product.description ? (
              <div className="prose" lang={contentLang}>
                <RichText html={product.description} />
              </div>
            ) : (
              <p className="meta">{product.materials ?? t('finishes.swatchBook')}</p>
            )}
            <MediaLinks items={product.media_links} headingId="product-media" />
          </section>
        </div>
      </div>

      {heroAmbient ? (
        <section className="pdp-ambient" aria-labelledby="pdp-ambient-title">
          <div className="wrap">
            <div className="pdp-ambient__head">
              <h2 id="pdp-ambient-title" className="section-title">
                {t('pdp.inSpace')}
              </h2>
              <p className="meta">{t('pdp.inSpaceIntro', { name: product.name })}</p>
            </div>
            <figure
              className="pdp-ambient__hero"
              style={
                heroAmbient.image.width && heroAmbient.image.height
                  ? ({ '--ratio': heroAmbient.image.width / heroAmbient.image.height } as CSSProperties)
                  : undefined
              }
            >
              <ApiImage image={heroAmbient.image} sizes="(max-width: 35rem) 100vw, 1280px" />
              <PhotoPoints points={ambientPoints[heroAmbient.image.id]} image={heroAmbient.image} />
              {heroAmbient.project ? (
                <figcaption>
                  <span className="pdp-ambient__label">{t('pdp.inProject')}</span>
                  <Link
                    href={{ pathname: '/projects/[slug]', params: { slug: heroAmbient.project.slug ?? '' } }}
                  >
                    {heroAmbient.project.name}
                  </Link>
                </figcaption>
              ) : null}
            </figure>
          </div>
          {quote ? (
            <blockquote className="pdp-quote wrap" lang={contentLang}>
              <p>{quote}</p>
              <footer>{[product.name, designerRef?.name].filter(Boolean).join(' · ')}</footer>
            </blockquote>
          ) : null}
          {moreAmbient.length > 0 ? (
            <div className="wrap pdp-ambient__mosaic" aria-label={t('pdp.ambientLabel')}>
              {moreAmbient.map((photo) => (
                <figure key={photo.image.id} className="pdp-ambient__tile">
                  <ApiImage image={photo.image} sizes="(max-width: 35rem) 92vw, 46vw" />
                  <PhotoPoints points={ambientPoints[photo.image.id]} image={photo.image} />
                </figure>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      <section className="pdp-technical" id="ficha-tecnica" aria-labelledby="pdp-technical-title">
        <div className="wrap">
          <h2 id="pdp-technical-title" className="visually-hidden">
            {t('pdp.technical')}
          </h2>
          <div className="pdp-technical__grid">
            {product.dimensions.length > 0 ? (
              <div className="pdp-technical__col">
                <h3>{t('pdp.dimensions')}</h3>
                <DimensionsBlock
                  dimensions={product.dimensions}
                  drawing={product.technical_drawing ?? null}
                  bare
                />
              </div>
            ) : null}
            <div className="pdp-technical__col">
              <h3>{t('pdp.materialsFinishes')}</h3>
              <div lang={contentLang}>
                {product.materials ? <p>{product.materials}</p> : null}
                <p className="meta">{product.finishes_note ?? t('finishes.swatchBook')}</p>
              </div>
              {swatches.length > 0 ? (
                // Cada amostra abre em tela cheia, crescendo do quadradinho (como na página Acabamentos).
                <ul className="pdp-swatches">
                  {swatches.map((item) =>
                    item.swatch ? (
                      <li key={item.id}>
                        <FinishZoom
                          name={item.name}
                          code={item.code}
                          description={null}
                          swatch={item.swatch}
                        />
                        <span>{item.name}</span>
                      </li>
                    ) : null,
                  )}
                </ul>
              ) : null}
              <Link className="link-arrow" href="/finishes">
                <span>{t('finishes.seeAll')}</span>
                <Icon name="arrow" />
              </Link>
            </div>
            <div className="pdp-technical__col">
              <TechnicalLibrary files={product.files} productName={product.name} />
              {hasFiles ? (
                <FileDownloads
                  files={product.files.filter((file) => programOf(file) === null)}
                  title={t('downloads.title')}
                />
              ) : null}
            </div>
          </div>
        </div>
      </section>

      {/*
        Depois da ficha técnica (areia), as seções alternam branco e areia (01/12/2026: tudo branco, sem quebra). O
        designer e as peças dele ficam numa seção só, sem fio entre eles.
      */}
      <div className="tone-stack tone-stack--from-paper">
        {designer ? (
          <section className="pdp-designer" aria-labelledby="designer-title">
            <DesignerStrip designer={designer} pieces={[]} bare />
            {designerPieces.length > 0 ? (
              <div className="wrap" data-reveal>
                {/* Mesmo título das outras esteiras ("Mais em…", "Peças que você viu"); antes era o rótulo pequeno das
                    seções da ficha, com outra fonte (02/12/2026). */}
                <div className="section-head">
                  <h2 id="designer-pieces-title">{t('pdp.moreBy', { name: designer.name })}</h2>
                </div>
                <ProductRail
                  label={t('pdp.moreBy', { name: designer.name })}
                  products={designerPieces}
                  scope="designer"
                />
              </div>
            ) : null}
          </section>
        ) : null}

        {collection && collectionPieces.length > 0 ? (
          <section className="section" aria-labelledby="collection-title">
            <div className="wrap" data-reveal>
              <div className="section-head">
                <h2 id="collection-title">{t('sameCollection', { collection: collection.name })}</h2>
                <Link
                  className="link-arrow"
                  href={{ pathname: '/collections/[slug]', params: { slug: collection.slug } }}
                >
                  <span>{t('seeCollection')}</span>
                  <Icon name="arrow" />
                </Link>
              </div>
              <ProductRail
                label={t('sameCollection', { collection: collection.name })}
                products={collectionPieces}
                scope="collection"
              />
            </div>
          </section>
        ) : null}

        {product.line_products.length > 0 ? (
          <section className="section" aria-labelledby="line-title">
            <div className="wrap" data-reveal>
              <div className="section-head">
                <h2 id="line-title">
                  {product.line ? t('sameLine', { line: product.line.name }) : t('sameLineFallback')}
                </h2>
              </div>
              <ProductRail
                label={product.line ? t('sameLine', { line: product.line.name }) : t('sameLineFallback')}
                products={product.line_products}
                scope="line"
              />
            </div>
          </section>
        ) : null}

        {related.length > 0 ? (
          <section className="section" aria-labelledby="related-title">
            <div className="wrap" data-reveal>
              <div className="section-head">
                <h2 id="related-title">{t('related', { category: product.category.name })}</h2>
                <Link className="link-arrow" href={areaPath(product.area.key)}>
                  <span>{t('seeArea', { area: product.area.brand_name })}</span>
                  <Icon name="arrow" />
                </Link>
              </div>
              <ProductRail
                label={t('related', { category: product.category.name })}
                products={related}
                scope="related"
              />
            </div>
          </section>
        ) : null}

        <RecentlyViewed excludeIds={onPage} />
      </div>
    </main>
  );
}
