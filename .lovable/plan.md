# Venda: remover "Outros custos" e "Embalagem", adicionar "Desconto"

## O que verifiquei antes

- A tabela `discount_policies` **não está vazia e é usada**: tem 4 linhas (limite de desconto por perfil: vendedor 5%, supervisor 12%, gerente 25%, admin 100%) e é lida pelo módulo Orçamentos (escondido do menu) e pela Exportação. Ela não tem relação com a venda. **Não vou usar, alterar nem apagar**; o desconto da venda fica em uma coluna nova na tabela de vendas.
- Existem 3 vendas registradas. Nenhuma tem valor em "Outros custos" nem em embalagem (duas estão marcadas com embalagem, mas com R$ 0,00). Existe 1 recibo emitido.
- O valor da venda (`total`) é a base usada hoje por Caixa, Dashboard, parcelas, recibo e exportação.

## 1. Remover campos da tela de venda

- Tirar do formulário (Nova venda) e do detalhe da venda: "Outros custos (R$)", "Tipo de custo" e "Usei embalagem nesta venda" (com a escolha de sacolas e o valor).
- Os dados continuam no banco. Ao salvar ou editar uma venda, o app deixa de regravar esses campos: venda nova entra com zero; venda antiga mantém o que já tinha.
- Venda antiga com valor nesses campos continua descontando-o no lucro, e o resumo mostra a linha "Outros custos" ou "Embalagem" somente nesse caso (apenas leitura).

## 2. Campo "Desconto"

- Campo numérico com seletor ao lado: **R$** ou **%**. Aplicado sobre a soma dos itens.
- Resumo da venda, nesta ordem:
  1. Valor da venda (tabela)
  2. Desconto (vermelho, negativo)
  3. Valor final cobrado do cliente
  4. em seguida, como hoje: taxa do canal, Reserva para o DAS, Outros fins, custo dos produtos, lucro e margem %, todos sobre o valor final.
- Limites: desconto não pode ser negativo nem maior que o valor da venda (valor final mínimo R$ 0,00); em %, de 0 a 100. A conferência é feita na tela e também ao salvar.
- Se o valor final ficar abaixo do custo dos produtos: aviso em destaque "Venda abaixo do custo", sem impedir o salvamento.
- Vendas já registradas ficam com desconto 0 e nenhum valor delas muda.
- Vendas vindas de orçamento ou de integração entram com desconto 0.

### Taxa da Shopee com desconto
Hoje a taxa da Shopee é calculada por peça, pela faixa de preço de cada item. Com desconto, o desconto é repartido entre os itens na proporção do preço, e a faixa é aplicada ao preço já descontado de cada peça. Nos outros canais a taxa segue zero.

### Editar o desconto de uma venda já lançada
No detalhe da venda o desconto pode ser alterado. Como isso muda o valor cobrado, as parcelas ainda não pagas são ajustadas para somar o novo valor final. Se todas as parcelas já estiverem pagas, o app avisa e não altera o desconto.

## 3. Caixa

A entrada passa a ser o valor final sem mudar as contas do Caixa: o valor gravado da venda já será o valor final, e as parcelas são geradas a partir dele.

## 4. Recibo (tela, PDF e texto copiado)

- Sem desconto: igual a hoje.
- Com desconto: linhas "Subtotal", "Desconto" (valor em R$) e "Total pago" (valor final).
- Os itens continuam com o preço de tabela. Custo, margem e lucro continuam fora.
- O recibo já emitido não muda (a venda dele tem desconto 0).

## Telas alteradas

- Nova venda
- Detalhe da venda
- Recibo (visualização, PDF e texto copiado)
- Lista de Vendas e Caixa: sem mudança de layout; passam a mostrar o valor final automaticamente.

## Fora desta entrega (não altero)

- Tela **Cotar Frete**: o botão que aplica o frete pago pela loja em uma venda ainda grava esse valor como "Outros custos" da venda. Fica como está; se quiser que o frete também vá só para Despesas, me avise.
- Configuração de preços de embalagem e a divisão do Caixa: sem alteração.
- Produtos, estoque, numeração e histórico de recibos.

## Detalhes técnicos

- Migração: `ALTER TABLE public.orders ADD COLUMN discount_amount numeric NOT NULL DEFAULT 0` com `CHECK (discount_amount >= 0)`. Sem mudança de permissões.
- `orders.total` passa a significar o valor final cobrado; valor de tabela = `total + discount_amount` (os itens em `order_items` não mudam). Assim Caixa, Dashboard, parcelas, exportação e recálculos (`profitOf`, `order-recalc`) continuam corretos sem alteração.
- `src/lib/sales.ts`: `calcSale` recebe `discount`, devolve `gross`, `discount`, `price` (final), `belowCost`; função única para converter % em R$ e limitar ao valor da venda; `channelFee` recebe os itens com desconto proporcional.
- `src/lib/orders.functions.ts`: `saleInfoSchema` perde `other_costs`, `other_cost_type`, `include_packaging`, `packaging_value` e ganha `discount_amount`; `createOrder` grava `total` final e gera parcelas sobre ele; `updateOrderSaleInfo` preserva `other_costs`, `other_cost_type`, `packaging_cost` e `uses_packaging` gravados, recalcula `total` e ajusta parcelas pendentes.
- `src/components/sales/sale-fields.tsx`, `pedidos.novo.tsx`, `pedidos.$id.tsx`: remoção dos campos, campo de desconto e novo resumo.
- `src/lib/receipt.ts` (única fonte do recibo), `receipt-pdf.server.ts`, `receipts.functions.ts` e a tela do recibo: subtotal, desconto e total pago.
- Testes em `src/lib/sales.test.ts` e no teste do recibo: desconto em R$ e em %, limite do valor final, taxa/DAS/outros fins/lucro/margem sobre o valor final, aviso abaixo do custo, venda antiga com outros custos, recibo com e sem desconto.
- O seletor R$/% serve só para digitar: o banco guarda o desconto em R$, e ao reabrir a venda ele aparece em R$.

## Ideias opcionais

- Guardar também se o desconto foi digitado em %, para reabrir a venda mostrando a porcentagem.
- Incluir a coluna "Desconto" na exportação de vendas.
