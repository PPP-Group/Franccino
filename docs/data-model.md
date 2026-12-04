# Modelo de dados

Status: implementado. As migrations de `api/database/migrations` são a fonte da verdade (a última é de
2026-10-30); este documento muda no mesmo PR de cada migration nova. A proposta v1 (2026-09-23) partiu do roadmap
e do inventário do WordPress atual ([content-inventory.md](content-inventory.md)).

## Convenções

- Tabelas no plural, colunas e código em inglês (`snake_case`). Models no singular.
- **Campos traduzíveis** (marcados com `tr`) são colunas JSON no formato `{"pt": "...", "en": "..."}`,
  gerenciadas por `spatie/laravel-translatable`. `pt` é obrigatório; `en` é opcional e, quando vazio,
  a API devolve o valor em `pt` e marca `locale_fallback: true`.
- **Slugs traduzíveis** seguem a mesma regra. Unicidade por idioma é garantida na validação
  (Filament + Form Requests), não por índice de banco.
- **Publicação**: `is_published` (bool, default `false`) e `sort_order` (int, default `0`, menor
  aparece primeiro). Conteúdo não publicado nunca sai na API pública.
- **SEO**: `seo_title` (tr) e `seo_description` (tr), opcionais. Na ausência, o front usa nome e resumo.
- **Legado**: `legacy_wp_id` (bigint, único por tabela, nullable) e `legacy_url` (string, nullable)
  em toda entidade migrável. Permitem migração idempotente e geração automática do mapa de 301.
- Medidas sempre em **milímetros** (inteiros). O front formata (`L 60 × P 60 × A 75 cm`).
- Timestamps em todas as tabelas. `products` usa soft delete.

## Diagrama de relações

```
areas 1───* products *───1 categories
                │  *───1 lines *───0..1 designers
                │  *───0..1 designers
                ├──* product_files 1───* download_logs
                ├──*───* finishes *───1 finish_groups
                ├──*───* collections
                ├──*───* launches
                └──*───* projects
products · designers · launches 1───* media_links (polimórfica)

clients · stores · banners · pages · redirects · settings        (independentes)
contact_messages *───0..1 products
newsletter_subscribers · users 1───* activity_logs                    (painel)
media (spatie/laravel-medialibrary, polimórfica)
```

## Catálogo

### areas

Áreas fixas do catálogo. Semeadas, editáveis, não criáveis pelo painel.

| Coluna                     | Tipo          | Notas                                                   |
| -------------------------- | ------------- | ------------------------------------------------------- |
| key                        | string, único | `indoor` \| `outdoor`                                   |
| name                       | json tr       | "Interno" / "Indoor"                                    |
| brand_name                 | string        | "Franccino Casa" / "Franccino Giardini"                 |
| description                | json tr, null | texto da página da área; ausente até edição pelo painel |
| sort_order                 | int           |                                                         |
| seo_title, seo_description | json tr       |                                                         |

Mídia: `cover` (1).

### categories

Tipos de peça, compartilhados entre áreas (no WordPress existiam duplicados "Sofás Casa" / "Sofás Giardini").

| Coluna                     | Tipo          | Notas                                       |
| -------------------------- | ------------- | ------------------------------------------- |
| name                       | json tr       | plural: "Cadeiras"                          |
| singular_name              | json tr       | "Cadeira" (rótulo acima do nome do produto) |
| slug                       | json tr       |                                             |
| description                | json tr, null |                                             |
| is_published, sort_order   |               |                                             |
| seo_title, seo_description | json tr       |                                             |
| legacy_wp_id, legacy_url   |               |                                             |

Mídia: `cover` (1).

### lines

Famílias de produto (no WP, taxonomia `linhas`: agrupa variantes, ex. "Cadeira Marcela com/sem braço",
linha Pinot, linha Bloco). Sem página própria no site; usadas em "outras peças da linha" e filtros.

| Coluna                   | Tipo               | Notas                       |
| ------------------------ | ------------------ | --------------------------- |
| name                     | string             | nome próprio, não traduzido |
| slug                     | string, único      |                             |
| designer_id              | fk designers, null | autor da linha              |
| description              | json tr, null      |                             |
| sort_order               | int                |                             |
| legacy_wp_id, legacy_url |                    |                             |

### designers

