# Auditoria de segurança: OWASP Top 10, API Top 10 e ASVS

02/12/2026. Só leitura no preview; os testes ativos rodaram no banco de teste, com dados fictícios. Prova de cada item:
um teste do repositório, um arquivo ou uma chamada feita ao preview (marcada "preview"). O ASVS 4.0.3 está aqui por
capítulo e, desde 04/12, item a item em `docs/asvs-4.0.3-nivel-2.md`; a passada de alguém de fora do projeto continua
recomendada antes do go-live.

## Achados desta rodada

| #   | Gravidade | Achado                                                                                                | Situação                                                                                                                             |
| --- | --------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Alta      | O IP do visitante era forjável (`TRUSTED_PROXIES=*` = 0.0.0.0/0): o limite por IP não valia           | Corrigido (lote 1, `ClientIpTest`); forjar não zera mais o contador (preview)                                                        |
| 2   | Média     | `GET /api/suggest` do site, sem limite, chamava a API pela chave do site, que não tem limite          | Corrigido: 120 por minuto por visitante (`rate-limit.test.ts`)                                                                       |
| 3   | Média     | Login do painel com limite só por IP: trocando de IP, a mesma conta podia ser tentada sem fim         | Corrigido: 10 tentativas por 15 minutos por conta (`AttackTest`)                                                                     |
| 4   | Média     | Foto por link na API de gestão: o nome era resolvido de novo na conexão (DNS rebinding)               | Corrigido: a conexão usa o IP conferido (`PublicUrl`)                                                                                |
| 5   | Média     | Limites da API de gestão e do OAuth conferiam antes de contar (chamadas simultâneas passavam juntas)  | Corrigido: conta e depois confere (`AttackTest`)                                                                                     |
| 6   | Baixa     | `POST /api/csp-report` lia o corpo inteiro e escrevia no log sem limite                               | Corrigido: 60 por minuto, tamanho conferido antes                                                                                    |
| 7   | Baixa     | Cadastro de download sem Turnstile (contato e newsletter tinham)                                      | Corrigido (`DownloadLeadTest`)                                                                                                       |
| 8   | Baixa     | Upload pela API de gestão conferido só pela extensão                                                  | Corrigido (lote 1)                                                                                                                   |
| 9   | Baixa     | Senha nova do painel não era conferida em bases de senhas vazadas                                     | Corrigido, ligado em produção (`PANEL_CHECK_LEAKED_PASSWORDS`)                                                                       |
| 10  | Baixa     | O painel pedia a fonte ao Google em cada página                                                       | Corrigido: a fonte sai do próprio servidor                                                                                           |
| 11  | Baixa     | CSP do site com `'unsafe-inline'` em `script-src`                                                     | Aceito (decisão registrada); em bloqueio na produção                                                                                 |
| 12  | Baixa     | O painel e a API não têm CSP própria                                                                  | Lote 4: a API fechada (`default-src 'none'`); o painel com CSP, mas com `'unsafe-eval'` (a versão sem ele, testada, quebra o painel) |
| 13  | Alta      | As fotos do painel aceitavam qualquer `image/*`, SVG com script incluso, servido no domínio do painel | Corrigido (lote 4): só JPEG, PNG e WebP, conferidos pelo conteúdo; SVG em `/storage` com `sandbox` (`UploadAndPolicyTest`)           |

## OWASP Top 10 (2021)

| Item                        | Resultado | Prova                                                                                                                                                                                                                                                                                                                                                            |
| --------------------------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A01 Controle de acesso      | Atende    | `AuthorizationMatrixTest` (cada perfil em cada modelo), `PanelSecurityTest`, escopos da API de gestão (`ManageRestTest`), `PublicSurfaceTest` (rota nova falha), `/admin/users` sem login redireciona e a API de gestão sem chave responde 401 (preview)                                                                                                         |
| A02 Criptografia            | Atende    | HTTPS com redirecionamento 301; TLS 1.0 e 1.1 recusados, 1.2 e 1.3 aceitos (preview); HSTS; senhas com hash; chaves e tokens só como SHA-256; segredo do 2FA cifrado (`User::casts`)                                                                                                                                                                             |
| A03 Injeção                 | Atende    | Consultas cruas todas com parâmetros (busca por `whereRaw`/`selectRaw` em 02/12); nenhum `unserialize`, `exec` de sistema ou `{!! !!}` com texto de visitante; XSS testado no e-mail da equipe e no HTML do catálogo (`AttackTest`)                                                                                                                              |
| A04 Desenho inseguro        | Atende    | Limites por IP, conta e dia; idempotência e versão na API de gestão; código de novo nas ações sensíveis (`RecentCode`)                                                                                                                                                                                                                                           |
| A05 Configuração            | Parcial   | `.env`, `.git`, logs e `vendor` respondem 404 ou 403; erro sem detalhe interno; TRACE 405; origem estranha sem CORS (preview). Falta CSP em bloqueio no site; o painel tem CSP com `'unsafe-eval'` (achados 11 e 12)                                                                                                                                             |
| A06 Componentes vulneráveis | Atende    | `composer audit` e `pnpm audit` sem achado em 02/12; os dois rodam no CI; Dependabot ligado                                                                                                                                                                                                                                                                      |
| A07 Autenticação            | Atende    | 2FA obrigatório para administradores em produção; senha de 12 com letra e número, conferida em vazamentos; limite por conta e por IP; sessão de 2 horas e "lembrar de mim" de 7 dias, cookie `secure`, `httponly` e `samesite=lax` (preview); trocar a senha derruba as outras sessões (`AuthenticateSession`). **No preview o 2FA está desligado de propósito** |
| A08 Integridade             | Atende    | Dependências travadas; CI com lint, análise estática e testes; nenhum script de CDN no site                                                                                                                                                                                                                                                                      |
| A09 Registro e alerta       | Parcial   | Registro de atividade do painel e da API; avisos no sino (erro, fila, site fora, backup, muitas senhas erradas, entrada de IP novo) e por e-mail se `PANEL_ALERTS_BY_MAIL`. Falta um serviço externo (Sentry, conta pendente)                                                                                                                                    |
| A10 SSRF                    | Atende    | `PublicUrl` e `AttackTest` (rede interna, IP literal, porta, usuário na URL, metadados da nuvem)                                                                                                                                                                                                                                                                 |

