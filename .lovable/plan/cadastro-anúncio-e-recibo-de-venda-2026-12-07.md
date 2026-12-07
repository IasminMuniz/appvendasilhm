# Cadastro, anúncio e recibo de venda

Tudo entra em uma única entrega, só acrescentando: vendas, caixa, produtos, clientes e fornecedores atuais continuam como estão.

## O que já existe e será reaproveitado

- Condição (Novo / Seminovo) já existe no produto: não será recriada.
- Tamanhos 35, 37, 39, 41 e 43 já existem: não serão duplicados.
- O botão "Gerar anúncio" já existe na tela do produto: será evoluído, não refeito em outro lugar.
- A venda já tem número, forma de pagamento e tipo de entrega; o cliente já tem campo de documento, que servirá como CPF opcional no recibo.
- Já existe o estilo "Sapato boneca" (código SB), usado em 1 produto (Sapato Boneca Preto SP10). O código SB será mantido para a opção "Boneca", e o SKU desse produto não muda.
- Já existe o fornecedor "Peça Própria (Seminovo)" com código F05. Ele será o único fornecedor para as suas peças próprias; nenhum fornecedor novo será criado.

## Parte A: Cadastro e anúncio

1. Tipo de produto (obrigatório): Vestido, Saia, Sapato, Blusa, Calça, Conjunto, Bolsa, Acessório. Produtos já cadastrados passam a constar como Vestido; a única exceção é o Sapato Boneca Preto SP10, que será marcado como Sapato.
2. Material (opcional): Camurça, Algodão, Linho, Viscose, Couro, Sintético, Renda, Leise.
3. Condição: mantida como está.
4. Estilo conforme o tipo:
   - Sapato mostra somente: Salto grosso, Salto fino, Meia pata, Plataforma, Anabela, Rasteira, Sapatilha, Boneca, Scarpin, Tênis, Pedraria, Fivela, Tira no peito do pé.
   - Os outros tipos mostram as opções atuais (Mini/Curto, Midi, Longo etc.).
   - No Sapato a escolha é múltipla (por exemplo Boneca + Salto grosso), na ordem em que você marcar. Nos outros tipos continua sendo uma única opção.
   - O SKU usa a primeira opção escolhida; as demais não mudam o código.
   - Ao trocar o tipo, um estilo que não pertence a ele é limpo para ser escolhido de novo.
   - Cada opção de calçado ganha um código de 2 letras sem repetir os atuais, para o SKU continuar sendo gerado no mesmo formato em todos os tipos: SG, SF, MP, PL, AN, RA, ST, SB, SC, TN, PD, FV, TP.
   - A aba Códigos passa a listar também os estilos de calçado, os tipos e os materiais.
5. Fornecedor das peças próprias: usar o "Peça Própria (Seminovo)" (F05) já cadastrado, sem criar outro. Custo continua podendo ficar zerado. Novos cadastros seguem começando com fornecedor em branco.
6. Gerador de anúncio (na tela do produto):
   - Seletor "Tipo de anúncio": Venda informal ou Venda em plataforma.
   - Texto puro e botão "Copiar anúncio".
   - Título = nome do produto, nos dois tipos.
   - Frase de condição exatamente como você escreveu (Novo / Seminovo).
   - Características: Material, Cor, Padrão e estilo, cada linha só se o campo estiver preenchido; depois o Tamanho. No Sapato, cada estilo escolhido vira um tópico próprio.
   - Venda informal acrescenta Entrega no Metrô, "Data e horário combinados previamente" e "Pagamento: Pix (Não aceito dinheiro)".
   - Venda em plataforma termina no Tamanho: sem Metrô, envio, frete, prazo ou pagamento.
   - Saem do texto: transportadoras, Correios, envio para todo o Brasil, cartão/parcelamento, medidas e o trecho "veste do 36 ao 42".
   - Estações do Metrô: configuração única e editável (começa com "Linha 3-Vermelha: Belém ou Tatuapé."), com um botão "Editar estações" no próprio gerador. Vale para todos os anúncios.

## Parte B: Recibo de venda

