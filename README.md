# Cadastro de Ensaio

Gerador de convites de ensaio musical da CCB: cadastra o ensaio uma vez e
gera o convite vertical (folder 1080×1920) pronto pra baixar e enviar pros
músicos no WhatsApp (imagem + texto).

- Ensaio **recorrente** (toda semana, ou uma vez por mês na ordem do mês —
  1ª a 5ª ou última, ex.: último sábado), **único** num mês certo sem
  repetir, pausa e férias (ocorrência em férias não gera convite)
- Convite da **próxima ocorrência** gerado com um toque, com título,
  localidade, data/hora, versículo e rodapé **editáveis**
- Localidade buscada na base pública do relatório
  ([bibliaccb.com.br](https://bibliaccb.com.br/relatorio-ccb)) **embutida
  no site** (`src/igrejas.json`, coletada em 2026-12-22: 4.699 cidades,
  20.404 igrejas do Brasil, endereço sem CEP e coordenadas). Consultar o
  bibliaccb direto do navegador não funciona (o site não libera CORS), e
  o Relatório Digital oficial da CCB
  ([congregacaocristanobrasil.org.br/relatorio](https://congregacaocristanobrasil.org.br/relatorio))
  também não tem API pública pra outro site — fica como conferência.
  A base é baixada do próprio site na primeira busca; cidade fora dela
  cai no cadastro na mão. Pra atualizar a base, rodar
  `python3 coletar-igrejas.py` e rebuildar
- 4 ilustrações geradas de orquestra completa de costas (cordas, madeiras e
  metais) embutidas como fundo do convite, ou **imagem do aparelho**
  (recorte 9:16, escurecida pro texto, guardada reduzida só no aparelho)
- **Minha localidade**, grupo de WhatsApp, postar no status e lembrete de
  1 dia antes (arquivo de calendário .ics com alarme)

## Usar

Site publicado pelo GitHub Pages a partir da pasta `docs/`:
https://kauanvitorino.github.io/CadastroEnsaio/

Os ensaios cadastrados, os convites gerados e a configuração ficam **no
aparelho de quem usa** (localStorage do navegador): não sobem para servidor
nenhum e não sincronizam entre celular e computador. Limpar os dados do
navegador apaga os cadastros. Começa vazio — os cadastros da versão do
Space não migram pra cá.

## Atualizar

```sh
bun install
bun run build   # gera docs/index.html, docs/app.js (ilustrações embutidas), docs/app.css e docs/igrejas.json (base de igrejas)
```

Commit e push na `main` publicam sozinhos (Pages: branch `main`, pasta
`/docs`).
