# Produtos em três níveis: Modelo, Variação e Compra

## Como vou fazer sem perder nada

Cada produto que existe hoje vira uma **variação** e continua sendo o mesmo registro: mesmo SKU, estoque, preço, custo, fotos e as mesmas vendas ligadas a ele. Por cima deles entra um nível novo, o **modelo**, que apenas agrupa as variações. Nada é apagado nem movido, por isso vendas, caixa, recibos e estoque continuam batendo com o que está hoje.

Situação atual conferida no banco: 21 produtos, 12 peças em estoque, 3 vendas (4 itens), 79 fotos, 3 compras, 6 fornecedores (F01 a F06), nenhum recibo emitido.

## Prévia do agrupamento dos produtos atuais

### Grupo certo (tipo, nome, estilo, padrão e código iguais)

| Modelo | Variações | Estoque total |
|---|---|---|
| Vestido Curto Leise Bordado com Bojo e Forro Alça Fina Laço Frontal Babado Barra **LC58** | Branco G (1), Vermelho G (1) | 2 |

### Dúvida: mesmo código, tipo, estilo e padrão, mas o nome muda só na cor

Pela sua regra estes não são agrupados sozinhos. Minha sugestão é agrupar os seis, com o nome do modelo sem a cor. Se aprovar o plano como está, agrupo assim; se quiser algum separado, me diga qual.

| Código | Nome sugerido do modelo | Variações (estoque) | Total |
|---|---|---|---|
| **MC27** | Macacão Pantalona MC27 | Areia G (1), Preto G (1) | 2 |
| **VL07** | Vestido Longo Bordado VL07 | Azul M (0), Laranja M (0), Rosa M (0), Verde M (0) | 0 |
| **VL12** | Vestido Longo Floral com flores Brancas VL12 | Preto Único (0), Vermelho Único (0) | 0 |
| **VL28** | Vestido Longo Liso VL28 | Preto Único (0), Rosa Único (0) | 0 |
| **LF73** | Vestido Longo Floral LF73 | Preto Único (1), Verde Único (0) | 1 |
| **TM62** | Vestido Longo Três Marias com Bojo TM62 | Preto Único (1), Rosa Único (0), Vermelho Único (1) | 2 |

### Modelos com uma variação só

| Modelo | Variação | Estoque |
|---|---|---|
| Sapato Boneca Preto **SP10** (Seminovo) | Preto 37 | 1 |
| Vestido Bordado Inglês Salmão com Bojo **BI31** | Branco G | 3 |
| Vestido Branco Bordado Floral com Brilho e Bojo **FB45** | Branco Único | 1 |
| Vestido Midi Terracota com Cinto **CE84** | Terracota Único | 0 |

Resultado se aprovar a sugestão: **11 modelos, 21 variações, 12 peças** (hoje: 21 linhas na lista).

### Pontos que encontrei e não vou alterar sem você pedir

- Os dois macacões MC27 estão com tipo "Vestido" (não existe o tipo Macacão na lista). Ficam como estão.
- BI31 tem "Salmão" no nome, mas a cor cadastrada é Branco. Fica como está.
- A compra nº 2 (Jean Modas) tem dois itens, "Verde" e "Rosa" do LC58, sem produto ligado. A compra continua igual; esses dois itens não entram no custo de nenhuma variação.
- 14 dos 21 produtos não têm compra lançada. Eles guardam o custo e o fornecedor que já estão salvos (veja "Custo" abaixo).

## O que muda no app

**Modelo**: tipo, nome, código do modelo, estilo (vários no Sapato, como hoje), padrão, material, observações e fotos. As fotos atuais continuam ligadas à cor em que foram enviadas e aparecem todas na tela do modelo.

**Variação**: cor, tamanho, estoque, preço, condição (Novo ou Seminovo) e SKU. A venda continua ligada à variação.

**Compra**: fornecedor, custo unitário, quantidade e data, entrando no estoque da variação. O campo Fornecedor sai do cadastro do produto.

**Cadastro**: cria o modelo uma vez, escolhe a cor e marca os tamanhos com a quantidade de cada um; o app cria todas as variações de uma vez. Na tela do modelo há "Adicionar cor", que repete esse passo sem recriar o modelo.

**Lista de produtos**: uma linha por modelo com o estoque somado; ao abrir a linha, aparecem as cores e tamanhos com estoque, preço e SKU de cada um. Filtros por tipo, cor, tamanho e condição. A pesquisa geral continua encontrando por qualquer palavra, inclusive o fornecedor das compras.

