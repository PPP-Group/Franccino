# ASVS 4.0.3, nível 2, item a item

04/12/2026. Os itens dos níveis 1 e 2 do OWASP ASVS 4.0.3 (os só de nível 3 ficaram de fora), cada um com uma
paráfrase curta, o resultado e a prova. Complementa a `docs/auditoria-owasp-2026-12-02.md`, que viu o ASVS por capítulo.
Foi feita por quem escreveu o código: a passada de alguém de fora antes do go-live continua recomendada.

Resultados:

- **Atende**: com prova (teste, arquivo ou chamada ao preview);
- **Parcial**: existe com uma diferença, explicada;
- **Não atende**: falta; quando é decisão consciente, diz "aceito";
- **Não se aplica**: o recurso não existe aqui;
- **Fora do repositório**: servidor, contas ou processo do dono;
- **Não verificado**: não foi conferido nesta passada (não quer dizer que falta).

## Resumo

| Resultado           | Itens |
| ------------------- | ----- |
| Atende              | 149   |
| Parcial             | 44    |
| Não atende          | 14    |
| Não se aplica       | 31    |
| Fora do repositório | 5     |
| Não verificado      | 11    |
| **Total**           | 254   |

Os "Não atende" que pesam, em ordem:

1. **1.2.1:** os containers da API e do site rodam como root. Uma falha que permita executar código no container teria
   tudo dentro dele. Correção: um usuário sem privilégio no `api/Dockerfile` e no `web/Dockerfile`, com o volume
   `/app/storage` dele. Muda o deploy, então fica para um PR próprio, testado no CI das imagens.
2. **1.7.2:** os registros não saem do servidor (o Sentry depende da conta).
3. **3.3.4:** quem usa o painel não vê nem encerra as próprias sessões abertas (trocar a senha encerra as outras).
4. **2.3.2:** o 2FA aceita só aplicativo, sem chave física (FIDO/WebAuthn).
5. **6.1.1 e 8.3.7:** contatos, newsletter e cadastros de download ficam no banco sem cifra de campo. Na produção, o
   disco do MySQL gerenciado é cifrado pelo provedor (conferir no contrato).

Os outros são decisões registradas (regra de composição de senha, sem antivírus, sem pimenta na senha, sem cofre de
chaves) ou de pouco peso para um site de catálogo com equipe pequena.

## V1 Arquitetura

