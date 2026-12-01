# Plano de resposta a incidentes de segurança

Nota para quem mantém (01/12/2026). O que fazer quando algo vaza, é invadido ou some, com os prazos da LGPD (art. 48) e
da Resolução CD/ANPD nº 15/2024. Revisar uma vez por ano e depois de cada incidente.

## Quem faz o quê

| Papel                      | Quem                          | O que faz                               |
| -------------------------- | ----------------------------- | --------------------------------------- |
| Responsável                | a definir pela Franccino      | decide, comunica a ANPD e os titulares  |
| Encarregado de dados (DPO) | a definir pela Franccino      | contato com a ANPD e com os titulares   |
| Apoio técnico              | equipe do projeto (PPP-Group) | contém, investiga, restaura e documenta |

## Que dados pessoais o site guarda

- Mensagens de contato e de orçamento: nome, e-mail, telefone, empresa, profissão, cidade, UF e a mensagem.
- Newsletter: e-mail, nome (opcional) e idioma; o IP só como hash.
- Cadastro para baixar arquivos técnicos e o registro dos downloads.
- Consentimentos de cookies (registro da escolha).
- Usuários do painel: nome, e-mail e senha (só o hash).
- Não há CPF, cartão, endereço de entrega nem dado de saúde.

## Primeira hora: conter sem apagar provas

1. Guardar os registros antes que girem: copiar o registro de atividade do painel, o de chamadas da API de gestão e os
   logs dos containers no EasyPanel para um lugar fora do servidor.
2. Fechar a porta usada, conforme o caso:
   - conta do painel comprometida: desativar o usuário no painel e trocar a senha;
   - chave ou conexão da API de gestão: revogar em **Sistema › API e conectores**;
   - segredo vazado: trocar no EasyPanel (APP_KEY invalida sessões e links assinados; chaves de e-mail, Turnstile, token
     de importação, chave do front) e publicar de novo;
   - servidor comprometido: tirar o site do ar no EasyPanel e restaurar o backup num servidor limpo.
3. Não apagar nada do banco nem dos logs: eles são a prova.

## Até 24 horas: avaliar

- Que dados foram expostos, de quantas pessoas, desde quando.
- Se há risco ou dano relevante aos titulares (o critério da ANPD): dado pessoal exposto a terceiros em geral é relevante.
- Corrigir a causa (com teste) e publicar pelo fluxo normal (PR, CI, merge).

## Até 3 dias úteis: comunicar

Se houver risco ou dano relevante:

- **ANPD**, pelo formulário do site da ANPD: o que aconteceu, os dados e os titulares afetados, as medidas tomadas, os
  riscos e o contato do encarregado.
- **Titulares afetados**, por e-mail, em linguagem simples:

  > Assunto: Aviso sobre seus dados no site da Franccino
  >
  > Em [data], identificamos [o que aconteceu]. Os dados envolvidos foram [quais]. Já [o que foi feito]. Recomendamos
  > [o que a pessoa pode fazer, por exemplo, desconfiar de e-mails pedindo dados]. Dúvidas: [contato do encarregado].

## Depois

- Registro do incidente guardado por 5 anos, fora do repositório: data, descrição, dados, titulares, medidas,
  comunicações.
- Revisão deste plano e do `docs/seguranca-e-desempenho.md` com o que se aprendeu.