7. Botão "Gerar recibo" na tela da venda e no menu de cada venda na lista.
   - Conteúdo: título RECIBO DE VENDA, loja "iaslu_hm" e CNPJ do MEI (se preenchido); número do recibo e data/hora da venda; cliente (nome, telefone, CPF se houver); itens (produto, tipo, tamanho, condição, quantidade, valor); total e forma de pagamento; local e data de entrega quando for entrega no Metrô; observação sobre seminovos só quando houver item Seminovo; linhas de assinatura da vendedora e do cliente.
   - Nunca mostra custo, margem ou lucro.
   - Botões: Baixar PDF, Imprimir e Copiar texto (texto puro para WhatsApp). Uma página, no visual do app.
   - Dois campos novos e opcionais na venda: "Local de entrega" e "Data de entrega combinada", exibidos quando a entrega for Estação do metrô.
   - Numeração: o número é atribuído na primeira vez que o recibo é gerado e fica preso àquela venda. Gerar de novo ou editar a venda mantém o mesmo número; os números seguem 1, 2, 3... sem repetir nem pular. Recibos não podem ser apagados.
   - Venda cancelada: o recibo aparece com a marca CANCELADO.
   - Nova tela "Recibos": histórico dos recibos emitidos, com busca por cliente e por data, e acesso para reabrir cada um.
   - Configurações do recibo (na tela Recibos): nome da loja, CNPJ do MEI e texto da observação de seminovos.

## Telas alteradas

- Produtos (cadastro, edição, detalhe com o gerador de anúncio, e lista)
- Compras (cadastro rápido de produto dentro da compra passa a pedir o tipo)
- Códigos
- Vendas (lista, detalhe e formulário)
- Recibos (nova, no menu lateral)

## Pontos de atenção

- As 3 vendas atuais não têm recibo; cada uma recebe número quando você clicar em "Gerar recibo" pela primeira vez, na ordem em que forem geradas.
- Alterar as configurações (estações, CNPJ, observação) exige perfil de administrador ou gerente, como as demais configurações da loja.

## Detalhes técnicos

- Migração aditiva:
  - `products.product_type text not null default 'Vestido'` e `products.material text` (nulo); backfill `product_type = 'Sapato'` onde `style = 'Sapato boneca'`.
  - `orders.delivery_place text` e `orders.delivery_date date`, ambos nulos.
  - Tabela `sale_receipts` (`receipt_number` único, `order_id` único, `issued_by`, `issued_at`), com GRANTs e RLS: leitura e criação por quem acessa a venda, sem UPDATE nem DELETE.
  - Função `issue_receipt(order_id)` que devolve o recibo existente ou cria o próximo número sob trava (`max + 1` com advisory lock, e não sequence, para não pular números).
  - `products.style_extras text[] not null default '{}'`: estilos adicionais do Sapato; `products.style` continua guardando a primeira opção, que é a usada no SKU.
  - Nenhuma alteração na tabela de fornecedores.
- `store_settings`: chaves novas `ad_settings` (estações) e `receipt_settings` (loja, CNPJ, observação), lidas por funções de servidor com valores padrão.
- `src/lib/clothing.ts`: `PRODUCT_TYPES`, `MATERIALS`, `SHOE_STYLES`, `stylesFor(type)`; `buildSku` procura o código nas duas listas e segue aceitando o valor legado "Sapato boneca".
- `src/lib/ad-text.ts`: `buildAdText(product, kind, settings)` para os dois tipos.
- `src/lib/receipt.ts`: montagem pura do recibo (linhas, texto puro, regra de CANCELADO e da observação); `src/lib/receipt-pdf.server.ts` com pdf-lib, como o PDF de orçamento; `src/lib/receipts.functions.ts` para emitir, ler e listar.
- O recibo lê sempre os dados atuais da venda; só o número e a data de emissão ficam gravados.
- Atualizar juntos os dois caminhos de criação de produto (Produtos e Compras) e as ferramentas de integração que criam produtos, usando Vestido como padrão.
- Datas via `store-dates`; data de emissão via `RecordDates`.
- Testes: SKU de calçado e do legado SB (usando a primeira opção quando há várias), opções por tipo, tópicos do anúncio com vários estilos, os dois textos de anúncio, texto do recibo (sem custo/lucro, CANCELADO, observação de seminovo) e numeração sem repetição.
- Conferência final no app: cadastrar um sapato, gerar os dois anúncios, emitir recibo de uma venda, baixar PDF e buscar no histórico.