| ID     | Item                                                 | Resultado           | Prova ou motivo                                                                                      |
| ------ | ---------------------------------------------------- | ------------------- | ---------------------------------------------------------------------------------------------------- |
| 1.1.1  | Ciclo de desenvolvimento com segurança em cada etapa | Parcial             | Portões no CI (lint, PHPStan, testes, audit, `security-gate`); modelo de PR com revisão de segurança |
| 1.1.2  | Modelo de ameaças a cada mudança de desenho          | Parcial             | Pergunta no modelo de PR; não há um modelo de ameaças por mudança                                    |
| 1.1.3  | Histórias com restrições de segurança                | Não atende          | As tarefas no Linear não trazem critérios de segurança                                               |
| 1.1.4  | Fronteiras de confiança e fluxos documentados        | Atende              | "Mapa do sistema" em `docs/seguranca-e-desempenho.md`                                                |
| 1.1.5  | Arquitetura e serviços de fora analisados            | Atende              | Mesmo mapa; Turnstile, haveibeenpwned e OAuth analisados na auditoria                                |
| 1.1.6  | Controles centralizados e reutilizados               | Atende              | Políticas do Laravel, `PublicUrl`, `IncomingFile`, `FileContent`, `SecurityHeaders`                  |
| 1.1.7  | Guia de código seguro para quem desenvolve           | Atende              | `.github/pull_request_template.md` e `docs/seguranca-e-desempenho.md`                                |
| 1.2.1  | Cada componente com conta de sistema sem privilégio  | Não atende          | Os containers rodam como root (ver o resumo)                                                         |
| 1.2.2  | Comunicação entre componentes autenticada            | Atende              | Site → API com `X-Frontend-Key`; o banco só aceita a API                                             |
| 1.2.3  | Um mecanismo de autenticação, testado e monitorado   | Atende              | Login do Filament; `AttackTest`, `WatchSignIns`                                                      |
| 1.2.4  | Todos os caminhos de entrada com a mesma força       | Parcial             | Painel com senha + 2FA; a API de gestão por chave ou OAuth, aprovados por administrador              |
| 1.4.1  | Acesso decidido no servidor                          | Atende              | Políticas; `AuthorizationMatrixTest`                                                                 |
| 1.4.4  | Um mecanismo de acesso para tudo                     | Atende              | A API de gestão passa pelas políticas do painel (`Engine`)                                           |
| 1.4.5  | Acesso por atributo e função, não só papel           | Parcial             | Papel no painel; escopo por área e leitura/escrita na API de gestão                                  |
| 1.5.1  | Regras de entrada e saída definidas                  | Atende              | Validação por campo; `RichText::sanitize`                                                            |
| 1.5.2  | Sem serialização com clientes não confiáveis         | Atende              | Só JSON                                                                                              |
| 1.5.3  | Validação no servidor                                | Atende              | Form Requests e formulários do Filament                                                              |
| 1.5.4  | Codificação de saída perto do destino                | Atende              | Blade e React escapam na saída                                                                       |
| 1.6.1  | Política de chaves criptográficas                    | Parcial             | Rotação no `docs/plano-de-incidentes.md`; sem política formal                                        |
| 1.6.2  | Segredos guardados fora do código                    | Parcial             | Variáveis do EasyPanel; sem cofre                                                                    |
| 1.6.3  | Chaves trocáveis, com processo                       | Parcial             | `APP_PREVIOUS_KEYS` do Laravel; o passo a passo está no plano de incidentes                          |
| 1.6.4  | Segredo no cliente tratado como público              | Atende              | O site não manda segredo ao navegador (`lib/env-public.ts`, portão confere `NEXT_PUBLIC_`)           |
| 1.7.1  | Formato de registro comum                            | Parcial             | `stderr` do Laravel e `ActivityLog`; formatos diferentes                                             |
| 1.7.2  | Registros enviados para fora                         | Não atende          | Sentry pendente (conta)                                                                              |
| 1.8.1  | Dados sensíveis identificados e classificados        | Parcial             | O mapa lista os dados pessoais; sem níveis                                                           |
| 1.8.2  | Proteção por nível                                   | Parcial             | Prazos de retenção (`franccino.retention`); sem níveis                                               |
| 1.9.1  | Comunicação cifrada entre componentes                | Parcial             | Público por HTTPS; site → API na rede interna do Docker, sem TLS                                     |
| 1.9.2  | Cada lado confere a identidade do outro              | Parcial             | Certificado conferido nas saídas; rede interna sem TLS                                               |
| 1.10.1 | Controle de versão com rastreio                      | Atende              | GitHub com PR e revisão; Linear                                                                      |
| 1.11.1 | Componentes descritos por função                     | Atende              | `HANDOFF.md`, seção 8.3                                                                              |
| 1.11.2 | Fluxos críticos sem estado compartilhado solto       | Atende              | Transações, ETag e idempotência na API de gestão                                                     |
| 1.12.2 | Arquivos enviados como download ou isolados          | Atende              | SVG em `/storage` com CSP `sandbox` (lote 4, `Caddyfile`); fotos convertidas                         |
| 1.14.1 | Segregação por firewall                              | Fora do repositório | Servidor do EasyPanel                                                                                |
| 1.14.2 | Binários assinados                                   | Fora do repositório | Imagens montadas pelo EasyPanel a partir do Git                                                      |
| 1.14.3 | Build avisa de componente vulnerável                 | Atende              | `composer audit`, `pnpm audit`, Dependabot                                                           |
| 1.14.4 | Build e deploy com conferência                       | Atende              | CI das imagens (`docker.yml`) com healthcheck                                                        |
| 1.14.5 | Isolamento entre aplicações                          | Atende              | Um container por serviço                                                                             |
| 1.14.6 | Sem tecnologia de cliente obsoleta                   | Atende              | Nenhum Flash, applet etc.                                                                            |

## V2 Autenticação