| Coluna                     | Tipo          | Notas                                                                                            |
| -------------------------- | ------------- | ------------------------------------------------------------------------------------------------ |
| name                       | string        |                                                                                                  |
| slug                       | string, único | igual nos dois idiomas                                                                           |
| short_bio                  | json tr       | uma ou duas frases (cards)                                                                       |
| bio                        | json tr       | HTML (rich text)                                                                                 |
| location                   | string, null  | "Belo Horizonte, MG", "Espanha"                                                                  |
| website_url, instagram_url | string, null  |                                                                                                  |
| is_published, sort_order   |               |                                                                                                  |
| seo_title, seo_description | json tr       |                                                                                                  |
| legacy_wp_id, legacy_url   |               |                                                                                                  |
| search_text                | text, null    | nomes sem acento e em minúsculas, para a busca; mantido pelo model (`HasSearchText`, 2026-10-21) |

Mídia: `portrait` (1) e `signature` (1, assinatura ou logo em PNG sem fundo, 2026-11-13).

### collections

| Coluna                                | Tipo           | Notas                                                                                            |
| ------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------ |
| name                                  | json tr        |                                                                                                  |
| slug                                  | json tr        |                                                                                                  |
| year                                  | smallint, null |                                                                                                  |
| summary                               | json tr        | texto curto                                                                                      |
| description                           | json tr        | HTML                                                                                             |
| is_featured, is_published, sort_order |                |                                                                                                  |
| seo_title, seo_description            | json tr        |                                                                                                  |
| legacy_wp_id, legacy_url              |                |                                                                                                  |
| search_text                           | text, null     | nomes sem acento e em minúsculas, para a busca; mantido pelo model (`HasSearchText`, 2026-10-21) |

Mídia: `cover` (1), `card` (1, opcional, arte do cartão da página Coleções com o nome da coleção, 2026-11-30), `cover_en` e `card_en` (1 cada, opcionais: as mesmas no site em inglês, 2026-12-02), `gallery` (n), `video` (1, MP4, o filme da coleção, 2026-11-13) e `video_poster` (1, capa do vídeo). Pivot `collection_product` (`collection_id`, `product_id`, `sort_order`).

### products

| Coluna                                | Tipo                 | Notas                                                             |
| ------------------------------------- | -------------------- | ----------------------------------------------------------------- |
| name                                  | json tr              | "Cadeira Aura"                                                    |
| slug                                  | json tr              |                                                                   |
| sku                                   | string, null         | código interno Franccino                                          |
| tagline                               | json tr, null        | frase curta sob o nome                                            |
| description                           | json tr              | HTML                                                              |
| area_id                               | fk areas             | obrigatório                                                       |
| category_id                           | fk categories        | obrigatório                                                       |
| line_id                               | fk lines, null       |                                                                   |
| designer_id                           | fk designers, null   |                                                                   |
| dimensions                            | json                 | lista de variantes, ver abaixo                                    |
| rooms                                 | json, null           | ambientes (chaves de `ProductRoom`), filtro do catálogo           |
| materials                             | json tr, null        | texto livre ("Tabela técnica > Material")                         |
| finishes_note                         | json tr, null        | texto livre ("Tabela técnica > Acabamento")                       |
| is_3d_enabled                         | bool, default `true` | chave do visualizador 3D; o botão só aparece com GLB enviado      |
| is_featured, is_published, sort_order |                      |                                                                   |
| seo_title, seo_description            | json tr              |                                                                   |
| legacy_wp_id, legacy_url              |                      |                                                                   |
| search_text                           | text, null           | busca normalizada: nomes pt/en, sku, designer; mantido pelo model |
| deleted_at                            | timestamp, null      | soft delete                                                       |

`dimensions`:

```json
[
  {
    "label": { "pt": "2 lugares", "en": "2 seats" },
    "width": 1800,
    "depth": 950,
    "height": 780,
    "seat_height": 420,
    "diameter": null
  }
]
```

`label` é opcional (produto de medida única). Todos os valores em mm e opcionais individualmente. Medida flexível
(revisão de 2026-11-12): `width_max`, `depth_max` e `height_max` (opcionais) fecham o intervalo, ex. largura de 1000
a 1500 = `width: 1000, width_max: 1500`. Várias opções de tamanho continuam sendo várias variantes.

