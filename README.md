# aplicativo-de-controle-de-gastos-para-iphone

Meus Gastos: app web para o iPhone que anota entradas e saídas em dinheiro, Pix ou cartão. É um PWA e funciona sem internet. No iPhone, instala pelo Safari (Compartilhar, Adicionar à Tela de Início); no Android e no computador, pelo botão Instalar app.

![Telas do app](docs/previa.png)

## Como funciona

- Digite o valor, escreva a descrição se quiser e toque em como pagou. Esse toque já salva.
- **Cartão de crédito:** cada cartão tem o dia de fechamento da fatura. Compras depois desse dia contam no mês seguinte. Sem dia de fechamento, o cartão é tratado como débito.
- **Parcelas:** a compra é guardada uma vez, com o valor total, e o app calcula a parcela de cada mês.
- As anotações ficam só no aparelho, presas ao endereço do site. Se o endereço mudar, é preciso salvar uma cópia nos ajustes e restaurar no novo.

Limite conhecido: em cartão que fecha no fim do mês e vence no mês seguinte, a conta aparece um mês adiantada.

## Arquivos

- `site/`: o app inteiro, pronto para publicar em qualquer hospedagem de arquivos estáticos. Não há etapa de build.
- `site/logic.js`: regras e contas. `site/app.js`: telas.
- `icones.mjs`: gera os ícones de `site/icons` (`node icones.mjs`).
- `tests/`: testes das regras e do fluxo completo.

Ao publicar uma mudança, troque a versão em `site/sw.js`. Sem isso, os iPhones continuam com o app antigo.

## Testes

```sh
node --test tests/logic.test.mjs
node tests/e2e.cjs /tmp/capturas   # precisa do Playwright com Chromium
node tests/pwa.cjs                 # confere se dá para instalar
```
