# API pública v1

Status: contrato v1 (2026-09-23). Back-end e front implementam contra este documento. Mudança de contrato
exige atualizar este arquivo no mesmo PR.

- Base: `{API_URL}/api/v1` (local: `http://localhost:8000/api/v1`).
- Formato: JSON UTF-8. Datas em ISO 8601 (UTC).
- Idioma: parâmetro `locale=pt|en` em toda rota (default `pt`). Valor inválido: `422`.
  Campos traduzíveis sem valor em `en` voltam em `pt` e o recurso traz `locale_fallback: true`.
  Nas rotas de escrita, o `locale` do corpo JSON vale como o parâmetro e define o idioma das mensagens
  de validação (`422`).
- Só conteúdo publicado (`is_published = true`) aparece. Item inexistente ou não publicado: `404`.
- Texto rico vem como HTML já sanitizado no back-end (allowlist: `p h2 h3 h4 strong em a ul ol li
blockquote br`; `a` só com `href` http(s)/mailto/tel).

## Envelopes

```jsonc
// item
{ "data": { /* recurso */ } }

// lista paginada
{
  "data": [ /* recursos */ ],
  "links": { "first": "...", "last": "...", "prev": null, "next": "..." },
  "meta": { "current_page": 1, "last_page": 9, "per_page": 24, "total": 205 }
}

// erro
{ "message": "The given data was invalid.", "errors": { "email": ["..."] } }
```

Paginação: `page` (default 1) e `per_page` (default 24, máximo 48). Listas curtas (áreas, categorias,
designers, lojas, acabamentos, clientes, banners) não são paginadas.

## Tipos comuns

```ts
type Locale = 'pt' | 'en';

type Image = {
  id: number;
  alt: string;
  width: number | null; // dimensões da original
  height: number | null;
  src: string; // maior conversão disponível
  srcset: { width: number; url: string }[]; // conversões em ordem crescente
  blur_data_url: string | null; // placeholder minúsculo em data URL
};

type Seo = { title: string | null; description: string | null; image: Image | null };

// Vídeo da página de projeto ou coleção (2026-11-13): MP4 do próprio storage, tocado só no clique. `poster` é a capa
// (opcional); a largura e a altura dela dão o formato do quadro (um filme em pé fica em pé).
type PageVideo = { url: string; poster: Image | null };

type AreaRef = { key: 'indoor' | 'outdoor'; name: string; brand_name: string };
type CategoryRef = { id: number; slug: string; name: string; singular_name: string };
type DesignerRef = { id: number; slug: string; name: string };
type LineRef = { id: number; slug: string; name: string };
type CollectionRef = { id: number; slug: string; name: string; year: number | null };

// Vídeo ou link externo (Anexo I). `embed_url` só para vídeo do YouTube (domínio sem cookies) ou do Vimeo.
type MediaLink = { id: number; kind: 'video' | 'link'; title: string; url: string; embed_url: string | null };

type Dimension = {
  label: string | null;
  width: number | null; // mm
  width_max: number | null; // medida flexível: largura de `width` a `width_max` (null = medida única)
  depth: number | null;
  depth_max: number | null;
  height: number | null;
  height_max: number | null;
  seat_height: number | null;
  diameter: number | null;
};

type DownloadFile = {
  id: number;
  type: 'technical_sheet' | 'block_2d' | 'block_3d' | 'manual' | 'catalog' | 'presentation' | 'other';
  title: string;
  format: string; // "PDF", "DWG", "SKP"...
  size: number | null; // bytes
};

type ProductCard = {
  id: number;
  slug: string;
  name: string;
  area: AreaRef;
  category: CategoryRef;
  designer: DesignerRef | null;
  cover: Image | null;
  cutout: Image | null; // foto sem fundo (PNG/WebP transparente) do carrossel de lançamentos e coleções; null sem ela. Feita da capa: quando a capa muda (painel, importação ou API de gestão), a antiga sai sozinha e o carrossel usa a capa
  is_new: boolean; // está num lançamento publicado e entrou nele há menos de um ano (18/11/2026)
  color: string | null; // nome da cor desta peça, quando ela está num grupo de cores (16/11/2026)
  colors: Array<{ id: number; slug: string; name: string; color: string | null; cover: Image | null }>; // a mesma peça nas outras cores publicadas, sem esta; [] fora de grupo
};

type ProductDetail = ProductCard & {
  slugs: Record<Locale, string | null>; // para o seletor de idioma e hreflang
  sku: string | null;
  tagline: string | null;
  description: string | null; // HTML
  line: LineRef | null;
  collections: CollectionRef[];
  dimensions: Dimension[];
  materials: string | null;
  finishes_note: string | null;
  finishes: {
    group: string;
    items: { id: number; name: string; code: string | null; swatch: Image | null }[];
  }[];
  gallery: Image[]; // sem a capa: um arquivo igual ao da capa (mesmos bytes e tipo) não entra (07/11/2026)
  // null se não houver GLB ou 3D desligado. O GLB fica em disco privado (contrato 13.2): o endereço vem de
  // POST /products/{slug}/model-3d/link, pedido quando o visitante abre o 3D.
  top_view: Image | null; // vista de cima (planta) para a sala para montar; sem ela, a sala usa a capa (12/11/2026)
  technical_drawing: Image | null; // desenho técnico com as medidas (PNG/WebP do 2D da fábrica); sem ele, só as medidas em texto (27/11/2026)
  ambient_photos: { image: Image; project: { name: string | null; slug: string | null } | null }[]; // fotos de ambiente em que a peça tem um ponto clicável, com o projeto publicado da foto; as com projeto primeiro; só fotos em que a peça aparece; até 5 (27/11 e 01/12/2026)
  rooms: string[]; // ambientes da peça: balcony (varanda e jardim), dining, living, bedroom, office (12/11/2026)
  variants: { id: number; slug: string; name: string; image: Image | null }[]; // outras versões publicadas da peça
  model_3d: { size: number | null } | null;
  files: DownloadFile[];
  media_links: MediaLink[]; // vídeos (YouTube/Vimeo) e links externos, na ordem do painel
  line_products: ProductCard[]; // outras peças da mesma linha (até 8)
  related: ProductCard[]; // mesma área e categoria (até 8)
  seo: Seo;
  locale_fallback: boolean;
};
```

