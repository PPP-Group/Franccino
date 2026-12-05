# HANDOFF da sessão — Projeto Franccino

Documento de passagem de contexto, para continuar o trabalho em outra conta ou sessão. As seções 1 a 11 fecham a
sessão de 2026-09-30 a 2026-10-04; as seções 12 em diante registram cada sessão seguinte, em ordem. Cada seção
descreve o estado do dia dela: **o estado atual é o da última seção** (57, de 04/12/2026). Quando uma seção antiga
diz que um PR está aberto ou que não há outras branches, vale o que vem depois.

- **Estado técnico detalhado do projeto** (fases P1–P5, ledgers, pendências de contrato):
  [`docs/HANDOFF.md`](docs/HANDOFF.md). Este arquivo não repete aquele; complementa.
- **Regras de código:** [`CLAUDE.md`](CLAUDE.md), [`api/CLAUDE.md`](api/CLAUDE.md) e [`web/CLAUDE.md`](web/CLAUDE.md).

Nenhum segredo neste arquivo: só nomes de variáveis.

---

## 1. Objetivo

### Do projeto

Novo site institucional bilíngue (pt/en) da Franccino (móveis e design), no lugar do WordPress atual.

- Catálogo gerenciável pelo painel: produtos, coleções, designers, acabamentos, lançamentos, projetos e lojas.
- Visualizador 3D por produto, que se liga e desliga no painel.
- Área de downloads técnicos com URLs assinadas.
- Contrato de R$ 22 mil, em 10 a 12 semanas.
- Stack obrigatória no contrato: Next.js, Laravel, MySQL, WebGL com GLB e object storage com CDN.

### Desta sessão

1. Terminar PPP-109 (downloads em designer e lançamento) e PPP-54 (log de atividade do painel).
2. Corrigir o PDF de prévia enviado ao cliente: fotos dos designers e inglês.
3. Deixar o projeto rodando em localhost e no VPS (EasyPanel), para um preview com senha para o cliente.
4. Organizar as branches: só `main` e `develop`.
5. Resolver tudo o que quebrou no deploy do VPS.
6. Preparar o material para o teste de blocos 3D com IA, que o Pedro Fonseca executou, publicar uma
   apresentação para o cliente e propor um caminho profissional.

---

## 2. Histórico, em ordem, com decisões

### 2.1 PPP-109 e PPP-54 (concluídos e mergeados)

- **PPP-109.** `product_files` passou a aceitar designer e lançamento (migration `2026_10_01_150000`). Detalhes:
  - `product_id` virou nullable;
  - `ProductFile::owner()` e trait `HasDownloadFiles`;
  - `FilesRelationManager` compartilhado e `DownloadFileResource` no painel;
  - componente `web/src/components/downloads/FileDownloads.tsx`.
- **PPP-54.** Log de atividade (migration `2026_10_01_160000`, model `ActivityLog`):
  - observer `RecordsActivity` e listener `RecordPanelActivity` para login e configurações;
  - tela `ActivityLogs`, só para admin;
  - perfil `UserRole::Support`.
- **Decisão: descoberta automática de eventos desligada** (`withEvents(discover: false)` em
  `api/bootstrap/app.php`). Ela registrava listeners em dobro; os listeners passaram a ser registrados à mão.

### 2.2 PDF de prévia para o cliente

- **Problema:** retratos de designers quebrados ou vazios, e a página em inglês com texto em português.
- **Correção:**
  - 12 retratos trocados por fotos 640×960 no `demo-content.php`;
  - capas de projetos corrigidas;
  - 9 descrições fragmentadas unidas;
  - traduções aplicadas.
- O PDF foi entregue ao Pedro Ivo. Os scripts de geração ficaram na área temporária da sessão e não estão
  no repositório.

### 2.3 Snapshot de conteúdo e deploy

- **Comando `php artisan franccino:snapshot export|import`** (`api/app/Console/Commands/Snapshot.php`). Gera um zip
  com o banco SQLite e as fotos, sem dados pessoais. As tabelas `PRIVATE_TABLES` são esvaziadas no export.
- **Decisão: snapshot "leve"**, sem as fotos redimensionadas (81 MB contra 276 MB). O import coloca a geração
  das fotos na fila.
- **Imagens Docker:**
  - `api/Dockerfile`: FrankenPHP + SQLite + volume `/app/storage`;
  - `web/Dockerfile`: Next.js, que faz o build ao iniciar porque as páginas estáticas dependem da API;
  - `compose.preview.yaml` para rodar local igual ao VPS.
- **Guia:** [`docs/deploy-preview.md`](docs/deploy-preview.md).
- **Decisão: preview com SQLite e disco local no volume.** MySQL e R2 ficam para staging e produção
  ([`docs/runbook-deploy.md`](docs/runbook-deploy.md)).

### 2.4 Branches

- O Pedro Ivo apagou manualmente as branches antigas no GitHub; o proxy do git desta sessão não deixa apagar.
- **Regra a partir daí:** todo trabalho sobe para `develop`, depois vai por PR de `develop` para `main`.
- O EasyPanel faz **deploy automático** da `main` nos dois serviços.

### 2.5 Deploy no VPS: o que quebrou e como foi resolvido

O primeiro deploy levou mais de 4 horas por causa de defeitos na imagem e de fatores externos. Tudo foi
corrigido nos PRs #16, #17, #18 e #19.