| ID     | Item                                               | Resultado      | Prova ou motivo                                                                                 |
| ------ | -------------------------------------------------- | -------------- | ----------------------------------------------------------------------------------------------- |
| 2.1.1  | Senha com 12 ou mais                               | Atende         | `Password::min(12)` (`AppServiceProvider`)                                                      |
| 2.1.2  | Aceita 64+, recusa acima de 128                    | Parcial        | Aceita longas; não há teto de 128                                                               |
| 2.1.3  | Senha sem corte                                    | Parcial        | O bcrypt considera só os primeiros 72 bytes                                                     |
| 2.1.4  | Qualquer caractere Unicode                         | Atende         | Nenhuma restrição de caractere                                                                  |
| 2.1.5  | A pessoa troca a própria senha                     | Atende         | Página de perfil do painel                                                                      |
| 2.1.6  | Troca pede a senha atual                           | Não verificado | Perfil do Filament; não conferido nesta passada                                                 |
| 2.1.7  | Senha conferida em vazamentos                      | Atende         | `uncompromised()` na produção (`PANEL_CHECK_LEAKED_PASSWORDS`)                                  |
| 2.1.8  | Medidor de força                                   | Não atende     | Aceito: a regra mínima e a conferência de vazamento cobrem                                      |
| 2.1.9  | Sem regra de composição                            | Não atende     | Aceito: exige letra e número (decisão anterior)                                                 |
| 2.1.10 | Sem troca periódica obrigatória                    | Atende         | Não existe                                                                                      |
| 2.1.11 | Colar e gerenciador de senha                       | Atende         | Nada bloqueia                                                                                   |
| 2.1.12 | Ver a senha digitada                               | Atende         | `revealable()` nos campos de senha                                                              |
| 2.2.1  | Anti-automação no login                            | Atende         | 5/min por IP e 10 por 15 min por conta (`AttackTest`)                                           |
| 2.2.2  | SMS e e-mail só como fator secundário              | Atende         | 2FA só por aplicativo                                                                           |
| 2.2.3  | Aviso de mudança de credencial ou entrada estranha | Parcial        | Entrada de IP novo avisa os administradores (`WatchSignIns`); a própria pessoa não recebe aviso |
| 2.3.1  | Senha inicial aleatória e temporária               | Parcial        | O administrador cria a senha; o painel não obriga a trocar no primeiro acesso                   |
| 2.3.2  | Chave física (FIDO)                                | Não atende     | Só aplicativo                                                                                   |
| 2.3.3  | Aviso de renovação de autenticador                 | Não se aplica  | Sem autenticador com prazo                                                                      |
| 2.4.1  | Hash com sal                                       | Atende         | bcrypt                                                                                          |
| 2.4.2  | Sal de 32 bits ou mais                             | Atende         | bcrypt (128 bits)                                                                               |
| 2.4.3  | PBKDF2 com 100.000 iterações                       | Não se aplica  | Usa bcrypt                                                                                      |
| 2.4.4  | bcrypt com custo 10 ou mais                        | Atende         | Custo padrão 12 do Laravel                                                                      |
| 2.4.5  | Pimenta guardada à parte                           | Não atende     | Aceito                                                                                          |
| 2.5.1  | Segredo inicial não vai em texto claro             | Atende         | Recuperação por link com prazo (Laravel)                                                        |
| 2.5.2  | Sem dica nem pergunta secreta                      | Atende         | Não existem                                                                                     |
| 2.5.3  | Recuperação não mostra a senha                     | Atende         | Só link de troca                                                                                |
| 2.5.4  | Sem conta compartilhada ou padrão                  | Parcial        | Contas por pessoa; a conta inicial vem de `ADMIN_EMAIL` e deve ser de uma pessoa                |
| 2.5.5  | Aviso quando o fator muda                          | Não verificado | Comportamento do Filament não conferido                                                         |
| 2.5.6  | Recuperação segura                                 | Atende         | Link por e-mail com prazo; códigos de recuperação do 2FA (`recoverable()`)                      |
| 2.5.7  | Perda do 2FA exige prova                           | Parcial        | Códigos de recuperação; sem eles, um administrador desliga (sem processo escrito)               |
| 2.6.1  | Código de recuperação de uso único                 | Não verificado | Filament                                                                                        |
| 2.6.2  | Código com entropia suficiente                     | Não verificado | Filament                                                                                        |
| 2.6.3  | Código resistente a ataque offline                 | Não verificado | Filament                                                                                        |
| 2.7.1  | SMS não é o padrão                                 | Não se aplica  | Sem SMS                                                                                         |
| 2.7.2  | Pedido fora de banda vence em 10 min               | Não se aplica  | Sem fator fora de banda                                                                         |
| 2.7.3  | Código fora de banda de uso único                  | Não se aplica  | Idem                                                                                            |
| 2.7.4  | Canal fora de banda independente                   | Não se aplica  | Idem                                                                                            |
| 2.7.5  | Só o hash do código fora de banda                  | Não se aplica  | Idem                                                                                            |
| 2.7.6  | Código fora de banda com 20 bits                   | Não se aplica  | Idem                                                                                            |
| 2.8.1  | Código por tempo com validade                      | Atende         | TOTP de 30 s                                                                                    |
| 2.8.2  | Segredo do TOTP protegido                          | Parcial        | Cifrado com a `APP_KEY` (`User::casts`); sem HSM                                                |
| 2.8.3  | Algoritmo aprovado no TOTP                         | Atende         | RFC 6238 (Filament)                                                                             |
| 2.8.4  | Código por tempo usado uma vez                     | Não verificado | Filament                                                                                        |
| 2.8.5  | Reuso registrado e recusado                        | Não verificado | Filament                                                                                        |
| 2.8.6  | Gerador físico revogável                           | Não se aplica  | Sem gerador físico                                                                              |
| 2.9.1  | Chave de verificação em TPM ou HSM                 | Não se aplica  | Sem autenticador criptográfico                                                                  |
| 2.9.2  | Desafio de 64 bits                                 | Não se aplica  | Idem                                                                                            |
| 2.9.3  | Algoritmo aprovado                                 | Não se aplica  | Idem                                                                                            |

