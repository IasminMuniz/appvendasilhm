# Preenchimento automático ao escolher produtos na venda

## Objetivo

Garantir que, tanto em uma venda nova quanto na edição de uma venda existente, escolher um produto preencha imediatamente seu preço atual e atualize todos os valores da venda.

## Ajustes

- Usar a mesma regra de seleção de produto nos dois formulários.
- Ao adicionar ou trocar um produto na edição, preencher automaticamente o preço cadastrado na variação e manter quantidade inicial 1.
- Recalcular imediatamente valor da venda, porcentagem do desconto, valor final, taxa do canal, DAS, reserva, custo, lucro e margem.
- Manter o preço editável manualmente; preços dos itens que já estavam salvos só mudam quando a própria usuária trocar o produto ou editar o valor.
- Se o cadastro do produto estiver com preço zero, deixar isso visível para correção manual, sem inventar um valor.

## Validação

- Testar a venda V-0002: adicionar um item e substituir outro, conferindo preço e totais antes de salvar.
- Testar também a venda nova e a edição com desconto.
- Adicionar um teste automatizado para a regra de preenchimento do preço.
- Não alterar banco de dados, produtos, estoque, vendas, Caixa ou recibos durante a correção.

## Observação da investigação

Na prévia atual, a venda V-0002 já preencheu R$ 139,90 ao escolher um macacão e atualizou o valor final para R$ 389,70, sem erro no navegador e sem salvar o teste. A entrega vai fixar esse comportamento com uma regra compartilhada e um teste de regressão, além de conferir o fluxo novamente depois da alteração.
