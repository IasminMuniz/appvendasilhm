# Edição de compras, vendas e demais cadastros

## O que foi verificado
- Compras já possuem formulário de edição, incluindo fornecedor, itens, quantidades, valores, frete, juros, data e status.
- Clientes, fornecedores, despesas, modelos e variações também têm caminhos de edição.
- Vendas permitem alterar canal, pagamento, entrega, desconto e status, mas o detalhe mostra cliente, itens e observações sem campos para editá-los.
- A função de aportes aceita edição por identificador; o formulário do Caixa consultado está voltado ao cadastro.
- Os recibos consultam dados atuais da venda e dos produtos: mudar uma venda pode mudar o conteúdo exibido do recibo, embora sua numeração permaneça igual.

## 1. Acesso à edição
- Garantir **Opções → Editar** nas listagens dos cadastros da loja: Compras, Vendas, Clientes, Fornecedores e Despesas.
- Manter a edição de modelos e variações em Produtos e disponibilizar edição dos aportes no Caixa.
- Abrir o formulário preenchido com os dados salvos, com **Salvar alterações** e **Cancelar**; abrir ou cancelar não grava nada.
- Reaproveitar os formulários existentes, sem criar novos módulos ou reexibir os módulos antigos escondidos.

## 2. Completar a edição de vendas
- Permitir editar cliente, itens/variações, quantidades, preços unitários e observações, além dos campos já editáveis.
- Mostrar o resumo recalculado enquanto os dados são alterados, mantendo desconto somente em reais e porcentagem equivalente.
- Preservar as regras aprovadas de desconto, taxas, DAS, outros fins, lucro e margem. Custos antigos continuam guardados e considerados, sem voltar como campos editáveis.
- Manter pagamentos já recebidos e suas datas. Ajustar somente parcelas pendentes quando o total mudar; impedir redução abaixo do valor recebido e manter a restrição atual quando todas as parcelas estiverem pagas.
- Campos que não alteram valores continuam editáveis mesmo quando a venda estiver paga.

## 3. Compras e efeitos no estoque e Caixa
- Conferir e corrigir o salvamento da edição de compras, sem duplicar entrada de peças ou saída de dinheiro.
- Alterações de itens/quantidades em compras recebidas e vendas com baixa de estoque aplicam apenas a diferença necessária; alterações apenas de texto não movimentam peças.
- Conferir tanto o ajuste imediato quanto a recontagem ao abrir Produtos, incluindo variações com compras e variações com estoque digitado.
- Preservar custo médio pelo valor real da compra e saída do Caixa pelo valor a pagar; juros não viram uma segunda despesa.
- Salvar as alterações financeiras relacionadas de forma indivisível: se uma parte falhar, nenhuma alteração parcial deve permanecer.

## 4. Preservação de registros
- Nunca substituir o registro por outro: preservar identificador, número da compra/venda e data original de cadastro.
- Datas operacionais continuam editáveis quando fizerem parte do cadastro; data de cadastro permanece somente leitura, no horário da loja.
- Preservar SKUs antigos, vínculos com modelos/variações, fotos e histórico. Não renomear nem reagrupar produtos automaticamente.
- Não liberar edição direta de recibos emitidos nem de históricos de auditoria. Não gerar outro número ao editar a venda.
- Como os recibos hoje leem dados atuais, proteger o conteúdo emitido antes de liberar alterações que o afetem: guardar os dados exibidos na primeira emissão e preservar os recibos existentes com o conteúdo disponível antes da alteração. Cancelamento continua aparecendo como CANCELADO. Não reconstruir retroativamente informações que já tenham sido alteradas no passado.
- Dashboard, Códigos e Exportação continuam sendo consultas dos cadastros de origem, não formulários para editar totais ou códigos separadamente.

## 5. Verificação da entrega
- Em conta de teste, editar cada cadastro atendido, salvar, reabrir e confirmar os dados; verificar também Cancelar e erros de validação.
- Testar venda nova/reservada, paga/entregue e cancelada; compras recebidas e não recebidas; parcelas pagas e pendentes.
- Conferir estoque antes/depois e novamente após abrir Produtos. Salvar sem mudar itens deve manter o mesmo saldo.
- Conferir Caixa, custo médio, Dashboard e exportações depois das alterações pertinentes.
- Confirmar datas de cadastro inalteradas e recibo emitido preservado na tela, PDF e texto copiado.
- Não usar registros reais da loja como testes de alteração.

## Detalhes técnicos
- Reutilizar as funções autenticadas e permissões existentes, verificando erros e quantidade de registros realmente atualizados; não ampliar acesso nem usar privilégios administrativos para contornar regras.
- Adicionar atualização completa de venda validada no servidor e rotinas transacionais para os dados relacionados à edição. Reutilizar os cálculos compartilhados e reconciliar estoque com a recontagem existente.
- Para preservar recibos, usar uma migração aditiva com dados da emissão, mantendo as linhas e os números existentes; emissão continua exclusivamente por `issue_receipt`.
- Atualizar as consultas afetadas após salvar, incluindo listas, detalhes, modelos, estoque, Caixa e Dashboard.
- Adicionar testes concretos para preservação de identificadores/datas, diferença de estoque, cálculos financeiros, parcelas recebidas, falha sem gravação parcial e conteúdo do recibo.

## Limites
- Nenhuma exclusão ou alteração em massa dos registros existentes.
- Nenhuma mudança nas regras comerciais aprovadas nem nos módulos ocultos nesta entrega.
- Alterar valores ou quantidades de um registro financeiro recalcula seus efeitos correspondentes; o que não pode acontecer é duplicar movimentos ou mudar registros que não foram editados.