## V3 Sessão

| ID    | Item                                 | Resultado     | Prova ou motivo                                                                |
| ----- | ------------------------------------ | ------------- | ------------------------------------------------------------------------------ |
| 3.1.1 | Sessão nunca na URL                  | Atende        | Cookie                                                                         |
| 3.2.1 | Sessão nova ao entrar                | Atende        | `session()->regenerate()` do Laravel no login                                  |
| 3.2.2 | 64 bits de entropia                  | Atende        | 40 caracteres aleatórios                                                       |
| 3.2.3 | Guardada de forma segura             | Atende        | Cookie `httponly`                                                              |
| 3.2.4 | Gerada por algoritmo aprovado        | Atende        | `random_bytes`                                                                 |
| 3.3.1 | Sair invalida a sessão               | Atende        | `invalidate()` no logout                                                       |
| 3.3.2 | Nova autenticação periódica          | Atende        | Sessão de 2 horas; "lembrar de mim" de 7 dias                                  |
| 3.3.3 | Encerrar as outras ao trocar senha   | Atende        | `AuthenticateSession`                                                          |
| 3.3.4 | Ver e encerrar as próprias sessões   | Não atende    | Não existe tela para isso                                                      |
| 3.4.1 | Cookie `Secure`                      | Atende        | `SESSION_SECURE_COOKIE=true` (`api/Dockerfile`; preview)                       |
| 3.4.2 | Cookie `HttpOnly`                    | Atende        | Padrão (preview)                                                               |
| 3.4.3 | Cookie `SameSite`                    | Atende        | `lax` (preview)                                                                |
| 3.4.4 | Prefixo `__Host-`                    | Não atende    | Nome padrão do Laravel; trocar `SESSION_COOKIE` derruba as sessões abertas     |
| 3.4.5 | `path` preciso                       | Atende        | `/` num domínio só da API e do painel                                          |
| 3.5.1 | Revogar conexões OAuth               | Atende        | Administrador revoga conexões e chaves                                         |
| 3.5.2 | Token de sessão em vez de chave fixa | Parcial       | A API de gestão aceita chave fixa (com hash, prazo e revogação), além do OAuth |
| 3.5.3 | Token sem estado assinado            | Não se aplica | Tokens opacos, conferidos no banco                                             |
| 3.7.1 | Ação sensível pede nova confirmação  | Atende        | `RecentCode` (só para quem tem 2FA)                                            |

## V4 Acesso

| ID    | Item                                | Resultado | Prova ou motivo                                                     |
| ----- | ----------------------------------- | --------- | ------------------------------------------------------------------- |
| 4.1.1 | Regras no servidor                  | Atende    | Políticas; `AuthorizationMatrixTest`                                |
| 4.1.2 | Atributos de acesso fora do alcance | Atende    | Papel só muda por administrador; `PanelSecurityTest`                |
| 4.1.3 | Menor privilégio                    | Atende    | Três papéis; escopos da API de gestão                               |
| 4.1.5 | Falha fechada                       | Atende    | Política sem regra nega; erro responde 403/500 sem dado             |
| 4.2.1 | Proteção contra IDOR                | Atende    | `ManageRestTest`, `ManageEveryOperationTest`                        |
| 4.2.2 | CSRF                                | Atende    | Token do Laravel/Livewire no painel; a API não usa cookie           |
| 4.3.1 | 2FA no painel de administração      | Atende    | Obrigatório para administradores na produção (desligado no preview) |
| 4.3.2 | Sem listagem de pastas              | Atende    | `.git`, `.env` e pastas respondem 404/403 (preview)                 |
| 4.3.3 | Confirmação extra e separação       | Atende    | `RecentCode`; atendimento sem acesso a conteúdo                     |

## V5 Validação, saneamento e codificação

