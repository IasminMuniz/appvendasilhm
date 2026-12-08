# Corrigir a tela de Recibos no site publicado

## Causa encontrada

O erro não vem do banco nem da reorganização dos produtos em três níveis. Conferi tudo o que foi pedido e está correto:

- Tabela de recibos: colunas `sale_date`, `customer_name`, `total` e a ligação com a venda existem e estão certas. Hoje a tabela tem 0 recibos (nenhum dado foi perdido).
- Função `issue_receipt`: existe e pode ser usada por quem está logado.
- Permissões e regras de acesso: leitura liberada para quem está logado, respeitando a vendedora de cada venda.
- Consultas de recibo que leem os produtos (`name`, `product_type`, `size`, `condition`): continuam válidas, porque as variações permanecem na mesma tabela de produtos. A consulta da lista, executada direto no banco, responde sem erro.

A causa real: a tela de Recibos carrega junto o gerador de PDF, e a biblioteca de PDF falha ao iniciar **somente no ambiente do site publicado** (no ambiente de teste ela funciona, por isso o problema não apareceu antes). Como a lista, a abertura do recibo, a emissão e o PDF ficam no mesmo arquivo, a falha do PDF derruba todos de uma vez e aparece "This page didn't load".

Reproduzi o erro em uma cópia igual à versão publicada: a consulta de vendas responde normalmente e a de recibos falha com um erro de carregamento da biblioteca de PDF. Os registros do site publicado confirmam: as chamadas da lista de recibos retornam erro sem nunca chegar ao banco.

O mesmo defeito atinge o PDF de Orçamentos (módulo hoje oculto no menu), que usa a mesma biblioteca.

## O que será alterado

1. Fazer a biblioteca de PDF iniciar corretamente no ambiente publicado (ajuste na configuração de empacotamento do app).
2. Separar o gerador de PDF do restante dos recibos: ele passa a ser carregado só no momento de baixar o PDF. Assim, um problema futuro no PDF nunca mais derruba a lista, a emissão ou a abertura do recibo.
3. Nenhuma alteração no banco de dados e nenhum dado apagado ou modificado.

## Como será testado

Em uma cópia igual à versão publicada (o ambiente onde o erro acontece) e também no preview:

1. Abrir a lista de Recibos.
2. Gerar um recibo de uma venda.
3. Abrir o recibo.
4. Baixar o PDF e conferir que o arquivo abre.
5. Conferir que o PDF de Orçamentos também volta a ser gerado.

Observação: gerar um recibo de teste consome o número 1 da sequência. Depois do teste, removo o recibo de teste para que o primeiro recibo real seja o nº 1 (como foi feito na entrega anterior), a menos que você prefira manter.

Depois da correção é preciso **publicar novamente** o app para que o site iasminlhmuniz.com.br receba a versão corrigida.

## Detalhes técnicos

- Erro reproduzido no build de produção rodando em workerd: `TypeError: Cannot destructure property '__extends' of '__toESM(...).default' as it is undefined` em `_libs/pdf-lib+tslib.mjs`, disparado ao carregar o módulo de `listReceipts` (`src/lib/receipts.functions.ts` importa `receipt-pdf.server.ts` → `pdf-lib` no topo do arquivo).
- Correção 1: em `vite.config.ts`, adicionar um alias de `tslib` para a versão ESM pura (`node_modules/tslib/tslib.es6.js`), ao lado dos aliases de `entities` já existentes; validar com build de produção + workerd. Se o alias não resolver, alternativa: trocar a interop por outro ponto de entrada do `pdf-lib`.
- Correção 2: em `src/lib/receipts.functions.ts`, trocar o import estático de `buildReceiptPdf` por `await import("@/lib/receipt-pdf.server")` dentro de `getReceiptPdf` (mesmo padrão de `quotes.functions.ts`).
- Registrar a regra em `AGENTS.md`: geradores de PDF são importados dinamicamente dentro do handler.
