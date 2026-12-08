# Cadastro dos macacões

- [x] Adicionar Macacão (MA) e Areia (AR), com testes dos SKUs.
- [x] Cadastrar as duas cores pelos formulários, com custo R$ 75,00 e preço em branco.
- [x] Conferir os dois produtos salvos e seus SKUs.

# Cadastro do vestido CJ90

- [x] Cadastrar Vestido Longo Floral Verde CJ90 pelo formulário, sem fornecedor, com custo R$ 75,00 e preço R$ 100,00.
- [x] Registrar compra recebida de uma unidade e conferir estoque; SKU e modelo permanecem em branco até preencher o fornecedor.

# Padronização dos nomes por modelo

- [x] Listar os 12 produtos e propor 6 grupos, com códigos MC27, CJ90, LB48, VB63, BF15 e TM82.
- [x] Substituído: os produtos já têm código no nome e foram agrupados em modelos (ver "Produtos em três níveis").

# Datas dos cadastros

- [x] Conferir o registro automático da data de cadastro.
- [x] Exibir data de cadastro em produtos, fornecedores, clientes, vendas, compras e despesas, preservando datas e status específicos.
- [x] Validar as telas com registros reais e os testes de datas.

# Consulta de códigos

- [x] Exibir produtos com seus nomes atuais, SKUs e códigos de modelo já cadastrados.
- [x] Pesquisar produtos e todos os códigos de referência na aba Códigos.
- [x] Verificar buscas com registros reais no computador e no celular, sem alterar produtos.

# Pesquisa por palavras-chave

- [x] Ampliar a pesquisa compartilhada para palavras em qualquer informação relevante dos registros.
- [x] Incluir fornecedor, endereço e demais campos úteis em todas as listagens com pesquisa.
- [x] Testar as regras e conferir buscas reais na prévia, sem alterar registros.

# Infraestrutura de e-mails

- [x] Verificar o domínio notify.iasminlhmuniz.com.br, já em verificação de DNS.
- [x] Preparar a estrutura de e-mails do app e a visualização protegida dos modelos.
- [ ] Aguardar a escolha do primeiro e-mail automático para criar seu modelo.
- [ ] Aguardar a conclusão da verificação do domínio para liberar os envios.
# Cadastro, anúncio e recibo de venda

- [x] Banco: tipo, material e estilos extras no produto; local/data de entrega na venda; recibos numerados.
- [x] Produtos: Tipo, Material, estilos de calçado com seleção múltipla e SKU pela primeira opção (Produtos, Compras, Códigos).
- [x] Gerador de anúncio com dois tipos e estações do Metrô editáveis.
- [x] Recibo de venda: emitir, PDF, imprimir, copiar texto, histórico e configurações.
- [x] Testes e conferência no app.

# Produtos em três níveis (modelo, variação, compra)

- [x] Criar a estrutura de modelos e agrupar os 21 produtos em 11 modelos, sem alterar SKU, estoque, preço, custo ou vendas.
- [x] Lista por modelo com filtros, cadastro com vários tamanhos, tela do modelo com "Adicionar cor" e custo por fornecedor.
- [x] Compras com "+ Novo fornecedor", SKU novo sem fornecedor e custo médio ponderado.
- [ ] Conferir no app uma venda de variação nova e o recibo dela (aguarda a primeira venda real, para não gastar numeração).

# Desconto na venda, compras com juros e frete em Despesas

- [x] Venda: remover Outros custos, Tipo de custo e Embalagem das telas (dados antigos preservados) e adicionar Desconto (R$) com % equivalente, valor final e aviso "Venda abaixo do custo".
- [x] Recibo com Subtotal, Desconto e Total pago; exportação de vendas com a coluna Desconto.
- [x] Compras: Valor real, Valor a pagar e juros; Caixa pelo valor a pagar; "Juros de compras" em Despesas e somado às despesas do mês no Dashboard.
- [x] Cotar Frete: frete por conta da loja vira despesa (Frete/entrega) e não entra mais na venda.
- [ ] Conferir no app, na primeira venda real com desconto, o salvamento, as parcelas e o recibo (não foi criada venda de teste para não gastar a numeração).