| ID     | Item                               | Resultado     | Prova ou motivo                                                        |
| ------ | ---------------------------------- | ------------- | ---------------------------------------------------------------------- |
| 5.1.1  | Parâmetro repetido                 | Atende        | Validação tipa cada campo (texto não aceita lista)                     |
| 5.1.2  | Atribuição em massa                | Atende        | `$fillable`; campo desconhecido na API de gestão responde 400          |
| 5.1.3  | Validação por lista permitida      | Atende        | Regras por campo                                                       |
| 5.1.4  | Dados estruturados com esquema     | Atende        | Catálogo da API de gestão com tipos                                    |
| 5.1.5  | Redirecionamento só permitido      | Atende        | Redirecionamentos vêm do painel; login volta para o mesmo domínio      |
| 5.2.1  | HTML de editor saneado             | Atende        | `RichText::sanitize` (HtmlSanitizer)                                   |
| 5.2.2  | Texto livre saneado                | Atende        | Tamanho máximo em cada campo                                           |
| 5.2.3  | Entrada para e-mail saneada        | Atende        | Blade; cabeçalhos pelo Mailer (`AttackTest`)                           |
| 5.2.4  | Sem `eval`                         | Parcial       | O código não usa; o Alpine do painel precisa de `unsafe-eval` (lote 4) |
| 5.2.5  | Injeção de template                | Atende        | Templates fixos; texto de visitante só como dado                       |
| 5.2.6  | SSRF                               | Atende        | `PublicUrl`, `AttackTest`                                              |
| 5.2.7  | SVG enviado                        | Atende        | Recusado nas fotos do painel e servido com `sandbox` (lote 4)          |
| 5.2.8  | Markdown, CSS etc. enviados        | Atende        | Só HTML saneado                                                        |
| 5.3.1  | Codificação pelo contexto          | Atende        | Blade e React                                                          |
| 5.3.2  | Unicode preservado                 | Atende        | UTF-8 em tudo                                                          |
| 5.3.3  | XSS                                | Atende        | Escape; `AttackTest`                                                   |
| 5.3.4  | Consultas com parâmetros           | Atende        | Eloquent; consultas cruas com parâmetros (busca de 02/12)              |
| 5.3.5  | Escape de SQL sem parâmetro        | Não se aplica | Não há consulta sem parâmetro                                          |
| 5.3.6  | Injeção em JSON                    | Atende        | JSON-LD escapa `<`                                                     |
| 5.3.7  | LDAP                               | Não se aplica | Sem LDAP                                                               |
| 5.3.8  | Comando do sistema                 | Atende        | Nenhum `exec` com dado de fora                                         |
| 5.3.9  | Inclusão de arquivo                | Atende        | Nenhum `include` com dado de fora                                      |
| 5.3.10 | XPath e XML                        | Não se aplica | O código não lê XML                                                    |
| 5.4.1  | Estouro de memória                 | Não se aplica | PHP e JavaScript                                                       |
| 5.4.2  | String de formato                  | Não se aplica | Idem                                                                   |
| 5.4.3  | Estouro de inteiro                 | Atende        | Números com `min`/`max` na validação                                   |
| 5.5.1  | Objeto serializado com integridade | Atende        | Cookies cifrados e assinados (Laravel)                                 |
| 5.5.2  | XML sem entidade externa           | Não se aplica | Sem leitura de XML                                                     |
| 5.5.3  | Sem desserializar dado de fora     | Atende        | Nenhum `unserialize` (busca de 02/12)                                  |
| 5.5.4  | `JSON.parse` em vez de `eval`      | Atende        | Idem                                                                   |

## V6 Criptografia

| ID    | Item                            | Resultado     | Prova ou motivo                                                |
| ----- | ------------------------------- | ------------- | -------------------------------------------------------------- |
| 6.1.1 | Dado pessoal cifrado em repouso | Não atende    | Ver o resumo                                                   |
| 6.1.2 | Dado de saúde cifrado           | Não se aplica | Não há                                                         |
| 6.1.3 | Dado financeiro cifrado         | Não se aplica | Não há                                                         |
| 6.2.1 | Falha segura, sem oráculo       | Atende        | `Encrypter` do Laravel (AES-256 com MAC)                       |
| 6.2.2 | Algoritmo aprovado              | Atende        | Bibliotecas do PHP e do Laravel                                |
| 6.2.3 | IV e modo seguros               | Atende        | Idem                                                           |
| 6.2.4 | Algoritmos e chaves trocáveis   | Atende        | `APP_PREVIOUS_KEYS`; configuração do cifrador                  |
| 6.2.5 | Sem algoritmo inseguro          | Atende        | SHA-1 só para nome de arquivo de cache, sem papel de segurança |
| 6.2.6 | IV nunca repetido               | Atende        | IV aleatório por cifragem                                      |
| 6.3.1 | Aleatório seguro                | Atende        | `random_bytes`, `Str::random`                                  |
| 6.3.2 | UUID v4                         | Atende        | `Str::uuid()`                                                  |
| 6.4.1 | Cofre de segredos               | Parcial       | Variáveis do EasyPanel                                         |
| 6.4.2 | Chave fora da aplicação         | Não atende    | Aceito: a `APP_KEY` fica no ambiente da aplicação              |

