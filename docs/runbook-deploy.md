# Runbook de deploy

Status: rascunho (2026-09-23). Hospedagem ainda não definida; os passos abaixo valem para VPS/Forge no Laravel e
Vercel ou Node no Next. Completar quando as contas existirem.

Preview com senha (EasyPanel/Docker) e revisão local com o conteúdo real: ver [`deploy-preview.md`](deploy-preview.md).

## Ambientes

| Ambiente | Branch               | API (Laravel)                                   | Site (Next)                                 | Acesso                                         |
| -------- | -------------------- | ----------------------------------------------- | ------------------------------------------- | ---------------------------------------------- |
| Local    | `feature/*`, `fix/*` | `http://localhost:8000`                         | `http://localhost:3000`                     | time                                           |
| Staging  | `develop`            | a definir (ex.: `api-staging.franccino.com.br`) | a definir (ex.: `staging.franccino.com.br`) | time e Franccino, autenticação HTTP, `noindex` |
| Produção | `main`               | a definir (ex.: `api.franccino.com.br`)         | `franccino.com.br`                          | público; deploy só pelo tech lead              |

## Variáveis de ambiente

### API (`api/.env`)

| Variável                                                  | Staging / produção                                                                    |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `APP_ENV`, `APP_DEBUG`                                    | `staging`/`production`, `false`                                                       |
| `APP_KEY`                                                 | gerada uma vez por ambiente (`php artisan key:generate --show`), guardada no cofre    |
| `APP_URL`                                                 | URL pública da API                                                                    |
| `APP_LOCALES`                                             | `pt,en` (ou `pt` se o inglês não estiver pronto)                                      |
| `DB_*`                                                    | MySQL 8.4 do ambiente                                                                 |
| `QUEUE_CONNECTION`                                        | `database` (worker rodando)                                                           |
| `MAIL_*`                                                  | serviço de e-mail transacional (a definir)                                            |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`                           | só no primeiro deploy (seed do admin); depois remover                                 |
| `FRONTEND_URL`                                            | domínio(s) do site, separados por vírgula (CORS)                                      |
| `FRONTEND_API_KEY`                                        | segredo compartilhado com o Next (`FRONTEND_API_KEY`)                                 |
| `FRONTEND_REVALIDATE_URL`, `FRONTEND_REVALIDATE_SECRET`   | `https://<site>/api/revalidate` e segredo compartilhado (`REVALIDATE_SECRET` no Next) |
| `TURNSTILE_SECRET_KEY`                                    | Cloudflare Turnstile                                                                  |
| `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_ENDPOINT` | credenciais do R2                                                                     |
| `R2_MEDIA_BUCKET`, `R2_MEDIA_PUBLIC_URL`                  | bucket público e domínio de mídia (ex.: `media.franccino.com.br`)                     |
| `R2_DOWNLOADS_BUCKET`                                     | bucket privado de arquivos técnicos                                                   |

### Site (`web/.env`)