Mídia: `cover` (1, imagem de listagem), `gallery` (n), `cutout` (1, opcional, PNG ou WebP com fundo transparente para o carrossel; as conversões WebP mantêm a transparência), `top_view` (1, opcional, PNG ou WebP, vista de cima para a sala para montar), `technical_drawing` (1, opcional, PNG ou WebP, desenho técnico com as medidas feito do 2D da fábrica, 2026-11-30), `model_3d` (1, GLB, sem conversões, disco privado `downloads`).
Pivots: `finish_product` (`sort_order`), `collection_product`, `launch_product`, `product_project`,
`product_variants` (`product_id`, `variant_id`, `sort_order`; variações da peça, lidas nos dois sentidos).

### finish_groups / finishes

O WordPress não tem cartela estruturada (acabamento é texto livre). A cartela nasce aqui.

`finish_groups`: `name` (tr), `sort_order`. Ex.: Madeiras, Tecidos, Couros, Cordas, Metais, Pedras.

`finishes`:

| Coluna                   | Tipo          | Notas                        |
| ------------------------ | ------------- | ---------------------------- |
| finish_group_id          | fk            |                              |
| name                     | json tr       |                              |
| code                     | string, null  | código do fornecedor/fábrica |
| description              | json tr, null |                              |
| is_published, sort_order |               |                              |

Mídia: `swatch` (1).

### product_files

Arquivos para download (ficha técnica, blocos 2D/3D, catálogo, apresentação). Ficam em disco **privado**; só
saem por URL assinada temporária. Cada arquivo tem um único dono: uma peça, um designer ou um lançamento
(`designer_id` e `launch_id` acrescentados em 2026-10-01, PPP-109).

| Coluna                   | Tipo         | Notas                                                                                               |
| ------------------------ | ------------ | --------------------------------------------------------------------------------------------------- |
| product_id               | fk, null     | dono: peça                                                                                          |
| designer_id              | fk, null     | dono: designer                                                                                      |
| launch_id                | fk, null     | dono: lançamento                                                                                    |
| type                     | string enum  | `technical_sheet` \| `block_2d` \| `block_3d` \| `manual` \| `catalog` \| `presentation` \| `other` |
| title                    | json tr      | "Ficha técnica"                                                                                     |
| format                   | string       | "PDF", "DWG", "SKP", "3DS"... (derivado da extensão, editável)                                      |
| disk                     | string       | default `downloads`                                                                                 |
| path                     | string       | caminho no disco                                                                                    |
| original_name            | string       |                                                                                                     |
| mime_type                | string, null |                                                                                                     |
| size                     | bigint, null | bytes (lido do disco ao salvar)                                                                     |
| is_published, sort_order |              |                                                                                                     |
| legacy_wp_id             |              |                                                                                                     |

### media_links

Vídeos (YouTube/Vimeo) e links externos de produto, designer ou lançamento. Polimórfica
(`linkable_type` + `linkable_id`). O player só carrega quando o visitante clica.

| Coluna                     | Tipo        | Notas                                                         |
| -------------------------- | ----------- | ------------------------------------------------------------- |
| linkable_type, linkable_id | morphs      | `Product`, `Designer` ou `Launch`                             |
| kind                       | string enum | `video` \| `link`                                             |
| title                      | json tr     | "Making of", "Matéria na Casa Vogue"                          |
| url                        | string(512) | vídeo: URL do YouTube ou Vimeo; link: qualquer URL `https://` |
| sort_order                 | int         | ordem no painel (arrastar)                                    |

### download_logs

Um registro por link gerado. Sem dado pessoal em claro (LGPD).

| Coluna           | Tipo              | Notas                                                                            |
| ---------------- | ----------------- | -------------------------------------------------------------------------------- |
| product_file_id  | fk                |                                                                                  |
| product_id       | fk, null          | desnormalizado para relatório; null quando o arquivo é de designer ou lançamento |
| download_lead_id | fk, null          | quem baixou (cadastro antes do download, 2026-11-12)                             |
| locale           | string(2)         |                                                                                  |
| ip_hash          | string(64)        | `sha256(ip + APP_KEY)`                                                           |
| user_agent       | string(512), null |                                                                                  |
| referer          | string(512), null |                                                                                  |
| created_at       | timestamp         | sem `updated_at`                                                                 |

### download_leads

Cadastro antes de baixar arquivos técnicos (revisão da Franccino, 2026-11-12, item 22; migration
`2026_11_12_120000`). Dado pessoal: sai pela retenção `RETENTION_DOWNLOAD_LEADS_DAYS` (padrão 730 dias).

