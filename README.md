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
  ([bibliaccb.com.br](https://bibliaccb.com.br/relatorio-ccb)), com cadastro
  na mão de reserva; endereço sem CEP
- 4 ilustrações geradas de orquestra completa de costas (cordas, madeiras e
  metais) embutidas como fundo do convite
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
bun run build   # gera docs/index.html, docs/app.js (ilustrações embutidas) e docs/app.css
```

Commit e push na `main` publicam sozinhos (Pages: branch `main`, pasta
`/docs`).