| Variável                                                 | Staging / produção                                    |
| -------------------------------------------------------- | ----------------------------------------------------- |
| `API_URL`, `NEXT_PUBLIC_API_URL`                         | URL pública da API                                    |
| `FRONTEND_API_KEY`                                       | igual ao da API                                       |
| `SITE_URL`                                               | URL pública do site                                   |
| `SITE_ENV`                                               | `staging` ou `production`                             |
| `NEXT_PUBLIC_SITE_LOCALES`                               | `pt,en` (ou `pt`)                                     |
| `REVALIDATE_SECRET`                                      | igual a `FRONTEND_REVALIDATE_SECRET` da API           |
| `STAGING_BASIC_AUTH_USER`, `STAGING_BASIC_AUTH_PASSWORD` | só em staging                                         |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`                         | Cloudflare Turnstile                                  |
| `NEXT_PUBLIC_GTM_ID`                                     | Google Tag Manager (vazio = sem analytics)            |
| `NEXT_PUBLIC_MEDIA_URL`                                  | domínio do R2 de mídia, só para a CSP                 |
| `NEXT_PUBLIC_DOWNLOADS_URL`                              | endpoint do R2 de downloads, só para a CSP            |
| `CLIENT_IP_HEADER`                                       | `cf-connecting-ip` atrás da Cloudflare; vazio sem ela |
| `CSP_ENFORCE`                                            | `false` (só relata) até validar; `true`               |

### Política de segurança de conteúdo (CSP)

Montada em `web/src/lib/security/csp.ts` a partir de `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_MEDIA_URL`,
`NEXT_PUBLIC_DOWNLOADS_URL`, `NEXT_PUBLIC_GTM_ID`,
`NEXT_PUBLIC_TURNSTILE_SITE_KEY` e dos ladrilhos do mapa (`TILE_URL`). Os valores entram no build (`next.config.ts`):
mudou alguma dessas variáveis, faça o build de novo.

1. Staging com `CSP_ENFORCE=false` por uma semana: o navegador só relata (`Content-Security-Policy-Report-Only`), e o
   `frame-ancestors 'none'` continua valendo à parte.
2. Conferir que home, produto com 3D, formulário com Turnstile e o GTM depois do aceite de cookies não geram violação.
   Cada violação aparece no console do navegador (`[Report Only] Refused to…`) e no log do container do site, numa
   linha `[csp] diretiva | endereço bloqueado | página` (`/api/csp-report`). No VPS:
   `docker service logs sites_site-franccino 2>&1 | grep '\[csp\]'`.
3. Sem violação, `CSP_ENFORCE=true` em staging e depois em produção. Registrar a data no ledger da P5b.

## Deploy da API

```bash
git pull
composer install --no-dev --optimize-autoloader --no-interaction
php artisan migrate --force
php artisan optimize          # config, rotas, views e eventos em cache
php artisan filament:optimize
php artisan storage:link      # só no primeiro deploy (disco local)
php artisan queue:restart     # recarrega o worker
```

Serviços permanentes: worker da fila (`php artisan queue:work --tries=3`) e agendador (`* * * * * php artisan
schedule:run`; a imagem Docker roda `schedule:work`). O agendador (`routes/console.php`) faz:

- `model:prune` dos logs com dados pessoais pelo prazo de `RETENTION_ACTIVITY_LOGS_DAYS` (365),
  `RETENTION_DOWNLOAD_LOGS_DAYS` (365) e `RETENTION_CONSENT_RECORDS_DAYS` (1825). Vazio guarda para sempre. O prazo é
  decisão jurídica da Franccino;
- limpeza dos jobs com falha (30 dias) e das exportações CSV do painel (7 dias);
- `franccino:backup` do SQLite (preview). Com MySQL, o backup do banco é o do provedor. PHP com `upload_max_filesize` e `post_max_size` de pelo menos 210M (GLB, PDFs, o vídeo das páginas, até 150 MB, e os blocos 3D do SketchUp, até 200 MB) e o limite
  equivalente no servidor web (ex.: `client_max_body_size` no nginx).

CORS da mídia: o visualizador 3D (`@google/model-viewer`) baixa o GLB com `fetch` a partir do domínio do site, então
o bucket de mídia do R2 (ou o servidor que entrega `/storage` no disco local) precisa responder
`Access-Control-Allow-Origin` para as origens de `FRONTEND_URL` em `GET`/`HEAD`. O `config/cors.php` da API cobre só
`api/*`; arquivos estáticos não passam por ele. Sem isso o 3D falha com erro de CORS (inclusive no ambiente local,
onde a mídia vem de `http://localhost:8000/storage`).

O GLB fica no bucket privado de downloads e chega por link temporário. O bucket de downloads do R2 também precisa de CORS
`GET`/`HEAD` para as origens de `FRONTEND_URL`, e a CSP do site precisa de `NEXT_PUBLIC_DOWNLOADS_URL` com o endpoint do
R2. No disco local, os links passam pelo Laravel (`/downloads/...`) e o `config/cors.php` cobre o caminho.

## Deploy do site

- Build com `pnpm install --frozen-lockfile && pnpm --filter web build`, com a API do ambiente no ar (o build
  gera as páginas estáticas a partir dela).
- Depois do deploy, as páginas se atualizam sozinhas pela revalidação disparada pelo painel.
- Limite de requisições na borda (CDN/proxy do site): o servidor do Next fala com a API usando `X-Frontend-Key`,
  que a API não limita. Por isso o limite fica na frente do site e cobre a busca e as listagens com `q` (sem cache
  de dados) e o POST da Server Action de busca da sala para montar (`/pt/sala-para-montar`, `/en/room-planner`),
  que faz até 13 chamadas à API por requisição.

## Checklist de go-live (roadmap, seção 7)

- [ ] Redirects 301 de todas as URLs antigas testados um a um (tabela `redirects` + `legacy_url`)
- [ ] Sitemap gerado nos dois idiomas e enviado ao Search Console
- [ ] hreflang correto entre as versões pt e en
- [ ] Metadados preenchidos em todas as páginas principais
- [ ] `noindex` removido da produção e mantido em staging
- [ ] SSL ativo e redirecionamento de http para https
- [ ] Analytics e Tag Manager disparando
- [ ] Formulário de contato e newsletter testados com envio real
- [ ] Downloads técnicos entregando arquivo por URL assinada
- [ ] CORS do bucket de mídia liberado para o domínio do site (GLB do 3D)
- [ ] Visualizador 3D testado em iOS e Android reais
- [ ] Banner de cookies e política de privacidade publicados
- [ ] Backup automatizado rodando e restauração testada uma vez
- [ ] Monitoramento de erro recebendo eventos
- [ ] Credenciais do painel criadas para a equipe da Franccino
- [ ] Treinamento do CMS realizado e gravado
- [ ] Aceite formal recebido por escrito
- [ ] PDFs legais (relatórios de transparência salarial) acessíveis no endereço novo e redirecionados do antigo

## Pendências de conta e acesso

Cloudflare (DNS, R2, Turnstile), hospedagem da API e do site, serviço de e-mail transacional, monitoramento de
erro (Sentry ou similar), Google Analytics / Tag Manager / Search Console, subdomínio de staging, dump do banco do
WordPress atual (migração completa), modelos GLB dos produtos.

## Cookies, Analytics, marketing e monitoramento (revisão da Franccino, 12/11/2026)

### Google Analytics

O GA4 entra pelo Google Tag Manager, sem código novo no site:

1. Criar o contêiner do Tag Manager (web) e a propriedade do GA4 na conta Google da Franccino.
2. No Tag Manager, a tag "Google Tag" com o ID do GA4 (`G-…`), disparada em todas as páginas; publicar o contêiner.
3. No serviço do site, `NEXT_PUBLIC_GTM_ID=GTM-…` e um novo deploy (a variável entra no build).

Com o aviso de cookies do próprio site (`NEXT_PUBLIC_CONSENT_PROVIDER=site`, o padrão), o Tag Manager só carrega
depois do "Aceitar".

### AdOpt (aviso de cookies)

A AdOpt instala o banner pelo modelo dela na Galeria de Modelos do Tag Manager. O site já está pronto para isso:

1. No painel da AdOpt, cadastrar o domínio e copiar o código do aviso.
2. No Tag Manager, adicionar o modelo da AdOpt com esse código (disparo "Consent Initialization - All Pages") e
   ligar o Consent Mode do Google no modelo, como no guia da AdOpt; publicar o contêiner.
3. No serviço do site, `NEXT_PUBLIC_CONSENT_PROVIDER=adopt` e um novo deploy. O aviso do site some, o Tag Manager
   carrega em toda página com o consentimento negado por padrão, e a AdOpt libera conforme a escolha. A CSP passa a
   aceitar `https://*.goadopt.io`.
4. Conferir na "Verificação de instalação" do painel da AdOpt e no modo de visualização do Tag Manager (os sinais de
   consentimento mudam para `granted` depois do aceite).

### Automação de marketing (newsletter)

A ferramenta é o Mailchimp (revisão da Franccino, 18/11/2026). Os inscritos ficam no painel (Newsletter) e, com as
duas variáveis abaixo na API, cada inscrição, descadastro ou troca de nome vai sozinha para a audiência (fila
`SyncNewsletterSubscriber`, três tentativas):

1. No Mailchimp: Profile › Extras › API keys › Create A Key. A chave termina com o servidor da conta (ex.: `-us21`).
2. Audience › Settings › Audience name and defaults: o "Audience ID".
3. Na API (EasyPanel): `MAILCHIMP_API_KEY` e `MAILCHIMP_AUDIENCE_ID`, e o redeploy.

Sem as variáveis, nada sai do site. Para quem se inscreveu antes, a planilha exportada do painel pode ser importada
no Mailchimp.

### Saúde do site

Recomendado: UptimeRobot (plano gratuito, checagem a cada 5 minutos, alerta por e-mail), ou o Better Stack.

| Monitor        | Endereço                                                       | Esperado |
| -------------- | -------------------------------------------------------------- | -------- |
| API e banco    | `https://<api>/up` (a rota testa o banco)                      | 200      |
| Site           | `https://<site>/robots.txt` (sem a senha do preview)           | 200      |
| Página da peça | uma URL de peça com "palavra-chave" no conteúdo (nome da peça) | 200      |

Os alertas da fila (job com falha) já vão por e-mail aos administradores. Erros de aplicação ficam para o Sentry,
na lista de pendências de conta acima.