## V7 Erros e registros

| ID    | Item                                    | Resultado           | Prova ou motivo                                               |
| ----- | --------------------------------------- | ------------------- | ------------------------------------------------------------- |
| 7.1.1 | Sem senha nem token no registro         | Atende              | Log da API de gestão sem valores; chaves só como hash         |
| 7.1.2 | Sem dado pessoal no registro            | Atende              | IP em hash (`IpHasher`)                                       |
| 7.1.3 | Eventos de segurança registrados        | Parcial             | Entradas e senhas erradas; negação de acesso não              |
| 7.1.4 | Dados para investigar                   | Parcial             | Quem, quando e o quê no `ActivityLog`                         |
| 7.2.1 | Toda decisão de autenticação registrada | Parcial             | Entradas registradas; erros contados por `WatchSignIns`       |
| 7.2.2 | Toda decisão de acesso registrada       | Não atende          | 403 não vai para o registro                                   |
| 7.3.1 | Registro protegido contra injeção       | Atende              | Monolog; o texto entra como dado                              |
| 7.3.3 | Registro protegido contra alteração     | Parcial             | `ActivityLog` sem tela de edição; está no mesmo banco         |
| 7.3.4 | Relógio sincronizado                    | Fora do repositório | Servidor; o banco grava no fuso de São Paulo                  |
| 7.4.1 | Erro genérico                           | Atende              | `APP_DEBUG=false`; sem detalhe interno (preview)              |
| 7.4.2 | Exceções tratadas                       | Atende              | Handler do Laravel                                            |
| 7.4.3 | Tratador de último recurso              | Atende              | Idem; falha de fila avisa no sino (`NotifyAdminsOfFailedJob`) |

## V8 Proteção de dados

| ID    | Item                                    | Resultado      | Prova ou motivo                                                      |
| ----- | --------------------------------------- | -------------- | -------------------------------------------------------------------- |
| 8.1.1 | Dado sensível fora do cache do servidor | Atende         | O site só guarda respostas públicas; a API responde `no-store`       |
| 8.1.2 | Cópias temporárias apagadas             | Atende         | Exportações em 7 dias; backups com prazo                             |
| 8.1.3 | Poucos parâmetros no pedido             | Atende         | Formulários só com os campos usados                                  |
| 8.1.4 | Volume anormal detectado                | Parcial        | Limites por IP e aviso de muitas senhas erradas; sem aviso de volume |
| 8.2.1 | Cabeçalho contra cache                  | Atende         | `no-store` na API (preview)                                          |
| 8.2.2 | Nada sensível no navegador              | Atende         | O navegador guarda só a lista de orçamento                           |
| 8.2.3 | Dados limpos ao sair                    | Atende         | Sessão invalidada                                                    |
| 8.3.1 | Dado sensível fora da URL               | Atende         | Formulários por POST                                                 |
| 8.3.2 | Remover ou exportar os próprios dados   | Parcial        | Pelo atendimento, sob pedido; sem autoatendimento                    |
| 8.3.3 | Consentimento claro                     | Não verificado | Textos dos formulários não revistos nesta passada                    |
| 8.3.4 | Política para dados sensíveis           | Atende         | `docs/plano-de-incidentes.md`; prazos de retenção                    |
| 8.3.5 | Acesso a dado sensível auditado         | Parcial        | Ações do painel registradas; leitura não                             |
| 8.3.6 | Memória limpa após uso                  | Não se aplica  | PHP                                                                  |
| 8.3.7 | Dado sensível cifrado                   | Não atende     | Como 6.1.1                                                           |
| 8.3.8 | Retenção com exclusão automática        | Atende         | `model:prune` diário                                                 |

## V9 Comunicação

