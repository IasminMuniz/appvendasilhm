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

- Um único campo: **Desconto (R$)**. Sem seletor.
- Ao lado, a porcentagem equivalente (desconto ÷ valor da venda), com 2 casas decimais, atualizada enquanto você digita.
- Desconto livre: sem limite por perfil e sem usar `discount_policies`. Única regra: não pode ser negativo nem maior que o valor da venda (conferido na tela e ao salvar).
- Aplicado sobre a soma dos itens.
- Resumo da venda, nesta ordem:
  1. Valor da venda (tabela)
  2. Desconto (vermelho, negativo)
  3. Valor final cobrado do cliente
  4. em seguida, como hoje: taxa do canal, Reserva para o DAS, Outros fins, custo dos produtos, lucro e margem %, todos sobre o valor final.
- Se o valor final ficar abaixo do custo dos produtos: aviso em destaque "Venda abaixo do custo", sem impedir o salvamento.
- Vendas já registradas ficam com desconto 0 e nenhum valor delas muda.
- Vendas vindas de orçamento ou de integração entram com desconto 0.

### Taxa da Shopee com desconto
Hoje a taxa da Shopee é calculada por peça, pela faixa de preço de cada item. Com desconto, o desconto é repartido entre os itens na proporção do preço, e a faixa é aplicada ao preço já descontado de cada peça. Nos outros canais a taxa segue zero.

### Editar o desconto de uma venda já lançada
No detalhe da venda o desconto pode ser alterado. Como isso muda o valor cobrado, as parcelas ainda não pagas são ajustadas para somar o novo valor final. Se todas as parcelas já estiverem pagas, o app avisa e não altera o desconto.

## 3. Caixa

A entrada passa a ser o valor final sem mudar as contas do Caixa: o valor gravado da venda já será o valor final, e as parcelas são geradas a partir dele.

## 3.1 Exportação de vendas

A exportação de vendas ganha a coluna "Desconto" (R$); o valor da venda exportado é o valor final.

## 4. Recibo (tela, PDF e texto copiado)

- Sem desconto: igual a hoje.
- Com desconto: linhas "Subtotal", "Desconto" (valor em R$) e "Total pago" (valor final).
- Os itens continuam com o preço de tabela. Custo, margem e lucro continuam fora.
- O recibo já emitido não muda (a venda dele tem desconto 0).

## 5. Compras com juros

Situação atual: as 3 compras registradas têm frete da compra zerado e o valor total igual à soma dos itens.

- **Valor real da compra**: calculado, sem digitar. É a soma dos itens (mais o "Frete da compra", campo que já existe e continua entrando no custo das peças, como hoje).
- **Valor a pagar**: campo que você digita. Em branco, vale o valor real.
- Ao lado do "Valor a pagar", atualizados enquanto você digita:
  - juros em % = (valor a pagar ÷ valor real − 1) × 100, com 2 casas;
  - juros em R$ = valor a pagar − valor real;
  - se o valor a pagar for menor que o real, aparece como "Desconto na compra" (em % e R$).
- **Caixa**: a saída da compra passa a ser o valor a pagar.
- **Custo médio das peças**: continua usando só o valor real, sem juros. Lucro e margem das vendas não mudam.
- **Juros de compras**: ficam registrados na própria compra e aparecem:
  - na lista de Compras, em cada compra com juros;
  - em Despesas, em um quadro separado "Juros de compras" (total do mês e lista das compras), somente leitura;
  - na Exportação de compras (valor real, valor a pagar e juros).
  Os juros não viram um lançamento de despesa a pagar: eles já saem do Caixa dentro do valor a pagar da compra, então não são contados duas vezes.
- **Dashboard**: os "Juros de compras" do mês são somados às despesas do mês (não entram nas despesas fixas nem no cálculo de quanto falta vender para cobri-las).
- "Total investido" (Compras e Dashboard) continua pelo valor real.
- Compras antigas: valor a pagar igual ao valor real, sem juros; nada muda nelas.

## 6. Frete pago pela loja (Cotar Frete)