**Compras**: o item da compra escolhe modelo, cor e tamanho; o campo Fornecedor ganha "+ Novo fornecedor", que cadastra ali mesmo.

**SKU**: os novos saem como VE-[estilo]-[cor]-[padrão][modelo nº]-[tamanho], sem fornecedor. O Modelo nº passa a ser o próximo livre para o mesmo estilo e padrão, e o app confere que nenhum SKU se repete. Os 21 SKUs atuais ficam exatamente iguais, inclusive ao editar o produto.

**Custo**: o custo da variação passa a ser a média ponderada das compras recebidas dela, recalculada quando uma compra é recebida, alterada ou excluída. É esse custo que entra na margem e no lucro das vendas. Variação sem compra lançada mantém o custo salvo hoje. Conferi os 7 produtos que já têm compra: a média dá exatamente o custo atual, então nenhum lucro muda na migração. Na tela do modelo aparece o custo por fornecedor (última compra, média e quantidade) com destaque para o mais barato.

**Fornecedor antigo**: o fornecedor salvo hoje em cada produto é preservado como "fornecedor de origem" e aparece na tela do modelo junto com os das compras; ele só deixa de ser um campo editável do produto.

**Seminovos**: o SP10 fica como modelo com uma variação e estoque 1, com o fornecedor Peça Própria (Seminovo) como origem.

**Anúncio e recibo**: o anúncio é gerado a partir de uma variação (título com o nome do modelo, cor e tamanho da variação, características do modelo). O recibo continua listando o item vendido com o nome que já tem hoje. Regras de conteúdo dos dois não mudam.

## Etapas e conferência

1. Preparar a estrutura nova, sem mexer em nenhum produto. O app continua funcionando igual.
2. Agrupar os produtos conforme a prévia aprovada.
3. Conferência antes de trocar as telas: comparo antes e depois e te mostro o resultado (21 variações, 12 peças, mesmo estoque, preço, custo, SKU e fornecedor de origem por produto, 4 itens de venda ligados aos mesmos produtos, mesmos totais de caixa e de compras).
4. Trocar as telas para o formato novo e testar no app: cadastrar um modelo com vários tamanhos, adicionar cor, lançar compra com novo fornecedor, vender uma variação, gerar anúncio e recibo.
5. Te dizer quais telas foram alteradas.

Telas que serão alteradas: Produtos (lista, cadastro, tela do modelo, gerador de anúncio), Compras, Vendas (escolha do produto por modelo, cor e tamanho), Códigos, Exportação (colunas de modelo) e Fornecedores (só leitura dos custos, se couber). Dashboard, Caixa, Recibos, Clientes e Despesas não mudam de aparência.

## Detalhes técnicos

- Nova tabela `product_models` (product_type, name, model_code, style, style_extras, pattern, material, description, active), com permissões e regras de acesso iguais às de `products`.
- `products` continua sendo a tabela da variação; ganha `model_id` (opcional no início, ligado a `product_models`). `order_items`, `purchase_items`, `quote_items`, `product_images` e `product_price_history` continuam apontando para `products.id`, sem alteração.
- `products.supplier` é mantido e comentado como origem histórica; o app deixa de gravar nele. Campos do modelo em `products` (tipo, estilo, padrão, material) continuam preenchidos em espelho para os leitores atuais (exportação, MCP, dashboard, anúncio).
- Migração só aditiva; preenchimento dos modelos e de `model_id` feito depois da criação, de forma reversível (limpar `model_id` e apagar `product_models` volta ao estado atual).
- `buildSku` ganha a forma sem fornecedor; `updateProduct` só gera SKU quando ele está vazio. As duas buscas de Modelo nº (Produtos e `ensureProductFromPurchase` em Compras) passam para um único helper no servidor.
- Custo médio: função pura testada em `src/lib/`, aplicada em `products.cost` nos caminhos de compra (receber, editar, excluir), para que `profitOf`, `calcSale`, Dashboard e Caixa leiam o mesmo valor. O frete da compra não entra no custo unitário, como hoje.
- Estoque: `adjustStock`, `stock_deducted` e `recountStock` não mudam de regra; continuam por variação.
- Testes novos: agrupamento da prévia, SKU sem fornecedor e preservação do SKU antigo, custo médio ponderado, fornecedor mais barato, soma de estoque do modelo.
- Atualizar `AGENTS.md` com a regra modelo/variação/compra.