| ID    | Item                                     | Resultado           | Prova ou motivo                                      |
| ----- | ---------------------------------------- | ------------------- | ---------------------------------------------------- |
| 9.1.1 | TLS em toda conexão do cliente           | Atende              | Redirecionamento 301 e HSTS (preview)                |
| 9.1.2 | Só cifras fortes                         | Atende              | Padrão do proxy; TLS 1.0 e 1.1 recusados (preview)   |
| 9.1.3 | Só TLS atual                             | Atende              | 1.2 e 1.3 (preview)                                  |
| 9.2.1 | Certificado confiável                    | Atende              | Let's Encrypt; saídas conferem o certificado         |
| 9.2.2 | TLS em entrada e saída                   | Parcial             | Saídas por HTTPS; site → API na rede interna sem TLS |
| 9.2.3 | Conexão com serviço sensível autenticada | Não verificado      | SMTP: depende da configuração da produção            |
| 9.2.4 | Revogação de certificado                 | Fora do repositório | Proxy do servidor                                    |

## V10 Código malicioso

| ID     | Item                              | Resultado           | Prova ou motivo                                      |
| ------ | --------------------------------- | ------------------- | ---------------------------------------------------- |
| 10.2.1 | Sem coleta escondida              | Atende              | GTM só com o aceite do visitante                     |
| 10.2.2 | Sem permissão de câmera etc.      | Atende              | `Permissions-Policy` fecha câmera, microfone e local |
| 10.3.1 | Atualização assinada              | Não se aplica       | Não há atualização automática de cliente             |
| 10.3.2 | Sem código de fonte não confiável | Atende              | Nenhum script de CDN; `security-gate.mjs`            |
| 10.3.3 | Domínio sem risco de sequestro    | Fora do repositório | DNS do cliente                                       |

## V11 Regras de negócio

| ID     | Item                          | Resultado     | Prova ou motivo                                            |
| ------ | ----------------------------- | ------------- | ---------------------------------------------------------- |
| 11.1.1 | Passos na ordem               | Não se aplica | Sem fluxo de várias etapas                                 |
| 11.1.2 | Tempo humano                  | Parcial       | Turnstile quando a chave está configurada (conta pendente) |
| 11.1.3 | Limites por pessoa            | Atende        | Formulários 5/min e 60/dia por IP                          |
| 11.1.4 | Anti-automação                | Atende        | Limites por IP, conta e dia                                |
| 11.1.5 | Limites pelos riscos          | Atende        | Downloads 30/min e 600/dia                                 |
| 11.1.6 | Sem corrida                   | Atende        | Conta antes de conferir; transações; ETag (`AttackTest`)   |
| 11.1.7 | Atividade estranha monitorada | Parcial       | Avisos no sino; sem painel de tendência                    |
| 11.1.8 | Alertas configuráveis         | Parcial       | Sino sempre; e-mail com `PANEL_ALERTS_BY_MAIL`             |

## V12 Arquivos

| ID     | Item                                 | Resultado  | Prova ou motivo                                                                |
| ------ | ------------------------------------ | ---------- | ------------------------------------------------------------------------------ |
| 12.1.1 | Sem arquivo grande demais            | Atende     | Tamanho máximo por campo                                                       |
| 12.1.2 | Zip conferido antes de abrir         | Parcial    | O import de snapshot abre zip, só pela linha de comando                        |
| 12.1.3 | Cota por usuário                     | Parcial    | Só a equipe envia; aviso de arquivos pesados (`HeavyMedia`)                    |
| 12.2.1 | Tipo pelo conteúdo                   | Atende     | API de gestão (lote 1) e painel (lote 4, `FileContent`, `UploadAndPolicyTest`) |
| 12.3.1 | Nome enviado não vira caminho        | Atende     | Pasta por id da biblioteca de mídia, nome saneado                              |
| 12.3.2 | Nome contra inclusão local           | Atende     | Idem                                                                           |
| 12.3.3 | Nome contra inclusão remota e SSRF   | Atende     | Idem; links por `PublicUrl`                                                    |
| 12.3.4 | Download com nome fixo               | Atende     | Arquivos técnicos por link assinado com `Content-Disposition`                  |
| 12.3.5 | Metadado não vai a comando           | Atende     | Nenhum comando do sistema                                                      |
| 12.3.6 | Sem código de fonte não confiável    | Atende     | Como 10.3.2                                                                    |
| 12.4.1 | Arquivo enviado fora da raiz web     | Parcial    | Privados fora; fotos públicas em `/storage`, servidas como arquivo             |
| 12.4.2 | Antivírus                            | Não atende | Aceito (decisão em `docs/seguranca-e-desempenho.md`)                           |
| 12.5.1 | Só extensões permitidas              | Atende     | Só `public/`; `.env`, `.git` e logs 404 (preview)                              |
| 12.5.2 | Arquivo enviado nunca roda como HTML | Atende     | `nosniff`; SVG com `sandbox` (lote 4)                                          |
| 12.6.1 | Lista de destinos permitidos         | Atende     | `PublicUrl`                                                                    |