- O botão que aplica a cotação em uma venda deixa de gravar "Outros custos" na venda.
- Quando o frete for **por conta da loja**, o app cria uma despesa em Despesas, categoria nova "Frete/entrega", com a descrição "Frete da venda V-0000 · transportadora e serviço" e o valor da cotação. Você marca como paga e ajusta a data em Despesas, como as demais.
- Aplicar outra cotação na mesma venda substitui a despesa de frete anterior (não duplica). Se o frete passar a ser **pago pela cliente**, a despesa de frete ainda não paga é removida; se já estiver paga, o app avisa e não mexe.
- A venda continua recebendo a forma de entrega e a linha de frete nas observações, como hoje.
- Com isso, o frete pago pela loja deixa de reduzir o lucro daquela venda e passa a pesar nas despesas gerais.
- Nenhuma venda atual tem frete gravado em "Outros custos", então nada precisa ser convertido.

## Telas alteradas

- Nova venda
- Detalhe da venda
- Recibo (visualização, PDF e texto copiado)
- Compras (formulário e lista)
- Despesas (quadro "Juros de compras" e categoria "Frete/entrega")
- Cotar Frete (texto do botão/aviso de que o frete vai para Despesas)
- Caixa (saída das compras pelo valor a pagar; sem mudança de layout)
- Exportação (colunas novas nas compras e coluna "Desconto" nas vendas)
- Dashboard (despesas do mês passam a incluir os juros de compras)
- Lista de Vendas: sem mudança de layout; mostra o valor final automaticamente.

## Fora desta entrega (não altero)

- Configuração de preços de embalagem e a divisão do Caixa.
- Produtos, estoque, numeração e histórico de recibos.

## Detalhes técnicos

- Migração: `ALTER TABLE public.orders ADD COLUMN discount_amount numeric NOT NULL DEFAULT 0` com `CHECK (discount_amount >= 0)`. Sem mudança de permissões.
- `orders.total` passa a significar o valor final cobrado; valor de tabela = `total + discount_amount` (os itens em `order_items` não mudam). Assim Caixa, Dashboard, parcelas, exportação e recálculos (`profitOf`, `order-recalc`) continuam corretos sem alteração.
- `src/lib/sales.ts`: `calcSale` recebe `discount`, devolve `gross`, `discount`, `price` (final), `belowCost`; função única para a % equivalente e para limitar o desconto ao valor da venda; `channelFee` recebe os itens com desconto proporcional.
- `src/lib/orders.functions.ts`: `saleInfoSchema` perde `other_costs`, `other_cost_type`, `include_packaging`, `packaging_value` e ganha `discount_amount`; `createOrder` grava `total` final e gera parcelas sobre ele; `updateOrderSaleInfo` preserva `other_costs`, `other_cost_type`, `packaging_cost` e `uses_packaging` gravados, recalcula `total` e ajusta parcelas pendentes.
- `src/components/sales/sale-fields.tsx`, `pedidos.novo.tsx`, `pedidos.$id.tsx`: remoção dos campos, campo de desconto e novo resumo.
- `src/lib/receipt.ts` (única fonte do recibo), `receipt-pdf.server.ts`, `receipts.functions.ts` e a tela do recibo: subtotal, desconto e total pago.
- Testes em `src/lib/sales.test.ts` e no teste do recibo: desconto em R$ e % equivalente, limite do valor final, taxa/DAS/outros fins/lucro/margem sobre o valor final, aviso abaixo do custo, venda antiga com outros custos, recibo com e sem desconto.
- Compras: `ALTER TABLE public.purchases ADD COLUMN amount_to_pay numeric` (nulo = igual ao valor real, `CHECK >= 0`). `purchases.amount` continua sendo o valor real; `refreshAverageCost` não muda. Função única em `src/lib/` para valor a pagar efetivo, juros em R$ e em %; usada por `compras.tsx`, `getCashFlow` (saídas e período), Despesas e Exportação. Testes: em branco = valor real, juros, desconto na compra, custo médio sem juros, saída do Caixa pelo valor a pagar.
- Frete: `ALTER TABLE public.expenses ADD COLUMN order_id uuid` (nulo, sem chave estrangeira obrigatória para a despesa sobreviver à exclusão da venda) para localizar e substituir a despesa de frete da venda; `usarFreteNaVenda` deixa de tocar em `other_costs`, `other_cost_type`, `profit` e `margin_percent`; "Frete/entrega" entra em `EXPENSE_CATEGORIES`. Teste da regra de substituir/remover a despesa.
- Sem mudança de permissões nas três migrações (colunas novas em tabelas existentes).