| Coluna                 | Tipo              | Notas                                  |
| ---------------------- | ----------------- | -------------------------------------- |
| profile                | string(20)        | `professional` \| `client`             |
| first_name, last_name  | string(80)        |                                        |
| email                  | string(190)       | indexado                               |
| interest, phone        | string, null      |                                        |
| locale                 | string(2)         |                                        |
| token_hash             | string(64), único | sha256 do token que o navegador guarda |
| created_at, updated_at |                   |                                        |

## Conteúdo editorial

### launches

Edições de lançamento (ex.: "Lançamentos 2026").

| Coluna                     | Tipo     | Notas |
| -------------------------- | -------- | ----- |
| title                      | json tr  |       |
| slug                       | json tr  |       |
| year                       | smallint |       |
| summary                    | json tr  |       |
| description                | json tr  | HTML  |
| is_published, sort_order   |          |       |
| seo_title, seo_description | json tr  |       |

Mídia: `cover` (1), `gallery` (n). Pivot `launch_product` (`sort_order`, `created_at`, `updated_at`).
Um produto é "novo" (`is_new` na API) quando pertence a um lançamento publicado e entrou nele há menos de um ano
(`launch_product.created_at`; revisão de 18/11/2026). Depois disso ele sai sozinho da página de Lançamentos
(`GET /launches/{slug}` e `GET /products?launch=` só trazem as peças dentro do prazo).

### projects

Projetos residenciais e cases corporativos (no WP eram `projetos` e `cases`).

| Coluna                                | Tipo              | Notas                        |
| ------------------------------------- | ----------------- | ---------------------------- |
| type                                  | string enum       | `residential` \| `corporate` |
| title                                 | json tr           |                              |
| slug                                  | json tr           |                              |
| client_name                           | string, null      | "JHSF", "Clara Resorts"      |
| location                              | string, null      | "Inhotim, MG"                |
| architect                             | string, null      | escritório/autor             |
| year                                  | smallint, null    |                              |
| featured_product_id                   | fk products, null | peça ao lado do texto        |
| summary                               | json tr           |                              |
| description                           | json tr           | HTML                         |
| is_featured, is_published, sort_order |                   |                              |
| seo_title, seo_description            | json tr           |                              |
| legacy_wp_id, legacy_url              |                   |                              |

Mídia: `cover` (1), `gallery` (n), `video` (1, MP4, o filme do projeto, 2026-11-13) e `video_poster` (1, capa do vídeo). Pivot `product_project`.

### clients

Logos da página corporativa.

`name`, `url` (null), `is_published`, `sort_order`, `legacy_wp_id`, `legacy_url`. Mídia: `logo` (1).

### stores

Lojas exclusivas e revendas (página "Lojas" com mapa e filtro por estado e tipo).

| Coluna                                             | Tipo                | Notas                     |
| -------------------------------------------------- | ------------------- | ------------------------- |
| name                                               | string              |                           |
| type                                               | string enum         | `exclusive` \| `reseller` |
| address                                            | string              | logradouro e número       |
| address_complement                                 | string, null        |                           |
| district                                           | string, null        | bairro                    |
| city                                               | string              |                           |
| state                                              | char(2)             | UF                        |
| postal_code                                        | string, null        |                           |
| country                                            | char(2)             | default `BR`              |
| latitude, longitude                                | decimal(10,7), null |                           |
| phone, whatsapp, email, website_url, instagram_url | string, null        |                           |
| opening_hours                                      | json tr, null       | texto livre               |
| description                                        | json tr, null       | texto curto (2026-10-01)  |
| is_published, sort_order                           |                     |                           |
| legacy_wp_id, legacy_url                           |                     |                           |

Mídia: `image` (1), foto da loja (acrescentada em 2026-10-01; Anexo I pede imagem e descrição).

### banners

| Coluna                   | Tipo            | Notas                    |
| ------------------------ | --------------- | ------------------------ |
| placement                | string enum     | `home_hero` (extensível) |
| title, subtitle          | json tr, null   |                          |
| cta_label                | json tr, null   |                          |
| cta_url                  | json tr, null   | link por idioma          |
| starts_at, ends_at       | timestamp, null | janela de exibição       |
| is_published, sort_order |                 |                          |