## Leitura

| Método e rota             | Parâmetros                                                                                                       | Resposta `data`                                                                                                                                                                                                                                                                                                                |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET /home`               |                                                                                                                  | `{ banners: Banner[], featured_products: ProductCard[], featured_collections: CollectionCard[], current_launch: LaunchCard \| null, designers: DesignerCard[] }` (`banners`: com algum banner de campanha no período, com `starts_at`/`ends_at`, só ele; senão, os de sempre)                                                  |
| `GET /areas`              |                                                                                                                  | `Area[]` (`AreaRef` + `description`, `cover`, `product_count`, `seo`)                                                                                                                                                                                                                                                          |
| `GET /areas/{key}`        |                                                                                                                  | `Area` + `categories: (CategoryRef & { product_count, cover })[]` (só categorias com produto na área; sem capa no painel, `cover` é a capa de uma peça da categoria na área)                                                                                                                                                   |
| `GET /categories`         | `area?`                                                                                                          | `(CategoryRef & { cover, product_count })[]` (sem capa no painel, `cover` é a capa da primeira peça da categoria na ordem da listagem, na área pedida)                                                                                                                                                                         |
| `GET /categories/{slug}`  |                                                                                                                  | `CategoryRef` + `description`, `cover`, `seo`, `slugs`                                                                                                                                                                                                                                                                         |
| `GET /products`           | `area?` `category?` `designer?` `collection?` `line?` `finish?` `room?` `launch?` `q?` `sort?` `page` `per_page` | paginado `ProductCard[]`                                                                                                                                                                                                                                                                                                       |
| `GET /products/facets`    | `area?` `category?` `q?`                                                                                         | `{ categories, designers, collections, lines, finish_groups, rooms, products }`, cada opção `{ slug \| id, name, count }`; `rooms`: `{ key, count }[]`; `products`: `{ category, designer, collections[], rooms[] }[]` (ver abaixo)                                                                                            |
| `GET /products/{slug}`    |                                                                                                                  | `ProductDetail`                                                                                                                                                                                                                                                                                                                |
| `GET /collections`        |                                                                                                                  | `CollectionCard[]` (`CollectionRef` + `summary`, `cover`, `card`, `product_count`; `card`: a arte do cartão da página Coleções, com o nome, ou `null`, 30/11/2026; em `en`, `cover` e `card` vêm das versões em inglês quando houver, 02/12/2026)                                                                              |
| `GET /collections/{slug}` |                                                                                                                  | `CollectionCard` + `description`, `gallery`, `video: PageVideo \| null`, `designers: DesignerRef[]`, `products: ProductCard[]`, `seo`, `slugs`                                                                                                                                                                                 |
| `GET /designers`          |                                                                                                                  | `DesignerCard[]` (`DesignerRef` + `short_bio`, `portrait`, `location`)                                                                                                                                                                                                                                                         |
| `GET /designers/{slug}`   |                                                                                                                  | `DesignerCard` + `bio`, `signature: Image \| null` (assinatura ou logo, 2026-11-13), `website_url`, `instagram_url`, `products: ProductCard[]`, `collections: CollectionRef[]`, `media_links: MediaLink[]`, `files: DownloadFile[]`, `seo`                                                                                     |
| `GET /launches`           |                                                                                                                  | `LaunchCard[]` (`id`, `slug`, `title`, `year`, `summary`, `cover`)                                                                                                                                                                                                                                                             |
| `GET /launches/{slug}`    |                                                                                                                  | `LaunchCard` + `description`, `gallery`, `products: ProductCard[]`, `media_links: MediaLink[]`, `files: DownloadFile[]`, `seo`, `slugs`                                                                                                                                                                                        |
| `GET /projects`           | `type?`                                                                                                          | paginado `ProjectCard[]` (`id`, `slug`, `type`, `title`, `client_name`, `location`, `year`, `summary`, `cover`, `scene`)                                                                                                                                                                                                       |
| `GET /projects/{slug}`    |                                                                                                                  | `ProjectCard` + `architect`, `description`, `gallery`, `video: PageVideo \| null`, `products: ProductCard[]`, `featured_product: ProductCard \| null` (escolhida no painel, só se publicada), `seo`, `slugs`                                                                                                                   |
| `GET /clients`            |                                                                                                                  | `{ id, name, url, logo }[]`                                                                                                                                                                                                                                                                                                    |
| `GET /stores`             | `state?` `type?`                                                                                                 | `Store[]` + `meta.states: string[]` (UFs com loja)                                                                                                                                                                                                                                                                             |
| `GET /finishes`           |                                                                                                                  | `{ id, name, items: { id, name, code, description, swatch }[] }[]` (por grupo; só grupos com pelo menos um acabamento publicado)                                                                                                                                                                                               |
| `GET /banners`            | `placement` (default `home_hero`)                                                                                | `Banner[]` (ver shape com nulabilidade abaixo) dentro da janela de exibição                                                                                                                                                                                                                                                    |
| `GET /scenes`             |                                                                                                                  | `Scene[]` (ver abaixo): ambientes publicados com foto e sem projeto, cada ponto com o `ProductCard` da peça                                                                                                                                                                                                                    |
| `GET /image-points`       |                                                                                                                  | `ImagePoints[]` (ver abaixo): pontos clicáveis sobre fotos que já estão no site (banners, capas, galerias), pela mídia da foto                                                                                                                                                                                                 |
| `GET /pages/{key}`        |                                                                                                                  | `{ key, title, intro, content: Block[], cover, cover_video: string \| null, featured_product: ProductCard \| null, seo }` (`cover_video`: MP4 curto em loop no banner, sobre a capa, 2026-12-01; blocos com textos já no idioma pedido, ver `Block` abaixo; `featured_product` é a peça escolhida no painel, só se publicada)  |
| `GET /settings`           |                                                                                                                  | configurações públicas (ver shape completo abaixo)                                                                                                                                                                                                                                                                             |
| `GET /downloads`          | `area?` `category?` `q?` `format?` `page` `per_page`                                                             | paginado `ProductCard & { files: DownloadFile[] }` (só produtos com arquivo publicado; `format`, ex. `skp`, `dwg`, `glb`, deixa só as peças com arquivo nesse formato); `meta.formats`: `{ format, count }[]` (formatos existentes e quantas peças têm cada um)                                                                |
| `GET /downloads/catalogs` | —                                                                                                                | `{ file: DownloadFile, owner: { type: "product" \| "designer" \| "launch", name, slug }, cover: Image \| null }[]`: os catálogos (`type` = `catalog`) publicados, de dono publicado, na ordem do painel; `cover` é a capa da peça ou do lançamento, ou o retrato do designer. O arquivo sai pelo `POST /downloads/{file}/link` |
| `GET /search`             | `q` (mín. 2 caracteres)                                                                                          | `{ products: ProductCard[], designers: DesignerCard[], collections: CollectionCard[] }` (até 12, 6, 6)                                                                                                                                                                                                                         |
| `GET /sitemap`            |                                                                                                                  | `{ type, key?, slugs: Record<Locale, string \| null>, updated_at }[]` de tudo que é público (para `sitemap.xml`)                                                                                                                                                                                                               |
| `GET /redirects`          |                                                                                                                  | `{ from, to, status }[]` ativos                                                                                                                                                                                                                                                                                                |

`locale_fallback: boolean` vem no detalhe de produto (nome e descrição), coleção (nome, resumo e descrição), designer
(bio curta e bio), lançamento e projeto (título, resumo e descrição) e página (título e introdução): `true` quando um
desses textos existe em `pt` e não no idioma pedido. Em `pt` é sempre `false`.

`products` em `/products/facets` (2026-11-13): uma linha por peça do recorte (`area`, `category`, `q`), com as chaves
dela em cada filtro: `category` (slug no idioma pedido), `designer` (slug), `collections` (slugs no idioma pedido) e
`rooms` (chaves). O site cruza os filtros com ela: a contagem de cada opção leva em conta os outros filtros escolhidos,
inclusive antes de aplicar.

`sort` em `/products`: `featured` (default: destaque, `sort_order`, nome), `name`, `newest`.
Filtros por `category`, `collection` e `launch` usam o slug no idioma pedido; `designer` e `line` usam o slug
único; `finish` usa o id; `area` usa a key; `room` usa a chave do ambiente (lista acima; outro valor é `422`).

Slug por idioma (`/products/{slug}`, `/collections/{slug}`, `/categories/{slug}`, `/launches/{slug}`, `/projects/{slug}` e
os filtros acima): o registro é achado pelo slug do idioma pedido e, se ele não tiver slug nesse idioma, pelo slug em
`pt`, o mesmo que os cards mostram no fallback. `slugs` continua trazendo `null` no idioma sem slug.

`GET /redirects`: `from` é o caminho do site antigo normalizado (sem barra final, exceto a raiz; query com as chaves
em ordem alfabética), `to` é `null` quando `status` é `410`. `from` terminado em `/*` vale para tudo abaixo do
prefixo (`/produto/*`); o site procura primeiro o caminho com a query, depois só o caminho e por último o prefixo
mais longo. O site aplica as regras no `proxy.ts`, só em caminhos sem prefixo de idioma.

`Store`: `id`, `name`, `type`, `address`, `address_complement`, `district`, `city`, `state`, `postal_code`,
`country`, `latitude`, `longitude`, `phone`, `whatsapp`, `email`, `website_url`, `instagram_url`,
`opening_hours`, `description` (texto curto ou `null`), `image` (`Image` ou `null`).

`key` em `/sitemap` (opcional, presente só nestes dois tipos):

- `type: 'category'`: a `key` da área (`indoor` \| `outdoor`) — uma entrada por par (área, categoria) que
  tem produto publicado, não uma por categoria, já que o front roteia categoria sob a área
  (`/indoor/[categoria]` vs `/outdoor/[categoria]`).
- `type: 'page'`: a própria `key` da página (a mesma que `GET /pages/{key}` recebe, ex. `home`, `privacy`).
  Página não tem slug por idioma — é identificada só pela `key` — então `slugs.pt` e `slugs.en` vêm `null`.

Nos demais tipos (`product`, `collection`, `designer`, `launch`, `project`) `key` não aparece.
`designer` usa slug único (não traduzível): `slugs.pt` e `slugs.en` trazem o mesmo valor.

### `Banner` (`GET /banners`)

`title`, `subtitle`, `cta_label` e `cta_url` são campos traduzíveis opcionais no painel
(`docs/data-model.md`), então todos podem vir `null` — a API nunca inventa conteúdo para
preencher um banner incompleto. `image` e `image_mobile` vêm como estão cadastrados (`image_mobile`
é opcional; `image` normalmente é obrigatória no cadastro, mas também pode ser `null` se o banner
ainda não tiver a imagem de desktop). `video` é a URL absoluta de um MP4 curto, sem som, que o site toca em loop
no lugar da foto (a foto vira o pôster e é o que aparece para quem pediu menos movimento); `null` sem vídeo.

```ts
type Banner = {
  title: string | null;
  subtitle: string | null;
  cta_label: string | null;
  cta_url: string | null;
  image: Image | null;
  image_mobile: Image | null;
  video: string | null;
};
```

### `Scene` (`GET /scenes`)

Ambiente com pontos clicáveis. `x` e `y` são a posição do ponto na foto, em porcentagem (0–100; `x` a partir da
esquerda, `y` a partir do topo), para valer em qualquer tamanho de tela. Só saem ambientes publicados com foto, e só os
pontos de peças publicadas, na ordem do painel.

`ProjectCard.scene` (`GET /projects` e `GET /projects/{slug}`, 2026-11-07): o ambiente publicado com foto ligado ao
projeto no painel (o primeiro pela ordem), ou `null`. Nos outros lugares em que um `ProjectCard` aparece, vem `null`.
Ambientes com projeto não saem em `GET /scenes`.

```ts
type Scene = {
  id: number;
  title: string;
  image: Image;
  hotspots: { x: number; y: number; product: ProductCard }[];
};
```

### `ImagePoints` (`GET /image-points`, 2026-11-13)

Pontos clicáveis sobre uma foto que já está no site: banner da home, capa de página, coleção ou projeto, foto de
galeria. `media_id` é o `id` da `Image` dessa foto nas outras respostas: o site procura a foto por ele e desenha os
pontos por cima, onde ela aparecer. `x` e `y` como em `Scene`, em porcentagem da foto inteira (o site acompanha o
recorte quando a foto aparece cortada). Só saem os publicados e só os pontos de peças publicadas.

```ts
type ImagePoints = {
  id: number;
  media_id: number;
  title: string;
  hotspots: { x: number; y: number; product: ProductCard }[];
};
```

### `Block` (conteúdo de `GET /pages/{key}`)

Um bloco é `{ type, data }`; `data` já vem resolvido para o idioma pedido (nunca `{pt, en}`). Só
`rich_text.body` e `image_text.body` são HTML sanitizado — todo o resto, **incluindo o `intro` da
página**, é texto simples. Imagens (`image`, `images[]`) são paths do disco `media`, resolvidos para URL
absoluta.

```ts
type Block =
  | { type: 'rich_text'; data: { body: string } } // HTML
  | { type: 'image'; data: { image: string; caption: string | null } }
  | {
      type: 'image_text';
      data: {
        image: string;
        heading: string | null;
        body: string; // body: HTML
        image_position: 'left' | 'right';
      };
    }
  | { type: 'timeline'; data: { items: { year: string; title: string; text: string }[] } }
  | { type: 'faq'; data: { items: { question: string; answer: string }[] } }
  | { type: 'stats'; data: { items: { value: string; label: string }[] } }
  | { type: 'quote'; data: { text: string; author: string | null } }
  | { type: 'cta'; data: { heading: string | null; body: string | null; label: string; url: string } }
  | { type: 'gallery'; data: { images: string[]; caption: string | null } }
  | {
      type: 'video';
      // file: URL do MP4 enviado no painel, tocado no próprio site; tem prioridade sobre url.
      // embed_url: YouTube (nocookie) ou Vimeo; null para outro endereço, que vira link simples.
      data: {
        url: string | null;
        embed_url: string | null;
        file: string | null;
        poster: string | null;
        title: string | null;
      };
    };
```

### `GET /settings`

Espelha `App\Settings\GeneralSettings` **sem** `contact_recipients` (nunca exposto na API pública).

```ts
type Settings = {
  company_name: string;
  contact_email: string | null;
  contact_phone: string | null;
  factory_address: string | null;
  quotes_whatsapp: string | null; // só dígitos, com DDI
  assistance_whatsapp: string | null;
  assistance_phone: string | null;
  instagram_url: string | null;
  facebook_url: string | null;
  pinterest_url: string | null;
  casoca_url: string | null;
  linkedin_url: string | null;
  youtube_url: string | null;
  footer_documents: { label: string; url: string }[]; // label no idioma pedido, url absoluta
  // Textos do aviso de cookies editados no painel (2026-11-18), no idioma pedido com fallback pt; null = o texto
  // padrão do site (web/messages, namespace consent).
  cookie_banner: Record<'title' | 'body' | 'necessary' | 'analytics' | 'marketing', string | null>;
};
```

## Escrita

Rotas chamadas direto do navegador (CORS liberado só para `FRONTEND_URL`), para que limite de taxa e
Turnstile vejam o IP real do visitante.

### `POST /contact`

```jsonc
{
  "type": "quote", // quote | assistance | partnership | press | other
  "name": "Ana",
  "email": "ana@exemplo.com",
  "phone": "+55 11 99999-0000",
  "company": null,
  "profession": "architect",
  "city": "São Paulo",
  "state": "SP",
  "message": "Gostaria de um orçamento...",
  "product_id": 12, // opcional
  "items": [
    // opcional, até 50 — lista de orçamento ("Sala para montar")
    { "product_id": 12, "quantity": 2, "finish_ids": [3, 7], "note": "Cor mais clara, por favor." },
  ],
  "locale": "pt",
  "source_url": "https://franccino.com.br/pt/produtos/cadeira-aura",
  "consent": true, // obrigatório
  "turnstile_token": "...", // obrigatório quando TURNSTILE_SECRET_KEY estiver configurada
}
```

Limites de campo: `name` até 120, `email` até 190 (formato válido), `phone` até 40, `company` até 120,
`city` até 120, `state` exatamente 2 caracteres, `message` obrigatório até 5000. `product_id` (quando
enviado) precisa ser de um produto publicado. `type` e `profession` seguem os enums acima.

`items` (opcional, até 50 linhas): cada item tem `product_id` (obrigatório, de um produto publicado),
`quantity` (obrigatório, inteiro 1–99), `finish_ids` (opcional, até 10 ids de acabamentos existentes) e
`note` (opcional, até 500 caracteres). É gravado como está em `contact_messages.items`; o e-mail de
notificação lista cada item com o nome do produto, quantidade, nome e código dos acabamentos e a nota.

`201 { "data": { "received": true } }`. Envia e-mail para os destinatários das configurações (fila),
sempre em português (é lido pela equipe), com todos os campos, o produto de interesse, o idioma do
visitante e o link da mensagem no painel. Limite: 5 por minuto por IP (`429`).

### `POST /newsletter`

`{ "email", "name"?, "locale", "source"?, "consent": true, "turnstile_token"? }`.
`201 { "data": { "subscribed": true } }` na primeira inscrição; `200` com o **mesmo corpo**
(`{ "data": { "subscribed": true } }`) se o e-mail já existir e for reativado — a resposta nunca revela
se o cadastro já existia. Limite: 5 por minuto por IP.

### `POST /consents`

`{ "visitor_id": "<uuid>", "choice": "granted" | "denied", "policy_version"?, "locale" }`. Registra a escolha
feita no aviso de cookies do site (Anexo I, "registro do aceite"). `visitor_id` é um UUID aleatório gerado no
navegador (sem dado pessoal); o IP fica só como hash, como no `download_logs`. Cada escolha é uma linha nova
(histórico). `201 { "data": { "recorded": true } }`. Sem Turnstile (o aviso não pode depender de desafio).
Limite: o mesmo dos formulários (5 por minuto por IP).

### `POST /download-leads`

`{ "profile": "professional" | "client", "first_name", "last_name", "email", "interest"?, "phone"?, "locale",
"consent": true, "turnstile_token"? }`. Cadastro antes de baixar arquivos técnicos (revisão da Franccino, 2026-11-12, item 22).
`201 { "data": { "token": "<48 caracteres>" } }`: o site guarda o token no navegador e o manda em cada pedido de link; o
banco guarda só o hash (`download_leads.token_hash`). `422` com os campos inválidos. Limite: o mesmo dos formulários.

### `POST /quote-lists` e `GET /quote-lists/{code}`

Lista de desejos compartilhada por link (retorno de 2026-11-12). `POST` recebe `{ "locale", "items": [{ product_id,
quantity, finish_ids?, note? }] }` (as mesmas regras dos `items` do contato: até 50 peças publicadas) e responde
`201 { "data": { "code": "<8 letras e números>", "expires_at": "..." } }`; o site manda o link
(`/pt/lista/{code}` ou `/en/list/{code}`) no WhatsApp. O pedido de orçamento com `items` (`POST /contact`) também guarda a
lista, ligada à mensagem, e o e-mail para a equipe leva o link. A lista vale `QUOTE_LIST_DAYS` dias (padrão 90) e sai do
banco 30 dias depois de vencer. `GET` (leitura, sem cache) devolve `{ code, created_at, expires_at, items: [{ product:
ProductCard, quantity, finishes: { id, name, code, swatch }[], note }] }`, só com as peças ainda publicadas; vencida ou
inexistente, `404`.

### `POST /downloads/{file}/link`

`{ "lead_token": "<token de POST /download-leads>" }`. Sem token válido: `422` (`errors.lead_token`), e o site abre o
cadastro. Gera URL temporária (10 minutos) para o arquivo e grava `download_logs` com quem baixou (`download_lead_id`).
`201 { "data": { "url": "...", "expires_at": "..." } }`. Vale para arquivos de peça, designer ou lançamento.
Com `"inline": true` num PDF (2026-12-01, para ler o catálogo antes de baixar), a URL é a rota assinada
`GET /downloads/{file}/view`, que abre o PDF no navegador (`Content-Disposition: inline`); sem assinatura válida, `403`.
Em arquivo que não é PDF, `inline` é ignorado.
Arquivo inexistente, não publicado, ou cujo dono (peça, designer ou lançamento) não está publicado: `404`.
Limite: 30 por minuto por IP.

### `POST /collections/{slug}/download`

Todos os arquivos técnicos publicados das peças publicadas da coleção num zip (revisão da Franccino, 18/11/2026), uma
pasta por peça com os arquivos pelo nome original. Corpo e cadastro como em `POST /downloads/{file}/link` (sem token:
`422`). Zip ainda não montado: `202 { "data": { "status": "preparing" } }` e ele entra na fila; o site pergunta de
novo a cada poucos segundos. Pronto: `201 { "data": { "status": "ready", "url": "...", "expires_at": "..." } }`
(10 minutos) e uma linha em `download_logs` por arquivo. O mesmo zip serve enquanto nenhum arquivo muda. Coleção sem
arquivos: `404`. Limite: o dos downloads.

### `POST /products/{slug}/model-3d/link`

Sem corpo; `slug` no idioma de `?locale=`. Gera URL temporária (10 minutos) para o GLB da peça, que fica no disco
privado `downloads`. `201 { "data": { "url": "...", "expires_at": "..." } }`. Peça não publicada, com o 3D desligado ou
sem modelo: `404`. Limite: o mesmo dos downloads (30 por minuto por IP). A página do produto é estática: o site pede o
link no navegador, quando o visitante abre o 3D, e nunca grava a URL no HTML.

## Importação em massa (`/api/import/*`)

Rotas internas da equipe, fora do `/api/v1` (o site não as usa), para subir fotos e listas sem o painel e sem passar
pelo repositório (2026-11-07). Só existem com `CONTENT_IMPORT_TOKEN` preenchida na API (sem ela, 404); o token vai em
`Authorization: Bearer` (errado: 401). Limite: 240 pedidos por minuto. Exemplos em `design/recortes/LEIA-ME.md`.

| Rota                            | Corpo                                                                                                                                            | Resposta                                               |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------ |
| `POST /api/import/media`        | multipart: `target`, `key`, `collection`, `file` (jpg, png ou webp, até 30 MB), `source?`                                                        | 201 `{ data: { id, collection } }`                     |
| `POST /api/import/media/remove` | JSON: `target`, `key`, `collection`, `ids` (ids das fotos)                                                                                       | 200 `{ data: { removed, not_found } }`                 |
| `POST /api/import/files`        | multipart: `target`, `key`, `type`, `title`, `title_en?`, `published?`, `file` (até 200 MB)                                                      | 201 ou 200 `{ data: { id, replaced, size } }`          |
| `POST /api/import/finishes`     | JSON: `groups[]` com `name{pt,en}` e `finishes[]` (`code`, `name{pt,en}`, `description?`, `products?` = slugs pt)                                | 200 `{ data: { finishes, linked, not_found } }`        |
| `POST /api/import/products`     | JSON: `items[]` com `sku` e `slug?` ou `name{pt,en?}`, `area` (`indoor`/`outdoor`), `category`, `designer?`, `collection?` (slugs), `published?` | 200 `{ data: { created, updated, not_found } }`        |
| `POST /api/import/image-points` | JSON: `items[]` com `media_id` ou `scene_id`, `title?`, `points[]` (`x`, `y`, `product` = slug pt)                                               | 200 `{ data: { scenes, points, removed, not_found } }` |
| `POST /api/import/covers`       | JSON no formato de `api/database/data/covers/*.json`                                                                                             | 202 `{ data: { queued, version } }` (fila)             |
| `POST /api/import/content`      | JSON no formato de `api/database/data/wordpress/*.json` (só preenche o que está vazio)                                                           | 202 `{ data: { queued, version } }` (fila)             |
| `POST /api/import/translations` | JSON no formato de `api/database/data/translations/*.json` (só preenche o que não tem tradução)                                                  | 202 `{ data: { queued, version } }` (fila)             |

`target` e coleções: `product` (`cover`, `gallery`, `cutout`; `key` = slug pt), `project` (`cover`, `gallery`, `video`, `video_poster`; `key`
= slug pt), `store` (`image`), `client` (`logo`) e `scene` (`image`), estes com `key` = id, e `banner` (`image`,
`image_mobile`; `key` = posição no carrossel da home, 1 a n, na ordem do painel), `designer` (`portrait`, `signature`; `key` =
slug), `collection` (`cover`, `cover_en`, `card`, `card_en`, `gallery`, `video`, `video_poster`) e `launch` (`cover`, `gallery`), com `key` = slug pt, e `page` (`gallery`; `key` = chave da página, ex.:
`factory`: a foto entra no primeiro bloco Galeria da página, criado no fim se não houver; o mesmo nome de arquivo de
novo é ignorado, 200 com `skipped: true`). Coleção de um arquivo só substitui a foto atual; `gallery` acrescenta.
Com `source`, a mesma origem de novo na mesma coleção não acrescenta outra foto (200, `skipped: true`). Coleção fora da lista: 422; registro não encontrado: 404.

Mais campos (2026-11-13): em `page`, `caption` (e `caption_en`) escolhe o bloco Galeria com essa legenda em português
(ex.: "Peças em produção", na Fábrica), criado no fim se não houver. `replaces` (uma `source` enviada antes) tira essa
foto da coleção e põe a nova no lugar dela, na mesma posição (a versão editada no lugar da original). `video` aceita MP4
até `franccino.uploads.video_max_kb`; as outras coleções, foto até 30 MB. Em `page`, `collection=video` grava um bloco Vídeo com o MP4, `title` (e `title_en`) e a capa opcional em
`poster`; um bloco com o mesmo título recebe o arquivo novo, e os outros vídeos da página (ex.: o do YouTube) ficam.
Em `product`, `collection=model_3d` grava o GLB do visualizador 3D (disco privado, até
`franccino.uploads.model_3d_max_kb`), no lugar do anterior.

**Banners, capas e blocos de página (2026-12-01).** `banner` aceita também `video` (o MP4 curto em loop). `area`
(`cover`; `key` = `indoor` ou `outdoor`) troca a capa da área, e `page_media` (`cover`, `cover_video`; `key` = chave da
página) troca a capa ou o filme curto do banner de uma página. `POST /api/import/banners/publish` (JSON: `key` =
posição, `published`) publica ou despublica o banner da home naquela posição. `POST /api/import/pages/block` (JSON:
`key`, `index` = posição do bloco como em `GET /pages/{key}`, `type` = o tipo do bloco nessa posição, `action` = `text`
ou `remove`, `body_pt` e `body_en?` em HTML) troca o texto de um bloco Texto ou tira o bloco; `type` diferente do bloco
naquela posição: 409.

**Fotos em WebP (2026-11-18).** Toda foto JPG, PNG ou BMP que entra (painel, importação, API de gestão e conector) é
gravada em WebP, qualidade 90, de pé pela orientação da câmera e com no máximo 4096 px no lado maior; o PNG mantém a
transparência. O nome do arquivo passa a terminar em `.webp`; o nome, o tipo e o tamanho enviados ficam na propriedade
`uploaded` da mídia. SVG, GIF e WebP ficam como vieram (`App\Support\WebpImage`, `ConvertImageToWebp`).
`media/remove` apaga as fotos `ids` daquele registro e daquela coleção (ex.: a cópia antiga de uma foto que voltou do
Drive); um id de outro registro ou de outra coleção não é tocado e volta em `not_found`.

`/api/import/finishes` (2026-11-13) cria ou atualiza os grupos (pelo nome em português) e os acabamentos (pelo `code`),
publicados, e liga cada acabamento às peças de `products` sem tirar as ligações que já existem. A foto da amostra vai
por `/api/import/media` com `target=finish`, `key` = código e `collection=swatch`.

`/api/import/products` (2026-12-02) cadastra peças da planilha de produtos da Franccino pelo código (`sku`). A peça nova
entra como rascunho (fora do site) até ganhar fotos, a menos que venha `published: true`; o endereço em pt sai do nome
(com `-2`, `-3`... se já houver). A peça que já existe pelo código só ganha o designer, se não tiver, e a coleção, e com
`published` entra ou sai do site; nome, área e categoria ficam como estão. Categoria, designer ou coleção que não existem voltam em `not_found`.
Item com `slug` (pt) e `sku`, sem os outros campos, grava o código na peça que já existe por esse endereço, só se ela
ainda não tiver código (peça não achada volta em `not_found`; peça que já tinha código não entra em `updated`).

`/api/import/image-points` (2026-11-13) troca os pontos de cada foto pelos da lista: `media_id` aponta uma foto do
site (o `id` da `Image`) e `scene_id`, um ambiente que já existe (ex.: o de um projeto). Lista de pontos vazia tira os
pontos da foto. Peça não encontrada volta em `not_found` e o resto do item entra.

`/api/import/files` (2026-11-12) grava um arquivo técnico para download (os mesmos de Arquivos no painel, no disco
privado `downloads`): `target` = `product`, `designer` ou `launch` (`key` = slug pt; designer, o slug), `type` = um
dos tipos de arquivo (`block_3d`, `block_2d`, `technical_sheet`, `manual`, `catalog`, `presentation`, `other`),
`title` em português e `title_en` opcional, publicado salvo `published=0`. Extensões e tamanho de
`franccino.uploads.downloads_*` (SketchUp, AutoCAD, Revit, PDF...). O mesmo nome de arquivo no mesmo dono troca o
arquivo (200, `replaced: true`): o lote pode rodar de novo quando a Franccino atualizar um bloco.

## Limites e cabeçalhos

- Leitura: 300 requisições por minuto por IP. Requisições com `X-Frontend-Key` válido (servidor do Next)
  não têm limite.
- Toda resposta de leitura envia `Cache-Control: no-store`; o cache fica no Next (tags + revalidação).
- CORS (`config/cors.php`): liberado para `api/*` e para `downloads/*` (links temporários do disco privado local, que o
  visualizador 3D baixa com `fetch`), métodos `GET, POST, OPTIONS`, cabeçalhos
  `Content-Type, Accept, X-Requested-With`, origens = `FRONTEND_URL` (separado por vírgula para múltiplos
  ambientes). `OPTIONS` (preflight) é respondido antes de chegar nas rotas.

## Revalidação do front

Ao salvar ou excluir conteúdo no painel, o back-end enfileira um POST para
`{FRONTEND_REVALIDATE_URL}` com cabeçalho `x-revalidate-secret` e corpo `{ "tags": ["products", "home"] }`.
Tags são por tipo de recurso: `home`, `areas`, `categories`, `products`, `lines`, `designers`,
`collections`, `launches`, `projects`, `clients`, `stores`, `finishes`, `banners`, `scenes`, `pages`, `settings`,
`redirects`. Sem URL configurada, nada é enviado.