## V13 API

| ID     | Item                             | Resultado      | Prova ou motivo                                                   |
| ------ | -------------------------------- | -------------- | ----------------------------------------------------------------- |
| 13.1.1 | Mesmos codificadores             | Atende         | JSON UTF-8 em tudo                                                |
| 13.1.3 | URL sem segredo                  | Parcial        | Chaves no cabeçalho; links de download levam assinatura com prazo |
| 13.1.4 | Autorização na rota e no recurso | Atende         | `ManageRestTest`                                                  |
| 13.1.5 | Tipo de conteúdo inesperado      | Não verificado | Não testado nesta passada                                         |
| 13.2.1 | Só os métodos certos             | Atende         | TRACE 405 (preview); rotas por método                             |
| 13.2.2 | Esquema conferido                | Atende         | Validação de cada campo                                           |
| 13.2.3 | CSRF em API com cookie           | Não se aplica  | A API não usa cookie                                              |
| 13.2.5 | Content-Type conferido           | Não verificado | Idem 13.1.5                                                       |
| 13.2.6 | Mensagem íntegra no caminho      | Atende         | TLS                                                               |
| 13.3.1 | XSD                              | Não se aplica  | Sem SOAP                                                          |
| 13.3.2 | WS-Security                      | Não se aplica  | Idem                                                              |
| 13.4.1 | Limites de GraphQL               | Não se aplica  | Sem GraphQL                                                       |
| 13.4.2 | Autorização no GraphQL           | Não se aplica  | Idem                                                              |

## V14 Configuração

| ID     | Item                             | Resultado     | Prova ou motivo                                                              |
| ------ | -------------------------------- | ------------- | ---------------------------------------------------------------------------- |
| 14.1.1 | Build repetível                  | Atende        | Dockerfiles e CI                                                             |
| 14.1.2 | Proteções do compilador          | Não se aplica | Sem código compilado próprio                                                 |
| 14.1.3 | Servidor endurecido              | Parcial       | `expose_php = Off`, cabeçalhos; o servidor em si fora do repositório         |
| 14.1.4 | Restaurar a tempo                | Parcial       | Redeploy automático; backup conferido (lote 4); restauração não ensaiada     |
| 14.2.1 | Componentes em dia               | Atende        | Dependabot, audits no CI                                                     |
| 14.2.2 | Sem exemplo nem recurso sobrando | Atende        | `robots.txt` fechado na API; `noindex`                                       |
| 14.2.3 | SRI em CDN                       | Não se aplica | Sem CDN de script                                                            |
| 14.2.4 | Componentes de fonte confiável   | Atende        | Packagist e npm, travados                                                    |
| 14.2.5 | Lista de componentes (SBOM)      | Parcial       | `composer.lock` e `pnpm-lock.yaml`; sem SBOM formal                          |
| 14.2.6 | Biblioteca isolada               | Parcial       | Acesso a dados do site só por `lib/api`                                      |
| 14.3.2 | Debug desligado                  | Atende        | `APP_DEBUG=false` (`api/Dockerfile`)                                         |
| 14.3.3 | Sem versão nos cabeçalhos        | Atende        | `expose_php = Off`; `poweredByHeader: false` no Next                         |
| 14.4.1 | Content-Type com charset         | Atende        | JSON e HTML com charset                                                      |
| 14.4.2 | API com `Content-Disposition`    | Parcial       | Não; o JSON tem `nosniff` e CSP `default-src 'none'` (lote 4)                |
| 14.4.3 | CSP                              | Parcial       | Site em bloqueio na produção; API fechada; painel com `unsafe-eval` (lote 4) |
| 14.4.4 | `nosniff`                        | Atende        | `SecurityHeaders`, Next (preview)                                            |
| 14.4.5 | HSTS                             | Atende        | Preview                                                                      |
| 14.4.6 | Referrer-Policy                  | Atende        | Preview                                                                      |
| 14.4.7 | Sem moldura de terceiros         | Atende        | `X-Frame-Options` e `frame-ancestors`                                        |
| 14.5.1 | Só métodos usados                | Parcial       | Os outros respondem 405; não vão para o registro                             |
| 14.5.2 | `Origin` não autentica           | Atende        | Autenticação por sessão, chave ou token                                      |
| 14.5.3 | CORS com lista fechada           | Atende        | Origem estranha sem CORS (preview)                                           |
| 14.5.4 | Cabeçalho de proxy confiável     | Atende        | `TrustedProxies`, `ClientIpTest`                                             |