## OWASP API Security Top 10 (2023)

| Item                               | Resultado | Prova                                                                                                                   |
| ---------------------------------- | --------- | ----------------------------------------------------------------------------------------------------------------------- |
| API1 Autorização por objeto        | Atende    | Um cliente só; foto, arquivo e link conferidos contra o registro (`ManageRestTest`, `ManageEveryOperationTest`)         |
| API2 Autenticação                  | Atende    | Chaves e tokens com hash, prazo e revogação; OAuth 2.1 com PKCE, código e renovação de uso único (`ManageMcpOAuthTest`) |
| API3 Autorização por campo         | Atende    | Campo desconhecido recusado com 400; a API pública devolve recursos com lista fixa de campos                            |
| API4 Consumo de recursos           | Atende    | Limites por minuto e por dia; listas com tamanho máximo; arquivos com tamanho máximo                                    |
| API5 Autorização por função        | Atende    | Escopo por área e por leitura/escrita; `AuthorizationMatrixTest`                                                        |
| API6 Fluxos sensíveis              | Parcial   | Turnstile nos três formulários quando a chave está configurada (conta da Cloudflare pendente); limites por dia          |
| API7 SSRF                          | Atende    | Como A10                                                                                                                |
| API8 Configuração                  | Parcial   | Como A05                                                                                                                |
| API9 Inventário                    | Atende    | `tests/fixtures/public-routes.json`, OpenAPI gerado do catálogo                                                         |
| API10 Consumo de APIs de terceiros | Atende    | Turnstile e senhas vazadas só como resposta sim/não; metadados de cliente OAuth com 20 KB e 5 s no máximo               |

## ASVS 4.0.3, por capítulo

| Capítulo              | Resultado | Observação                                                                    |
| --------------------- | --------- | ----------------------------------------------------------------------------- |
| V1 Arquitetura        | Atende    | Mapa em `docs/seguranca-e-desempenho.md`                                      |
| V2 Autenticação       | Atende    | Ver A07                                                                       |
| V3 Sessão             | Atende    | Ver A07                                                                       |
| V4 Acesso             | Atende    | Ver A01                                                                       |
| V5 Validação e saída  | Atende    | Ver A03                                                                       |
| V6 Criptografia       | Atende    | Ver A02                                                                       |
| V7 Erros e logs       | Atende    | Erro sem detalhe; log da API sem valores                                      |
| V8 Dados pessoais     | Parcial   | Prazos com limpeza diária e plano de incidentes; falta o encarregado de dados |
| V9 Comunicação        | Atende    | Ver A02                                                                       |
| V10 Código malicioso  | Atende    | `scripts/security-gate.mjs`                                                   |
| V11 Regras de negócio | Atende    | Limites e idempotência                                                        |
| V12 Arquivos          | Atende    | Tipo pelo conteúdo, também no painel (achado 13); privados por link assinado  |
| V13 API               | Atende    | Ver a tabela da API                                                           |
| V14 Configuração      | Parcial   | Ver A05                                                                       |

## O que não foi testado

- **Um segundo IP no preview.** A prova de que forjar o cabeçalho não muda o contador foi feita de um endereço só; não
  deu para confirmar, de outro endereço, que cada visitante tem o seu contador.
- Infraestrutura (firewall, SSH, 2 fatores nas contas): fora do repositório.
- Negação de serviço. Carga: 20 visitantes ao mesmo tempo no CI das imagens (`scripts/load-test.mjs`, lote 4).