Mídia: `image` (1, desktop), `image_mobile` (1, opcional), `video` (1, opcional, MP4 em loop sem som; até 20 MB).

### scenes / scene_hotspots

Ambientes com pontos clicáveis (2026-10-30, banco de ideias, ideia 7): a foto de um ambiente montado e, por cima, um
ponto em cada peça que leva à página dela. Aparecem na home; ligados a um projeto (2026-11-07), aparecem no Corporativo
e na página do projeto, e não na home.

`scenes`: `project_id` (FK projects, nullable, null on delete; migration `2026_11_07_100000`), `photo_media_id` (FK
media, nullable, único, cascade on delete; migration `2026_11_13_120000`), `title` (json tr), `is_published`,
`sort_order`. Mídia: `image` (1).

Com `photo_media_id` (2026-11-13), os pontos ficam sobre uma foto que já está no site (banner, capa, galeria): o
ambiente não tem foto própria, não aparece na home e sai em `GET /image-points`.

| Coluna (`scene_hotspots`) | Tipo         | Notas                                                  |
| ------------------------- | ------------ | ------------------------------------------------------ |
| scene_id                  | FK scenes    | cascade on delete                                      |
| product_id                | FK products  | cascade on delete; peça despublicada não sai na API    |
| x, y                      | decimal(5,2) | posição na foto em %, 0–100 (x da esquerda, y do topo) |
| sort_order                | int          | ordem de leitura (teclado e leitor de tela)            |

### pages

Conteúdo e SEO das páginas fixas do site. Cada página corresponde a uma rota do front, identificada por `key`.
Chaves semeadas: `home`, `indoor`, `outdoor`, `products`, `launches`, `collections`, `designers`,
`projects`, `corporate`, `factory`, `stores`, `finishes`, `downloads`, `contact`, `privacy`, `terms`,
`cookies` (política de cookies, acrescentada em 2026-10-01; o `PageSeeder` cria a página que faltar), `faq` e `partner`
(revisão de 2026-11-12; a migration `2026_11_12_110000` cria as duas no banco que já existe).

| Coluna                     | Tipo              | Notas                                                                                   |
| -------------------------- | ----------------- | --------------------------------------------------------------------------------------- |
| key                        | string, único     |                                                                                         |
| featured_product_id        | FK products, null | peça em destaque ao lado do título (escolhida no painel; migration `2026_11_12_100000`) |
| title                      | json tr           |                                                                                         |
| intro                      | json tr, null     |                                                                                         |
| content                    | json              | lista de blocos (abaixo)                                                                |
| is_published               | bool              |                                                                                         |
| seo_title, seo_description | json tr           |                                                                                         |

Mídia: `cover` (1), `cover_video` (1, opcional, MP4 curto em loop no banner da página, 2026-12-01), `og_image` (1).

`content` é uma lista **não traduzível** de blocos; os textos dentro de cada bloco é que são `{pt, en}`.
Assim a estrutura e as imagens são únicas e os dois idiomas são editados lado a lado.

| Bloco        | Dados                                                                                                                 |
| ------------ | --------------------------------------------------------------------------------------------------------------------- |
| `rich_text`  | `body` (tr, HTML)                                                                                                     |
| `image`      | `image` (path), `caption` (tr)                                                                                        |
| `image_text` | `image`, `heading` (tr), `body` (tr, HTML), `image_position` (`left`\|`right`)                                        |
| `timeline`   | `items[]`: `year`, `title` (tr), `text` (tr)                                                                          |
| `faq`        | `items[]`: `question` (tr), `answer` (tr)                                                                             |
| `stats`      | `items[]`: `value`, `label` (tr)                                                                                      |
| `quote`      | `text` (tr), `author`                                                                                                 |
| `cta`        | `heading` (tr), `body` (tr), `label` (tr), `url` (tr)                                                                 |
| `gallery`    | `images[]` (paths), `caption` (tr)                                                                                    |
| `video`      | `file` (path de MP4 no disco `media`, `videos/`) ou `url` (YouTube ou Vimeo), `poster` (path, opcional), `title` (tr) |

Imagens de blocos ficam no disco `media` (sem conversões automáticas).

### redirects

Mapa de redirecionamento do site antigo e regras manuais. O front consome via API.

