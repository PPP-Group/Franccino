## O que muda

<!-- Resumo em 1 a 3 linhas e link da tarefa no board -->

## Como testar

<!-- Passos para quem revisa -->

## Checklist

- [ ] Testes passando (`pnpm test`)
- [ ] Lint e tipos passando (`pnpm lint`)
- [ ] Nenhuma string de interface fora dos arquivos de tradução (pt e en)
- [ ] Mudança de schema só por migration nova
- [ ] `.env.example` atualizado se surgiu variável nova
- [ ] `docs/api.md` e `docs/data-model.md` atualizados se o contrato ou o modelo mudou
- [ ] Prints ou vídeo para mudança visual

## Segurança (docs/seguranca-e-desempenho.md)

<!-- Marque o que vale para esta mudança; "não se aplica" também é resposta. -->

- [ ] **Acesso:** rota ou ação nova confere quem chama (política do painel, escopo da API de gestão)
- [ ] **Entrada:** valida no servidor; texto do usuário escapado (tela, e-mail); HTML só pelo `RichText::sanitize`
- [ ] **Abuso:** rota pública nova com limite (`throttle`) por minuto e por dia; o que manda e-mail tem teto
- [ ] **Segredos:** nenhum no repositório nem no log (`pnpm check:security`)
- [ ] **Dados pessoais:** só o necessário, com prazo de guarda (`franccino.retention`); sem dado pessoal no log
- [ ] **Terceiros:** URL vinda de fora só pelo `IncomingFile` (contra SSRF); resposta de terceiro tratada como dado
- [ ] **API de gestão e conector:** tela nova do painel entrou em `Resources.php` ou na lista do que fica de fora

## Desempenho

- [ ] Consulta nova com índice; nenhuma consulta dentro de laço (`with()` nas relações)
- [ ] Listas paginadas e com tamanho máximo
- [ ] Imagem nova servida em WebP, com largura e altura; nada pesado no carregamento que só serve depois de um toque
- [ ] Rotina nova que grava ou guarda histórico tem limpeza (`model:prune` ou rotina diária)