| Problema no VPS                                         | Causa                                                                                                                                                | Correção                                                                                                                             |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| API reiniciando sem parar ("unhealthy")                 | O healthcheck da imagem base testava a porta 2019 (admin do Caddy), que o `php-server` não abre                                                      | `HEALTHCHECK` próprio na rota `/up` (#16)                                                                                            |
| "table categories already exists"                       | Dois containers rodando migrations ao mesmo tempo no redeploy                                                                                        | `flock storage/.migrate.lock` no entrypoint (#16)                                                                                    |
| "database is locked" no import                          | O import sobrescrevia o arquivo SQLite com conexões abertas                                                                                          | O import passou a copiar por `ATTACH` numa transação, preservando usuários e fila (#16)                                              |
| Fotos borradas                                          | O snapshot leve marcava as fotos redimensionadas como prontas sem trazer os arquivos; o `media-library:regenerate` perdia fotos com o worker rodando | A API mostra a original até a redimensionada existir; laço próprio para enfileirar; 2 workers; `DB_TRANSACTION_MODE=IMMEDIATE` (#16) |
| Fila de fotos parada (1665 → 1665)                      | Cada foto pronta salvava a mídia e enfileirava "revalidar todos os produtos"                                                                         | O observer ignora salvamentos que só registram conversões (#17)                                                                      |
| Site em 404 durante o deploy                            | O site compila ao iniciar e não tinha healthcheck                                                                                                    | Healthcheck do site em `/robots.txt`, com prazo de 30 min (#17)                                                                      |
| 3D falhando no preview (CORS)                           | O `php-server` não manda `Access-Control-Allow-Origin` em arquivo estático                                                                           | `api/docker/Caddyfile` com CORS em `/storage/*` só para as origens de `FRONTEND_URL` (#18)                                           |
| Upload pelo painel respondendo 403 (3D e qualquer foto) | Os campos `SpatieMediaLibraryFileUpload` não indicavam disco, e o Filament usava `FILESYSTEM_DISK=local` (privado)                                   | `configureUsing` global para o disco `media` (#19)                                                                                   |
| Senha do preview cortada                                | O EasyPanel corta o valor de variável no `#`                                                                                                         | Documentado: senhas só com letras e números                                                                                          |
| SSL de todos os sites do VPS caiu                       | YAML inválido gerado pelo roteador `vtx-dominios` (outro produto, VTX Tap) na pasta do Traefik                                                       | Roteador desligado (0 réplicas); texto de correção entregue para a sessão do VTX (seção 6)                                           |

### 2.6 Teste de blocos 3D com IA

1. **Pedido do cliente (24/09, grupo do WhatsApp):** 3 produtos com ficha técnica para testar em IA: Cadeira
   Marcela, Poltrona Maria e Sofá Campestre.
   - **Meta do Marcelo:** bloco para SketchUp e Revit, com texturas de alta qualidade e fidelidade total às
     proporções.
   - **Especificações:** o Vinicius as mandou ao Pedro Ivo em privado (25/09), não no grupo.
2. **Pasta no Drive** "Testes 3D com IA – Franccino (Pedro Fonseca)":
   - fotos das três peças;
   - um LEIA-ME de briefing;
   - a pasta "Fichas técnicas", ainda vazia, onde devem entrar as fichas do Vinicius.
3. **O Pedro Fonseca executou o teste** (`design/testes-3d/`, PR #16):
   - modelagem paramétrica por código (Claude no Blender);
   - medidas batendo com as fichas;
   - texturas procedurais;
   - os GLB ficaram só na máquina dele.
4. **Nesta sessão:**
   - os três GLB foram recriados a partir dos scripts do repositório (`bpy 5.0.1`), idênticos em medidas e
     tamanho;
   - foi publicada uma página de apresentação para o cliente (seção 3.2);
   - foi proposto o caminho profissional (seção 5).
5. **Comparação com as fotos:**
   - Marcela e Maria ficaram fiéis na forma.
   - O sofá ficou rígido; o real tem capa solta com caimento.
   - A Marcela Indoor tem encosto estofado em couro; a Giardini tem encosto de palhinha, e pede um bloco próprio.

### 2.7 Outras entregas da sessão

- **Resposta ao cliente sobre "Laravel cru × CMS headless":** a stack é exigência contratual, e o Filament é o
  CMS. Sobre as sugestões do cliente:
  - imagens: já usamos Cloudflare;
  - busca: MySQL atende hoje, com Meilisearch possível depois;
  - integração com WhatsApp Business: fora do escopo.
- **Texto de handoff do problema do VTX** para a sessão daquele produto (seção 6).

---

## 3. Estado atual

### 3.1 Pronto e no ar

- `main` e `develop` iguais em conteúdo; PRs #14 a #19 mergeados.
- Preview no VPS (EasyPanel, projeto `sites`):

  | Serviço | Nome interno               | Domínio                                                  |
  | ------- | -------------------------- | -------------------------------------------------------- |
  | API     | `sites_api-site-franccino` | `https://api-preview-franccino.valenteai.cloud`          |
  | Site    | `sites_site-franccino`     | `https://preview-franccino.valenteai.cloud` (basic auth) |

- Snapshot leve importado, com todas as fotos redimensionadas geradas (conferido em 03/10: 386 capas e amostra de
  galerias com 200).
- Deploy automático da `main` sem queda: os dois serviços têm healthcheck.
- CORS da mídia para o 3D ativo desde 03/10 às 16:01.

### 3.2 Pronto, aguardando ação

- **Página de apresentação do teste 3D** (Artifact privado):
  - endereço: https://claude.ai/artifact/GZ38uvFHvJj7sWAeXpx1Dg (versão 2, com visualizador three.js);
  - para o cliente abrir, o Pedro Ivo precisa compartilhar pelo menu Compartilhar da página;
  - código-fonte em `design/testes-3d/apresentacao/index.html`. Os arquivos `assets/` não estão no
    repositório; para recriar, veja a seção 4.4.
- **Correção dos uploads do painel (#19):** está na `main`. O deploy foi disparado às 18:07 de 03/10 e não
  foi conferido de fora.

### 3.3 Pela metade

- **GLB da Cadeira Marcela no preview:** foi enviado pelo painel antes do #19 e está no disco privado
  (`/storage/1736/…`, responde 403).
  - Precisa ser removido e reenviado no painel: Produtos → "Cadeira Marcela sem braço – Indoor" → Mídia e 3D →
    Modelo 3D.
  - Poltrona Maria e Sofá Campestre ainda não têm GLB no preview.
- **Fichas técnicas do Vinicius:** ainda no WhatsApp privado do Pedro Ivo; não foram para o Drive.

### 3.4 Quebrado ou desligado (fora deste repositório)

- **Roteador de domínios do VTX Tap** (`sites_vtx-dominios`): desligado (0/0). O YAML que ele gera com
  `routers: {}` derruba o file provider do Traefik inteiro. A correção vai no repositório `PPP-Group/app-vtx-tap`.

### 3.5 Pendências conhecidas do projeto

Estão em `docs/HANDOFF.md`, §5 e §6. Entre elas:

- arquivos 3D por URL assinada (contrato 13.2); hoje o GLB é mídia pública;
- P5a e P5b;
- contas de Cloudflare R2;
- staging e produção.

---

## 4. Arquitetura, arquivos e comandos

### 4.1 Estrutura

| Pasta               | O que é                                                                                      |
| ------------------- | -------------------------------------------------------------------------------------------- |
| `api/`              | Laravel 13 + Filament 5 (PHP 8.4): API `/api/v1` e painel `/admin`                           |
| `web/`              | Next.js 16 App Router + next-intl + Tailwind 4 (Node 24): site público                       |
| `docs/`             | Specs, modelo de dados (`data-model.md`), contrato da API (`api.md`), ADRs, planos, runbooks |
| `design/testes-3d/` | Teste 3D com IA: scripts Blender, renders, prints, página de apresentação                    |

### 4.2 Arquivos principais desta sessão

| Arquivo                                         | Para quê                                                                       |
| ----------------------------------------------- | ------------------------------------------------------------------------------ |
| `api/app/Console/Commands/Snapshot.php`         | Export/import do conteúdo                                                      |
| `api/Dockerfile`                                | Imagem da API                                                                  |
| `api/docker/entrypoint.sh`                      | Chave, migrations com trava, `SNAPSHOT_URL` uma vez, workers (`QUEUE_WORKERS`) |
| `api/docker/Caddyfile`                          | Servidor (FrankenPHP) + CORS da mídia                                          |
| `api/app/Providers/AppServiceProvider.php`      | Políticas, revalidação, log de atividade, disco dos uploads do painel          |
| `api/app/Observers/RevalidatesFrontend.php`     | Revalidação do site; ignora o registro de conversões                           |
| `web/Dockerfile` e `web/docker/start.sh`        | Imagem do site; build ao iniciar, depois de esperar a API                      |
| `compose.preview.yaml` e `.env.preview.example` | Preview local igual ao VPS                                                     |
| `design/testes-3d/scripts/*.py`                 | Modelagem paramétrica das 3 peças                                              |
| `design/testes-3d/scripts/gerar_glb.py`         | Roda um script de modelagem e exporta o GLB                                    |

### 4.3 Comandos

Local:

```bash
pnpm install && pnpm bootstrap --sqlite
cd api && php artisan franccino:snapshot import ../snapshots/<arquivo>.snapshot.zip --force
pnpm dev                                  # API :8000, fila e site :3000
```

Testes e verificação:

```bash
cd api && php artisan test                # 272 testes em 03/10
cd api && composer lint && composer analyse
pnpm --filter web test
pnpm --filter web lint
pnpm --filter web typecheck
```

Preview em containers:

```bash
docker compose -f compose.preview.yaml up --build
```

No VPS, com o terminal:

```bash
API=$(docker ps -q -f name=sites_api-site-franccino | head -1)
docker exec $API sqlite3 storage/database.sqlite "select count(*) from jobs"    # fila de fotos
docker service logs --tail 40 sites_api-site-franccino
```

Deploy: merge em `main` dispara o deploy automático no EasyPanel. Não reimportar snapshot nem apagar o banco.

### 4.4 Recriar os GLB e a página do teste 3D

```bash
python3 -m venv .bpy && .bpy/bin/pip install bpy==5.0.1 numpy
.bpy/bin/python design/testes-3d/scripts/gerar_glb.py design/testes-3d/scripts/marcela.py marcela.glb
.bpy/bin/python design/testes-3d/scripts/gerar_glb.py design/testes-3d/scripts/maria.py maria.glb
.bpy/bin/python design/testes-3d/scripts/gerar_glb.py design/testes-3d/scripts/sofa_campestre.py sofa.glb
```

A página espera os arquivos abaixo em `assets/`.

- **Modelos:** `<peça>.glb.txt`, com o GLB em base64 (`base64 -w0 marcela.glb > marcela.glb.txt`). O servidor de
  Artifacts não serve `.glb` e bloqueia `data:` e WebAssembly; por isso o visualizador é three.js lendo base64.
- **Renders:** de `design/testes-3d/renders/`.
- **Prints:** de `design/testes-3d/prints-site/`.
- **Fotos:** `foto-*.jpg`, das galerias dos produtos.

---

## 5. Próximos passos exatos

1. **Reenviar o GLB da Marcela** no painel do preview e enviar os da Maria e do Sofá. Depois, conferir o botão
   3D nas páginas dos produtos. Os GLB podem ser recriados pela seção 4.4.
2. **Compartilhar a página de apresentação** com a Franccino (menu Compartilhar).
3. **Levar as perguntas ao cliente:**
   - Marcela: dois blocos, estofado e palhinha?
   - Maria: medidas da ficha (715 × 790 × 750) ou do cadastro (700 × 750 × 720)?
   - Sofá: versões de 2,00 e 2,70 m, e altura total com as almofadas.
4. **Pedir à Franccino** o material do piloto:
   - DWG ou 3D de produção;
   - amostras de acabamento;
   - versões do SketchUp e do Revit usadas pelos arquitetos parceiros.
5. **Piloto profissional com as mesmas 3 peças.** É fora do contrato: precisa de orçamento e aprovação por
   escrito antes de começar. O processo proposto:
   1. geometria a partir dos arquivos da fábrica;
   2. fotos 360° ou fotogrametria;
   3. biblioteca de materiais escaneados, com o mesmo código dos acabamentos do painel;
   4. especialista 3D, com IA acelerando e simulação de tecido nas capas;
   5. exportação automatizada (GLB, USDZ, SKP, RFA, DWG 2D, renders);
   6. conferência de medidas (±2 mm) e aprovação.
6. **Gerar chaves novas** da `SUPABASE_SERVICE_ROLE_KEY` (VTX) e do token da API da Hostinger. Os dois
   apareceram em texto nos chats.
7. **Apagar a variável `SNAPSHOT_URL`** da API no EasyPanel, se existir. A marca `storage/.snapshot-imported` já
   impede reimportar.
8. **Seguir o roadmap de `docs/HANDOFF.md`:** P5a, P5b, contas R2 e staging.

---

## 6. VTX Tap (outro produto, mesmo VPS)

- O roteador `vtx-dominios` gera `/etc/easypanel/traefik/config/vtx-dominios.yaml`. Sem domínios, o arquivo saía
  com estruturas vazias (`routers: {}`) e o Traefik 3.7 rejeitava a pasta inteira. Nenhum domínio novo de
  nenhum serviço ganhava SSL.
- **Correção a fazer no repositório `PPP-Group/app-vtx-tap`** (`deploy/dominios/main.mjs`), nunca direto no VPS,
  porque o próximo deploy sobrescreve: sem domínio, não escrever o bloco `http`.
- **Teste:** `docker logs --tail 50 $(docker ps -q -f name=traefik | head -1) 2>&1 | grep -i error` não pode
  mostrar "Error while building configuration".

---

## 7. Variáveis de ambiente (só nomes)

| Onde                                             | Variáveis                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| API (`api/.env.example`)                         | `APP_NAME`, `APP_ENV`, `APP_KEY`, `APP_DEBUG`, `APP_TIMEZONE`, `APP_URL`, `APP_LOCALE`, `APP_FALLBACK_LOCALE`, `APP_FAKER_LOCALE`, `APP_LOCALES`, `DB_CONNECTION`, `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD`, `FILESYSTEM_DISK`, `QUEUE_CONNECTION`, `CACHE_STORE`, `MAIL_MAILER`, `MAIL_HOST`, `MAIL_PORT`, `MAIL_FROM_ADDRESS`, `MAIL_FROM_NAME`, `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `FRONTEND_URL`, `FRONTEND_API_KEY`, `FRONTEND_REVALIDATE_URL`, `FRONTEND_REVALIDATE_SECRET`, `TURNSTILE_SECRET_KEY`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_ENDPOINT`, `R2_MEDIA_BUCKET`, `R2_MEDIA_PUBLIC_URL`, `R2_DOWNLOADS_BUCKET`, `WORDPRESS_BASE_URL` (e as demais padrão do Laravel) |
| Imagem da API (padrões no Dockerfile/entrypoint) | `DB_BUSY_TIMEOUT`, `DB_JOURNAL_MODE`, `DB_TRANSACTION_MODE`, `DB_QUEUE_RETRY_AFTER`, `QUEUE_WORKERS`, `RUN_QUEUE_WORKER`, `SNAPSHOT_URL`, `MEDIA_CORS_ORIGINS`, `SERVER_NAME`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Site (`web/.env.example`)                        | `API_URL`, `NEXT_PUBLIC_API_URL`, `SITE_URL`, `SITE_ENV`, `NEXT_PUBLIC_SITE_LOCALES`, `FRONTEND_API_KEY`, `REVALIDATE_SECRET`, `STAGING_BASIC_AUTH_USER`, `STAGING_BASIC_AUTH_PASSWORD`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `NEXT_PUBLIC_GTM_ID`, `ALLOW_BUILD_WITHOUT_API`, `REBUILD_ON_START`, `PORT`                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Preview (`.env.preview.example`)                 | `API_PUBLIC_URL`, `SITE_PUBLIC_URL` e as acima                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| VTX (outro produto)                              | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `APP_URL`, `CERT_RESOLVER`, `TRAEFIK_ARQUIVO`, `INTERVALO`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |

Regra: senhas e segredos no EasyPanel só com letras e números. Os segredos vivem no cofre e nos `.env` locais,
nunca no repositório.

---

## 8. Conectores e MCPs usados nesta sessão

| Conector              | Para quê                                                                                                       |
| --------------------- | -------------------------------------------------------------------------------------------------------------- |
| GitHub (MCP)          | PRs #14–#19: criar, ler CI e mergear                                                                           |
| Google Drive          | Pastas do cliente, fotos, pasta do teste 3D e briefing                                                         |
| Gmail                 | Procurar as fichas técnicas; não estavam lá                                                                    |
| Linear                | Atualizar issues (PPP-109, PPP-54). É visível para o cliente: texto neutro, sem preço nem itens fora do escopo |
| Artifacts (claude.ai) | Página de apresentação do teste 3D                                                                             |
| claude-code-remote    | Assinatura de PRs, check-ins, documentação do ambiente                                                         |

Ferramentas locais: Docker, Playwright com Chromium, `bpy` (Blender 5.0.1 como módulo Python) e PHP 8.4.

Os conectores ClickUp, Apollo, Slack, Fathom, Miro, n8n e Supabase estavam disponíveis, mas não foram usados.

---

## 9. Branches e PRs (estado de 04/10; o atual está na seção 17)

| Branch    | Estado                                              |
| --------- | --------------------------------------------------- |
| `main`    | Produção do preview; deploy automático no EasyPanel |
| `develop` | Trabalho do dia a dia; vai para a `main` por PR     |

Não há outras branches nem PRs abertos. PRs desta sessão, todos mergeados:

- [#14](https://github.com/PPP-Group/Franccino/pull/14): PPP-109, PPP-54 e preview Docker.
- [#16](https://github.com/PPP-Group/Franccino/pull/16): healthcheck, snapshot e fila de fotos; testes 3D do Pedro Fonseca.
- [#17](https://github.com/PPP-Group/Franccino/pull/17): fila de fotos e healthcheck do site.
- [#18](https://github.com/PPP-Group/Franccino/pull/18): CORS da mídia para o 3D.
- [#19](https://github.com/PPP-Group/Franccino/pull/19): uploads do painel no disco de mídia.

---

## 10. Pedidos, preferências e restrições do Pedro Ivo

O Pedro Ivo é PO, tech lead e PM do projeto.

- **Fluxo de branches:** sempre `develop`, depois PR para a `main`. O merge pode ser feito depois do CI verde,
  como foi feito nesta sessão.
- **Commits:**
  - Conventional Commits em português, sem acentos;
  - sem identificador de modelo em commits e PRs;
  - não pular hooks.
- **Linear é visível para o cliente:** texto neutro, sem notas comerciais, sem itens fora do escopo, sem preços
  de terceiros nem do teste de IA.
- **Dados confidenciais:**
  - a senha da planilha do SharePoint, que veio do WhatsApp, nunca é copiada para lugar nenhum;
  - os `.env` não são lidos nem commitados;
  - snapshots e dados do cliente nunca vão para o repositório.
- **Dependências:** dependência nova só com aprovação do tech lead.
- **Arquivos pesados:** 3D e mídia pesada não vão para o repositório; vão para o R2 ou o Drive.
- **Fora do escopo:** pedido do cliente que não passou por orçamento não é executado. O teste 3D com IA foi
  cortesia; o piloto profissional precisa de orçamento.
- **Páginas publicadas:** nunca imitar a marca de terceiros. A página do teste é um relatório da equipe para o
  cliente.
- **Ritmo:** o Pedro quer as coisas funcionando de primeira, sem várias idas e vindas no terminal. Antes de
  subir, testar em container igual ao VPS.
- **Deploy:** o deploy automático na `main` não pode derrubar o site.

---

## 11. O que ficou só na sessão (não está no repositório)

- **Na área temporária, perdidos com a sessão:**
  - o dossiê consolidado do cliente;
  - a conversa exportada do WhatsApp (tem segredos, por isso não vai para o repo);
  - os scripts do PDF de prévia;
  - os GLB e os assets da página. Os GLB e a página podem ser recriados pela seção 4.4.
- **Na pasta `snapshots/` local**, ignorada pelo git: os zips de snapshot (completo e leve). Uma cópia do leve
  foi enviada ao Pedro Ivo em 5 partes; o banco do VPS já tem o conteúdo.

---

## 12. Sessão de 05/10/2026 (nova conta)

- **Fonte oficial:** Adobe Garamond Pro, no Drive em `_ARQUIVOS LIBERADOS PARA SITE / _FONTE FRANCCINO OFICIAL`. Os
  arquivos são .otf com licença de desktop da Adobe, que não cobre uso em site (PPP-105). A troca da fonte está pronta
  localmente (`web/src/app/fonts.ts`, `web/src/assets/fonts/`, tokens), mas **não foi commitada**: o commit foi
  bloqueado pela verificação de segurança da sessão por causa da licença. Sobe quando o Pedro Ivo liberar ou quando
  chegar a licença de webfont (Adobe Fonts ou compra).
- **Página do teste 3D** republicada nesta conta: https://claude.ai/artifact/7s5zRZ1pCunRQF9ta81XuS (privada; o
  Pedro Ivo compartilha).
- **Linear sincronizado com o código** em 05/10. Criadas PPP-116 (acesso ao painel do preview para a Franccino),
  PPP-117 (organização do painel) e PPP-118 (revisão técnica página por página).
- **Reunião com a Franccino (05/10):**
  - Material do cliente com prazo de 19/10/2026 (PPP-62): licença da fonte, logo em SVG, textos em inglês,
    descrição dos produtos, lista de acabamentos, fichas técnicas em PDF, fotos originais em alta (fundo branco,
    mesmo ângulo), fotos das lojas e da fábrica, blocos 3D e 2D que já existem, retorno consolidado do layout.
  - Retorno do layout em PPP-42 (rodada 1): Casa/Jardim ou Indoor/Outdoor, menu com categorias no hover, busca no
    cabeçalho com sugestões, 3 produtos por linha, card só com foto e nome, coleções no estilo do site atual,
    lançamentos sem bloco pequeno, fábrica com mais fotos e vídeo, lojas com foto.
  - 3D: a Franccino sobe os blocos que já tem; download em SketchUp é prioridade para os arquitetos (a área de
    downloads já aceita "Bloco 3D" e "Bloco 2D"). A Franccino testa a conversão de um modelo do teste para SketchUp.
  - A Franccino faz reunião interna em 06/10 e manda o retorno consolidado.

---

## 13. Sessão de 07/10/2026: ajustes do cliente, rodada 1 (PPP-42)

O cliente mandou o documento "Franccino — Ajustes no novo site" (06/10/2026), página por página. Branch
`feature/ajustes-cliente-rodada-1`, PR para a `develop`.

- **Fonte:** o cliente mandou Cormorant Garamond (títulos) e EB Garamond (texto). As duas são SIL Open Font
  License 1.1, que permite uso em site. Entram por `next/font/google`, que baixa no build e serve do próprio
  site (sem dependência nova). Substitui a pendência da Adobe Garamond Pro da seção 12.
- **Feito, por item do documento:**

  | Item                    | O que mudou                                                                                                                              |
  | ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
  | Regras gerais           | Fundo branco (`--stone`), sem caixas brancas com borda; "Área técnica" fora do menu e do rodapé                                          |
  | 1. Página inicial       | Banner no estilo da versão do Marcelo: texto direto sobre a foto, sem a placa branca                                                     |
  | 2. Casa e Giardini      | Categorias num painel em colunas no menu; sem os botões de categoria; card só com foto e nome; 3 por linha; hover "vem para frente"      |
  | 3. Lançamentos          | Banner com foto; todas as peças juntas, sem dividir por lançamento; etiqueta "Lançamentos"                                               |
  | 4. Coleções             | Título centralizado, blocos grandes 2 por linha, hover escurece com nome e "Saiba mais"; página interna com banner largo, título e texto |
  | 6. Projetos/Corporativo | Banner; projetos em faixas com foto e texto alternando o lado e "Saiba mais"; "Alguns de nossos clientes" em faixa com setas             |
  | 7. Fábrica              | Banner com a capa da página; bloco novo "Vídeo" no painel; "Nossa História" na horizontal, com setas                                     |
  | 8. Lojas                | Mapa com os pinos de todas as lojas abaixo dos filtros (segue o filtro); lojas sem cartão                                                |

- **Conteúdo que entra pelo painel** (o layout já está pronto e usa o que for cadastrado):
  - capa (banner) das páginas Lançamentos, Projetos, Corporativo e Fábrica (foto da fachada), em Páginas;
  - Fábrica: bloco "Vídeo" com `https://youtu.be/OG_GNCn0HoQ` (o "Conheça a Franccino" do site antigo) e a capa;
  - as 3 imagens do banner da home (restaurante, piscina de dia, piscina à noite), em Banners;
  - logos dos clientes, em Clientes; foto de cada loja, em Lojas.
- **Para o tech lead decidir:** o mapa das lojas não usa biblioteca; monta os ladrilhos do OpenStreetMap
  (`web/src/lib/stores/map-view.ts`, constante `TILE_URL`) com a atribuição exigida. A política de uso do
  OpenStreetMap pede provedor comercial para uso pesado; trocar o provedor é só mudar `TILE_URL`.
- **Não testado em container:** esta máquina não tem Docker. Rodaram `php artisan test` (273), `composer lint`,
  `composer analyse`, `pnpm --filter web test` (277), `lint`, `typecheck` e o build como no CI.
- **Item 5 (Designers) e item 9 (Sala para montar):** sem mudança de layout, como pedido.

### 13.1 Complemento (07/10): busca com sugestões no cabeçalho

- A lupa do cabeçalho agora abre um campo de busca com sugestões enquanto a pessoa digita (a partir de 2 letras,
  peças, designers e coleções), e "Ver todos os resultados" leva à página de busca. Pendência do retorno de
  05/10 (PPP-42). Arquivos: `components/layout/HeaderSearch.tsx`, `lib/search/` (lógica, server action e teste).
- **Nomes das áreas:** o documento do cliente usa "Casa" e "Giardini". Fica assim; a dúvida "Casa/Jardim ou
  Indoor/Outdoor" da reunião de 05/10 está resolvida.
- Em 07/10 a fonte da Adobe foi abandonada: vale a seção 13 (Cormorant Garamond e EB Garamond, licença aberta).
- **Conteúdo ainda não cadastrado no painel do preview** (sem acesso ao painel nesta sessão): as 3 imagens do
  banner da home, capas das páginas, vídeo da Fábrica, logos dos clientes e fotos das lojas.

## 14. Para continuar em outra sessão (07/10/2026)

- **Terminar a rodada 1:** siga `docs/handoff/rodada-1-conteudo-passo-a-passo.md` (ordem de merge e deploy, o que
  cadastrar no painel e de onde vem cada arquivo). Branch `feature/ajustes-cliente-rodada-1`, PR #23.
- **Registro da reunião de 05/10** (decisões, pedidos e prazo de 19/10): `docs/reunioes/2026-10-05-reuniao-franccino.md`.
- A conta do Pedro Ivo nesta sessão tinha Linear, Google Drive e GitHub; Gmail não estava conectado.
- Dois commits antigos da `develop` (`5bbb856`, `3e6c5bd`) trazem o nome do modelo no rodapé, contra a regra da
  seção 10. Só se corrige reescrevendo o histórico, com aval do tech lead.
- Sem Docker nesta máquina de sessão: o teste em container ainda precisa ser feito antes do merge na `main`.

## 15. Sessão de 13/10/2026 (Pedro Leite)

Trabalho que não depende de material do cliente nem de contas. Cada item é um PR para a `develop`, com testes; nenhum
foi mergeado nesta sessão (merge e deploy ficam com o tech lead).

- **Já na `main` (PRs #25 e #26):** miniaturas (capa ou retrato) nas sugestões da busca do cabeçalho.
- **#29, redirects 301 (P5b T2 e T3, PPP-94):**
  - comando `php artisan franccino:redirects:generate {--dry-run}`, que grava o `legacy_url` dos registros publicados e
    os caminhos fixos de `config('franccino.legacy')` (páginas, fallback por prefixo `/*` e 410);
  - o `proxy.ts` aplica as regras antes do roteamento de idioma.
  - Depois do deploy, rodar o comando no preview.
- **#30, CSP completa (P5b T8):** em Report-Only até `CSP_ENFORCE=true`. Passos para virar para bloqueio em
  `docs/runbook-deploy.md`.
- **#31, revisão técnica (PPP-118, parte automatizada):** rastreio local de 316 páginas e checagem de celular em 27.
  Corrigidos:
  - a 404 sem layout;
  - 33 links do `/en` que davam 404 (peça, coleção ou projeto sem slug em inglês).

  Falta a passada manual da equipe (ícones, espaçamentos, conteúdo do painel) e o 3D, que não tem GLB no banco local.

- **#32, organização do painel (PPP-117):**
  - nomes do conteúdo em português (o fallback ia para `en`);
  - menus traduzidos, com coleções, lançamentos e designers no grupo Catálogo;
  - filtros por coleção, linha e capa na lista de produtos.
- **Não feito, depende de terceiros:**
  - cadastro do conteúdo da rodada 1 no painel do preview (precisa de acesso ao painel e dos arquivos do cliente,
    `docs/handoff/rodada-1-conteudo-passo-a-passo.md`);
  - infraestrutura (R2, staging, e-mail, monitoramento);
  - dependências que aguardam aprovação.
- **Regra de commit:** o commit `79c4e09` (busca com miniaturas) saiu com o rodapé `Co-Authored-By` com o nome do
  modelo, contra a seção 10. Os commits seguintes desta sessão não têm o rodapé.
- **Próximo da fila sem dependência externa:**
  - arquivos 3D por URL assinada (contrato 13.2): hoje o GLB é mídia pública;
  - revisão de segurança do painel (PPP-95).

## 16. Sessão de 16/10/2026: painel guiado, tradução para o inglês e merge geral

- **Merge de tudo na `develop`:** PRs #27 a #33 (os do Pedro Leite e as atualizações de dependência), #34 e #35.
  Conflitos em `docs/handoff/p5b-ledger.md` e `docs/api.md` resolvidos mantendo os dois lados, com commit de merge
  (sem reescrever histórico). Depois, PR da `develop` para a `main`.
- **#34, painel personalizado (PPP-117):**
  - visual da marca (marrom e pedra, Cormorant nos títulos), sempre claro, logo no topo e no login, menu recolhível;
  - tela "Início" com boas-vindas, atalhos (só os que o perfil pode usar) e "Saúde do conteúdo" (sem capa, sem
    descrição, sem nome em inglês, mensagens não lidas);
  - **Central de ajuda** (`/admin/ajuda`) com um guia por tela, botão "Ajuda desta tela" no topo de cada página e
    tour de boas-vindas no primeiro acesso (reabre pelo menu do usuário);
  - dica embaixo de cada campo (`lang/pt_BR/panel-help.php`, aplicada a todos os campos pelo `FieldHelp`);
  - **vídeos dos tutoriais:** Configurações → "Vídeos dos tutoriais" recebe um link (YouTube não listado, Vimeo ou
    Drive) por guia, que aparece na Central de ajuda. Os vídeos ainda precisam ser gravados (ex.: Loom).
- **#35, tradução do conteúdo para o inglês:**
  - `php artisan franccino:translations:export <arquivo>` e `franccino:translations:import <arquivo> {--force}
{--dry-run}`; o import casa pelo texto em português (não pelo id), só preenche o que está vazio e cria os
    slugs em inglês;
  - `api/database/data/translations/en.json`: 980 textos do preview traduzidos (`reviewed: false`, a Franccino
    confere depois);
  - passo a passo para rodar no VPS em `docs/deploy-preview.md` ("Traduzir o conteúdo para o inglês"). **Ainda não
    foi rodado no preview.**
- **Fonte:** Cormorant Garamond e EB Garamond estão no site inteiro desde o PR #24.
- **Teste em container (16/10):** imagem da API e do site montadas da `develop` e testadas juntas. Resultados:
  - o site compila ao iniciar, fica healthy e pede a senha do preview;
  - `/pt`, `/en` e o catálogo respondem;
  - CSP em Report-Only e `noindex` ativos;
  - as fontes são servidas pelo próprio site.

  Depois disso, o PR #36 (`develop` → `main`) foi mergeado.

- **Drive, uploads de 16/10** (pasta `_FOTOS E VÍDEOS FRANCCINO`, cerca de 26 GB):
  - cerca de 700 fotos (HEIC de iPhone) e 250 vídeos da fábrica (Metal, Cooper, Ateliê, captações de 14-05 e
    15-01) e de peças em produção (TEMPO, Bou, Sofá Rio, Martino, Apruma);
  - os vídeos editados `FRANCCINO FÁBRICA 4K` e vertical, e o manifesto da coleção TEMPO;
  - Clara Arte Resort: 47 fotos profissionais, 2 vídeos e o catálogo (PDF e docx).
  - As pastas `06 - Fábrica-…-001` a `-009` são partes do mesmo zip, e o `…-008.zip` da raiz é cópia.
  - Ainda faltam: logo em vetor, descrições, acabamentos, fichas técnicas, blocos 3D e 2D, fotos de catálogo,
    fotos das lojas, logos dos clientes e os originais do banner.
- **Lista de materiais para o Matheus:** PDF de 16/10 com 17 itens, sem o pedido de textos em inglês e sem os
  antigos itens 17 e 18, com o aviso de que imagens e logos podem ficar para depois. Junto vai a planilha de
  conferência do inglês (980 textos, com colunas de correção). Os dois foram entregues ao Pedro Ivo e não estão no
  repositório.
- **Vídeo próprio na página Fábrica** (pedido do Pedro Ivo em 16/10: sem YouTube, rodando no site):
  - o bloco Vídeo aceita um MP4 enviado no painel (até 150 MB, disco `media`, pasta `videos/`) ou, sem arquivo, o
    endereço do YouTube/Vimeo;
  - o site mostra a capa e só baixa o vídeo no clique (`<video>` nativo, com Range e CORS testados em container);
  - o limite de upload temporário do Livewire (12 MB por padrão) barrava qualquer arquivo maior pelo painel, inclusive
    GLB e PDFs. `config/livewire.php` e `docker/php.ini` passaram a seguir o maior limite (teste `UploadLimitsTest`);
  - o original em 4K (983 MB) não sai do Drive pelo conector. Otimizar antes de subir, conforme a seção 2.1 de
    `docs/handoff/rodada-1-conteudo-passo-a-passo.md`.
- **Depois do deploy, no VPS:** rodar `franccino:redirects:generate` e `franccino:translations:import` (com
  `--dry-run` antes) e fazer o deploy do site (passo a passo em `docs/deploy-preview.md`).
- **Ambiente desta sessão (para a próxima):**
  - o proxy bloqueia os zips do GitHub, e o `composer install` falha. O `vendor` foi montado clonando cada pacote do
    `composer.lock` na referência exata;
  - o Docker Hub devolveu 429. A imagem do Node veio de `mirror.gcr.io/library/node:24-bookworm-slim`, com o
    certificado do proxy num `FROM` local (só para teste, nada disso foi para o repositório).

## 17. Sessão de 21/10/2026: fechamento do mês 1

O mês 1 do contrato era o backend 100% pronto e testado; o mês 2 é o redesenho do site, e o mês 3, as auditorias de
desempenho e segurança. Nesta sessão:

- **Revisão do repositório** e lista do que dava para fazer sem o cliente:
  - a auditoria do backend ficou na área temporária da sessão e foi entregue ao Pedro Ivo;
  - o que ela apontou entrou nos PRs abaixo.
- **#40, 3D e segurança (mergeado):**
  - o GLB foi para o disco privado, e o site pede um link assinado no clique (contrato 13.2). Uma migration move
    os GLB antigos;
  - 2FA obrigatório para admin (`PANEL_ADMIN_MFA_REQUIRED`), cabeçalhos de segurança e cookie seguro;
  - senha com 12 caracteres, letras e números; o último admin ativo não pode ser apagado nem desativado;
  - arquivos técnicos com extensão e tamanho conferidos, e o nome original no download.
- **#41, regras do painel e da API (mergeado):**
  - ordem por arrastar nas peças de coleção e lançamento e nos acabamentos;
  - descadastro da newsletter no painel; `locale_fallback` em todos os recursos da API (`docs/api.md`);
  - retenção dos logs com dados pessoais (`RETENTION_*`) e scheduler na imagem (`RUN_SCHEDULER`);
  - backup diário do SQLite e semanal com fotos e arquivos (`franccino:backup`, em `storage/app/backups`);
  - e-mail aos admins quando um job falha, e o `/up` passou a testar o banco;
  - busca de designers e coleções sem acento (`search_text`);
  - Turnstile com prazo, e-mail de contato sem Markdown do visitante, avatar sem serviço externo, snapshot sem
    dados pessoais.
  - O CI em MySQL pegou a ordem ambígua das listas (o SQLite aceitava); corrigido antes do merge.
- **#42, CI e testes (mergeado):**
  - `composer audit` e `pnpm audit` no CI;
  - workflow `docker`, que sobe as duas imagens com o `compose.preview.yaml` e confere o que o EasyPanel confere;
  - `compose.staging.yaml` com MySQL 8.4;
  - relatório da CSP em `/api/csp-report`, validação das variáveis do build e `pnpm check:redirects`;
  - o bootstrap gera a chave do front e o segredo de revalidação;
  - testes que faltavam (API 422, site 309).
- **#43, arrumação (mergeado):**
  - este arquivo e o `docs/HANDOFF.md` atualizados;
  - `AGENTS.md` aponta para o `CLAUDE.md`, sem cópia;
  - `web/DESIGN.md` e `web/CLAUDE.md` com as fontes Garamond e o fundo branco;
  - status do `docs/data-model.md`, `.gitignore` e regra do Dependabot para o major do `@types/node`.
  - O `name` do `api/composer.json` continua `laravel/laravel`: ele entra no hash do `composer.lock`, e trocar pede
    `composer update --lock`.
- **3D com troca de acabamento** (pedido de pesquisa, exemplo do configurador do arqbrunomaciel):
  - PDF para o cliente entregue ao Pedro Ivo, com a opção A recomendada: model-viewer, uma aparência 3D por
    acabamento e partes por peça;
  - é escopo novo, com orçamento à parte. Nada foi implementado.
- **Documento "Alterações primeira versão" do cliente:** serve só como base do redesenho do mês 2; a versão enviada
  era um beta.

Tudo foi para a `main` pelo PR #44 (`develop` → `main`).

### 17.1 Depois do merge na `main`, no VPS

1. Deploy da API e do site no EasyPanel. Em 16/10 o deploy automático estava desligado; confira.
2. ~~No próximo login, o admin configura o 2FA.~~ Em 27/10 ficou decidido: 2FA desligado no preview (seção 19).
3. Rodar, nesta ordem (passo a passo em `docs/deploy-preview.md`):
   1. `php artisan franccino:redirects:generate`;
   2. `php artisan franccino:translations:import database/data/translations/en.json --dry-run`, depois sem
      `--dry-run`;
   3. o redeploy do site.
4. De uma máquina com Node: `pnpm check:redirects --site https://preview-franccino.valenteai.cloud --user <usuário>`,
   com a senha do preview na variável `CHECK_REDIRECTS_PASSWORD` (fora do histórico do terminal; passo a passo em
   `docs/deploy-preview.md`).

### 17.2 Para o Pedro Ivo fazer no GitHub

- Apagar as branches já mergeadas. A sessão não tem permissão para apagar:
  - `docs/handoff-2026-10-13`;
  - `feature/ajustes-cliente-rodada-1`, `feature/busca-com-imagens`, `feature/csp-completa`;
  - `feature/painel-organizacao`, `feature/painel-personalizado`, `feature/redirects-301`;
  - `feature/regras-painel-api`, `feature/seguranca-e-arquivos`, `feature/traducao-en`;
  - `feature/video-proprio-fabrica`, `fix/404-com-layout`.
- Dependabot: o #39 (Laravel 13.37) foi mergeado na `develop`; o #22 (`@types/node` 26) foi fechado, e a regra nova
  impede que ele volte.

## 18. Sessão de 22/10/2026: o que falta da fase 1 e Linear limpo

- **Nada da seção 17.1 foi feito ainda:**
  - o preview continua sem a entrega de 21/10;
  - os comandos não rodaram;
  - as branches da 17.2 continuam no GitHub, mais `feature/docs-arrumacao`, `feature/infra-ci-testes` e
    `fix/handoff-merges`.
- **PDF para a equipe** "Franccino - Fase 1, o que falta (22-10)": publicar, rodar, conferir, GitHub e decisões. Foi
  entregue ao Pedro Ivo e não está no repositório. O mesmo checklist está no Linear, no **PPP-119**.
- **Linear limpo** (é visível para o cliente; comentários neutros em cada item):
  - **Done:** o que já estava entregue no código:
    - PPP-64, 67, 70, 71, 73, 75 e 108;
    - PPP-51 (o bucket fica no PPP-11);
    - PPP-20 (formato GLB);
    - PPP-41 e 42 (apresentação e rodada 1);
    - PPP-36 a 40 (telas da beta).
  - **Atualizados:**
    - PPP-43 virou "Rodada 2 do design: redesenho do site";
    - PPP-105: fonte aplicada, falta o logo em SVG;
    - PPP-94 e 96 em andamento, com o que falta;
    - PPP-57 e 77 em Todo, dentro do PPP-119;
    - PPP-23 aguarda a lista de acabamentos.
  - **Notas de estado:** PPP-15, 59, 62, 79, 93 e 95.
  - **Duplicado:** PPP-82 foi juntado ao PPP-92.
  - **Novo:** PPP-119, "Publicar no preview e conferir a entrega do backend".
- **`docs/HANDOFF.md`:** as linhas que sobraram da tabela antiga no resumo foram removidas.

## 19. 27/10/2026: 2FA desligado no preview

- O Pedro Ivo publicou a entrega no preview, e o login do painel passou a pedir o código do app autenticador. Ninguém
  tinha configurado o app, e isso também travaria os testes da Franccino.
- **Decisão:** no preview, 2FA desligado (`PANEL_ADMIN_MFA_REQUIRED=false` nas variáveis da API no EasyPanel). No
  staging e na produção, ligado (é o padrão da imagem).
- Se o painel ainda pedir o código depois da variável, zerar o 2FA dos usuários do preview com o comando de
  `docs/deploy-preview.md` (seção "Serviço da API").
- `.env.preview.example` já traz a variável desligada.

## 20. 30/10/2026: banco de ideias aprovado e início da rodada 2 do design

- **Retorno do banco de ideias (26/10):** reunião com o Matheus e texto do Marcelo, registrados ideia por ideia em
  [`docs/reunioes/2026-10-26-retorno-banco-de-ideias.md`](docs/reunioes/2026-10-26-retorno-banco-de-ideias.md). Quando
  as duas respostas divergem, vale a da Franccino. O PDF do banco de ideias e o PDF de respostas não estavam no
  repositório nem no Linear: a numeração foi reconstruída pela conversa e precisa ser conferida.
- **Plano e o que já foi feito:** [`docs/plans/2026-10-30-rodada-2-banco-de-ideias.md`](docs/plans/2026-10-30-rodada-2-banco-de-ideias.md).
  Branch `claude/banner-cover-images-vcdpmb`, saída da `develop`. Entraram as ideias aprovadas:
  - esteira só com foto e nome (1); o nome vem para frente com a peça (2); cabeçalho branco sólido (5);
  - banner sem texto por cima quando a arte já tem texto, carrossel sem botões na tela (3, 14);
  - vídeo curto em loop no banner, enviado no painel (14);
  - revelação na rolagem e a peça em destaque que "vira e se desfaz" (4), tudo em `web/src/styles/motion.css`;
  - **ambientes com pontos clicáveis (7):** painel Conteúdo → Ambientes, `GET /scenes`, seção na home;
  - acabamento em detalhe na página Acabamentos (9); a foto do card cresce até a página da peça (10);
  - números que contam e faixa de carregamento nas fotos (12).
- **Migration nova:** `2026_10_30_100000_create_scenes_tables` (`scenes` e `scene_hotspots`). O banner ganhou a mídia
  `video` (sem migration). `docs/api.md` e `docs/data-model.md` atualizados.
- **Para o tech lead decidir:** a pausa do carrossel ficou só para teclado e leitor de tela (o cliente pediu sem botões);
  o `docs/HANDOFF.md` §5.2 listava "hotspots" como escopo novo, e a ideia 7 entrou por ter sido aprovada no banco de
  ideias da etapa 2 (a ideia 8 e o configurador 3D seguem fora).
- **Depois do merge, no preview:** cadastrar um ambiente de teste e, se houver, um vídeo curto num banner, antes de
  mostrar à Franccino. O Matheus recebe o acesso ao painel.

### 20.1 Complemento (30/10): Linear limpo e o que faltava das ideias

- **Linear** (visível para o cliente, texto neutro):
  - PPP-43 em andamento, com as sub-tarefas da rodada 2: PPP-120 (esteira, cards e cabeçalho), PPP-121 (banner limpo
    com vídeo), PPP-122 (ambientes com pontos), PPP-123 (acabamento em detalhe), PPP-124 (animações) e PPP-125
    (publicar no preview e consolidar o retorno, com o Pedro Ivo);
  - PPP-98 marcada como duplicada da PPP-116, que passou para em andamento (acesso ao painel para o Matheus);
  - descrições vazias ou desatualizadas preenchidas: PPP-10, 13, 15, 59, 61, 84 a 88, 91, 93 (agora "Enviar o sitemap
    ao Search Console") e 99;
  - dependências ligadas: PPP-28 bloqueia 56 e 63; PPP-11 bloqueia 59 e 79; PPP-10 bloqueia 13 e 15; PPP-16 bloqueia 93;
    PPP-13 e 18 bloqueiam 97; PPP-43 bloqueia 44 e 87; PPP-23 bloqueia 84;
  - retorno de 26/10 registrado em PPP-62, 23 e 105; PPP-119 com o deploy de 27/10 e o 2FA desligado marcados.
  - Os marcos ("Sprint 0" a "Sprint 5") continuam com as datas do plano original; a rodada 2 está no "Sprint 2". Mudar
    as datas é decisão do tech lead.
- **Código:** marcar o ponto clicando na foto, no painel do ambiente; "Ver em detalhe" do acabamento escolhido na página
  da peça.

## 21. 06/11/2026: novo preview revisado (rodada 3 do layout)

Pedido do Pedro Ivo: preview novo, revisado página por página, com a hierarquia de fonte e os espaços padronizados,
mais premium (quadrado, preto no branco) e com os 31 pontos de retorno dele e o pedido de mais imagem e fundos
alternados na home. Branch `claude/banner-cover-images-vcdpmb`, PR para a `develop` e depois `develop` → `main`.

- **Escala única** (`web/src/styles/tokens.css`, regras em `web/DESIGN.md`): 9 tamanhos de texto, espaços na grade de
  4 px, 5 tempos de movimento, tom areia (`--sand`) para alternar fundos. Sem sombra em lugar nenhum: o hover de foto é o
  zoom (`.hover-zoom`). Aparecer ao rolar por `data-reveal` (`RevealObserver`), uma vez só.
- **Global:** tela de abertura com o logo (uma vez por sessão), troca de página com fade, cabeçalho transparente sobre o
  banner que fica branco no hover e ao rolar, menus por clique e por hover com atraso (Coleções ganhou submenu), busca
  animada, ícones oficiais (`@tabler/icons-react`, dependência nova pedida pelo tech lead), página abre no topo.
- **Home:** banner em tela cheia (100svh), fixo enquanto o conteúdo sobe; seções novas de coleções e projetos com fotos
  grandes; fundos alternando branco e areia.
- **Catálogo e peça:** card sem sombra, etiqueta "Lançamento" em versalete abaixo do nome, grade sempre completa
  (célula vazia vira outro conteúdo), quantidade e botões da peça refeitos, tabela técnica com a linha inteira marcada e
  2 a 3 fotos perto do cursor, "Peças que você viu" no fim das páginas.
- **Coleções, projetos e designers:** retratos dos designers na coleção, "Outras coleções", filtros de projeto em chips
  quadrados, página do projeto editorial, foto do topo fixa.
- **Fábrica, lojas e sala:** fábrica editorial, linha do tempo horizontal de verdade, clique no mapa destaca a loja e
  rola até ela, a sala para montar mostra a foto da peça.
- **Fotos:** a API passou a servir a original quando nenhuma conversão cobre a largura (até 2560 px) e as conversões
  grandes saem com qualidade 90 (`ImagePresenter`, `HasImageConversions`). A maior parte da perda vem das próprias
  fontes: os banners e capas do WordPress têm 1920×500 e as fotos de produto vieram comprimidas.
- **Página das ideias aprovadas** (`/pt/ideias`, `noindex`, fora do sitemap): cada ideia com o exemplo funcionando e o
  que falta para entrar de vez.
- **Pesquisa** (`docs/pesquisas/2026-11-06-fonte-fundo-e-capas.md`): fonte oficial (PPP-129), fundo branco sem perder
  qualidade (PPP-130) e capa sempre na diagonal virada para a esquerda (dica no painel já entrou).
- **Verificação local:** lint, typecheck, 374 testes do site e o build como no CI. O PHP 8.4 não roda nesta máquina:
  Pest e Larastan só no CI.
- **Linear:** PPP-126 (layout), PPP-127 (fotos), PPP-128 (microinterações), PPP-129 (fonte) e PPP-130 (fundo branco).

### 21.1 Do Pedro Ivo, depois do merge na `main`

1. Conferir o deploy da API e do site no EasyPanel (o automático pode estar desligado).
2. Painel → Páginas → Fábrica: bloco "Vídeo" com `https://youtu.be/OG_GNCn0HoQ` (ou um MP4 de até 150 MB).
3. Painel → Conteúdo → Ambientes: um ambiente de teste com 2 ou 3 pontos.
4. Conteúdo a corrigir: bio da Andrea Zanocchi começa em minúscula; banners sem texto alternativo; a capa da Fábrica é
   uma sala, não a fábrica; a capa da Coleção Caminhos responde 403; a descrição do Clara Arte repete parágrafos.
5. Opcional, com os workers parados: `php artisan media-library:regenerate --force` para gerar as fotos na qualidade
   nova.

### 21.2 Da Franccino

Banners em 16:9 (2560 px) e em 4:5; capas das coleções e das páginas; fotos originais das peças em fundo branco e na
diagonal; fotos de ambientes com as peças de cada um; acabamentos digitalizados (2500 px ou mais); números da fábrica;
MP4 curto para o banner; logo em SVG; decisão da fonte (PPP-129) e ok para o piloto do fundo branco (PPP-130).

### 21.3 Complemento (06/11): o PDF de respostas, capas e fundo branco

- **PDF de respostas do banco de ideias (16/10, preenchido pela Franccino):** é a fonte oficial e a numeração dele vale
  sobre a reconstruída em `docs/reunioes/2026-10-26-retorno-banco-de-ideias.md`. Aprovadas: 01 (carrossel com a peça em
  destaque, com ajustes: sem acabamentos, sem "ver peça" e sem "ver em 3D", o clique na foto abre a peça), 04
  (paralaxe e revelação), 07 (ambiente com pontos), 09 (acabamento em detalhe, na página de acabamentos), 10
  (transição com a foto), 12 (microinterações, "validar quais serão usadas") e 13 (vídeo em loop). Mais tarde: 02, 05, 08. Descartadas: 03, 06, 11, 14. A página `/pt/ideias` segue essa numeração.
- **Entrou nesta complementação:** o carrossel da ideia 01 (`FeatureCarousel`, na home, coleções e designers); a
  paralaxe e a revelação em cortina (`data-parallax`, `data-reveal="curtain"`); as microinterações 12a a 12f, cada uma
  num bloco de `motion.css` que dá para desligar (lista em `web/DESIGN.md`); no painel, o ponto do ambiente marcado com
  um clique na foto e a peça escolhida ali mesmo.
- **Capas:** 182 capas trocadas no preview pela foto na diagonal, virada para a esquerda
  (`database/data/covers/2026-11-06-diagonal-esquerda.json`, aplicada no deploy) e uma segunda lista com 7 peças
  (`…-2.json`). As 7 peças de estúdio da TEMPO com fundo bege (Toé, Sopro, Orvalho, Terezinha, Melina Estofada, Royale e
  Majestic) foram limpas para fundo branco com o BiRefNet (licença MIT, rodado fora do servidor) e enviadas pelo painel.
  Detalhes de perto e fotos com fundo preto não ficam bons com a limpeza: nessas peças a capa virou outra foto da
  galeria.
- **Logo em SVG:** não está no Drive compartilhado da Franccino nem no do Pedro Ivo. O Marcelo disse em 26/10 que está
  num Drive que ele passou; falta o link.

### 21.4 Complemento (06/11, noite): retorno do Pedro Ivo sobre o preview (PR #66)

- **Campos:** lista de opções própria (`components/ui/Select.tsx`, lógica em `lib/ui/listbox.ts`) no lugar do
  `<select>` nativo; seleção de texto e barra de rolagem nas cores da marca; textos mais formais em `messages/`.
- **Foto que cresce e volta (ideia 10):** `components/media/MorphImage.tsx`, `lib/ui/morph.ts` e o controle da
  navegação em `components/layout/navigation-motion.ts`. Só a navegação que abre a peça (ou volta dela pelo navegador,
  pelo caminho ou pelo logo) anima; entre listagens nada se mexe. A rolagem de cada página do histórico é guardada e
  devolvida na hora. Vale para peça, peça em destaque da home, coleção, projeto e os blocos Casa/Giardini (que agora
  abrem com o banner da foto da área). Conferido no build de produção quadro a quadro, sem quadro branco.
- **Carrossel da ideia 01** em leque e o campo novo **"Foto sem fundo (carrossel)"** no painel (coleção `cutout`,
  PNG/WebP com transparência). Sem a foto sem fundo, o carrossel usa a capa.
- **Layout:** menu com o clique indo para a listagem completa e as subcategorias no hover; peça em destaque ao lado do
  título nas páginas que tinham metade vazia; coluna dos designers alinhada na coleção; fundos alternados na peça;
  banner fixo da home só atrás da primeira seção; paralaxe mais forte.
- **Peça em destaque da home:** é a primeira peça marcada como "Destaque" (Produtos → Geral), pela ordem das peças.
- **Qualidade das fotos do topo:** limite das fontes, não do recorte. Os banners do WordPress têm 1920×500 e as capas
  de Casa e Giardini 900×576; esticadas para a tela inteira, perdem nitidez. Precisa das fotos originais (Banners e
  Áreas, no painel), em 2560 px ou mais.
- **Capas:** as 7 da TEMPO foram limpas de novo (fundo branco sem halo nem cinza) e reenviadas. Sofá Antônio e Sofá
  Royale não têm foto em diagonal: precisam de foto nova.
- **Depois do deploy:** enviar a foto sem fundo das 15 peças de lançamento (recortes prontos na área temporária da
  sessão; script de envio pelo painel em `painel/enviar-recorte.js` dessa área). O usuário de teste do painel criado
  para isso deve ser apagado pelo Pedro Ivo.

### 21.5 Complemento (06/11, noite): auditoria do Drive, logo e Corporativo (PR #68)

- **Auditoria do Drive** (planilha "Auditoria_Drive_Site_Franccino.xlsx", de outra sessão; não está no repositório):
  532 arquivos para subir ou substituir, 518 marcados "Usar". **Ainda não subidos:** o conector do Drive só entrega
  arquivos até ~4 MB, e os pequenos voltam inteiros na conversa (gasto alto). O caminho barato é pôr
  "Qualquer pessoa com o link: Leitor" nas pastas `_PEDRO VAI EXTRAIR DO SITE`, `_FOTOS E VÍDEOS FRANCCINO` e nas pastas
  de produto da raiz (nunca na `_A PLANILHA`); aí um script baixa tudo de uma vez. Nem o Pedro Ivo nem a conta da
  sessão são gerentes do Drive compartilhado: o pedido foi feito à Franccino.
- **Logo:** FRANCCINO em SVG (`web/src/components/layout/Logo.tsx`), com as letras da Adobe Garamond Pro do Drive e o
  espaçamento da logo do site atual. Só os contornos entram no site, nunca o arquivo da fonte.
- **Fonte:** Jost no site inteiro, títulos e texto (pedido do Pedro Ivo, mais tarde no mesmo dia; licença SIL OFL,
  servida pelo próprio site via `next/font`). Substitui Cormorant Garamond e EB Garamond. O painel continua como estava.
- **Projetos virou "Corporativo"** (menu, título, rodapé e seção da home), sem os filtros Todos e Residencial.
- **Movimento:** saiu a faixa de carregamento das fotos; a cortina da esquerda para a direita ficou só nas coleções.

## 22. 07/11/2026: revisão do preview (carrossel, fotos, tabela técnica, Corporativo, Cadeira Toé)

Retorno do tech lead sobre o preview publicado em 06/11. Branch `claude/francine-site-review-htegfp`. Tudo conferido
num `next dev` local apontado para a API do preview, com Playwright (capturas e vídeo da navegação).

- **Carrossel da home (ideia 01):** saiu o degradê do palco (quebrava nos cantos); as peças ficam direto no fundo da
  seção e as das pontas passam da largura do conteúdo. As distantes deixaram de ficar transparentes (uma aparecia dentro
  da outra): agora um véu branco por filtro (`invert` + `brightness` + `invert`) as clareia e elas continuam opacas. A
  peça do centro cabe com o nome embaixo numa tela de notebook (altura limitada pela janela, nome logo abaixo da sombra).
- **Fotos carregando:** sem a prévia borrada (`blur_data_url` não é mais usado). Enquanto a foto não chega, a caixa
  mostra um tom claro com brilho lento, e a foto entra com fade (`ApiImage` marca `data-img`; o `BootScript` marca
  `data-loaded`; bloco 12g de `motion.css`). Foto que já estava no cache entra sem animar.
- **Cortina das coleções:** só abre com a foto pronta (espera carregar e decodificar, até 2,5 s); a foto começa a baixar
  600 px antes de entrar na tela.
- **Fábrica na home:** o "tranco" da foto fixa vinha da revelação ao rolar aplicada na faixa inteira (o `transform`
  mudava a referência do `position: fixed`). A revelação ficou só no texto.
- **Tabela técnica:** as fotos do hover (até 4) saem empilhadas e se abrem lado a lado; clicar em qualquer lugar da
  linha abre a peça (`RowLinks`); categoria, linha (Franccino Casa/Giardini) e designer são links próprios.
- **Corporativo → projeto:** a foto passava do tamanho do banner e depois "pulava". Causa: o `object-fit: cover` da
  camada do movimento não era recortado; `motion.css` recorta o par (`overflow: clip`).
- **Cadeira Toé cortada:** no palco da peça, a foto em pé (4:5, coleção TEMPO) ignorava a altura do quadro 4:3 e
  transbordava. A foto agora ocupa o quadro por posição absoluta (`product.css`). Vale para todas as fotos em pé.
- **Fotos repetidas na galeria:** a API não manda na galeria um arquivo igual ao da capa (mesmos bytes e tipo;
  `docs/api.md`). Entre as 15 peças do carrossel, afetava Toé, Sopro, Orvalho, Terezinha, Royale e Buffet Heritage.
- **Capa da Toé:** nova lista de capas `api/database/data/covers/2026-11-07-diagonal-esquerda-3.json` (foto 1972, marrom,
  na diagonal para a esquerda), aplicada no deploy. O recorte do carrossel precisa acompanhar: ver a seção 23 (o arquivo
  não fica no repositório).
- **Recortes das outras 14 peças:** a borda está limpa (conferido sobre fundo escuro). O "embaçado em volta" vinha do
  estilo antigo do carrossel (transparência, filtros e degradê) e da resolução das fontes: os recortes da TEMPO têm de
  600 a 1000 px e o carrossel mostra a peça do centro com até 520 px (1040 px em tela retina). Fica nítido só com as
  fotos originais em alta.
- **Rolagem:** não entrou rolagem suavizada por script (seria dependência nova, como Lenis, ou código que briga com o
  trackpad). O que deixava a rolagem estranha era a foto da Fábrica, as fotos aparecendo de uma vez e a cortina sobre o
  tom de carregamento, corrigidos acima.
- **Verificação:** lint, typecheck e 415 testes do site. API: testes novos em `ProductShowTest` e `CoversTest` (rodar no
  CI: nesta máquina o PHP é 8.3 e o Composer não termina a instalação).

### 22.1 Depois do merge na `main`

1. Conferir o deploy da API e do site. O entrypoint troca a capa da Toé na primeira subida (o recorte, seção 23).
2. Diagonal para a esquerda: além da Toé, Sofá Antônio e Sofá Royale continuam sem foto na diagonal (seção 21.4);
   precisam de foto nova da Franccino.

## 23. 07 e 08/11/2026: conteúdo do site antigo, ambientes nos projetos, importação em massa e capas

Mesma branch (`claude/francine-site-review-htegfp`). **O push foi recusado (403):** o app do Claude não tem acesso ao
`PPP-Group/Franccino` nesta conta. Os commits estão só na sessão até o acesso ser liberado (claude.ai → conectar o
GitHub, ou um dono da organização instala o app do Claude no repositório).

- **Extração do site antigo (o que faltou na P5b T4):** o importador nunca lia a frase de destaque nem a descrição das
  peças (ficam em blocos de texto do Elementor, não na API REST do WordPress). Corrigido em
  `ProductPageParser::texts()` e no `WordPressImporter`. A extração de 07/11 está em
  `api/database/data/wordpress/2026-11-07-site-antigo.json`, aplicada no deploy por `franccino:content:apply` (uma vez;
  só preenche o que está vazio; baixa as fotos de franccino.com.br na hora):
  - frase e descrição de 377 das 400 peças (23 não têm texto no site antigo);
  - foto de 13 lojas (Porto Alegre não existe no preview; as 10 revendas sem foto no site antigo também não);
  - galeria dos 3 projetos do Corporativo (Clara Arte +3, Boa Vista +1, Kûara +2) e os logos de 6 clientes (Cyrela e
    Botânico Shopping não têm logo no site antigo);
  - Fábrica: bloco Vídeo ("Conheça a Franccino", YouTube, com a capa do site antigo) e galeria com as fotos
    institucionais e a fachada;
  - ambiente de teste com pontos no Fazenda Boa Vista (espreguiçadeira → Chaise Madri; poltrona de madeira → Poltrona
    Derby; as peças exatas da foto não estão no catálogo).
- **Ambiente ligado a projeto:** migration `2026_11_07_100000_add_project_id_to_scenes_table`; campo "Projeto" no
  Ambiente (painel); `ProjectCard.scene` em `GET /projects` e `GET /projects/{slug}`; `GET /scenes` só traz os sem
  projeto (`docs/api.md`, `docs/data-model.md`). No site: pontos sobre a foto da faixa do Corporativo (acompanham o
  recorte 3:2 e o zoom do hover; `ScenePoints`, `coverPoint`) e a seção "Peças no ambiente" na página do projeto.
- **Importação em massa (`/api/import/*`):** fotos (capa, galeria, foto sem fundo de peça; capa e galeria de projeto;
  foto de loja; logo; foto de ambiente) e listas de capas ou de conteúdo, por `curl`, sem painel e sem passar pelo
  repositório. Desligada sem `CONTENT_IMPORT_TOKEN` na API. Uso em `design/recortes/LEIA-ME.md`; contrato em
  `docs/api.md`. É o caminho para a auditoria do Drive: baixar as pastas e enviar com o laço do LEIA-ME.
- **Recorte da Toé:** saiu do repositório (regra de mídia), junto com o comando de recortes. O script que gera o recorte
  (rembg + borda refinada no fundo branco) está em `design/recortes/recortar.py`; depois do deploy, gerar da foto 1972 e
  enviar como `cutout` pela importação.
- **Capas na diagonal para a esquerda:** revisadas as 197 peças fora das listas de 06/11 (139 têm outra foto além da
  capa). Entraram na lista de 07/11: Aparador Hera, Balanço Dome, Cadeira Arp e Mesa de centro Noá Quadrada, além da
  Toé. As demais já estão na diagonal para a esquerda ou não têm essa foto (Sofá Antônio, Sofá Royale, Poltrona Costa,
  Banco Adhara, Banco Julia, entre outras: precisam de foto nova).
- **Volta do projeto para o Corporativo:** a foto pousava e "piscava" (trocava de versão com o fade de carregamento) e a
  faixa estava 20 px abaixo, invisível, até o observador marcá-la. Agora a volta já começa com os blocos à vista
  (`data-reveal-instant` no `popstate`), a foto do movimento não refaz o fade e, nas fotos recortadas, só a de destino
  aparece durante o movimento (sem imagem dupla). Conferido em vídeo, ida e volta.
- **Paralaxe:** só na home: blocos Casa e Giardini, peça em destaque, mosaico de projetos e o texto da faixa da Fábrica
  (e em `/pt/ideias`, ideia 04). Não há paralaxe nas páginas de peça.
- **Verificação:** lint, typecheck, 418 testes e build do site; pontos e volta conferidos num `next dev` contra a API do
  preview, com o ambiente injetado por um proxy local. API: testes novos (`LegacyContentTest`, `ImportTest`,
  `ScenesTest`, `ProductPageParserTest`), só no CI (PHP 8.3 aqui e o Composer não instala).

### 23.1 Depois do merge na `main`

1. Deploy da API e do site. Nos logs da API, a tabela do `franccino:content:apply` mostra o que foi preenchido.
2. Preencher `CONTENT_IMPORT_TOKEN` na API (só letras e números), redeploy, e enviar o recorte da Toé
   (`design/recortes/LEIA-ME.md`). Depois dos lotes, apagar a variável.
3. Conferir no preview: Corporativo → Fazenda Boa Vista (pontos na faixa e na página), Lojas (fotos), Fábrica (vídeo e
   galeria), uma peça sem descrição antes (ex.: Mesa Joey).

## 24. 08/11/2026: depois do deploy, retorno do tech lead e o que faltava do site antigo

PRs #71 e #72 mergeados (`develop` e `main`) e o deploy conferido de fora: textos das peças, lojas, Boa Vista, logos,
Fábrica e capas no preview. Com o `CONTENT_IMPORT_TOKEN` (guardado como segredo de rede da sessão, ninguém vê o valor),
os recortes do carrossel foram refeitos e enviados pela importação: as 15 peças de lançamento e mais 59 peças dos
carrosséis das coleções e dos designers, que agora seguem o padrão da home (peças juntas, com o véu).

- **Versões misturadas e serviço cinza no EasyPanel:** de fora, a API e o site passam no teste de saúde e o site devolve
  sempre a mesma versão (16 de 16). A mistura aparece na janela do deploy (o site compila ao iniciar, e o container
  antigo responde até o novo ficar pronto) e em abas abertas com o JavaScript antigo: recarregar a página depois do
  deploy. O cinza no EasyPanel não deu para ver daqui; se continuar, mandar o texto do status do serviço.
- **Corrigido no site:**
  - grade em branco ao voltar da tabela técnica (o observador da revelação não via a grade nova; agora revisa a página
    a cada mudança e revela assim que qualquer parte entra na tela);
  - Toé cortada nas miniaturas ("peça em destaque" e fotos do hover da tabela): foto em pé por posição absoluta;
  - paralaxe forte o bastante para ver (8% da altura da foto) e também nas faixas de coleções da home;
  - borda do "O" do logo; sublinhado do seletor de idioma só embaixo do "EN";
  - sala para montar: a planta salva troca as fotos pelas atuais do catálogo (as antigas tinham sumido com a troca de capas);
  - tabela técnica: peças com medida primeiro;
  - lista de orçamento: faixa areia com as peças vistas e as recomendadas;
  - rodapé: selo "uma solução Vortex" (desenho do `endosso-negativo.svg` do repositório app-vtx-tap).
- **Foto que cresce e encaixa:** agora também na miniatura da tabela técnica, no cartão dos pontos do ambiente, no caminho
  (breadcrumb) da peça para a categoria e em todo retrato de designer (lista, home, coleção e página da peça) até a página
  do designer. No preview atual as transições medidas rodaram inteiras (uma por navegação, ~800 ms); o "às vezes não
  funciona" coincidiu com as versões misturadas do deploy.
- **Inglês:** 317 peças mostravam o texto em português no `/en`. Tradução por máquina (OpenNMT/Argos, rodada fora do
  servidor) com os nomes das peças e um glossário protegidos, em `api/database/data/translations/en-2026-11-08-produtos.json`
  (`reviewed: false`, como o arquivo anterior); rota nova `POST /api/import/translations` para aplicar sem esperar deploy.
- **Site antigo, segunda parte** (`api/database/data/wordpress/2026-11-08-site-antigo-2.json`, aplicada no deploy):
  - as 10 lojas e revendas que faltavam (Porto Alegre, Móveis Modernos, Hanna Decor, Espaço Fátima Lima, Casa TMG,
    Armazém 401, Casal Design, Paux, Forma e Conforto, Franttone), com endereço, contato e posição no mapa;
  - 4 fotos de ateliê da home antiga (2560 px) na galeria da Fábrica;
  - as fotos das coleções no site antigo são as miniaturas das peças e o banner, que o preview já tem; as fotos de
    ambiente residencial ficaram de fora (o Corporativo não tem mais Residencial).
- **Scroll suave:** descartado pelo tech lead.
- **Publicado (08/11, 22h30 UTC):** PRs #73 e #74 mergeados; no preview, 22 lojas no mapa, 7 fotos na galeria da
  Fábrica e o inglês das peças aplicado pela rota `POST /api/import/translations` (amostra de 40 peças no `/en`: nenhuma
  volta para o português).

## 25. 09/11/2026: retorno do tech lead sobre o preview de 08/11

Mesma branch (`claude/francine-site-review-htegfp`). Cada item conferido num `next dev` local contra a API do preview,
com Playwright (medidas, capturas e quadros da transição).

- **Paralaxe:** funcionava no Chrome, mas a foto andava só 8% da altura na passagem inteira (quase imperceptível), e no
  Safari sem `animation-timeline` dependia de um script que só existia na home. Agora o componente `Parallax` (script,
  todos os navegadores) escreve `--parallax-shift` em cada bloco: a foto anda 14% da altura em cada sentido (escala 1.3)
  e o texto 80 px no sentido oposto. A peça em destaque anda menos (foto de estúdio, 5%).
- **Capa da Tempo cortada na home:** era a escala da paralaxe nas faixas das coleções (a arte tem texto). As coleções
  saíram da paralaxe.
- **Grade em branco ao voltar da tabela técnica (Casa):** o nó da grade voltava sem a classe `is-revealed` e ficava
  fora da observação. O `RevealObserver` observa de novo qualquer bloco sem a classe (também quando o `class` muda).
- **Foto que cresce e encaixa em todo lugar:** peça em destaque (projeto, Corporativo, Designers, Lançamentos), sugestões
  da busca do cabeçalho (peça, designer e coleção), miniaturas da lista de orçamento e da área de downloads.
- **Carrossel → página da peça (o "tranco" no fim):** a página da peça mostrava a peça sem fundo do carrossel como foto
  provisória e trocava pela foto real (com margem branca) só no fim. Agora o par usa o encaixe `cutout`: a página usa a
  própria foto (o carrossel a baixa quando o mouse passa pela peça) e as duas se misturam do começo ao fim.
- **Caminho (breadcrumb) da peça para a categoria:** anima quando a peça está na primeira página da categoria. Se a peça
  está numa página seguinte da lista, não há foto de destino na tela, e a troca é sem movimento.
- **Banner da home:** a troca não pausa mais com o mouse em cima (o banner ocupa a tela toda; era por isso que "às vezes
  não trocava"); 6 s por slide, aproximação de 8% no mesmo tempo; no lugar do traço embaixo do título, uma barra por
  slide que enche no tempo dele (clicar leva ao slide).
- **Clientes (Corporativo e Projetos):** faixa em loop contínuo, para no hover; logos em preto e branco com a cor no
  hover, todas com o mesmo peso visual (`logoBox`). As 6 logos foram recortadas (sem fundo nem margem; a da Clara, que
  era clara em fundo verde, ficou verde) e reenviadas pela importação. Cyrela e Botânico Shopping seguem sem logo (nome).
- **Selo Vortex:** a regra `.site-footer a` (inline-block) deixava o selo no topo da área de toque; agora alinhado.
- **Lojas na home:** as lojas mostram a foto também ali.
- **Fábrica:** o vídeo com capa não mostra mais o nosso botão de play (a capa já tem o desenho).
- **"+" no card:** no hover, o "+" no canto da foto põe a peça na lista sem abrir a página. Ao adicionar (card, tabela,
  destaque ou página da peça), a foto vira um quadradinho que voa até o ícone da lista, que pulsa quando ela chega
  (`lib/ui/fly-to-quote.ts`).
- **Etiqueta "Lançamentos":** fica como está (o tech lead acha que não precisa voltar).

## 26. 09/11/2026 (tarde): segundo retorno do dia

- **Busca do cabeçalho como a tabela técnica:** cada peça sugerida mostra foto, nome e categoria, linha, designer e
  medida, e as fotos se abrem ao lado do ponteiro no hover (`RowPeek` passou a servir à lista da busca). A ação da
  busca pede o detalhe das peças sugeridas; sem ele, a linha sai só com foto e nome. O clique faz a foto crescer: a lista
  some no mesmo quadro em que a página nova entra (o cabeçalho não desmonta, e sem isso não havia foto de origem).
- **Esteiras ("Peças que você viu", "Recomendadas", da mesma linha, relacionadas, do designer, carrossel e ambiente):**
  cada uma com o próprio nome na transição (`ProductRail scope`, `ProductPlate morphScope`). A mesma peça em duas
  esteiras dava dois nomes iguais, e a transição falhava na ida (na volta funcionava).
- **Sala para montar:** a foto e o nome de cada peça da biblioteca abrem a página da peça, com a foto que cresce; o "+"
  continua pondo na planta. **Lista de orçamento:** o nome também abre a peça com a foto que cresce.
- **Coleções e designers no mesmo formato:** carrossel (quando cabe) e, embaixo, grade e tabela técnica com a barra do
  catálogo (`PiecesSection`, troca no navegador; as páginas seguem estáticas). Na Avito, por exemplo, só havia o
  carrossel. Lançamento já tinha a barra.
- **Designer na coleção:** retrato com no máximo 168 px, mesmo sozinho (ocupava a coluna e deixava o texto com vão).
- **Coleções (índice):** sem a faixa branca entre a última linha e o rodapé.
- **Banner das páginas pelo menu:** sobe de leve e encaixa com fade (650 ms) quando a página abre sem a foto que cresce
  (`is-arriving` no `MorphImage` de destino).
- **Favicon:** F da logo em preto num quadrado branco de cantos arredondados (`src/app/icon.svg`, `favicon.ico`,
  `apple-icon.png`).
- **Volta da página da peça com outra foto:** a foto do palco é sempre a da transição; trocada a foto na galeria, a volta
  encolhe a foto que está à vista até o card (sair e voltar de novo mostra a capa).
- **Capas na diagonal para a esquerda, segunda revisão:** "virada para a esquerda" = a frente da peça voltada para a
  esquerda da foto (o encosto fica à direita; nas mesas, bancos e aparadores, a ponta direita mais perto). A revisão a olho
  em miniatura errava o lado. Lista `api/database/data/covers/2026-11-09-diagonal-esquerda-4.json` (11 peças: cadeiras
  com a vista de trás como capa, viradas para a direita e mesas de frente), aplicada no deploy; a capa antiga passa a ficar
  na galeria (`franccino:covers:apply`). A medida automática da direção serve nas cadeiras (lado do encosto), mas
  erra nas peças compridas (a sombra no chão engana o lado do pé mais perto): nelas, só a conferência a olho vale.
  Espelhadas pela importação, com o ok do tech lead e a foto original na galeria: Mesa lateral Petra, Rack Coda e
  Poltrona Tereré. Banco Hera, Mesa de jantar Minas, Sofá Mumbai e Sofá Snodo chegaram a ser espelhados por engano da
  medida (já estavam virados para a esquerda) e voltaram à capa original no mesmo dia. Sem foto para a esquerda e
  assimétricas (o espelho mostraria uma configuração que não existe), à espera de foto nova da Franccino: Mesa de centro
  Kit, Buffet Bloco e Sofá Nu.
- **Troca de página nas listas:** "Anterior" e "Próxima" também na barra de cima, lado a lado logo depois da contagem
  (`Pagination position="top"`); a lista nova entra peça por peça (a seção remonta pela página) e, quando o clique foi
  na paginação de baixo, a página rola suave até o começo da lista (`PageScroll`, `[data-page-anchor]`). Vale no
  catálogo e nos downloads.
- **Filtro sem recarregar:** "Aplicar" (designer no catálogo; linha, busca e área nos downloads) troca só a lista, pelo
  roteador e sem rolar (`FilterForm`); a lista remonta e as peças entram de novo com a revelação. Sem JavaScript, o
  formulário GET continua funcionando.
- **"Peças que você viu" no catálogo:** o mesmo respiro em cima e embaixo (saiu a regra que zerava o de cima).
- **"Outros projetos", "Outras coleções" e "Outros designers":** a foto cresce até o topo da página aberta e volta
  (`CardRail` com `morph`).
- **Troca de foto na página da peça:** fade cruzado; a foto anterior fica por cima e some quando a nova carrega
  (`gallery__leaving` no `ProductStage`), sem desmontar a foto da transição de abrir e voltar.
- **Filtro de designer:** ao passar o mouse num nome da lista aberta, o retrato do designer flutua ao lado da lista
  (em preto e branco, como nas páginas de designer), como as fotos da tabela técnica (`SelectOption.image`,
  `RowPeek beside`).
- **Faixa da Fábrica na home → página da Fábrica:** a foto cresce até o banner e volta (`morphName('page', 'factory')`).
  Durante a transição a foto da faixa deixa de ser fixa (`:active-view-transition`), para o movimento partir do recorte
  à vista.
- **Logo:** recarrega a página inicial e abre no topo, sempre (link comum, `data-no-motion`), sem a foto que volta.
- **Banner da home com fotos dos projetos:** a importação aceita `target=banner` (`key` = posição no carrossel, 1 a n).
  Depois do deploy, as três fotos (Clara Arte 2042, Kûara 2046 e Boa Vista 1721, todas com 2560 px) entram nos três
  banners por ela.

### 26.0 Complemento (09/11, noite)

- **Painel:** favicon com o F claro no fundo escuro, o contrário do site (`api/public/favicon-panel.svg`, `favicon.ico`,
  `->favicon()` no `AdminPanelProvider`).
- **Lojas na home:** cada loja ganhou o "Ver no mapa", como na página Lojas.
- **Tabela técnica nas listas:** as fotos do hover saíam longe do ponteiro (no topo e no fim da página). A animação de
  entrada da lista ficava presa no fim (`both`) e o `transform` dela virava a referência do `position: fixed` da prévia;
  agora a animação não fica depois do fim (`backwards`). Na home e na busca já funcionava (sem essa animação).
- **Carrossel nas coleções e designers grandes:** a Tempo (15 peças) ficava sem carrossel, que ia só até 12. Agora aparece
  a partir de 2 peças e mostra até 24 (`carouselPieces`); a grade embaixo continua com todas.

### 26.1 Deploy de 09/11: duas versões do site no ar

Depois do merge do #76, o preview passou a servir duas versões do site ao mesmo tempo: o mesmo arquivo de script responde
200 num minuto e 404 no seguinte (mesmo `buildId`, pedaços diferentes). Uma página de uma versão pede scripts da outra, a
parte interativa não carrega (banner parado, sem as barras) e às vezes aparece a tela "Algo deu errado". A causa está no
EasyPanel (dois containers do serviço do site respondendo pelo mesmo domínio), não no código. Paliativo no site: ao
falhar o carregamento de um script, a página recarrega uma vez (`lib/ui/chunk-reload.ts`, nas telas de erro).

### 26.2 Próximo passo: auditoria do Drive (pedido do tech lead, para quando o resto terminar)

Usar a planilha "Auditoria_Drive_Site_Franccino.xlsx" (532 arquivos, 518 "Usar"). Caminho combinado em 08/11: o tech lead
gera um token de acesso só de leitura do Drive no OAuth Playground do Google (`drive.readonly`, vale cerca de 1 hora) e o
entrega pelo formulário seguro da sessão (`request_credential`, host `www.googleapis.com`); a sessão baixa os arquivos
marcados "Usar" e envia pela importação em massa (`design/recortes/LEIA-ME.md`), sem passar pelo repositório nem pelo painel.

## 27. 12/11/2026: revisão da Franccino ("Revisão Novo website", 29 itens)

Branch `claude/banner-cover-images-vcdpmb`, PR #80 para a `develop`. Decisões tomadas por padrão (o tech lead pode
mudar): menu "Produtos" com as abas Área interna e Área externa em cima (exemplo 2 do PDF); "Ver mais" traz 24 peças
por vez, 3 vezes, e depois um link para a página seguinte; todo download pede o cadastro.

- **Bloco 1 (visual e textos):** paralaxe removida do site inteiro; carrossel mais arrumado (círculo de arrastar menor,
  a peça do centro sempre a maior, peças largas e altas na mesma medida visual); categorias do menu em ordem
  alfabética com "Ver todos"; "Lista de desejos" (ícone de sacola) e envio "por e-mail à equipe de vendas" ou pelo
  WhatsApp; o cabeçalho some ao rolar para baixo e volta ao subir; botão "Topo" no rodapé; Área do Profissional
  (`/pt/area-do-profissional`, com 301 do `/pt/downloads`); designers sem a peça em destaque, retrato colorido no
  hover; logos dos clientes no mesmo peso; títulos das páginas legais sem repetição.
- **Bloco 2:** menu Produtos (Área interna e externa); "Ver mais" na grade (a tabela técnica continua paginada);
  peça em destaque escolhida no painel em cada página (Páginas → "Peça em destaque"; migration
  `2026_11_12_100000`), sem a peça automática; páginas novas **Tire suas dúvidas** (`/pt/tire-suas-duvidas`) e **Seja um
  parceiro** (`/pt/seja-um-parceiro`, formulário de parceria), com o texto pelo painel (migration `2026_11_12_110000`);
  banner de campanha: com um banner no período (`starts_at`/`ends_at`), só ele aparece, e o agendador revalida o site
  no início e no fim.
- **Bloco 3:**
  - **Cadastro antes do download** (Boca do Lobo): perfil, nome, sobrenome, e-mail, interesse e telefone opcionais,
    aceite da privacidade. O navegador guarda o token; sem ele, a API recusa o link (`422`). Tabela
    `download_leads` (retenção de 730 dias, `RETENTION_DOWNLOAD_LEADS_DAYS`); no painel, "Quem baixou" e "Perfil" no
    registro de downloads.
  - **"Integre ao seu projeto"** na peça: um botão por programa (SketchUp `.skp` e Revit `.rfa` como "Bloco 3D",
    AutoCAD `.dwg`/`.dxf` como "Bloco 2D", em Arquivos da peça) e o caminho para a Área do Profissional.
  - **Medidas com intervalo** (largura, profundidade e altura "até", no painel) e setas por medida.
  - **Ambientes** (Produtos → Geral → Ambientes) e o filtro "Ambiente" no catálogo (some enquanto nenhuma peça tiver
    ambiente).
  - **Variações** (Produtos → Geral → Variações): ligar numa peça mostra nas duas.
  - **Vista de cima** (Produtos → Mídia e 3D): na sala para montar, entra no lugar da foto.
  - Migrations `2026_11_12_120000` e `2026_11_12_130000`; `docs/api.md` e `docs/data-model.md` atualizados.
- **Bloco 4 (prontos para ligar, dependem das contas):** GA4 pelo Tag Manager; AdOpt pelo modelo dela no Tag Manager,
  ligada com `NEXT_PUBLIC_CONSENT_PROVIDER=adopt` (o aviso do site some e o Consent Mode nasce negado); newsletter:
  exportação do painel até confirmar a ferramenta (Zoho?) e a chave; saúde do site com UptimeRobot. Passo a passo em
  `docs/runbook-deploy.md`, seção "Cookies, Analytics, marketing e monitoramento".
- **Verificação:** site com lint, typecheck e 443 testes; API com Pint (Pest e Larastan só no CI: PHP 8.3 aqui).

### 27.1 Pendências

- Da Franccino: o conteúdo das páginas Tire suas dúvidas e Seja um parceiro; ambientes, variações e vistas de cima
  das peças; os arquivos de bloco por programa; as contas do Tag Manager, GA4 e AdOpt; confirmar a ferramenta de
  marketing; o slogan; quem decide o lugar das abas do menu e a grade dos designers (Marcelo); o que é a "Coleção
  Franccino".
- Do tech lead: rodar `php artisan migrate` (vai no deploy) e conferir o cadastro do download no preview.
- A auditoria do Drive continua à espera do link das pastas (seção 26.2).

## 28. 12/11/2026 (tarde): segundo retorno do dia e o que faltava do PDF

Branch `claude/banner-cover-images-vcdpmb`, recriada da `develop` depois do merge do #80 e do #81.

- **PDF, o que tinha ficado para trás:**
  - **Slogan (item 1):** o banner sem texto no painel mostra "Feito para permanecer" (a primeira opção do PDF), com
    "Móveis de design autoral" na linha de apoio. O título e a linha de cada banner continuam editáveis em Banners.
  - **Corporativo na home (item 4):** todos os nomes no mesmo tamanho e à mesma distância da borda de baixo.
  - **Ambientes (item 8):** a lista do PDF (Varanda e jardim, Sala de jantar, Living, Quarto, Escritório). Ainda não
    havia peça com ambiente, então nada mudou de dado.
  - "Adicionar ao orçamento" que tinha sobrado virou "Adicionar à lista de desejos".
- **Carrosséis:** dão a volta (a partir de 3 peças), começam na primeira peça no centro e andam sozinhos (4,5 s por
  peça; param com o mouse em cima, com o foco do teclado e fora da tela). A volta da página da peça cai na peça que
  estava no centro (guardada por página na sessão). O encaixe até a página da peça: a caixa do movimento no carrossel
  tem o tamanho da capa (com o recorte no meio) e, na página, a foto ocupa a caixa da proporção dela (`--stage-ratio`);
  o recorte vira a capa no primeiro terço e o resto é só a foto encaixando, sem fade no fim.
- **Filtros nas listagens:** categoria (com a foto de uma peça quando a categoria não tem capa), ambiente, coleção e
  designer, todos com a foto flutuando no hover. A barra presa no topo sobe e desce junto com o cabeçalho
  (`--header-offset`).
- **API:** o `GET /categories` mandava, a partir do segundo item, a forma do detalhe sem `product_count` (a coleção
  passava o índice como "detalhe"). Corrigido, com teste.
- **Animações:** a volta da peça aberta por um ponto do ambiente reabre o cartão do ponto e a foto encolhe até ele;
  durante a foto que cresce nenhuma foto mostra o tom bege de carregamento; o cabeçalho tem camada própria no movimento e
  fica sempre por cima; as duas primeiras coleções também abrem em cortina; o texto do banner que se repete nos slides
  entra uma vez só.
- **Projeto:** "Peça em destaque" no painel (Projetos), migration `2026_11_12_140000`. Sem escolha, a primeira peça dos
  pontos do ambiente ou a primeira do projeto (nunca uma peça de fora). Tamanho compacto, como nas outras páginas.
- **Conteúdo:**
  - Política de cookies e "Tire suas dúvidas" com texto inicial (migration `2026_11_12_150000`, só onde a página estava
    vazia; a Franccino revisa no painel). O FAQ não promete prazo, preço nem garantia.
  - Aviso de cookies sempre na primeira visita: Aceitar todos, Recusar e Personalizar (necessários, análise,
    marketing), com "Preferências de cookies" no rodapé. A versão da política mudou, então todos veem o aviso de novo.
  - Mapa do site em ordem alfabética (seções e itens), com as categorias de cada área.
  - Favicon do painel: o endereço saía com `http://` numa página `https://` e o navegador bloqueava.
  - "Ver no mapa" nas lojas da home: estava dentro do bloco que só aparece na página Lojas.
  - Setas das medidas com 16 px (a regra do desenho as deixava com 360 px).
- **Lista de desejos por link:** `POST /quote-lists` e `GET /quote-lists/{code}` (migration `2026_11_12_160000`,
  tabela `quote_lists`, validade `QUOTE_LIST_DAYS`, padrão 90 dias). O WhatsApp manda um link curto
  (`/pt/lista/{código}`) no lugar das linhas; "Copiar link da lista"; o pedido por e-mail guarda a lista com a mensagem
  e o e-mail da equipe leva o botão "Ver a lista com as fotos". A página da lista mostra foto, quantidade, acabamentos e
  observação, com "Adicionar à minha lista". No painel: Relacionamento → Listas de desejos.

### 28.1 Depois do deploy

- As migrations rodam no deploy. Conferir no painel: Projetos → Peça em destaque; Páginas → Política de cookies e
  Tire suas dúvidas (revisar o texto); Relacionamento → Listas de desejos.
- Marcar ambientes nas peças (Produtos → Geral → Ambientes) para o filtro aparecer.

## 29. 12/11/2026 (noite): auditoria do Drive pronta para enviar

Pedido do Pedro Ivo: subir o que a auditoria do Drive marcou como "Usar", principalmente os blocos 3D e 2D (a
Franccino pergunta todo dia). Branch `claude/banner-cover-images-vcdpmb`.

- **API:** `POST /api/import/files` grava um arquivo técnico (bloco 3D/2D, ficha, catálogo) de peça, designer ou
  lançamento, publicado, no disco privado; o mesmo nome de arquivo no mesmo dono troca o arquivo. `/api/import/media`
  ganhou os destinos `designer`, `collection`, `launch` e `page` (galeria da Fábrica) e ignora a mesma `source` de novo.
  O limite do arquivo técnico subiu de 50 para 200 MB (o bloco da Poltrona Noa tem 188 MB), com o PHP em 210M.
- **Site:** "Integre ao seu projeto" agrupa por programa; com várias versões (o Sofá Noa tem 15 blocos SketchUp), o
  nome do programa fica em cima e cada botão mostra a versão.
- **Lote:** `design/drive/2026-11-12-auditoria.json` (255 arquivos: 53 blocos de 12 peças, 83 fotos de galeria de
  peça, 56 da Fábrica, 46 de projetos e 17 de coleções) e `design/drive/importar.py`, que baixa do Drive e envia.
  O que ficou fora do lote e por quê: `design/drive/LEIA-ME.md`.
- **Não enviado ainda:** a sessão não tem os tokens do Drive nem da importação, e token não se cola no chat.

### 29.1 Para rodar o envio

1. Merge do PR na `develop` e na `main`, e o deploy (a rota nova e o limite de 200 MB precisam estar no ar).
2. Gerar o token do Drive no OAuth Playground (`drive.readonly`, passo a passo em `design/drive/LEIA-ME.md`) e pôr
   `GOOGLE_DRIVE_TOKEN` e `CONTENT_IMPORT_TOKEN` nas configurações do ambiente da sessão. Abrir uma sessão nova e pedir
   para rodar `design/drive/importar.py`: primeiro `--so files` (os blocos), depois `--so media`.

### 29.2 13/11/2026: o envio feito e o que ficou para a Franccino

Com os tokens no ambiente da sessão (`GOOGLE_DRIVE_TOKEN` e `CONTENT_IMPORT_TOKEN`), o lote foi enviado ao preview:

- **Blocos:** os 53 blocos 3D e 2D (12 peças das linhas ARP, Adhara e Noa).
- **Fotos do lote:** as 202. As 56 da Fábrica em HEIC passaram pelo Pillow com `pillow-heif` (o ImageMagick da sessão não lê o
  HEIC do iPhone); `importar.py` usa o Pillow quando ele está instalado.
- **Decisões do tech lead (13/11):**
  - as imagens com cara de IA sobem;
  - no Clara Arte, só as versões editadas (`replaces` troca a foto e mantém a posição);
  - os 48 trechos brutos de vídeo ficam de fora.
- **PRs #86 e #87:**
  - vídeo em projeto e coleção (`video` e `video_poster`);
  - filme como bloco Vídeo de página;
  - galeria com legenda na página;
  - assinatura (logo) do designer;
  - `new_products` no `content:apply`, com a lista `2026-11-13-drive.json`: 11 peças do site antigo, publicadas com
    área e categoria deduzidas, e o texto do Clara Arte.
- **Também no preview:**
  - os filmes do Clara Arte (60 MB) e do Manifesto TEMPO (46 MB);
  - o filme novo da marcenaria (86 MB), que não é o do YouTube; os dois ficam na Fábrica;
  - na Fábrica, as galerias "Peças em produção" (12 fotos) e "Lojas e ambientes" (11) e a foto dos sócios;
  - 6 RAW da Mesa Polux;
  - 4 imagens de IA da Mesa Joey e da Poltrona Pinot;
  - a Pitá sem braço cinza (das 23 "outro ângulo", 22 já estavam no site, na versão certa da peça);
  - as 12 assinaturas dos designers, recortadas das faixas do site antigo.
- **Correção de 13/11:** o upload de MP4 em projeto e coleção dava 500. A conversão `lqip` (síncrona) tentava tirar um
  quadro do vídeo. `HasImageConversions` não gera tamanhos para vídeo.
- **PDF para a Franccino**, entregue ao Pedro Ivo (não está no repositório):
  - 36 peças novas, a cadastrar com os dados deles;
  - o que falta nas 11 peças do site antigo;
  - 7 fotos de peça sem dono nas pastas dos designers;
  - os catálogos do Clara Arte;
  - os pedidos de lojas do texto do Clara Arte;
  - o filme novo no YouTube.

## 30. 13/11/2026: retorno do tech lead sobre o preview (16 pontos)

PRs [#90](https://github.com/PPP-Group/Franccino/pull/90) (para a `develop`) e [#91](https://github.com/PPP-Group/Franccino/pull/91)
(para a `main`). Branch `claude/banner-cover-images-vcdpmb`.

- **Grade e tabela técnica:** a troca é no navegador, sem ir ao servidor (antes, às vezes recarregava, mais com filtro).
  A página já vem com as duas vistas; o endereço muda por `history.replaceState` (`ViewToggle`, `CatalogViewProvider`,
  `ByView`). Vale no catálogo e nos lançamentos.
- **Galerias:** no projeto e na Fábrica, as primeiras fotos e "Ver mais"; aberta, o "Ver menos" fica preso ao pé da tela
  (`ShowMore`). Na coleção, as peças vêm logo depois da introdução; embaixo do texto, 3 miniaturas e "Ver imagens", que
  abre a galeria inteira numa janela (`GalleryDialog`); o vídeo vai para depois das peças.
- **FAQ** no desenho do site (perguntas numeradas, "Ainda com dúvidas?" ao lado). **Cookies:** um link só no rodapé; as
  preferências ficam dentro da página Política de cookies (migration `2026_11_13_100000` troca a frase do texto).
- **Área do Profissional:** o layout da tabela técnica (fotos no hover, foto que cresce, "+"); na peça, o link leva à
  Área do Profissional já filtrada por ela; várias versões no mesmo formato viram um link só ("SKP (15 versões)").
- **Filtros:** a foto do hover na proporção dela (coleção deitada, retrato em pé). **Retrato do designer:** sem o fundo
  bege no destino da animação.
- **Medidas:** 81 peças com a medida do site antigo (`api/database/data/wordpress/2026-11-13-medidas.json`, aplicada no
  deploy; só preenche peça sem medida) e o campo "Diâmetro até" no painel. Continuam sem medida 19 peças que nem o site
  antigo tem (ex.: Sofá Noa, Sofá Antônio, Sofá Majestic, Sofá Pinot Square, Mesa de centro Noa redonda).
- **Sala para montar:** a peça sem medida aparece na busca, com "Medidas a confirmar", em vez de sumir (o Sofá Noa "não
  existia" por isso). Nenhuma peça tem vista de cima cadastrada ainda; o caminho no código está pronto.
- **Importação:** `POST /api/import/media/remove` tira fotos de um registro (`docs/api.md`). O limite da biblioteca de
  mídia subiu para 200 MB: era ele que dava 500 no envio dos filmes do Clara Arte e do Manifesto TEMPO.
- **Fotos em produto errado (do lote do Drive de 13/11):** a planilha ligava a pasta de uma peça a um produto só, e fotos
  de versões irmãs entraram no produto errado ("com braço" no "sem braço", Noa quadrada na redonda, Samburá individual no
  duplo, Barcelona sem encosto no com encosto e outras). Todas já existiam, iguais, no produto certo: saem do errado.
  Junto, as fotos repetidas dentro do mesmo produto e as 3 cópias antigas do começo da galeria do Clara Arte. São 70
  fotos em 25 registros (lista em `remover.json` na área temporária da sessão), removidas pela rota nova depois do deploy.
- **Capas:** revisadas as 338 peças com mais de uma foto. Só duas fugiam da regra: Mesa de cabeceira Xove (capa de
  perfil) e Sofá Dara Indoor (diagonal virada para a direita). Lista `api/database/data/covers/2026-11-13-diagonal-esquerda-5.json`.
- **Respostas de dados (sem mudança de código):**
  - arquivos com a mesma extensão numa peça são versões diferentes (tamanhos e configurações), não duplicados;
  - Estante Bloco e Sofá Pinot Square não têm foto no site antigo nem no Drive: despublicar ou pedir as fotos;
  - Acabamentos vazio: não há lista de acabamentos no Drive "Site Franccino" nem no site antigo (PPP-23);
  - o 3D da página da peça precisa de GLB. Os blocos SketchUp e AutoCAD não abrem no navegador, e converter formato
    está fora do escopo. Só a Cadeira Marcela tem GLB, e o "Produto de Teste" publicado no preview deve ser apagado.

### 30.1 Depois do deploy (13/11, conferido)

- No ar: os filmes do Clara Arte e do Manifesto TEMPO, as capas novas da Xove e do Sofá Dara Indoor e as medidas das 81
  peças (conferido pela API do preview).
- **Falta tirar as 70 fotos** (`design/drive/2026-11-13-remover.json`, comando em `design/drive/LEIA-ME.md`): a
  verificação de segurança da sessão bloqueou a remoção no preview. Roda com o ok do tech lead, numa máquina com o
  `CONTENT_IMPORT_TOKEN`, ou numa sessão com a permissão liberada.
- Apagar o "Produto de Teste" publicado no preview (painel).

### 30.2 13/11/2026 (tarde): remoções, Produto de Teste, blocos que faltavam, acabamentos e 3D

- **Remoções aprovadas e feitas:** as 70 fotos de `design/drive/2026-11-13-remover.json` saíram do preview.
- **Produto de Teste:** a migration `2026_11_13_110000_remove_test_product` o tira do ar no deploy. A exclusão é
  reversível (soft delete) e só pega a peça com esse nome e esse endereço.
- **Blocos que faltavam:** o Drive "Site Franccino" tem 410 blocos (250 SketchUp, 159 AutoCAD, 1 DXF), quase todos
  enviados em 16/10, e o lote de 12/11 levou só 53. Os outros estão em `design/drive/2026-11-13-blocos.json`: 324
  arquivos. A peça vem da planilha de dados dos produtos ("_DADOS DOS PRODUTOS EXTRAIDOS DO SITE"), e o com e sem braço
  se separa pelo código do nome do arquivo (C-BR, S-BR). A pasta "POLTRONA MAJESTIC" tem os 16 módulos do Sofá Majestic.
  Ficaram de fora 33 arquivos de peças que não estão no site e 3 da Melina Casa na pasta da Giardini. Enviados 323
  (conferidos pela API: os títulos no ar batem com a lista); o SketchUp do Balanço Pina (258 MB) passa do limite de 200 MB
  e foi pedido mais leve no PDF.
- **Acabamentos:** não há mostruário em nenhum dos 5.667 arquivos do Drive "Site Franccino", nem no outro Drive
  compartilhado. Os textos das peças só dizem "conforme mostruário Franccino". O pedido entrou no PDF para a Franccino.
- **3D:** o navegador não abre SketchUp nem AutoCAD. O SDK da Trimble não tem versão para Linux. A OpenSKP (MIT, lê
  SketchUp e exporta glTF) é a saída; instalá-la nesta sessão foi bloqueado pela verificação de segurança e precisa do
  ok do tech lead. O AutoCAD aqui é desenho 2D: não serve para o visualizador 3D.
- **PDF para a Franccino** ("O que precisamos para terminar o site", 13/11): reúne o PDF da manhã e todas as
  pendências com eles (acabamentos, medidas, fotos, blocos, peças novas, textos, dados dos filtros, Clara Arte, vídeos,
  contas e decisões). Entregue ao Pedro Ivo; não está no repositório.

### 30.3 13/11/2026 (noite): 3D a partir dos blocos SketchUp, página do projeto e sala

- **3D:** o OpenSKP foi instalado com o ok do tech lead. A importação aceita o GLB da peça (`collection=model_3d`, PR
  [#94](https://github.com/PPP-Group/Franccino/pull/94)). O processo está em `design/3d/LEIA-ME.md`.
  - A 1ª conversão (119 de 154 peças) saiu toda branca e não foi enviada. O conversor clareava as cores para um tom
    neutro, e o OpenSKP perdia o material dos componentes.
  - O conversor novo mantém a cor de cada material do arquivo, com a cor em linear, e o patch do OpenSKP lê o material
    do componente.
  - Conferido em 11 peças contra a miniatura que o próprio SketchUp grava no arquivo: Chaise Coce bege com alumínio e
    rodas pretas, Sofá Antonio cinza com base escura, Sofá Majestic com pés pretos.
  - Vários blocos da Franccino não têm material nenhum (Banco Dublin, Escrivaninha Pampulha, Mesa lateral Eros, Mesa de
    jantar Noa): no SketchUp eles também aparecem brancos. Nenhum dos arquivos conferidos tem textura.
  - **Falta:** rodar a conversão nova, que precisa de um token novo do Drive (o anterior expirou), e enviar os GLB.
- **Página do projeto:** o resumo aparecia em destaque mesmo quando o texto já o trazia no meio. No Clara Arte, ele é o
  3º parágrafo. Agora o resumo some sempre que o texto já o traz (`distinctLead`).
- **Sala para montar:** o código atual acha o Sofá Noa na busca ("Medidas a confirmar"), conferido num `next dev` contra
  a API do preview. Se o preview não mostra, a aba aberta está com a versão anterior do site: recarregar a página depois
  do deploy.

### 30.4 13/11/2026 (noite): 3D no ar, GLB para baixar, filtros e medidas

- **Conversão feita** com o token do Drive que o tech lead mandou na conversa: o valor salvo no ambiente continuava o
  antigo, e nem a sessão nem um subagente remoto conseguiam ler o novo. A cópia foi apagada no fim. Como o token também
  trazia o refresh token, com acesso ao Drive inteiro, o tech lead deve revogar o acesso do OAuth Playground na conta
  Google.
- **3D no preview:** 126 de 154 peças têm o modelo 3D (`model_3d`), com as cores e texturas do arquivo. As peças com
  textura (Aparador Xove, Banqueta Apruma, Cadeira Dara) pedem o Pillow no venv.
- **Não entraram:**
  - 7 blocos que o OpenSKP não abre, de formato antigo (Banco ARP, Banco Coda, Banqueta Júlia, Buffet Twin, Cadeira
    Lorena, Cadeira Páglia, Mesa de centro Irene);
  - 2 SketchUp acima de 150 MB (Balanço Pina, Poltrona Noa);
  - 8 GLB acima de 20 MB (Banqueta Dara, Cadeira Melina sem braço, Cadeira Noa, Poltrona Caeté, Poltrona Irani, Sofá
    Adhara, Sofá Snodo, Sofá Sol), que pedem otimização (simplificar a malha);
  - 11 blocos cujo tamanho não bate com a peça, com objetos a mais ou outra versão (ex.: Cadeira Toé com 6,7 m, Mesa
    Polux com 9,1 m). Esses foram pedidos à Franccino no PDF.
- **GLB para baixar:** os 126 também viraram arquivo da peça ("Modelo 3D (GLB)", tipo `block_3d`). "Integre ao seu
  projeto" ganhou o GLB como programa.
- **Área do Profissional:** filtro "Tipo de arquivo" (`GET /downloads?format=`, com `meta.formats`). PR
  [#96](https://github.com/PPP-Group/Franccino/pull/96).
- **Filtro de categoria:** `GET /categories` manda a capa da primeira peça quando a categoria não tem capa no painel
  (`CategorySampleCovers`, a mesma regra de `GET /areas/{key}`).
- **Medidas a partir dos blocos:** como dado do site, não servem. Em 94 peças com medida cadastrada, só 29 batem: o
  bloco costuma ser outra versão ou trazer objetos a mais. Das 19 peças sem medida, 6 têm bloco (Sofá Antônio, Majestic,
  Noa e Boto, Sofá Pinot Square e Mesa de centro Noa redonda). Elas foram medidas versão por versão e entraram no PDF
  para a Franccino confirmar. As outras 13 não têm arquivo nenhum.
- **PDF final para a Franccino** ("O que precisamos para terminar o site", 13/11, 13 páginas), entregue ao Pedro Ivo.
  Ele inclui as medidas para confirmar e a situação do 3D.

### 30.5 13/11/2026 (noite): acabamentos genéricos, revisão do 3D e GitHub limpo

- **Revisão do 3D peça por peça** (render × capa, folhas na área temporária):
  - a forma bate em quase todas;
  - cerca de 2/3 dos blocos da Franccino não têm material (são brancos no próprio SketchUp);
  - onde há cor, é a do modelador, não a do acabamento real (ex.: Cadeira Arp rosa na foto e marrom no arquivo).
- **Erro da conversão corrigido:** Sofá Noa, Antônio e Majestic estavam com o pufe (o arquivo escolhido era o módulo).
  `design/3d/escolha.json` passou a apontar o sofá inteiro (INTEIRO 2 ASS). Convertidos de novo com um token novo do
  Drive (o Noa quantizado, 16 MB) e enviados: o 3D e o "Modelo 3D (GLB)" para baixar (mesmo nome de arquivo, trocou o
  do pufe). A cópia do token foi apagada; com isso, 131 peças têm 3D.
- **Acabamentos genéricos (teste pedido pelo tech lead):** `design/3d/acabamento.py` aplica madeira, couro e trama de
  tecido da Poly Haven (CC0), mais alumínio e borracha, pelas cores do arquivo (mapas em `design/3d/acabamentos/`).
  - O acabamento vai na malha original, e as repetições (a trama da palhinha) ficam; sem isso, o arquivo passava de 150 MB.
  - No preview, com o 3D acabado: Chaise Coce, Cadeira Arreda, Cadeira Aura, Cadeira Brisa com braço e Banco Adhara.
  - Página Acabamentos: 6 acabamentos "(exemplo)" com amostra (madeira clara, madeira escura, linho cru, couro caramelo,
    trama natural, alumínio), ligados a essas 5 peças, pela rota nova `POST /api/import/finishes` (PR #99). Saem quando
    o mostruário real chegar (mesmo código, `EX-…`, ou apagando no painel).
- **GLB pesados:** a quantização (`KHR_mesh_quantization`, lida pelo visualizador sem decodificador extra) trouxe a
  Cadeira Melina sem braço e a Banqueta Dara para menos de 20 MB. `design/3d/simplificar.py` (solda os vértices e
  reduz a malha a cerca de 400 mil faces, mantendo as repetições) levou mais 4: Cadeira Noa, Poltrona Caeté, Poltrona
  Irani e Sofá Adhara, todas conferidas contra o original. Com os 3 sofás refeitos, **135 peças têm 3D**. Ficaram de
  fora: Sofá Snodo (o arquivo traz uma figura humana de escala, já pedido à Franccino) e Sofá Sol (a malha do arquivo
  quebra na simplificação; pede o arquivo mais leve ou ajuste no SketchUp).
- **GitHub:** PRs #96 a #98 mergeados (filtros, GLB para baixar, Next.js 16.4.5 com correções de segurança e pacotes da
  API). O #47 (ESLint 10) fica de fora: os plugins do Next.js ainda não suportam; o Dependabot foi mandado ignorar
  essa versão major.
- **Revalidação do site:** a mudança do painel ou da importação aparece na primeira visita (`revalidateTag` com
  `{ expire: 0 }`).

### 30.6 13/11/2026 (noite): Linear revisado e planilha para a Franccino

- **Linear** (visível para o cliente, texto neutro):
  - **novos, já feitos:** PPP-134 (3D a partir dos blocos SketchUp, 135 peças), PPP-135 (conteúdo do Drive no site) e
    PPP-136 (retorno de 13/11, 16 pontos);
  - **PPP-133** virou "Pendências da Franccino para terminar o site": a lista inteira do PDF de 13/11, em 10 grupos
    (acabamentos, medidas, fotos, blocos, peças, filtros, textos, projetos e vídeos, contas, decisões). Ela bloqueia
    PPP-23, 44, 83, 84, 87, 127 e 130;
  - **fechados:** PPP-62 (relatório entregue: o PDF de 13/11) e PPP-127 (a parte do código; as fotos em alta ficam no
    PPP-133);
  - **importador de planilha:** PPP-28 decidido (sem importador no painel; planilhas entram pela importação em massa da
    equipe) e PPP-63 cancelado. O tech lead pode reabrir;
  - **PPP-56** virou "Enviar à Franccino a planilha para preencher os dados que faltam";
  - comentários de estado em PPP-23, 43, 77 (3D pronto para o teste em celular), 83, 84 e 130.
- **Planilha para a Franccino** ("Franccino - dados que faltam no catalogo (13-11).xlsx"), entregue ao Pedro Ivo, não está
  no repositório. Abas: como preencher, peças novas (36), peças do site antigo (11), medidas (19 peças; nas 6 com bloco,
  a medida do bloco para confirmar), descrições (21), ambientes e variações (as 399 peças) e acabamentos. Volta
  preenchida e entra pela importação em massa (`new_products` do `content:apply`, `/api/import/finishes` e o painel).

### 30.7 13/11/2026 (noite): filtros ligados, arquivos da peça e acesso aos Acabamentos

- **Filtros ligados entre si:** a contagem de cada opção leva em conta os outros filtros escolhidos, na hora, antes do
  "Aplicar" (com "Aparadores e buffets", as coleções sem aparador mostram 0 e ficam apagadas). A API manda em
  `GET /products/facets` as chaves de cada peça (`products`, `docs/api.md`) e o site cruza no navegador
  (`lib/catalog/facets.ts`, `FacetFilters`).
- **"Limpar filtros":** as listas voltam para "Todas" (antes a lista guardava o filtro antigo, porque o componente
  não remontava).
- **Arquivos da peça:** programa com mais de 4 versões mostra as 4 primeiras e "Ver todas as N versões" (o Sofá Noa tem
  16 SketchUp).
- **Acabamentos:** a página só se achava pelo endereço. Agora está no menu Produtos (ao lado de Área interna e Área
  externa), no rodapé e na página de cada peça (bloco "Acabamentos", com a nota da peça ou "As cores e os materiais
  seguem o mostruário Franccino" e "Ver todos os acabamentos"; nas peças com acabamento cadastrado, o link vem embaixo
  das amostras).
- **Mapa das páginas:** todas as páginas públicas têm link no menu, no rodapé ou nos ícones do cabeçalho, menos
  "Projetos corporativos" (`/pt/corporativo`): ela só aparece no mapa do site e repete o "Corporativo" do menu
  (`/pt/projetos`). Fica para o tech lead decidir: redirecionar uma para a outra ou dar um link.

### 30.8 13/11/2026 (noite): retratos coloridos no hover e pontos clicáveis em todas as fotos

- **Retratos dos designers:** ganham cor no hover também na home, nos designers da coleção, em "Outros designers" e na
  faixa do designer na peça; na página do designer, o retrato já vem colorido.
- **Pontos em qualquer foto do site:** `scenes.photo_media_id` (migration `2026_11_13_120000`) liga um ambiente a uma
  foto que já está no site; `GET /image-points` manda os pontos pela mídia; `POST /api/import/image-points` grava. O site
  desenha os pontos no banner da home, no banner das páginas (área, projeto, Corporativo, Lançamentos, Fábrica), na capa
  das coleções, nas galerias de projeto e coleção e na faixa do Corporativo (`PhotoPoints`, que acompanha o recorte e a
  foto parada). As fotos dos blocos de página (galeria da Fábrica) não têm mídia própria e ficaram de fora.
- **Mapeamento:** 88 fotos revisadas, 70 com pontos, 86 pontos (`design/pontos/`). O ambiente de teste da Fazenda Boa
  Vista passou a ter as peças reais. A lista do que aparece nas fotos e não está no catálogo, para a Franccino, está no
  `design/pontos/LEIA-ME.md`.
- **Depois do deploy:** `python3 -I design/pontos/enviar.py design/pontos/2026-11-13-pontos.json` (com o
  `CONTENT_IMPORT_TOKEN` no ambiente).

### 30.9 13/11/2026 (noite): só "Corporativo", nunca "/projetos"

- Pedido do tech lead: no site só existe `/pt/corporativo` (e `/en/corporate`). A listagem e as páginas dos projetos
  passaram para `/pt/corporativo` e `/pt/corporativo/<projeto>` (`web/src/i18n/routing.ts`); a página duplicada
  "Projetos corporativos" (`app/[locale]/corporate`) saiu; o conteúdo da página vem de Páginas → "Corporativo" no painel.
- `/pt/projetos`, `/pt/projetos/<projeto>`, `/en/projects` e `/en/contract` redirecionam (308, `next.config.ts`).
- Redirects do site antigo (`api/config/franccino.php`): `/projetos`, `/cases` e os projetos apontam para
  `/pt/corporativo`. **Depois do deploy, rodar `php artisan franccino:redirects:generate` no VPS** para regravar os
  destinos (até lá, os antigos passam pelo redirecionamento acima e chegam ao mesmo lugar).

### 30.10 13/11/2026 (noite): pontos fora do banner da home e cartão no hover

- Retorno do tech lead: os pontos no banner da home não fazem sentido, porque as fotos trocam sozinhas. Saíram do site
  (`HeroSection`) e do preview (os ambientes das fotos 2169 e 2170 foram apagados pela importação; a 2168 não tinha
  ponto). As mesmas peças continuam com ponto nas fotos dos projetos. Ficam 67 fotos e 77 pontos, mais o ambiente da
  Fazenda Boa Vista.
- Com o mouse, o cartão da peça abre ao passar pelo ponto (sem precisar acertar o clique) e fecha um instante depois
  de o cursor sair, para dar tempo de chegar ao cartão; o clique com o mouse não fecha. No toque e no teclado, segue o
  toque para abrir e fechar (`ScenePoints`). Vale em todas as fotos com pontos.

### 30.11 14/11/2026: animações revistas, pontos nos banners, Acabamentos e Parceiro

Retorno do tech lead sobre o preview. Cada causa foi reproduzida num build de produção local contra a API do preview,
com Playwright (rede lenta simulada, registro de cada commit do React e quadros da animação).

- **A peça abria sem animar na primeira vez** (e animava nas seguintes): duas causas.
  - Quando a resposta do servidor chegava, o navegador devolvia o foco ao link clicado e rolava a página até a barra de
    filtros. O card saía da tela, e o React desiste do movimento quando a foto de origem não está à vista. Agora a
    rolagem fica presa entre o clique e a troca de página (`pinScroll` em `navigation-motion.ts`); a rolagem da própria
    pessoa solta a trava.
  - O React entrega o tipo da transição ao primeiro commit de transição que vier, e às vezes era um commit qualquer
    antes da troca de página. O par da navegação em curso agora é marcado no clique (`setActiveMorph`), e a classe do
    movimento vale sem depender do tipo (`morphShare`).
  - Resultado: 36 de 36 idas e voltas com a página da peça não pré-carregada (antes, 7 a 9 de 12).
- **Fade no fim (carrossel, pontos, cards):** a foto de destino chegava da rede no meio do movimento e entrava com o
  fade de carregamento. O movimento agora espera a foto de destino carregar (até 0,8 s) e ela anda inteira, sem
  mistura no meio do caminho (motion.css).
- **Volta em cadeia** (coleção → designer → volta → volta; projeto → ponto → peça → volta): a foto do topo de cada página
  adotava o nome de qualquer movimento que chegasse. Agora o nome adotado fica guardado por entrada do histórico
  (`heroes`), e a volta seguinte encontra o par. A volta de um ponto do projeto encolhe até o cartão do ponto, não mais
  até o banner.
- **Da peça para a lista que a contém** (caminho, menu, rodapé: área, categoria, coleção, designer, lançamentos, todas
  as peças): a foto encolhe até o primeiro lugar da lista, que a peça ocupa nesse momento (`LeadSource`, `LeadPlate`);
  voltar e avançar repetem o movimento.
- **Volta com o 3D aberto:** a foto do palco volta à frente antes do movimento (`data-morph-leaving`).
- **Pontos clicáveis:** o cartão sempre com o texto escuro (o nome sumia sobre os banners); nos banners das coleções e
  das páginas, a regra que fixava a foto do banner também pegava a foto do cartão, e o cartão saía cortado: agora a
  regra vale só para a foto do banner, e o cartão abre para o lado. Os pontos montam na primeira pintura (a volta
  precisa do cartão já aberto).
- **Carrossel:** com menos de 7 peças, a lista se repete para os dois lados ficarem iguais (com 4 eram 2 de um lado e 1
  do outro); abaixo de 3 peças, sem carrossel (`carouselSlots`).
- **Projetos:** o mesmo espaço entre a foto do ambiente e a galeria; 3 fotos repetidas tiradas do preview (Boa Vista
  2314, Kûara 2315 e 2316; `design/drive/2026-11-14-remover-projetos.json`). No Clara Arte não há repetidas.
- **Acabamentos:** a janela no meio da tela (o reset tirava a margem automática), a amostra cresce até ela e volta; sem
  o "tamanho real" (ampliava e borrava); os grupos lado a lado.
- **Seja um parceiro:** como Contato, os canais à esquerda e o formulário à direita.
- **PDF para a Franccino** ("Franccino - pecas nas fotos do site (14-11).pdf", entregue ao Pedro Ivo, não está no
  repositório): as 49 fotos com peças que não estão no catálogo ou que não sabemos qual são, com a miniatura de cada.

### 30.12 14/11/2026 (tarde): carrossel, de novo

Retorno do tech lead: nos carrosséis a ida ainda fazia um fade no clique, a volta não funcionava na home e voltava meio
transparente nas coleções, os sofás se encostavam, o clique às vezes demorava segundos e, da peça aberta pelo carrossel,
o menu do topo nem sempre levava a foto até a lista. O teste anterior clicava sempre na primeira peça; agora o teste
espera o carrossel andar sozinho antes do clique, como na vida real.

- **Volta:** o carrossel montava com a primeira peça no centro e só num efeito depois punha a peça clicada no centro; a
  foto do movimento fotografava a peça fora do centro (meio apagada pelo véu, ou escondida). Agora o carrossel já nasce
  com a peça clicada no centro (pelo nome do movimento, também na peça repetida "-1"). Home e coleções: 12 de 12 idas e
  12 de 12 voltas com a rede lenta simulada.
- **Ida sem fade:** o recorte e a capa se misturavam no começo. Agora só a foto de destino anda, do começo ao fim (a
  caixa do carrossel já tem a geometria da capa).
- **Espaço entre as peças:** a distância sai da largura real de cada peça e da vizinha, com um vão fixo
  (`coverflowXs`); dois sofás lado a lado não se encostam mais.
- **Espera no clique:** a página de destino começa a carregar quando o ponteiro passa sobre a foto (carrossel, cards,
  pontos) ou sobre um link da peça para a lista dela; a espera da foto de destino caiu para 0,5 s no máximo. Medido:
  ~100 ms do clique ao início da animação, com 700 ms de atraso na resposta do servidor.
- **Menu do topo:** "Produtos → Poltronas" leva a `/pt/produtos?category=poltronas`; a peça agora reconhece essa lista
  pelo filtro (antes, qualquer filtro de `/pt/produtos` contava). 4 de 4 a partir de peças abertas pelo carrossel.

---

## 31. 15/11/2026: revisão geral do preview (desktop) e relatório de outro revisor

Revisão página por página do preview no desktop, cruzada com o relatório "Sugestões de alteração" de um segundo
revisor (9 itens). O Pedro aprovou o que entra; o resto fica como está.

- **Busca:** a página `/pt/busca` mostrava só as 12 primeiras peças do `GET /search` ("mesa": 12 de 92). Agora as peças
  vêm de `GET /products?q=` com paginação (24 por página) e a contagem; designers e coleções seguem do `/search`, só na
  1ª página. A sugestão do cabeçalho continua com 12 e o "Ver todos os resultados".
- **3D:** cerca de 2/3 dos blocos não têm material e o modelo saía branco no fundo branco. O palco do 3D ganhou um
  fundo areia que escurece para o "chão" (`--stage-3d-sky`, `--stage-3d-floor`).
- **Relatório do segundo revisor:**
  - 01: mais respiro entre os botões de "Integre ao seu projeto" e o link da Área do Profissional. A causa: a seção
    tem a classe `block`, que é também um utilitário do Tailwind (`display: block`, camada de utilitários, que vence a
    de componentes), e o `grid`/`gap` de `.tech-library` e `.block` não valiam. A seção usa margens agora. As outras
    seções `.block` da página da peça têm o mesmo choque (ficam sem o `gap`); não foram mexidas;
  - 02: loja sem foto da fachada mostra a marca sobre areia (`store__image--placeholder`), na página Lojas e na home;
  - 03: "X" no topo da janela "Antes de baixar" (preso ao rolar; Esc continua valendo);
  - 04: as esteiras de peças mostram só cards inteiros no desktop (3 ou 4 por vez); no celular fica a ponta do próximo;
  - 07: na Sala para montar, peça pequena (até 70 cm) ganha o nome logo abaixo do contorno (antes ficava sem nome);
  - 08: Instagram e Facebook apontavam para "franccino" (no Instagram é o perfil de outra pessoa; no Facebook não
    existe). A migration de configurações `2026_11_15_100000` troca para `instagram.com/franccino.oficial` e
    `facebook.com/Franccinooficial` (os do site atual e do Google), só se o valor ainda for o inicial;
  - 09: "Ver no mapa" busca pelo nome e endereço da loja (abre a ficha do Google quando existe), não mais pelas
    coordenadas. O link exato da ficha (Place ID) pediria um campo por loja no painel;
  - 05 (rolagem suave no "Voltar ao topo"): fica como está, a pedido do cliente (12/11: "de uma vez");
  - 06 (pontos clicáveis em mais fotos): já feito em 13/11 (seção 30.8).
- **Poltrona Tatu:** a migration `2026_11_15_110000` corrige a descrição em português ("te sua", "animas", "Sergio") e
  preenche o inglês (nome "Tatu Armchair", endereço `tatu-armchair`, frase e descrição), só onde o inglês está vazio.
  As outras 10 peças sem inglês (Sofá Tokio, Tenda Tokio, Poltrona Tagli e outras) ficaram para depois.
- **Mantidos de propósito (decisão do Pedro):** Acabamentos com os 6 de exemplo, lista de desejos sem escolha de
  acabamento, linha do tempo da Fábrica e o título "Blocos 3D e fichas técnicas" da Área do Profissional.
- **Teste local que já falhava no Windows:** `MaintenanceTest` (backup semanal) falha igual na `develop`; não é desta
  mudança.

## 32. 16/11/2026: capas das listas do Pedro, botão da lista de desejos e peças ligadas por cor

- **Capas:** as 49 peças das listas `/pt/lista/n9gkagf7` e `/pt/lista/49hfnn49` do preview, conferidas a olho em
  tamanho grande. Leitura do retorno: a capa é a diagonal **mais de frente que de lado**, com a frente da peça virada para
  a esquerda (nas peças compridas, a ponta direita mais perto). As capas eram a vista de lado (perfil ou 3/4 de lado), de
  frente ou a diagonal para a direita. Sem a diagonal para a esquerda, a de frente. Lista
  `api/database/data/covers/2026-11-16-diagonal-esquerda-6.json`, aplicada no deploy. A confirmar com o Pedro: Mesa de
  centro Luz (escolhida uma de duas fotos de frente) e Sofá Armani (diagonal leve). A Cadeira Pitá sem braço 2 (laranja)
  tem na galeria uma foto de outra cor (cinza e azul, id 2327).
- **Recortes do carrossel:** 12 dessas peças têm foto sem fundo feita da capa antiga (Cadeira Arp, Gama, Pitá com braço,
  Pitá com braço 2, Pitá sem braço 2, Sirius, Penteadeira Lenyr, Poltrona Arp, Poltrona Iris, Sofá Dara, Sofá Mares e
  Sofá Tasca). Os novos foram gerados com `design/recortes/recortar.py` a partir das capas novas, na área temporária da
  sessão; falta enviar como `cutout` (painel ou `/api/import/media`).
- **Botão "Adicionar à lista de desejos" da página da peça:** fica verde em "Adicionada à lista" enquanto a peça (com os
  acabamentos escolhidos) está na lista com a quantidade do seletor, também depois de recarregar (a quantidade começa na
  da lista). Mudou a quantidade: volta a preto, "Atualizar a lista", e o clique troca a quantidade na lista (não soma).
  O voo da miniatura sai de cima do botão quando a foto do palco está fora da tela (no celular ela fica lá em cima).
- **Peças ligadas por cor:** `products.color_group` (uuid) e `products.color_name` (traduzível). Painel, aba Geral: "A
  mesma peça em outras cores" (`color_ids`, grava o grupo pelo `Product::syncColors`) e "Nome da cor". API: `color` e
  `colors` no `ProductCard` (carga antecipada `Product::withColors()` em todas as consultas de cards). Site: seção
  "Cores" na página da peça (`ProductColors`), capas das outras cores flutuando no hover do card da grade (`PlatePeek`)
  e, na tabela técnica e nas sugestões da busca, uma linha de cima com as outras cores (`PeekPhotos`). Prévia com no
  máximo 4 fotos por linha; com mais, a última vira pilha. Grupos ligados (migração `2026_11_16_110000_link_pita_colors`, conferidos pelas fotos das 399 peças): Cadeira Pitá com braço (cinza e verde) e Pitá sem braço (azul e laranja). As versões Indoor e Outdoor (Marcela, Dara, Alba, Dome, Málaga) e a Poltrona Sô com corda mudam de material ou desenho e ficaram de fora. A Pitá sem braço 2 (laranja) tem na galeria uma foto da azul (id 2327).
- **Cache local:** depois de mudar dados na API local, o `next dev` serve a resposta antiga até apagar
  `web/.next/dev/cache/fetch-cache` com o servidor parado.

## 33. 16/11/2026 (sessão paralela à da seção 32): animações, galeria da peça, idioma e deploy

Branch `claude/ajustes-16-11`, saída da `develop`, ao mesmo tempo que a `claude/capas-lista-e-cores` (seção 32, já
mergeada). As duas mexeram em `web/src/lib/ui/fly-to-quote.ts`; no merge ficaram as duas mudanças: o voo sai de cima
do botão quando a foto está fora da tela (seção 32) e, com o cabeçalho escondido, ele volta antes do voo (esta seção).

- **Voo até a lista de desejos com o cabeçalho escondido:** o cabeçalho volta à tela (`revealHeader`) e o voo sai quando
  ele chega. O ícone da lista é procurado de novo nessa hora, porque o contador o redesenha quando a peça entra.
- **Tabela técnica, "Próxima" no fim da lista:** a página nova abria no fim. A trava da rolagem do clique
  (`pinScroll`, `navigation-motion.ts`) só é solta quando o caminho muda, e a troca de página só muda a consulta; a
  trava desfazia a rolagem do `PageScroll`. Agora a trava só vale quando o caminho muda. Vale também para busca e
  downloads.
- **Foto da peça ampliada e setas:** clicar na foto do palco (ou no botão do canto) abre a foto em tela cheia
  (`PhotoViewer`), com setas, setas do teclado, arrastar no celular e contador. O palco ganhou setas dos lados.
- **"Peças que você viu" no `/en`:** a lista guardava só o endereço em português, e o `/en` abria uma página de erro. A
  lista guarda o endereço e o nome de cada idioma (`seenProduct`, `localizeRecent`). A página da peça que recebe o
  endereço do outro idioma redireciona para o certo, o que cobre links antigos salvos no navegador.
- **Idioma pelo país do IP:** `src/i18n/geo.ts` e `proxy.ts`. Brasil e países de língua portuguesa em português, os
  outros em inglês, pelo `cf-ipcountry` da Cloudflare (produção). O preview, sem Cloudflare, segue o navegador. O
  idioma no endereço e a escolha salva no seletor (cookie) valem antes do país.
- **Acabamento em detalhe:** a amostra crescia por trás da janela e aparecia de uma vez no fim. O navegador empilha as
  camadas do movimento na ordem em que encontra os nomes, e a janela vinha por cima. A amostra ficou acima
  (`z-index` em `motion.css`) e cresce até a própria foto da janela, que agora tem o tamanho dela.
- **Deploy lento e versões misturadas:** o Next grava o `BUILD_ID` antes de gerar as páginas. Com a API trocando de
  container no meio do build do site, o build falhava com o `BUILD_ID` gravado; o container reiniciava e subia o site
  pela metade até um "Forçar rebuild". O `web/docker/start.sh` agora espera a API responder 6 vezes seguidas, refaz o
  build que falha (até 4 vezes) e só sobe o site com a marca própria de build pronto. Testado com uma API de mentira que
  cai e um build que falha uma vez.
- **Verificação:** lint, typecheck e testes do site; `next dev` local contra a API do preview, com Playwright: setas e
  foto ampliada (desktop e celular), voo com o cabeçalho escondido, página seguinte da tabela técnica abrindo no começo
  da lista, "Peças que você viu" no `/en`, acabamento em detalhe em câmera lenta (abrir e fechar) e o idioma por país.
- **Ajustes do mesmo dia (retorno do Pedro):** no hover, as fotos da peça vêm primeiro e as outras cores ficam numa linha
  embaixo, com a etiqueta "Também em outras cores" (`product.colors.peek`). As 12 fotos sem fundo novas foram enviadas
  pelo painel; na Cadeira Arp, a descrição de SEO (186 caracteres, do site antigo) foi encurtada para 121 nas duas
  línguas, porque o painel não salvava a peça. A foto da Pitá azul saiu da galeria da Pitá sem braço laranja.

## 34. 16/11/2026 (noite): capas depois do deploy, tabela técnica, foto ampliada e cores

Branch `claude/paginacao-e-zoom`, saída da `develop`.

- **Capas sumindo depois do deploy:** a API serve todas as capas (conferidas as 399 peças: só Estante Bloco e Sofá
  Pinot Square continuam sem foto). A causa estava na ordem do deploy. O site compila com a API antiga ainda no ar; a
  API nova, ao subir, troca capas e recortes (`covers:apply`, `content:apply`) e apaga os arquivos antigos. O aviso de
  revalidação vai para o container antigo do site, e o novo subia com os endereços velhos até o cache de 1 hora vencer.
  Agora o `web/docker/start.sh` expira todo o cache do site 1 minuto depois de subir, e de novo 10 minutos depois
  (`REVALIDATE_AFTER_START`; precisa do `REVALIDATE_SECRET`, que o site já tem).
- **Tabela técnica, "Próxima" no meio da página:** quem trocava para a tabela pelo botão (sem recarregar) e clicava em
  "Próxima" embaixo recebia a lista remontada: a vista do endereço mudava de grade para tabela, e o `PageScroll` nascia
  já com a página nova. Agora o clique na paginação de baixo marca a espera fora do componente, e a lista nova rola até
  o começo mesmo remontada.
- **Foto ampliada da peça:** abre com a foto do palco crescendo até a tela cheia e fecha encolhendo de volta (também
  pelo Esc), como a amostra dos acabamentos (`toggleViewer` no `ProductStage`, `motion.css`). `waitForImage` passou para
  `lib/ui/wait-for-image.ts`.
- **Outras cores:** em toda prévia que flutua (card da grade, tabela técnica, busca), as fotos das outras cores e a
  etiqueta "Também em outras cores" ficam retas; as fotos da própria peça continuam com a inclinação leve. Trocar de cor
  na página da peça troca a entrada do histórico: o "voltar" sai da peça para a página anterior, sem passar por cada cor
  vista.
- **Cadeira Austria:** a capa era a vista de costas. Lista `api/database/data/covers/2026-11-16-diagonal-esquerda-7.json`
  (foto 332, a diagonal virada para a esquerda), aplicada no deploy; a foto de costas vai para a galeria.
- **Grade, voltar sem a seta do navegador:** embaixo da grade, "Ver menos" desfaz o último "Ver mais", e "Ver as peças
  anteriores" (embaixo e na barra de cima) abre o trecho de antes depois de "Ver as próximas peças" (`previousStart` e
  `undoLoad` em `lib/catalog/load-more.ts`).
- **Erro 500 no lugar da página 404:** o log do deploy do site mostrava "Page changed from static to dynamic at runtime"
  em endereços de peça que não existem (ou com o endereço do outro idioma, quando a API ainda não tinha o do idioma
  certo). A página 404 de `/pt` e `/en` lia o idioma pelos cabeçalhos da requisição, e a página estática que chamava
  `notFound()` virava dinâmica no meio da resposta. O conteúdo da 404 passou para o navegador
  (`components/content/NotFoundBody.tsx`); no build de produção, essas páginas voltam a responder 404.
- **Capas quebradas depois da troca de capa (de novo, lista `npd25e93`):** a API servia as capas, mas o `covers:apply`
  copiava as fotos (ids novos) e apagava os arquivos antigos, e as páginas que o site já tinha montado apontavam para
  arquivos apagados. Agora a troca só muda a coleção da foto, no lugar (galeria ↔ capa): mesmo id, mesmos arquivos e
  mesmos tamanhos, sem esperar a fila. Teste novo em `CoversTest`.
- **"Ver mais" na grade, de novo:** a página seguinte abria com as quatro somas guardadas de uma visita antiga (sem
  "Ver mais"). As peças somadas só voltam no "voltar" do navegador, pela mesma entrada do histórico (API Navigation, ou
  um "voltar" de até 10 s sem ela). "Ver menos" rola até o começo do grupo de 24 que ficou por último (ou do começo da
  lista), cada soma num grupo próprio (`data-load-group`).
- **Lista de desejos e "Peças que você viu" sem foto depois da troca de capa:** as duas guardam no navegador a
  miniatura de quando a peça entrou. Agora, ao abrir a página da lista (e, no máximo a cada 10 minutos, onde "Peças que
  você viu" aparece), o site pede a capa atual de cada peça (`currentCovers`, server action em `lib/covers/`) e troca a
  guardada (`refreshQuoteImages`, `refreshRecentCovers`).
- **"Ver mais" lento no preview (2 a 3 s):** o clique esperava a API e as fotos. Agora o próximo grupo é pedido assim que
  a lista aparece (e depois de cada "Ver mais"), com as capas já baixadas; "Ver as próximas peças" e "Ver as peças
  anteriores" são pré-carregados. Medido: o grupo aparece em cerca de 0,2 s, com as 24 fotos prontas. O site expira o
  cache depois do deploy só duas vezes (1 e 10 minutos), porque cada expiração deixa as páginas seguintes mais lentas.
- **Log do deploy de 16/11 (tarde):** o build caiu uma vez por tempo esgotado na página do Estúdio Franccino (a segunda
  tentativa do `start.sh` passou). A página pedia o detalhe de mais de cem peças de uma vez, e a API atende quatro por vez;
  `getProductDetails` agora pede no máximo seis ao mesmo tempo (`mapLimit`). E robôs testando endereços com ponto
  (`/wp-login.php`, `/.env`), que passam fora do proxy, caíam na rota de idioma e a página inicial pedia `/home` à API
  com esse "idioma" (422 no log); `dynamicParams = false` no layout de `[locale]` responde 404 sem renderizar. Os avisos
  `[csp]` com `kaspersky-labs.com` vêm do antivírus de quem navega (injeta scripts na página) e não são do site.

## 35. 17/11/2026: API de gestão e conector do Claude e do ChatGPT

- **O que é:** o desenho da API do VTX Tap (outro projeto do Pedro) adaptado à Franccino. Uma API com tudo o que o
  painel faz, um conector MCP para o Claude e o ChatGPT e o OAuth 2.1 para conectar, tudo saindo de um catálogo só.
  Nota de quem mantém: `docs/api-gestao.md`; guia de quem usa: `{API}/api/manage/docs`.
- **Decisões do Pedro (17/11):** OAuth e MCP feitos à mão, sem biblioteca nova (desenho já testado no VTX Tap); só o
  administrador cria chaves e aprova conexões; fica de fora: usuários e permissões, registro de atividade,
  consentimentos, apagar peças em definitivo e as chaves. Mensagens, newsletter, listas e downloads só leitura.
- **Como funciona:** 142 operações (15 telas do painel, as áreas fixas, as páginas, as configurações, as fotos, os
  arquivos técnicos, os vídeos e links e a caixa de entrada). Quem chama age como a conta interna "API · nome"
  (administradora, ativa, fora do painel, de Usuários e dos e-mails): valem as políticas, as regras dos formulários,
  a atualização do site e o registro de atividade. A capa por foto da galeria usa a mesma rotina das listas de capas
  (`App\Support\CoverFromGallery`, que o `franccino:covers:apply` passou a usar).
- **Painel:** Sistema › API e conectores (chaves, aplicativos conectados, últimas chamadas e o passo a passo do Claude
  e do ChatGPT) e a janela de aprovar (`/admin/connect-app`).
- **Testes:** `tests/Feature/Manage/` (REST, MCP, OAuth com PKCE como o Claude faz, painel e cobertura campo a campo
  contra os formulários do painel). A suíte toda passa, menos o `MaintenanceTest` do backup semanal, que já falhava no
  Windows.
- **Depois do deploy:** conferir que o `APP_URL` da API é o endereço público com https; conectar o Claude pela URL
  `{API}/mcp` e rodar alguns pedidos reais.

## 36. 17/11/2026: responsividade em todas as telas

Branch `fix/responsividade`, saída da `develop`. Varredura com Playwright em 28 páginas × 8 larguras (320 a 1920 px),
mais celular deitado (740 × 360) e as janelas (foto ampliada, busca do cabeçalho, lista de desejos), com emulação de
celular (toque e janela móvel).

- **Página afastada no celular (o mais grave):** na home e nas coleções, a janela do celular crescia até a largura das
  peças das pontas do carrossel (1036 px em 375 px) e a página abria afastada, com rolagem para o lado. O `overflow-x:
clip` do `body` passava para a janela, e o navegador móvel não corta por ela. O `html` também ganhou `overflow-x:
clip` (`base.css`); o cabeçalho que se esconde e a barra presa do catálogo continuam funcionando.
- **Filtros do catálogo** (Casa, Giardini, categorias, Produtos e tabela técnica): no celular os seletores mostravam só
  "T…" (e "1" em 320 px); em 768 px o terceiro saía da tela. Até 1180 px: contagem e Grade/Tabela em cima, filtros
  embaixo dividindo a largura; no celular, uma coluna, cada filtro na linha inteira (`catalog.css`).
- **Tabela técnica no celular:** "Anterior 1 / 3 Próxima" ficava espremido em cima do Grade/Tabela; agora tem linha
  própria.
- **Menu do celular:** as abas Área interna/Área externa/Acabamentos saíam da tela (quebram de linha); e o PT/EN, que
  some da barra abaixo de 560 px, aparece no fim do menu aberto (`HeaderNav`, `.nav__lang`).
- **Página da peça em uma coluna (até 980 px):** o quadro 4:3 passava da altura da tela; a altura para em 62% da tela.
- **Botão "+" dos cards no celular:** 36 px de desenho (cobria um terço da foto), alvo de toque continua com 44 px.
- **Sala para montar no toque:** a instrução falava de setas, Shift e Delete; no toque aparece a do dedo
  (`planner.hintTouch`). O arraste por toque já existia.
- **Cabeçalho de 1181 a 1360 px:** "Lista de desejos" quebrava em duas linhas; nessa faixa fica só o ícone e o contador.
- **Sem mudança:** nenhuma página com texto abaixo de 12 px; Lojas, Busca, rodapé e as janelas sem transbordo.
- **Não conferido aqui:** o banco local tem só as 50 peças de demonstração (fotos convertidas estreitas no local);
  Fábrica e Corporativo com o conteúdo do preview, a janela "Antes de baixar" (sem arquivo no local) e o 3D.
- **Ambiente local (Windows):** o `next dev` não subia ("Failed to load native binding"): a pasta de cache do SWC em
  `%LOCALAPPDATA%\swc` tinha uma permissão que a versão nova recusa. Com `SWC_NATIVE_BINDING_CACHE` apontando para
  outra pasta, sobe.
- **Pontos de quebra:** o CSS usa 14 larguras diferentes; a consolidação em faixas fixas ficou para depois (mudaria
  muitos arquivos sem ganho visível agora).

### 36.1 Retorno do Pedro (17/11): conflito, rolagem lateral, foto da peça e "Ver mais"

- **Conflito com a `develop`:** só o `HANDOFF.md` (as duas seções de 17/11). Ficaram as duas, a da API de gestão como 35
  e esta como 36.
- **Rolagem lateral:** o `html` também em `overflow-x: hidden` antes do `clip`, para o Safari anterior ao 16. Conferido
  nas 28 páginas, em 8 larguras de 320 a 1920 px, rolando até o fim e tentando arrastar para o lado.
- **Foto da peça maior:**
  - a coluna da foto passou a ter dois terços da largura, e o texto ficou com no mínimo 20rem (em 1440 px, a foto foi
    de 735 para 840 px de largura);
  - o palco para na altura da tela (as miniaturas continuam à vista);
  - as setas e o botão de ampliar no palco são mais discretos: 32 px, sem borda, papel translúcido. A área de toque
    continua com 44 px;
  - no celular, Fotos/3D fica mais junto do canto.
- **"Ver mais":** a descrição da peça mostra 3 linhas e os materiais 2, com "Ver mais" e "Ver menos"
  (`components/ui/ClampedText.tsx`). O botão só aparece quando o texto passa do limite; sem JavaScript, o texto
  aparece inteiro.

## 37. 17/11/2026 (noite): bateria do conector e voltar para a tabela técnica

- **Conector (PRs #141 e #143, já no preview):** as mensagens de erro usam o nome do campo do painel ("caminho
  antigo", não "from path"); as listas de linhas, grupos de acabamentos e redirecionamentos davam erro 500 (a lista
  carregava fotos que esses três não têm). O `ManageEveryOperationTest` chama pelo conector cada uma das 142 operações
  e reprova se alguma ficar sem chamada. Bateria no preview: 14 telas criadas, mudadas, com fotos, arquivos e links,
  e apagadas; a peça de teste ficou na lixeira do painel.
- **Voltar da peça para a tabela técnica:** a troca Grade/Tabela reescreve o endereço sem ir ao servidor, e na volta a
  lista remontava com a vista do carregamento (grade). O `CatalogViewProvider` passou a ler a vista do endereço atual
  (`useSearchParams`): a volta fica na tabela, na mesma altura, e a foto encolhe até a linha da peça. Grade → peça →
  volta continua na grade; o caminho ("Cadeiras") continua indo para a grade com a peça em primeiro.
- **Acabamentos na página da peça:** "Ver em detalhe" abre a janela crescendo da amostra escolhida e volta para ela,
  como na página Acabamentos (`FinishZoom` com `origin`). Testado no local com acabamentos de teste (o preview não tem
  peça com acabamento ligado).

## 38. 17/11/2026 (noite): a página da peça no celular

- **Foto:** no celular (até 560 px) o palco vai de uma borda à outra, quadrado, até 58% da altura da tela (em 375 px, a
  foto passou de cerca de 165 para 309 px de largura). As miniaturas viram uma faixa menor (64 px) que rola para o lado.
- **Ordem em uma coluna (até 980 px):** foto, nome e metadados, cores, variações, acabamento a escolher (quando a peça
  tem), o botão da lista com a quantidade; depois o texto, os materiais, os acabamentos, as medidas e os arquivos. É só
  CSS (`order` em `.panel`); acima de 980 px, a ordem continua a do código.
- **Texto em seções com título:** "Sobre a peça" (4 linhas e "Ver mais") e "Materiais" (3 linhas), no formato de
  Acabamentos e Medidas. Vale também no computador, no mesmo lugar onde o texto já ficava.
- **Quantidade e botão da lista na mesma linha** no celular (pedido do Pedro): o número da quantidade ficou mais estreito
  e o botão com menos respiro, com o texto em `--fs-caption`. O "Adicionar à lista de desejos" cabe em uma linha a partir
  de 360 px (até 389 px sem o ícone). Em 320 px o texto quebra em duas linhas dentro do botão.

## 39. 17/11/2026: foto no menu do topo

- **Menu do topo:** ao passar o mouse numa categoria, coleção, Área interna, Área externa ou Acabamentos, a capa flutua
  ao lado do ponteiro, como nos filtros (`RowPeek` no painel do menu, `navTabImages` em `area-menu.ts`). Acabamentos usa
  a capa da página Acabamentos ou, sem ela, a primeira amostra.

## 40. 17/11/2026 (noite): sete ajustes do celular

Branch `fix/mobile-ajustes`, saída da `develop`. Só o celular muda (até 560 px), menos o menu e a busca, que valem em
toda largura.

- **Espaço até os filtros:** o banner, o caminho, o título e a barra ficaram mais juntos. Na Área externa as peças
  começam em 820 px; antes, em 1120.
- **Filtros recolhidos:** o botão "Filtros" fica ao lado de Grade/Tabela, com o número de filtros ativos, e abre as
  listas e o "Aplicar" embaixo (`FilterDisclosure`). Sem JavaScript, os filtros ficam abertos. No celular, Grade e
  Tabela técnica aparecem sem ícone, para caber na linha.
- **Menu no meio da página:** abria e levava ao topo. Com `overflow: hidden` no `body`, o `body` virava o contêiner de
  rolagem e o cabeçalho `sticky` voltava ao topo do documento. A trava agora é no `html`.
- **Produtos no menu do celular:** abria cortando os primeiros itens. O menu aberto herdava o `justify-content: center`
  do desktop, e o que passava da altura transbordava para cima, fora da rolagem. Área interna, Área externa e
  Acabamentos ficam na mesma linha.
- **Busca:** as sugestões vinham de uma server action. Agora vêm da rota `GET /api/suggest` (`lib/search/server.ts`), e
  cada letra cancela o pedido anterior. Com a action, a aba aberta antes de um deploy pedia um id que não existia mais;
  as actions também rodam uma por vez. O detalhe das peças tem prazo de 1,5 s: passou dele, a sugestão sai só com foto,
  nome e tipo. A rota confere a senha do staging, porque o proxy não passa por `/api`. **Não conferido no preview:** o
  navegador do app não aceita a senha. Depois do deploy, digitar na busca do celular e tocar numa sugestão.
- **Faixa do designer na peça:** retrato pequeno ao lado do nome; o texto, o link e as peças ficam na largura inteira.
- **Pontos clicáveis:** saíram dos banners do topo no celular. Nas outras fotos continuam.

## 41. 17/11/2026 (noite): toque nas sugestões da busca e vão do carrossel no celular

- **Sugestões da busca no celular:** depois da seção 40 elas apareciam, mas o toque não abria nada. Com mouse, a
  sugestão abre também num build de produção local. O que falhava era o toque com o teclado aberto: ele fecha o
  teclado, a tela muda de altura e o navegador pode não mandar o clique. Agora o toque curto, sem arrastar a lista,
  navega já no `pointerup`; o clique que chegar depois é ignorado e não arma a foto que cresce. Testado no navegador com
  um toque sem clique, que abre a peça, e com um arrasto, que não abre. **Falta conferir num celular de verdade** depois
  do deploy.
- **Carrossel (Lançamentos, coleções, designers):** no celular, a peça do centro fica mais afastada das duas vizinhas
  (`coverflowXs` com `centerGap`; `MOBILE_CENTER_GAP` = 0,12 da largura da peça). O vão entre as outras peças não mudou,
  e no computador nada muda.

## 42. 17 e 18/11/2026: revisão do painel

Pedido do Pedro Ivo: o painel com a cara do site e fácil de usar, e tudo editável igual no painel, na API e no conector.
PR [#150](https://github.com/PPP-Group/Franccino/pull/150) (branch `claude/menu-e-painel`). O menu do topo com foto é a
seção 39.

- **Visual do painel:** Jost, preto no branco, cantos retos, sem sombra, logo em vetor (`hooks/brand.blade.php`,
  `hooks/styles.blade.php`). No celular, um aviso de que o painel foi feito para o computador.
- **Início:** "Saúde do site" (site no ar, última atualização com o commit, fila e falhas, último backup;
  `App\Support\SiteStatus`), gráfico dos contatos dos últimos 30 dias, "Catálogo completo" (capa, descrição, inglês,
  medidas, 3D, arquivos). Atalhos e cartões em grade sem buraco na última linha (`GridFill`). O entrypoint grava
  `storage/.deployed-at` (data e commit) a cada subida.
- **Central de ajuda:** os assuntos em 4 grupos, um cartão com ícone por assunto; clicar abre só aquele guia, com os
  passos numerados e as dicas ao lado. O "Como preencher" de cada tela cai direto no guia dela.
- **Fotos em WebP:** toda foto JPG, PNG ou BMP que entra (painel, importação, API de gestão, conector, blocos de página)
  vira WebP, qualidade 90, de pé pela orientação da câmera e com no máximo 4096 px (`WebpImage`, `ConvertImageToWebp`).
  O PNG mantém a transparência. Nos campos de foto: prévia em quadrados pequenos, editor para cortar, girar e
  reenquadrar antes de salvar (o do próprio Filament), o nome do arquivo original e a dica dos formatos aceitos
  (`PanelUploads`).
- **Pontos clicáveis em qualquer foto:** botão "Pontos nas fotos" nas telas de projeto, coleção, área e página; ele lista
  as fotos com quantos pontos cada uma tem e abre a foto para marcar as peças (cria o ambiente na primeira vez,
  `Scenes/Pages/PhotoPoints`). A lista de Ambientes mostra a foto, onde ela aparece e um filtro (página inicial, projeto,
  foto de página).
- **Sino de notificações:** além das tarefas que falham, um erro de servidor da API (uma vez por hora por erro) e o site
  fora do ar em duas checagens seguidas (de 5 em 5 minutos) avisam os administradores (`PanelAlerts`).
- **API e conectores:** a documentação completa é o primeiro bloco da tela (antes não se achava), os passos são numerados,
  a coluna de permissões resume por nível (antes repetia a frase inteira em cada área) e o conector manda o ícone da
  Franccino (`serverInfo.icons`, `public/connector-icon.png`).
- **Aviso de cookies:** os textos (título, texto e o que cada categoria faz, em pt e en) se editam em Configurações ›
  Aviso de cookies, na API de gestão e no conector; `GET /settings` devolve `cookie_banner`, e o site usa o texto padrão
  quando o campo está vazio. As páginas Política de cookies e Política de privacidade já se editavam em Páginas.
- **Menu do painel:** Grupos de acabamento dentro de Acabamentos; "Clientes" virou "Logos de clientes"; a aba "Files"
  virou "Arquivos técnicos".
- **Acabamentos no preview:** apagados os 3 de teste ("Teste Madeira", "Teste Tecido", "Teste Couro"). Ficaram os 6
  "(exemplo)" e os rascunhos "AZUL MAYA (040)" e "AZUL MARINHO (026)", cadastrados por alguém da Franccino, sem amostra.
- **Redes sociais:** Instagram (`franccino.oficial`) e Facebook (`Franccinooficial`) cadastrados são os mesmos do rodapé
  do site atual. Pinterest, LinkedIn e YouTube não aparecem no site atual e ficaram vazios.

### 42.1 Pendências

- Perguntar à Franccino: e-mails que recebem as mensagens do site (hoje ninguém recebe), Pinterest, LinkedIn e o canal do
  YouTube, documentos do rodapé (relatório de transparência salarial), a amostra dos dois azuis.
- Apagar o usuário "Claude" do painel do preview depois do teste do conector (Usuários).
- **Redirecionamentos (auditoria de 18/11):** as 1.096 URLs dos 19 sitemaps do site antigo têm regra (exata, por prefixo
  ou 410); nenhuma regra é de teste nem sobra. Corrigido no preview pelo conector e na configuração
  (`config/franccino.php`, `legacy.paths`):
  - `/cases`, `/projetos` e os 3 projetos iam para `/pt/projetos` (2 saltos), agora `/pt/corporativo`;
  - `/downloads/*` e `/categorias-de-downloads/*` vão para `/pt/area-do-profissional`; `/seja-um-parceiro` vai para a
    página nova; `/categoria/tenda` (dava 410) vai para `/pt/outdoor/tenda`;
  - as 24 categorias antigas separadas por área (`cadeira-casa`, `sofa-giardini`...) vão para a categoria nova na área
    certa (`/pt/indoor/cadeiras`, `/pt/outdoor/sofas`...), em vez de só para a área;
  - as 12 peças que entraram depois de 23/10 ganharam a regra exata (notas "manual 18/11", que o gerador não mexe). A
    Mesa de cabeceira Isa não está no catálogo novo: leva a Mesas de cabeceira até ser cadastrada.
  - O `php artisan franccino:redirects:generate` depois do deploy só confirma o que já está no preview.

## 43. 18/11/2026: troca de tela do painel e documentação da API

- **Troca de tela no painel:** cada clique recarregava a página inteira; a barra lateral voltava ao topo e rolava de
  novo até o item (o "pulo para cima e para baixo") e o conteúdo piscava. O painel passou ao modo SPA do Filament
  (`->spa(hasPrefetching: true)` no `AdminPanelProvider`): só o conteúdo troca, a barra lateral e o topo ficam parados,
  a tela começa a carregar com o ponteiro em cima, e o conteúdo novo entra com um fade de 0,22 s. A documentação da API,
  o OAuth e a aprovação de conexão abrem como página comum (`spaUrlExceptions`). Conferido com captura quadro a quadro:
  sem tela em branco, a barra lateral rolada não se mexe, o Início (gráficos) e a Ajuda funcionam depois de navegar.
- **Cores do site no painel e na documentação:** seleção de texto em preto sobre papel e barra de rolagem fina com
  trilho areia, como em `web/src/styles/base.css`.
- **Documentação da API** (`resources/views/manage/docs.blade.php`): fonte Jost; busca no topo do menu (tecla `/`),
  que filtra as funções pelo nome, pela ferramenta, pelo caminho ou pela descrição e diz quantas achou; o menu da
  esquerda marca a seção e a função que estão na tela enquanto rola e abre as funções da área atual.

## 44. 19/11/2026: reunião com o Matheus (18/11) e os dois PDFs da Franccino

Branch `claude/retorno-reuniao-18-11`, PR para a `develop`. Fontes: a reunião de 18/11 (Matheus), "Alterações site"
(Marcelo) e "Revisão Website v2". Quando divergem, valeu a reunião (a mais recente), e o resto está em 44.2.

- **Cabeçalho:** sempre à vista (saiu o sumir ao rolar); transparente só sobre o banner da home, branco quando o
  conteúdo chega até ele. Menu em caixa alta pequena; Instagram, Pinterest e Casoca à direita (campo novo `casoca_url`
  nas configurações, API e conector; o Facebook ficou vazio no preview).
- **Menu Produtos por clique** (como a breton.co): Área interna e Área externa lado a lado, separadas por um fio, cada
  uma com "Ver tudo" e as categorias; sem Acabamentos. Contato no lugar da Sala para montar; a Área do Profissional entrou
  no menu.
- **Sala para montar desligada** (`web/src/lib/features.ts`, `ROOM_PLANNER_ENABLED`): some do menu, rodapé, home,
  catálogo, lista e sitemap, e a página responde 404. O código continua.
- **Tipografia do site todo** (modelo franccino.lovable.app): Jost fina (300), títulos em caixa alta e espaçados e
  menores, nomes de peça pequenos em caixa alta; cantos levemente arredondados em botões, campos e filtros
  (`--radius-control`).
- **Home enxuta:** banner sem texto por cima; títulos sem frase; lançamentos (carrossel sem a bolha "Arraste", sem
  contador, sem categoria e com as laterais menores), designers logo depois (faixa em loop, ordem alfabética), áreas sem
  "Conheça as peças", coleções sem nome e contagem embaixo da capa, ambientes, Corporativo e Fábrica. Saíram a peça
  avulsa, os blocos técnicos e as lojas.
- **Tabela técnica virou Downloads:** foto, nome, linha e arquivos (sem medida nem designer), peças com arquivo primeiro;
  a troca Grade/Downloads continua nas listas. Coleção, designer e lançamento com carrossel mostram embaixo só os
  downloads. Saiu o bloco "Gostaria de orientação na escolha?" das grades.
- **Área do Profissional** (como a donaflormobilia.com): índice com Blocos 3D (`/area-do-profissional/blocos-3d`, a lista
  com filtros) e Catálogos (`/area-do-profissional/catalogos`, `GET /downloads/catalogs`: arquivos do tipo Catálogo de peça,
  designer ou lançamento). Título da página: "Biblioteca" (no painel). Prévia de fotos no hover com 3.
- **Página da peça:** "Voltar" ao lado do caminho; Fotos/3D menores e arredondados; designer sem fotos das peças;
  esteiras em fundo branco; a nota de acabamento foi para Materiais; GLB "(AR)"; desenho das medidas menor.
- **Outros:** listas sem "Ver menos"; Acabamentos em grupos que abrem; coleções abrem uma da esquerda e outra da direita;
  Lançamentos sem contagem; cartão do ponto arredondado; "New arrivals" no inglês (`/en/new-arrivals`, com 308 do
  `/en/novelties`).
- **No preview, pelo conector:** Grupo Robusti virou "Franccino Ribeirão Preto" (loja exclusiva); Facebook vazio; título da
  Área do Profissional "Biblioteca"; inglês das 10 peças que faltavam (Sofá Tokio, Tendas Tokio e Porto, Poltrona Tagli,
  Revisteiro Marine, Ombrelone Sunless, Mesa Bistro Treviso, Mesas de cabeceira Alfa, Belo e Xovê).
- **Verificação:** site com lint, typecheck, 501 testes e build; API com 595 testes, Pint e Larastan; telas conferidas
  num `next dev` contra a API do preview.

### 44.1 Depois do deploy

- A migração de configurações cria o Casoca com o endereço da Franccino.

### 44.2 Para decidir com a Franccino

- Paginação do "Ver mais" (hoje: 3 somas e depois a página seguinte); o Matheus vai confirmar.
- Página da peça no estilo jaderalmeida.com e medidas desenhadas a partir do 2D: esperando a referência do Matheus.
- Fonte dos títulos: o PDF do Marcelo ainda não chegou (a tipografia segue o lovable por enquanto).
- No Linear: "Ver mais" (PPP-138), captcha (PPP-139), AdOpt (PPP-140) e vídeo próprio da Fábrica (PPP-141).

### 44.3 Mesmo dia: o item 3 da revisão (aprovado pelo Pedro Ivo)

- **WhatsApp em todas as páginas** (`WhatsappButton`, `lib/contact/whatsapp-cities.ts`): "Em que cidade você está?",
  e o toque leva ao WhatsApp da loja (com mais de uma loja na cidade, a pessoa escolhe). Usa o WhatsApp da loja ou, sem
  ele, o celular do telefone; fixo não entra. "Minha cidade não está na lista" vai para o WhatsApp de orçamentos.
  Hoje só Porto Alegre tem WhatsApp cadastrado: vale preencher o WhatsApp de cada loja no painel.
- **Baixar todos os arquivos da coleção:** `POST /collections/{slug}/download` monta um zip (uma pasta por peça) na
  fila na primeira vez e serve o mesmo zip enquanto nada muda; mesmo cadastro dos downloads. Botão no fim dos downloads
  da coleção.
- **Lançamento com prazo:** a peça é "Lançamento" por 12 meses a partir de quando entrou no lançamento
  (`launch_product.created_at`, migration `2026_11_19_110000`; as que já estavam contam a partir do deploy). A rotina
  `lancamentos-com-prazo` (04h10) avisa o site quando alguma passa do prazo.
- **Mailchimp:** inscrição, descadastro e nome vão para a audiência com `MAILCHIMP_API_KEY` e `MAILCHIMP_AUDIENCE_ID` na
  API (`docs/runbook-deploy.md`). Sem as duas, nada sai do site.
- **Página da peça:** referências e três caminhos em https://claude.ai/artifact/Va4MrJRnnw75dQeQ7dmvcq, para decidir
  com a Franccino antes de implementar.
- **Auditoria do site antigo × preview** (só leitura, arquivos na área temporária da sessão): 171 fotos que faltam em
  108 peças (a conferir a olho), 21 descrições vazias no novo, 148 fichas técnicas em PDF que não vieram, foto para
  Estante Bloco e Sofá Pinot Square, a Mesa de Cabeceira Isa (não cadastrada), a loja Franccino CasaShopping e 3 posts do
  blog sem equivalente. O envio está na 44.4.

### 44.4 Mesmo dia: o que a auditoria achou, no preview, e a prévia da página da peça

Com o ok do Pedro Ivo, tudo foi enviado pelo conector (nada passou pelo repositório):

- **Textos:** frase e descrição do site antigo nas 21 peças que estavam vazias, em português, e a tradução para o inglês.
- **Fotos:** 170 das 171 na galeria de 108 peças (10 com o endereço `-scaled`, porque o original dá 404). A `Cama.webp`
  é da Cama Lenyr e não entrou na Cama Link.
- **Capas:** as 86 candidatas revistas a olho; 17 trocadas pela diagonal virada para a esquerda (a antiga foi para a
  galeria) e capa nova na Estante Bloco e no Sofá Pinot Square, que não tinham foto. Ficaram como estavam, com dúvida:
  Mesa de Centro Kit, Mesa de centro Trem, Mesa Polux e Mesa de Jantar ARP (a candidata tem a ponta esquerda mais perto),
  Poltrona Samarti e Sofá Royale (o site antigo mostra outra peça), Sofá Samburá Oblongo e Cama Link.
- **Fotos sem fundo a refazer** (eram da capa antiga): Buffet Bloco, Cadeira ARP, Cadeira Sirius, Penteadeira Lenyr,
  Poltrona ARP, Sofá Majestic e Sofá Tasca (`design/recortes/recortar.py` e a importação em massa).
- **Fichas técnicas:** 156 PDFs em 148 peças. As da Mesa de jantar Eros e da Poltrona Maria no site antigo são o catálogo
  inteiro (85 MB): a página de cada uma foi separada (páginas 28 e 1) e falta enviar pela importação ou pelo painel.
- **Mesa de Cabeceira Isa:** criada (peça 402, área interna, Estúdio Franccino, três larguras), com a capa e duas fotos
  de detalhe; o redirecionamento `/produto/mesa-de-cabeceira-isa` aponta para ela. Falta frase, materiais e inglês.
- **CasaShopping:** já existe como "Franccino RJ" (mesmo endereço). Renomear é decisão do Pedro Ivo.
- **De passagem:** a Cadeira Dara Outdoor tem como bloco SketchUp o arquivo da versão Indoor.

**Página da peça:** PDF "Franccino - página da peça, duas versões (19-11)" para a Franccino escolher, com a Chaise Cocê
(fotos, textos e arquivos reais, no computador e no celular): versão 1, esteira em fundo branco e ficha organizada
(recomendada); versão 2, editorial com a abertura em tela cheia. Entregue ao Pedro Ivo; não está no repositório. A
implementação espera a escolha (PPP-43).

## 45. 19/11/2026 (noite): uma regra só para os cantos, no site, no painel e na documentação da API

Pedido do Pedro Ivo: elementos arredondados misturados com quadrados. O arredondamento veio da revisão da Franccino de
18/11 (a seção 44: "cantos levemente arredondados", modelo franccino.lovable.app), mas a sessão daquele dia pôs 6 px só
em botões, campos e filtros, uma pílula de 999 px no WhatsApp e no Fotos/3D e deixou o resto reto (setas, "+" do card,
lista de opções, quantidade, fotos, cartões, janelas); o painel e a documentação da API seguiam todos retos.

- **A regra** (`web/src/styles/radius.css`, `web/DESIGN.md` "The Corner Rule"):
  - 6 px (`--radius`) em toda caixa: controles, fotos na coluna do conteúdo (a foto dentro segue o canto do quadro),
    blocos com moldura, janelas e painéis que flutuam;
  - 2 px (`--radius-inner`) no que fica dentro de uma caixa com folga de até 4 px (raio interno = externo menos a folga):
    opções da lista, metade escolhida da Grade/Downloads e do Fotos/3D, caixa de seleção;
  - círculo só nos marcadores (pontos das fotos, pinos do mapa, bolinhas da linha do tempo e da área, rádio);
  - reto no que encosta na borda da tela (banners, faixas, rodapé, mosaicos de ponta a ponta, menu e busca abertos, barra
    de cookies, foto da peça no celular) e nas bordas de um lado só, que são linhas e entortariam nas pontas.
- **Como fica garantido:** o `radius.css` é o único CSS com `border-radius`, numa camada própria depois de `components`
  (vale sobre qualquer regra de componente). Os raios soltos dos outros arquivos saíram. `radius.test.ts` reprova raio
  fora dele, valor fora dos tokens e `borderRadius`/`rounded-*` nos componentes. Componente novo: o seletor entra no
  grupo certo do `radius.css`.
- **Painel:** os tamanhos do Filament (`--radius-xs` a `--radius-3xl`) caem em 2 e 6 px, e as caixas próprias (boas-vindas,
  atalhos, central de ajuda, uploads, pontos nas fotos, tour) e a marcação dos pontos seguem os mesmos valores. **Não
  conferido na tela** (sem PHP 8.4 aqui): olhar o painel depois do deploy.
- **Documentação da API e erro do OAuth:** os mesmos 6 e 2 px.
- **Verificação:** levantamento por script de todas as caixas em 22 páginas (antes e depois), capturas no computador e no
  celular (menu, busca, lista de opções, acabamento ampliado, cartão do ponto, WhatsApp); lint, typecheck e 507 testes.

### 45.1 Mesmo dia: uma página só de lançamentos

O menu levava a `/pt/lancamentos` e o "Ver todos" do carrossel da home a `/pt/lancamentos/lancamentos-2026` (a página do
único lançamento, com as mesmas peças). Agora tudo leva a `/pt/lancamentos` (home, bloco da página Coleções e mapa do
site); o endereço de cada lançamento redireciona para ela (308, `next.config.ts`, também `/en/new-arrivals/...`) e saiu
do sitemap. A página por lançamento continua no código, sem link.

## 46. 30/11/2026: reunião de 27/11, página da peça nova e o que a Franccino pediu em 30/11

Branch `claude/ecstatic-euler-f4dvdt` (saída da `main` = `develop` em 30/11). Sem PR ainda: o CI só roda em PR, e os
testes da API desta seção (Pest) não rodaram nesta máquina (PHP 8.3, sem `vendor`; o Pint veio do `builds/pint` do
repositório laravel/pint, só para o hook do commit).

- **Home:** designers logo depois de Área interna e Área externa; setas na faixa de designers (`RailArrows`: avança ou
  volta um retrato mexendo no tempo da animação de CSS; com movimento reduzido, rola a faixa).
- **Menu Produtos:** "Ver todos os produtos" embaixo das duas áreas (`.nav-panel__everything`).
- **Área do Profissional:** Acabamentos como terceira entrada (pedido de 27/11).
- **Galerias da Fábrica e do Corporativo:** "Fechar" no lugar de "Ver menos".
- **Casoca:** só no rodapé (sai do topo; Instagram e Pinterest continuam lá em cima, à espera da decisão do Marcelo).
- **Listas ("Ver mais"):** sem o limite de 3 somas; o próximo grupo entra sozinho perto do fim da grade, até a última
  peça (pedido de 30/11: "pode deixar a tela grande"). Testado na Área interna: 24 → 186 peças, sem pular de página.
- **Página da peça (versão 1 do PDF de 19/11, com o nome em destaque em cima, pedido do Matheus):**
  - nome e linha em cima; esteira de fotos (a foto no centro, as vizinhas cortadas, contador, Fotos/3D embaixo);
  - ficha: frase, designer, linha, área, referência, medidas em linha, cores, variações, acabamento e a lista;
  - ao lado, linhas que abrem (`<details>`): Sobre a peça, Materiais e acabamentos, Medidas, Arquivos para projeto;
  - "A peça em projeto": foto de ambiente de borda a borda e duas fotos de uso, vindas de `ambient_photos` (fotos com
    ponto clicável da peça; aparece quando a API publicada mandar o campo);
  - ficha técnica em três colunas, em areia (`#ficha-tecnica`): medidas com o desenho da fábrica, materiais com as
    amostras, arquivos; depois o designer e "Mais peças de {designer}";
  - botão da lista de desejos só com a sacolinha (o texto fica no `title` e para o leitor de tela);
  - saiu o desenho de caixas calculado das medidas (`DimensionDrawing`, `dimension-drawing.ts`): o desenho só aparece
    com o desenho técnico da fábrica (`technical_drawing`).
- **API (migration nenhuma, só coleções de mídia):** `Product` ganhou `technical_drawing` (PNG/WebP); `Collection`
  ganhou `card` (arte do cartão da página Coleções). Os dois no painel, na API de gestão (`Resources.php`), na
  importação em massa e em `docs/api.md` e `docs/data-model.md`. `ProductDetail` manda `technical_drawing` e
  `ambient_photos`; `CollectionCard` manda `card`.
- **Fotos das coleções (pergunta do Matheus):** o site novo recortava o banner largo (1920 × 500) num bloco 16:9 e
  perdia o nome e a nitidez. O site antigo usa uma arte própria, 900 × 576, com "COLEÇÃO X" escrito. A lista
  `api/database/data/wordpress/2026-11-30-cartoes-colecoes.json` põe as 11 artes do site antigo no campo `card` no
  deploy (`content:apply collections`); o cartão mostra a arte inteira (25:16). As artes têm só 900 px: em tela retina
  ficam um pouco moles; vale pedir os originais.

### 46.1 Pendente (depende de arquivo ou token)

- **Material de 30/11 (Franccino):** banner da home só com o vídeo "FRANCCINO CLARA ARTE - HORIZONTAL - V4.mp4"; banners
  de Área interna, Área externa, Fábrica e Produtos; texto novo da Fábrica; tirar as fotos avulsas depois do segundo
  vídeo da Fábrica. Os links do OneDrive pedem login (nem a API nem o navegador sem conta baixam): pedir os arquivos no
  Google Drive. O vídeo precisa ser comprimido antes (H.264, 1080p, sem áudio, até ~8 MB, com capa).
- **Desenho técnico:** converter os DWG do Drive em PNG (LibreDWG → SVG → PNG, fora do site; aprovado pelo Pedro Ivo em
  30/11) e enviar como `technical_drawing` pela importação. Precisa do `GOOGLE_DRIVE_TOKEN` e do `CONTENT_IMPORT_TOKEN`.
- **Catálogos:** 7 PDFs na pasta `CATÁLOGOS` do Drive (30/11), a enviar como arquivo "Catálogo" (mesmos tokens).
- **Blocos da Poltrona Augusta** (26/11) e 8 imagens de peças novas (24 e 25/11) no Drive.
- **Lançamentos:** a foto que o Matheus vai mandar.

## 47. 30/11/2026: material de 30/11 no preview

Branch `claude/conteudo-30-11` (saída da `claude/ecstatic-euler-f4dvdt`), só este registro. Os arquivos ficaram na área
temporária da sessão, nada de mídia no repositório.

- **Enviado pela importação:**
  - Poltrona Augusta: bloco 3D (SketchUp) e bloco 2D (AutoCAD) como arquivos da peça;
  - **desenho técnico de 114 peças** (`technical_drawing`, a rota já aceitava, deploy do #166). Os DWG das listas
    `design/drive/2026-11-12-auditoria.json` e `2026-11-13-blocos.json` e o da Augusta passaram por LibreDWG 0.13.3
    (`dwg2dxf`, compilado na sessão) e ezdxf + matplotlib: PNG em cinza, fundo branco, até 2000 px, recortado rente. O
    `dwg2SVG` não serve (enquadramento errado e traço de 0,1 px). Uma versão por peça (Sofá Royale 2200, Mesa Joey
    2200 × 1100, Buffet Heritage 2100 com porta...); as Mesas laterais Pino, Cone e Lua ficaram lado a lado num desenho.
  - Fora: Cadeira Self com e sem braço (o LibreDWG não lê o arquivo) e as folhas de módulos (Sofá Antônio, Boto,
    Majestic e Noa, Mesas de jantar Noa e Anne), que não cabem num desenho só.
- **Não dá pela importação (painel ou conector):** banner da home em vídeo e despublicar os outros dois, capa das áreas e
  das páginas, texto da Fábrica. Arquivos prontos entregues ao Pedro Ivo: vídeo "Clara Arte horizontal V4" comprimido
  (1080p, H.264, sem áudio, 7,7 MB, de 794 MB) com capa, banners da Área interna (Silvia_Carvalho7348) e externa
  (\_BFR9220) em 2560 px, vídeo da Fábrica ("Queima do Alho 2026 30SEG", 9 MB) com capa.
  - A capa da Fábrica no painel só aceita foto: o vídeo como banner pede código novo. A capa sugerida é o quadro aéreo
    da fábrica.
  - "Fotos depois do segundo vídeo": na página, o segundo vídeo (Marcenaria) já é o último bloco. Confirmar com a
    Franccino se são as galerias entre os dois vídeos.
- **Catálogos (mesmo dia, com o ok do Pedro Ivo):** os 7 PDFs da pasta `CATÁLOGOS` entraram como Catálogo do designer
  Estúdio Franccino, publicados, com títulos em pt e en (ex.: "Mini Catálogo Franccino", "Apresentação da marca –
  Corporativo (PT)"). O `GET /downloads/catalogs` devolve os 7; eles também aparecem nos downloads da página do Estúdio.
- **Esperando a Franccino:** o "Banner_1600x473 (1).png" da página Produtos, que não está no zip nem no Drive.

## 48. 01/12/2026: lista de ajustes do Pedro Ivo (PR #170)

Branch `claude/ajustes-01-12`, saída da `develop`.

- **Menu:** Coleções abre só no clique, como Produtos (`HeaderNav`, `nav-area--click`).
- **Coleções:** o quadro de Lançamentos usa a arte de cartão de uma coleção (a da Tempo), na proporção 25:16, sem corte.
- **Caminho de páginas:** pequeno, logo acima do título, em todas as páginas menos a da peça (`TrailCrumbs` em
  `PageHead`, `PageBanner` e `CatalogListing`); inclui Catálogos e designers.
- **Página da peça:** esteira de fotos de ponta a ponta em loop, com o véu nas vizinhas e o deslize
  (`ProductStage`, `.gallery__stage.strip`); só "Sobre a peça" ao lado (sem repetir o acordeão); bloco de ambiente com
  a foto de projeto ou coleção onde a peça aparece (`ambient_photos`, com pontos clicáveis), uma frase do texto
  (`lib/product/pull-quote.ts`) e um mosaico; ficha técnica com o desenho da fábrica, as amostras que abrem em tela
  cheia e os arquivos; designer com a assinatura e as peças juntas; fundos alternados (`tone-stack--from-paper`).
- **Designer:** as coleções em cartões logo abaixo da descrição.
- **Listas:** a barra Grade/Downloads não se mexe (paginação em linha própria); "Ver mais" por botão, sem limite e sem
  trocar de página.
- **Catálogos:** "Visualizar" abre o PDF numa aba (`GET /downloads/{file}/view`, link assinado com `inline`; `docs/api.md`).
- **Topo:** botão flutuante acima do WhatsApp (aparece depois de rolar, some no rodapé); volta ao topo suave em todo
  lugar; o WhatsApp muda de cor sobre o rodapé (`ScrollTop`).
- **Páginas:** vídeo curto em loop no banner (`cover_video`, painel, API de gestão e conector), usado pela Fábrica; a
  página Produtos usa o banner cadastrado em Páginas.

### 48.1 Pendente

- Conteúdo de 30/11 (banner da home só com o vídeo Clara Arte, capas de Área interna, externa e Fábrica com o filme,
  texto novo da Fábrica, tirar as fotos soltas): arquivos prontos, falta enviar pela API de gestão. Precisa de uma
  chave (Painel › Sistema › API e conectores) e de um `GOOGLE_DRIVE_TOKEN` novo nas configurações do ambiente.
- Banner da página Produtos: só no OneDrive (pede login); pedir no Google Drive.
- Peças novas com foto (reunião de 27/11): a planilha não está no Drive compartilhado.
- Capa de costas do Sofá Royale e pontos errados nas fotos (lista do Matheus); foto de Lançamentos (Matheus).

## 51. 01/12/2026: segurança e desempenho, lote 1 (decisões do VTX Tap aplicadas aqui)

O Pedro trouxe as decisões de segurança e desempenho do VTX Tap; o estado de cada item, traduzido para esta stack, está
em `docs/seguranca-e-desempenho.md`. O lote 1:

- **IP do visitante forjável (achado com prova no preview):** com `TRUSTED_PROXIES=*` o Laravel confiava em 0.0.0.0/0
  e o IP era o primeiro item do X-Forwarded-For, escrito pelo visitante: cada pedido com um cabeçalho inventado contava
  como outro visitante e o limite por IP não valia. `App\Support\TrustedProxies`: redes internas sempre, mais os proxies
  listados; `ClientIpTest`.
- **Teto por dia** nos formulários públicos (60) e nos downloads (600) por IP, além do limite por minuto.
- **Índice em toda chave estrangeira:** 32 faltavam no SQLite do preview (categoria, área, designer, linha das peças...).
  Migração `2026_12_01_100000` e `ForeignKeyIndexTest`.
- **Cache vencido limpo todo dia** (`limpar-cache-vencido`): as chaves do limite por IP ficavam para sempre na tabela.
- **Backup conferido como restauração** (`integrity_check`, as mesmas tabelas, cada tabela lida) e alerta no sino se
  falhar ou se passar de 27 horas sem um backup conferido.
- **Upload pela API de gestão conferido pelo conteúdo** (primeiros bytes), não só pela extensão.
- **Portão de segurança** (`scripts/security-gate.mjs`, `pnpm check:security`, CI `security`): segredos e arquivos
  proibidos nos arquivos e no histórico (nenhum achado), cabeçalhos, CSP e código perigoso.
- **Modelo de PR** com as revisões de segurança e de desempenho; **plano de incidentes** (`docs/plano-de-incidentes.md`).
- Pendente com o dono: encarregado de dados, backup fora do servidor em produção, 2FA e proteção de branch nas contas,
  código recente para ações sensíveis no painel. Lote 2: medidas de desempenho e o orçamento no CI.

## 49. 01/12/2026 (tarde): revisão v3 da Franccino ("Revisão Website v3")

Branch `feat/revisao-v3`, saída da `develop`.

- **Cabeçalho:** sem redes sociais (ficam só no rodapé, pedido do Pedro Ivo). No computador, duas linhas: busca, PT/EN e
  sacola em cima, à direita; os títulos embaixo, encostados à direita (`--header` 100 px a partir de 1181 px). Resolve o
  menu passando da tela e cortando o PT/EN e a lista. A sacola leva a contagem presa a ela (sem o texto "Lista de
  desejos"). Vidro fosco ao rolar (papel 80% com `backdrop-filter`); o nome `site-header` da troca de página só vale
  durante o movimento (`:active-view-transition`), senão o navegador não desfoca atrás do cabeçalho.
- **Produtos:** abre ao passar o mouse; o clique leva a todos os produtos. No menu recolhido, o toque abre a lista (com
  "Ver todos os produtos").
- **Página da peça:** quantidade e "Adicionar à lista" (novo texto) sem contorno, texto e sacola. Esteira de fotos: as
  vizinhas clareiam por transparência (o filtro antigo passava por cinza e piscava um quadrado escuro).
- **Lista de desejos:** quantidade menor, sem contorno, fundo cinza claro.
- **Fotos retas:** designers (lista, home, coleção, página, faixa da peça) e Corporativo (faixas e mosaico da home).
- **Fábrica:** linha do tempo com marcador em cada linha, uma coluna por ano, setas sem contorno; "Ver mais" sem a
  quantidade; títulos das galerias no tamanho de título de seção; "Início de colaborações com designers" vira "Novas
  colaborações com designers" (migration `2026_12_01_110000`, pt e en).
- **Rodapé:** Pinterest, Facebook e LinkedIn (settings migration `2026_12_01_100000`, só onde o campo está vazio) e o
  Casoca só com a marca (o arco).
- **Listas:** a contagem de peças fica, menor (12 px).
- **Pendente:** foto da Área interna (o link do OneDrive pede login); Casoca só no rodapé ou também em outro lugar (a
  Franccino ainda vai decidir; hoje fica só no rodapé). Levantamento das peças que faltam (Drive e site antigo) em
  andamento numa sessão separada.

## 50. 01/12/2026 (noite): ajustes depois da revisão v3

Branch `fix/revisao-v3-ajustes`, saída da `develop`.

- **Cabeçalho de volta a uma linha** (as duas linhas ficaram ruins): 72 px, espaços menores entre 1240 e 1439 px, e o
  menu recolhe abaixo de 1240 px (`COLLAPSED_NAV_QUERY`). Conferido de 1240 a 1920 px sem sobreposição.
- **Coleções abre no hover**, como Produtos; o clique leva à página. O painel aberto tem o vidro fosco do cabeçalho.
- **Cantos arredondados de volta** nas fotos dos designers e do Corporativo; o traço de rolagem do banner com 2 px de
  raio.
- **Rodapé:** "Casoca" escrito ao lado da marca.
- **Home:** sem a linha fina entre a faixa da Fábrica e o rodapé.
- **Página da peça com o 3D aberto:** na volta, a esteira reaparece para a foto do centro encolher até o card.
- **Capa da Área interna:** a foto enviada pelo Pedro Ivo entrou pela importação (o arquivo tem 1600 px).

### 50.1 02/12/2026: busca com vidro e linha de rolar

- **Busca do cabeçalho:** abre com o mesmo vidro fosco do cabeçalho e dos menus. Com sugestões na tela, o vidro vira
  papel sólido logo abaixo do campo, num degradê de 128 px, para a lista ficar legível.
- **Linha de rolar do banner:** 2 px com raio de 50% (`radius.css`): as pontas afinam e se arredondam. Com 3 px ficava
  grossa, e com raio de 2 px a ponta parecia quadrada.

### 50.2 02/12/2026: WhatsApp e foto do menu

- **WhatsApp:** aparece junto com o botão "Topo", não ao abrir a página: na home, depois do banner em tela cheia; nas
  outras páginas, a partir de 240 px rolados (`lib/ui/use-scrolled-past.ts`, usado pelos dois botões).
- **Escolha da cidade:** com 6 cidades ou mais, a conversa ganha um campo que procura cidade, estado ou loja (sem acento)
  e botões por estado (`filterWhatsappCities`, `whatsappStates`).
- **Foto que flutua no menu do topo (e na busca):** ia parar longe do ponteiro, às vezes abaixo do painel. O vidro
  (`backdrop-filter`) do painel faz o `position: fixed` da prévia contar a partir do painel, não da janela. O `RowPeek`
  agora mede onde fica o canto da prévia e desconta.

### 50.3 02/12/2026: botões na segunda seção, fotos do hover, coleções do designer e menu recolhido

- **Topo e WhatsApp:** aparecem a partir de 240 px rolados em todas as páginas; na home, quando a segunda seção sobe
  (esperar o fim do banner fazia os dois aparecerem só na terceira). Somem com o menu recolhido aberto.
- **Fotos que flutuam no hover:** a prévia (`RowPeek`) vai para o fim do `<body>` por portal. Na busca, a última linha
  tinha as fotos cortadas pelo painel que rola. Nas opções dos filtros e do menu, a foto tinha faixas brancas dos lados:
  a classe `row-peek--natural` (foto preenchendo o quadro) nunca era posta. Borda das fotos em `--line-strong`, para a
  foto de fundo branco não sumir na página branca.
- **Coleções na página do designer (e na página Coleções):** o cartão com a arte "COLEÇÃO X" voltou a fazer a foto
  crescer até o banner da coleção e voltar (estava desligado porque a arte e o banner são fotos diferentes).
- **Menu recolhido (celular e zoom grande):** o mesmo vidro da busca, fosco em cima e papel sólido embaixo; o painel de
  dentro sem um segundo desfoque.

### 50.4 02/12/2026: a coleção na página da peça

- A página falava do designer, da linha e da categoria, nunca da coleção. Agora a ficha tem "Coleção" com o link para
  ela (todas, quando a peça está em mais de uma) e, depois do designer, a seção "Mais da {coleção}" com até 8 peças da
  primeira coleção e "Ver a coleção" (`getCollection` na página da peça, esteira `scope="collection"`). Sem coleção,
  nada aparece.

## 52. 02/12/2026: segurança e desempenho, lote 2 (medidas e orçamento)

- **Medidas no preview** (Chrome, build de produção), em `docs/seguranca-e-desempenho.md`, "Medidas": o que mais pesa é
  a distância até o servidor (~45 KB/s, contra ~240 KB/s de um CDN pela mesma conexão); CDN na frente fica com a
  infraestrutura.
- **zod fora do navegador:** ia em toda página (31 KB com gzip) pela lista de orçamento do cabeçalho e pelas variáveis
  públicas. `lib/quote/list.ts` confere à mão; as públicas foram para `lib/env-public.ts` (sem zod), e o `env.ts`
  reexporta. −30 KB de JS por página; o zod fica só na Sala para montar.
- **Capa do filme** de projetos e coleções com as versões reduzidas (saía o original, 369 KB no Clara Arte).
- **Orçamento de desempenho no CI** (`scripts/perf-budget.mjs`, `pnpm check:perf`, `web/perf-budget.json`): JS e CSS
  de cada página com gzip, limite de hoje + 10%; página nova sem limite falha.
- **`Timing-Allow-Origin` nas fotos** (Caddy da API), para o navegador medir o peso delas.
- Pendente (conteúdo): o filme do Clara Arte tem 101 MB; reexportar em ~10 a 20 MB.

## 53. 02/12/2026: segurança e desempenho, lote 3 (o resto do arquivo do VTX Tap)

- **Auditoria:** `docs/auditoria-owasp-2026-12-02.md` (Top 10, API Top 10 e ASVS por capítulo), com os achados e o que
  não deu para testar. Estado de cada item: `docs/seguranca-e-desempenho.md`.
- **Painel:** limite de login por conta; código do aplicativo de novo nas ações sensíveis (`RecentCode`, só para quem tem
  2FA); avisos de muitas senhas erradas e de entrada de IP novo; avisos também por e-mail (`PANEL_ALERTS_BY_MAIL`,
  desligado por padrão); senha nova conferida em vazamentos (produção); fonte servida daqui, sem o Google.
- **Rede:** foto por link presa ao IP conferido (`PublicUrl`); limites da API de gestão e do OAuth contam antes de
  conferir; busca sugerida e relatório da CSP do site com limite por visitante (`CLIENT_IP_HEADER` atrás da Cloudflare);
  Turnstile no cadastro de download.
- **Testes:** `AttackTest`, `PublicSurfaceTest` (inventário das rotas públicas em `tests/fixtures/public-routes.json`).
- **Desempenho:** zod fora do navegador de vez; trava de consulta em laço nos testes; aviso semanal de fotos e vídeos
  pesados (`franccino:media:heavy`); tempo das páginas no CI (`scripts/perf-pages.mjs`).

## 51. 02/12/2026: peças novas da planilha da Franccino

- **Levantamento:** o Drive "Site Franccino" tem 86 pastas de peças com foto ou bloco que não estão no site, e 51 pastas
  vazias. A planilha extraída do site antigo (`_DADOS DOS PRODUTOS EXTRAIDOS DO SITE`, 415 linhas) só tem as peças já
  publicadas.
- **Planilha de produtos da Franccino** (SharePoint, enviada pelo Pedro Ivo em 02/12; o link abre sem login): 545 itens em
  linha, com código, categoria, coleção, designer e indoor/outdoor. As colunas de descrição e de medidas estão vazias.
- **`POST /api/import/products`** (PRs #202 e #203): cadastra peça pelo código da planilha (`sku`), como rascunho; peça
  que já existe pelo código só ganha designer e coleção (`docs/api.md`).
- **No preview:** 84 peças criadas como rascunho (fora do site), com código, nome, área, categoria, designer e coleção
  (quando a planilha diz uma coleção do site). Ficaram de fora a Mesa de jantar Málaga em aço e a Mesa de cabeceira El,
  que estão no "Confirmar antes" do PDF. As 2 peças de designers que não estão no site (Flávio Moreira e Angélica
  Araújo) entraram sem designer.
- **Fotos, blocos e publicação (mesmo dia):** `design/drive/pecas_novas.py` (lista `design/drive/2026-12-02-pecas-novas.json`)
  enviou 177 fotos e 33 blocos (a primeira foto de cada pasta, pelo nome, virou a capa) e publicou as 82 peças com capa
  (PRs #205 e #206: `published` também na peça que já existe). O site passou de 400 para 482 peças. Banco Domo e Poltrona
  Nu ficaram em rascunho, sem foto. As capas não foram revistas pela regra da diagonal virada para a esquerda.
- **Falta, da Franccino:** descrição, medidas e materiais (PDF "Franccino - pecas novas, dados para o site (02-12)",
  entregue ao Pedro Ivo, fora do repositório); confirmar a Málaga em aço e a Mesa de cabeceira El; retrato e texto de
  Flávio Moreira e Angélica Araújo.
- **Código da planilha (Referência) em todas as peças:** as 400 peças que vieram do site antigo não tinham código. O
  `POST /api/import/products` aceita `slug` e `sku` (PR #212) e grava o código só onde está vazio. A correspondência peça →
  código vem da planilha extraída do site antigo (coluna "Cód. planilha"); peças com mais de um código (versões AL e MD
  da Gana e da Shangai, Mesas laterais Pino, Cone e Lua...) ficam com os códigos separados por " / ". Com e sem braço
  dividem o mesmo código, como na planilha da Franccino. A Mesa de cabeceira Isa ficou com o 60.

## 54. 02/12/2026 (tarde): peças novas em 404 e capas em fundo branco

- **Peças novas em 404 (PR #208):** as 84 peças publicadas hoje respondiam 404 no site. O `dynamicParams = false` do
  layout `[locale]` (16/11, para barrar robôs) valia para todas as rotas abaixo dele: peça, coleção, designer ou
  lançamento criados depois do build só abriam no deploy seguinte. Saiu do layout; o idioma inválido continua em 404
  pela guarda do layout e por uma guarda nova na página inicial. Conferido num build de produção com uma peça só
  pré-gerada: a nova passou de 404 para 200, e `/wp-login.php` e peça inexistente continuam 404. Na `main` pelo #209.
- **Capas (lista `/pt/lista/djrx7jj2` do Pedro Ivo e as 84 peças novas):** fundo cinza ou preto, filetes finos nas bordas
  e capa de lado ou virada para a direita. Para cada peça, a foto escolhida é a diagonal com a frente para a esquerda
  (nas compridas, a ponta direita mais perto) e, sem ela, a de frente. A foto passou por recorte (rembg, modelo
  BiRefNet, rodado fora do servidor) e foi posta em fundo branco puro, 4:3, sem sombra, com a mesma margem.
  - 88 capas enviadas pela importação (`/api/import/media`); em 20 peças a foto escolhida era outra, e a capa antiga
    foi para a galeria antes (`products_cover_from_gallery`).
  - Conferidas pela API: as 90 capas (82 novas e 8 antigas da lista) com a borda 100% branca.
  - Espelho Ambar e Espelho Jaspe ficaram com a capa original (já em fundo branco): o recorte tirava o vidro.
  - Fotos pequenas (300 a 1000 px) ficam um pouco moles; precisam do original em alta (Puff Jelly, Mesa lateral Bella,
    Mesa lateral Haida, Poltrona Grécia, entre outras).
  - Sem foto virada para a esquerda nem de frente, ficaram com a melhor que havia: Banco Porto, Poltrona Jelly, Puff Lago
    e Puff Terezinha.
  - Peças com foto sem fundo (`cutout`) feita da capa antiga: refazer quando a capa mudou de ângulo (ex.: Banqueta Lisa).
- **Ferramenta:** `design/recortes/capa_branca.py` (capa em fundo branco); o `design/recortes/recortar.py` continua
  servindo para a foto sem fundo do carrossel.

### 54.1 02/12/2026 (noite): segunda rodada das capas, recortes, coleções em inglês e revisão do painel

- **Capas, segunda rodada:** fundo colorido, filetes ou sombra comprida até a borda em Cadeira Toé, Cadeira Sopro, Poltrona
  Orvalho, Cadeira Austria, Mesa de centro Pedras, Mesa de jantar ARP e Banco ARP; refeitas em fundo branco puro, sem
  sombra. Sofá Datini e Puff Dara estavam virados para a direita: espelhados. Puff Jelly com borda pixelada: a foto
  passou por super-resolução (EDSR x4, OpenCV) antes do recorte. Banco Porto voltou ao lado original (o espelho o virava
  para a direita); Bandeja Capri, Poltrona Jelly, Puff Lago e Puff Terezinha espelhados.
- **Sofá Royale:** o carrossel mostrava a foto sem fundo da capa antiga (de costas) e a galeria tinha sofás de outros
  modelos (fotos 2002, 2003, 2267 e 2823 removidas). Banco ARP: as fotos de mesa (2667, 2668) saíram e a capa é a 2665.
- **Capa que muda em um lugar muda em todos (PR #213):** a foto sem fundo (`cutout`) é feita da capa; quando chega capa
  nova, ou uma foto da galeria vira capa, a foto sem fundo antiga sai (`ClearsStaleCutout`) e o carrossel usa a capa até
  chegar outra. A API de gestão avisa. As fotos sem fundo das 73 peças que tinham uma foram refeitas da capa atual.
- **Busca do cabeçalho (PR #213):** às vezes abria a peça sem animação e a lista de sugestões ficava por cima. O
  `usePathname` do next-intl devolve o modelo da rota (`/products/[slug]`), igual entre duas peças: a busca não via a
  troca de página. Agora usa o caminho real (`next/navigation`), também no menu. "Mais peças de {designer}" com o mesmo
  título das outras esteiras.
- **Lista de desejos:** botão "Limpar lista", com o segundo toque para confirmar (PR #211).
- **Coleções em inglês (PR #215):** a coleção tinha uma capa só, e a arte em inglês enviada pelo painel trocou a do
  português (Traço: o cartão em português foi devolvido pela lista do site antigo). Agora há "Capa em inglês" e "Arte do
  cartão em inglês" (`cover_en`, `card_en`), opcionais, no painel, na API de gestão e na importação; a API pública usa a
  versão em inglês em `locale=en`. Depois do deploy: enviar as artes do zip "artes das coleções (02-12) EN" (banner e
  cartão das 11 coleções) pela importação, `collection=cover_en` e `card_en`.
- **Alternadores (PR #216):** Grade/Downloads e Fotos/3D retos no meio; a metade escolhida preenche o lado inteiro.
- **Revisão do painel (PR #218):** texto em inglês vazio (`<p></p>`) escondia o português no `/en`; editor só com o que
  o site mostra; apagar categoria ou grupo em uso dava erro 500; reordenar e ligar peças não avisava o site; reordenar
  peças com filtro bagunçava a ordem; arquivos e links novos iam para o topo; a API de gestão apagava os outros textos do
  aviso de cookies. Ficam para depois: imagem do banner e da página em inglês (mesmo caso da coleção), variações vistas
  só de um lado no painel, pontos clicáveis que somem ao trocar a foto e arquivos técnicos que ficam no disco quando o
  dono é apagado.
- **CI:** a `develop` estava vermelha no job `api` por um teste do #212 (dois designers com o mesmo endereço no MySQL);
  corrigido no #217.

## 55. 04/12/2026: ajustes do celular (23 itens) e pedidos do mesmo dia

Branch `fix/mobile-04-12`, saída da `develop`. Conferido num `next dev` contra a API do preview, com Playwright no
iPhone 13 e no iPad (toque simulado nos arrastes).

- **Banner da home no celular:** o vídeo do Clara Arte começa em 7,3 s, depois do título "Franccino" (`HeroVideo`,
  `MOBILE_SKIP`, pelo nome do arquivo). É provisório, até chegar um vídeo próprio para o celular.
- **Rodapé:** sem o botão "Topo" fixo; no celular, as redes logo abaixo do endereço, telefone e e-mail.
- **Botões flutuantes:** "Topo" sempre flutuando acima do WhatsApp (também sobre o rodapé). Os dois somem com o menu ou a
  busca abertos.
- **Busca do cabeçalho no celular:** o toque na sugestão faz a foto crescer até a página da peça. Na sobra da direita,
  as fotos da peça empilhadas (`PeekStack`): sem repetir a capa, a 1ª e a 2ª inteiras e as outras empilhadas atrás,
  cantos arredondados.
- **Faixas que se arrastam:** a faixa de designers da home anda com o dedo (`RailArrows`, `useRailDrag`).
- **Galeria da peça:** a faixa de fotos segue o dedo e troca de foto ao soltar (`ProductStage`).
- **Menu do celular:** o submenu de Produtos e Coleções numa caixa com fio, no mesmo vidro do menu, sem bege. O menu
  aberto é vidro por inteiro, sem degradê. "Ver todos os produtos" virou link sublinhado, longe de Lançamentos.
- **Downloads (tabela) no celular e no tablet:**
  - a coluna da linha aparece pela metade (sinal de que rola para o lado);
  - o "+" fica preso à direita sobre um degradê;
  - entre os arquivos e o "+" ficam as fotos empilhadas.
- **Coleções (página e cartões do designer):** véu mais leve no toque, e o "Saiba mais" no canto de baixo, à esquerda,
  como em Lançamentos.
- **Ponto clicável no celular:** cartão menor (132 px).
- **Setas da linha do tempo (Fábrica):** iguais às das faixas de peças (caixa com contorno, embaixo, à direita).
- **Catálogos, "Visualizar":** depois do cadastro, o PDF abre na mesma aba (a aba nova era bloqueada). No Android,
  ver a seção 57.
- **Contato e Seja um parceiro:** os canais com o rótulo em cima e o valor embaixo (`facts--stacked`).
- **Grade no celular:** a peça com outras cores mostra as miniaturas delas no canto de baixo da foto (`plate__colors`).
- **Filtros no celular:**
  - a opção com foto (coleção, designer) mostra a miniatura na ponta direita, em zigue-zague para os lados, com o mesmo
    espaço vertical entre todas;
  - a barra de filtros fica presa sob o cabeçalho também no celular.
- **Aviso de "adicionada":** só "Adicionada à lista", sem o nome da peça.
- **AR:** `ar-scale="fixed"`: a peça no tamanho real, sem ampliar com os dedos.
- **Caminho (breadcrumb) em tela pequena (até 48rem):** no máximo os 3 últimos itens numa linha, com "…" no começo que
  abre o caminho inteiro (`CrumbsMore`).
- **Quantidade:** o número troca rolando, para cima ao aumentar e para baixo ao diminuir (`RollingNumber`, em todo
  `QuantityStepper`).
- **Verificação:**
  - site: lint, typecheck, 516 testes, build como no CI, `check:perf` e `check:security`;
  - API: sem mudança.
- **Ambiente local:** o Turbopack do `next dev` parou de recompilar o CSS. Para voltar, apagar `web/.next/dev` com o
  servidor parado.

## 56. 04/12/2026 (noite): o painel no celular

Pedido do Pedro Ivo: uma passada leve no painel pelo celular, sem auditoria completa. Branch `fix/painel-celular`.

- **Conferido:** as 47 telas do painel (listas, criar e editar de cada recurso, Início, Ajuda, API e conectores,
  Configurações, Perfil) num iPhone 13 (390 px), com o painel rodando local. Nenhuma tela passa da largura; o tour de
  boas-vindas cabe; as listas rolam para o lado dentro da tabela (o comportamento do Filament), com a página parada.
- **Corrigido:** os campos dentro de blocos dentro de blocos ficavam espremidos (no FAQ de Páginas, o campo da pergunta
  tinha 198 px). Cada nível (aba, bloco do construtor, item da lista, seção) somava até 48 px de margem; no celular a
  margem é menor (`styles.blade.php`), e o mesmo campo passou para 278 px.
- **Ambiente local:** o `composer install --no-scripts` não publica os arquivos do Filament, e o painel abre sem estilo.
  Rodar `php artisan filament:assets` depois da instalação.

## 57. 04/12/2026 (noite): segundo retorno do celular

Branch `fix/celular-04-12-b`, saída da `develop`. Conferido num `next dev` contra a API do preview, com Playwright no
iPhone 13 e no computador.

- **Menu do celular:** volta o degradê do cabeçalho (papel embaixo, mais claro em cima). Só o submenu de Produtos e
  Coleções é vidro, de uma borda à outra, mais transparente e mais desfocado, sem borda. Como um vidro dentro de outro
  não enxerga a página, o papel do menu fica nas linhas e não no menu inteiro (`chrome.css`).
- **Lista dos filtros no celular:** abria com 3 opções e a primeira cortada. A barra de filtros presa tinha rolagem
  própria e cortava a lista. Agora a lista abre para o lado com mais espaço e, para cima, para embaixo do cabeçalho
  (`Select.tsx`, `--select-room`).
- **Aviso de "adicionada" no celular:** uma linha só, "Adicionada à lista" e "Ver" em versalete sublinhado.
- **Acabamento em detalhe** (peça e Acabamentos, celular e computador): o cabeçalho pulava e sumia durante a animação.
  A camada própria do cabeçalho na troca de página ficava por cima da janela. Durante a animação da janela, o cabeçalho
  fica sem camada (`data-vt-dialog`, `motion.css`).
- **Vídeo da home no celular:** começa em 7,6 s, já na cena da mulher em pé, e só aparece por cima da foto depois de
  chegar lá (`HeroVideo`). Não deu para ver tocando aqui (o Chromium sem H.264); conferir no celular depois do deploy.
- **Linha do tempo da Fábrica:** a faixa tinha a altura do ano mais comprido (2021, com 433 px no celular), e as setas
  ficavam longe dos anos à vista. A altura agora acompanha os anos à vista, com transição (`Timeline.tsx`,
  `--tl-height`): no começo da faixa, o bloco passou de 590 para 351 px no celular.
- **PDF no Android:** o Chrome do Android 12 ou mais novo (versão 135 em diante) abre PDF na própria aba, e a API já
  manda o PDF para abrir (`inline`). Baixam: aba anônima, Android 11 ou mais antigo e o Samsung Internet (que oferece
  abrir com outro app). Sem mudança e sem leitor próprio (pdf.js).
- **Depois do deploy (mesmo dia):**
  - o "quadro da vista aérea" no celular era a capa do banner (`clara-capa`, o primeiro quadro do filme), que aparece
    até o vídeo carregar. No celular, com o vídeo que pula a abertura, a capa fica escondida e o banner fica escuro até
    o quadro da cena da mulher em pé (`hero--skip-mobile`, `lib/home/hero-video.ts`);
  - menu do computador (Produtos e Coleções): o mesmo degradê do menu do celular e da busca, vidro logo abaixo do
    cabeçalho e papel atrás das categorias.
  - O site compila ao subir: depois do merge, as mudanças levam alguns minutos para aparecer, e a aba aberta pede
    recarregar.
- **Terceiro retorno (mesmo dia):**
  - submenu do celular de volta à caixa encaixada embaixo de Produtos e Coleções, arredondada e sem borda, com vidro
    fosco no lugar do bege; o menu voltou ao degradê de antes (sem a página aparecendo por trás);
  - computador: o degradê da busca e dos menus vai do vidro ao papel numa curva suave, sem a linha onde o vidro acaba,
    e o fio entre o cabeçalho e o painel aberto some.
- **05/12/2026:** o vidro da caixa do submenu do celular não aparecia: um desfoque dentro de outro não enxerga a página,
  e atrás da caixa só havia o papel do menu. O papel passou para as linhas do menu e para a borda da caixa (box-shadow
  sem desfoque); a caixa fica quase transparente (papel a 40%) e mostra a página desfocada pelo menu (28 px).
- **05/12/2026 (segunda rodada):** o degradê do menu quebrava no meio de "PRODUTOS" (metade vidro, metade papel), e a
  faixa de papel presa embaixo do menu cortava as linhas ao rolar ("Sofás" pela metade). Agora o menu é só vidro; o
  degradê da primeira linha chega ao papel antes da caixa, o papel da linha cobre o título, as margens e o espaço embaixo
  da caixa, e o papel do fim vem da última linha, que rola junto. A caixa ficou um pouco mais branca (papel a 55%).
- **05/12/2026 (terceira rodada):** nos cantos, o papel das margens cobria o degradê do título (branco até o cabeçalho e
  vidro de repente); as margens agora começam abaixo do título. A caixa do submenu ficou mais clara (papel a 70%).
- **05/12/2026 (quinta rodada):**
  - menu do celular: as linhas longe do topo ficavam sem papel (a máscara tinha a altura da linha e acabava antes dela;
    estava assim na `main` desde o #240). A parte de baixo da máscara agora é bem alta, e as duas partes se sobrepõem
    1 px (sem a linha fina no fim da faixa);
  - faixa de cima com a curva da busca: papel a 80% em cima (o mesmo da caixa do submenu, sem borda entre as duas),
    chegando ao papel em 224 px. A caixa do submenu também passa pela faixa;
  - coleções na home: no celular (até 48rem), a arte do cartão da página Coleções no lugar da faixa do banner
    (`ApiImage`/`MorphImage` com `narrow`, um `<picture>`; uma foto só, para não repetir o nome da transição);
  - foto que flutua das coleções (menu, filtros, sugestões da busca): a arte do cartão, onde houver.
- **05/12/2026 (sexta rodada):** a foto que cresce da coleção (home no celular → página da coleção, e a volta) estava
  quebrada desde a troca pela arte do cartão. Na ida, o banner usava a arte do cartão como foto provisória e trocava
  no fim; na volta, a faixa mostrava o banner largo e só depois a arte. Agora a foto provisória só vem da origem quando
  é a mesma foto (`isSamePhoto`, pelo `/media/{id}/` do endereço) e, em tela estreita, sai da foto `narrow`
  (`MorphImage`). Vale também para o cartão da página Coleções e do designer.

## 58. 04/12/2026: segurança e desempenho, lote 4

Continuação das seções 51 a 53. Branch `feat/seguranca-desempenho-lote-4`. O estado de cada item segue em
`docs/seguranca-e-desempenho.md`.

- **Achado 13 (alto), corrigido:** as fotos do painel aceitavam qualquer `image/*`, SVG com script incluso, servido no
  domínio do painel. Agora só JPEG, PNG e WebP, e o painel confere os primeiros bytes de fotos, PDF, GLB e vídeo
  (`App\Rules\FileContent`, que usa o mesmo `IncomingFile::bytesMatch` da API de gestão). SVG que já estava em
  `/storage` sai com CSP `sandbox` (`docker/Caddyfile`).
- **Foto reduzida no navegador:** acima de 3200 px, o painel reduz antes de subir. O navegador pode devolver WebP com
  nome `.jpg`; o `PanelUploads::fileName` grava a extensão do conteúdo.
- **CSP:** a API responde `default-src 'none'`; o painel tem CSP própria (`SecurityHeaders::policy`). O `'unsafe-eval'`
  fica: com o `csp_safe` do Livewire o painel quebrou (centenas de erros no console), testado em 02/12.
- **Backup:** o zip semanal é lido até o fim (número de arquivos, tamanho e CRC); com falha, apaga e avisa. Os nomes no
  zip usam `/` (o teste falhava no Windows).
- **CI das imagens:** carrega o catálogo de demonstração com fotos geradas ali (`scripts/ci-demo-images.php`), espera a
  fila, mede as páginas (agora também a de uma peça) e roda `scripts/load-test.mjs` (20 visitantes ao mesmo tempo).
  Nunca rodar o teste de carga contra o preview: o script recusa endereço que não seja local.
- **ASVS item a item:** `docs/asvs-4.0.3-nivel-2.md`. O mais importante que falta: os containers rodam como root
  (1.2.1), para um PR próprio testado no CI das imagens.
- **CLS da lista de produtos no celular (0,125 → 0):** os filtros esperavam a hidratação para se recolher e empurravam
  a lista para cima. Agora nascem recolhidos com `@media (scripting: enabled)` (`catalog.css`). Os limites de
  `web/perf-pages.json` foram regravados com o catálogo (os anteriores eram do site vazio).
- **Laravel 13.45** (PR #225): 16 alertas de segurança de 03/12 reprovavam o `composer audit` de todos os PRs.