`php artisan franccino:redirects:generate` (P5b T3) grava uma linha por `legacy_url` dos registros publicados e os
caminhos fixos de `config('franccino.legacy')`, com `notes = 'gerado: …'`. Linha sem esse marcador foi editada no
painel e o comando não mexe nela; linha gerada cujo registro sumiu ou foi despublicado fica com `is_active = false`.

| Coluna      | Tipo          | Notas                                                                  |
| ----------- | ------------- | ---------------------------------------------------------------------- |
| from_path   | string, único | caminho normalizado, pode incluir query; `/*` no fim vale como prefixo |
| to_path     | string, null  | null quando `status_code = 410`                                        |
| status_code | smallint      | 301 \| 302 \| 410                                                      |
| is_active   | bool          |                                                                        |
| notes       | string, null  | `gerado: <origem>` marca linha do `franccino:redirects:generate`       |

### settings

Configurações globais via `spatie/laravel-settings` (grupo `general`), editadas numa página do painel:
nome da empresa, e-mail e telefone de contato, endereço da fábrica, WhatsApp de orçamentos, WhatsApp e
telefone de assistência técnica, redes sociais (Instagram, Facebook, Pinterest, LinkedIn, YouTube),
destinatários do formulário de contato (lista de e-mails, não exposta na API) e documentos do rodapé
(lista `label` tr + arquivo, ex. relatórios de transparência salarial, que são exigência legal). Também guarda os vídeos
dos tutoriais da central de ajuda do painel (`tutorial_videos`: lista `guide` + `url` do YouTube, Vimeo ou Google Drive,
não exposta na API) e os textos do aviso de cookies (`cookie_banner`: `title`, `body`, `necessary`, `analytics` e
`marketing`, cada um tr; vazio usa o texto padrão do site; migração de configurações `2026_11_18_100000`).

## Relacionamento com o público

### contact_messages

| Coluna      | Tipo              | Notas                                                                                                              |
| ----------- | ----------------- | ------------------------------------------------------------------------------------------------------------------ |
| type        | string enum       | `quote` \| `assistance` \| `partnership` \| `press` \| `other`                                                     |
| name, email | string            |                                                                                                                    |
| phone       | string, null      |                                                                                                                    |
| company     | string, null      |                                                                                                                    |
| profession  | string enum, null | `architect` \| `interior_designer` \| `retailer` \| `end_customer` \| `other`                                      |
| city        | string, null      |                                                                                                                    |
| state       | char(2), null     |                                                                                                                    |
| message     | text              |                                                                                                                    |
| product_id  | fk products, null | quando enviado da página de produto                                                                                |
| items       | json, null        | itens da lista de orçamento/Sala para montar: `[{product_id, quantity, finish_ids, note}]` (decisão de 2026-09-23) |
| locale      | string(2)         |                                                                                                                    |
| source_url  | string, null      |                                                                                                                    |
| consent_at  | timestamp         | aceite da política de privacidade                                                                                  |
| ip_hash     | string(64)        |                                                                                                                    |
| user_agent  | string(512), null |                                                                                                                    |
| read_at     | timestamp, null   |                                                                                                                    |

### quote_lists

Lista de desejos compartilhada por link (2026-11-12). Painel: Relacionamento → Listas de desejos (só consulta).

| Coluna             | Tipo                      | Notas                                                         |
| ------------------ | ------------------------- | ------------------------------------------------------------- |
| code               | string(16), unique        | 8 letras e números, sem os parecidos                          |
| items              | json                      | `[{product_id, quantity, finish_ids, note}]`, como no contato |
| locale             | string(5)                 | idioma do link                                                |
| contact_message_id | fk contact_messages, null | quando veio de um pedido de orçamento                         |
| expires_at         | timestamp                 | `QUOTE_LIST_DAYS` (padrão 90); `model:prune` 30 dias depois   |

### newsletter_subscribers

`email` (único), `name` (null), `locale`, `source` (`footer`, `contact`...), `consent_at`,
`unsubscribed_at` (null), `ip_hash`.

### consent_records

Registro do aceite de cookies (Anexo I, LGPD), gravado por `POST /consents`. Só inclusão; o painel lista e
filtra, sem editar.

| Coluna         | Tipo              | Notas                                 |
| -------------- | ----------------- | ------------------------------------- |
| visitor_id     | uuid, índice      | gerado no navegador, sem dado pessoal |
| choice         | string            | `granted` \| `denied`                 |
| policy_version | string(40), null  | versão da política vigente na escolha |
| locale         | string(2)         |                                       |
| ip_hash        | string(64)        | hash do IP, como em `download_logs`   |
| user_agent     | string(512), null |                                       |
| created_at     | timestamp, índice | sem `updated_at`                      |

## Acesso ao painel

### users

| Coluna                                                       | Tipo                      | Notas                               |
| ------------------------------------------------------------ | ------------------------- | ----------------------------------- |
| name, email, password                                        |                           |                                     |
| role                                                         | string enum               | `admin` \| `editor` \| `support`    |
| is_active                                                    | bool                      | usuário inativo não entra no painel |
| app_authentication_secret, app_authentication_recovery_codes | text, null, criptografado | 2FA do Filament                     |

| Permissão                                             | admin | editor | support (Atendimento) |
| ----------------------------------------------------- | ----- | ------ | --------------------- |
| Catálogo e conteúdo editorial (CRUD)                  | sim   | sim    | não                   |
| Páginas fixas (editar)                                | sim   | sim    | não                   |
| Mensagens de contato e newsletter (ver, exportar CSV) | sim   | sim    | sim                   |
| Excluir mensagens e inscritos                         | sim   | não    | não                   |
| Logs de download (ver)                                | sim   | sim    | sim                   |
| Registro de cookies (ver)                             | sim   | sim    | sim                   |
| Central de ajuda                                      | sim   | sim    | sim                   |
| Redirects                                             | sim   | não    | não                   |
| Configurações                                         | sim   | não    | não                   |
| Usuários                                              | sim   | não    | não                   |
| Registro de atividades (ver)                          | sim   | não    | não                   |

`support` (acrescentado em 2026-10-01, PPP-54) é o perfil de atendimento: entra no painel só para ler e
responder mensagens, newsletter e downloads; não vê nem edita conteúdo.

Segurança do painel (PPP-95, 2026-10-21):

- o 2FA é obrigatório para `admin` (`PANEL_ADMIN_MFA_REQUIRED`, ligado por padrão) e opcional para os demais;
- a senha tem no mínimo 12 caracteres, com letras e números;
- o painel nunca fica sem administrador ativo: o último não pode ser excluído, desativado nem rebaixado, e ninguém
  exclui a própria conta.

A matriz completa é conferida em `tests/Feature/Security/AuthorizationMatrixTest.php`.

### activity_logs

Registro de atividades do painel (PPP-54). Uma linha por ação de uma pessoa logada: criar, editar, excluir
e entrar no painel, além de salvar as configurações. Importações, seeders e a API pública não geram linha.
Guarda só o **nome** dos campos alterados, nunca os valores; mensagens e inscritos aparecem como `#id`
(sem dado pessoal do visitante).

| Coluna                   | Tipo           | Notas                                              |
| ------------------------ | -------------- | -------------------------------------------------- |
| user_id                  | fk users, null | quem fez (null se o usuário foi excluído depois)   |
| action                   | string(20)     | `created` \| `updated` \| `deleted` \| `login`     |
| subject_type, subject_id | morphs, null   | registro afetado; `settings` para as configurações |
| subject_label            | string, null   | nome ou título no momento da ação                  |
| changes                  | json, null     | lista de campos alterados (só em `updated`)        |
| created_at               | timestamp      | sem `updated_at`                                   |

## Mídia

`spatie/laravel-medialibrary`, tabela `media` polimórfica.

- Disco `media` (público): local em `storage/app/public/media`; produção no bucket público do R2 com
  domínio próprio e CDN.
- Disco `downloads` (privado): local em `storage/app/private/downloads` com URLs temporárias do Laravel;
  produção no bucket privado do R2 com URLs pré-assinadas.
- Conversões de imagem (fila): `w480`, `w960`, `w1440`, `w1920`, `w2560` em WebP, sem ampliar a
  original. Conversão `lqip` (24 px) vira `blur_data_url` (data URL) nas custom properties.
- Largura e altura da original ficam nas custom properties (`width`, `height`) para o front reservar espaço.
- GLB (`model_3d`) vai para o disco privado `downloads`, sem conversões (contrato 13.2). O visualizador pede um link
  temporário (`POST /products/{slug}/model-3d/link`). A migration `2026_10_21_100000` levou os GLB já enviados do disco
  `media` para o `downloads`.
- Texto alternativo: por enquanto derivado do nome do item dono da imagem; edição por imagem fica para depois.
