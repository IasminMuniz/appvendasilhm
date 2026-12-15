<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Use the shared store-dates helpers for calendar dates and timestamp display: literal dates must not shift, and timestamps must use the store timezone consistently across SSR and browsers.
- Show immutable registration timestamps through RecordDates, independently of operational dates and statuses, so editing a record never replaces its registration date.
- Build the Codes page from current product records and reference lists; extract only explicitly saved model codes and never rename products or infer new model identities while consulting the catalog.
- Keep product type, material and style lists in `src/lib/clothing.ts`; use `stylesFor`/`productStyles` everywhere so `products.style` stays the first style (the SKU one) and `style_extras` holds the rest.
- Build ad text only in `src/lib/ad-text.ts` and receipt content only in `src/lib/receipt.ts` (shared by the page, the PDF and the copied text), so the three outputs never diverge and never include cost, margin or profit.
- Issue receipts only through the `issue_receipt` database function: it locks and numbers with max+1, so numbers never repeat or skip; receipt rows are never updated or deleted by the app.
- Catalog has three levels: `product_models` (model) → `products` (variation = color + size; sales, purchases, images and stock keep pointing at `products.id`) → purchases. Never store the supplier on a model or variation; `products.supplier` is read-only history.
- Create variations and assign the SKU model number only through `src/lib/catalog.server.ts` (`createVariations`, `assignModelNumber`), from both Produtos and Compras, so SKUs never diverge; legacy SKUs (`isLegacySku`) are never regenerated.
- A variation's `cost` is the weighted average of its received purchases, written by `refreshAverageCost` on every purchase save/delete so profit, Dashboard and Caixa read one value; variations without purchases keep the typed cost.
- Query keys for model data start with `["products", ...]` so every existing `["products"]` invalidation also refreshes the model list and model page.
- Import PDF builders (`*-pdf.server.ts`) with `await import()` inside the handler, and keep the `pdf-lib` single-file alias in `vite.config.ts`: `pdf-lib` only fails in the published runtime, and a static import takes every function of the file down with it.
- `orders.total` is the final amount charged; the sale discount lives in `orders.discount_amount` and the list-price value is `total + discount_amount`, so Caixa, Dashboard, installments and receipts read the final value without extra math. Compute sale values only through `calcSale` (fee, DAS, reserve, profit and margin use the final value).
- Sales no longer write `other_costs`, `other_cost_type`, `packaging_cost` or `uses_packaging`; those columns are legacy data that old sales keep and still deduct. Extra costs (store-paid freight included, via `freightExpenseAction`) are rows in `expenses`, linked by `expenses.order_id` when they belong to a sale.
- `purchases.amount` is the real value (items + purchase freight) and feeds the average cost; `purchases.amount_to_pay` (null = same as real) is the cash outflow. Read both only through `src/lib/purchases.ts` (`purchasePayable`, `purchaseInterest`) so Caixa, Despesas, Dashboard and exports agree; interest is never stored as an expense row.
- Existing sale/purchase edits use the authenticated invoker RPCs `edit_sale_atomic`/`edit_purchase_atomic` with expected timestamps; related item, stock, cost and payment writes commit together so failed edits cannot leave partial movements.
- Receipt inserts capture public receipt fields/settings in `sale_receipts.snapshot`; all outputs read that snapshot and overlay only cancellation and the sale's live installments (`order_payments`, so payment dates stay current), so editing source records never rewrites an issued document.
- Movement-backed stock retains `products.stock_baseline` plus received purchases minus non-cancelled sales; manual-stock products without a baseline keep incremental adjustment, so re-opening Products cannot replace a preserved opening balance.
- Purchase edits calculate weighted received-purchase cost inside their atomic RPC using the same real-value/proportional-freight formula as `refreshAverageCost`; interest remains excluded and associated saved sale profit is refreshed in that transaction.
- The customer detail route renders an Outlet and hides its detail view on its edit child; child forms must remain reachable on direct navigation and refresh.
- Choose sale products only through `ProductPicker` (`src/components/sales/product-picker.tsx`) in both the new-sale form and the edit dialog, so photo, search and labels never diverge; a variation without its own photo falls back to its model's photo in `listPrimaryImages`.
- Screens read product data live through joins; the only stored copies (`purchase_items.description`, `purchases.description`) are rewritten by the `products_sync_texts` trigger, whose `product_label` SQL must mirror `variationLabel`. Issued receipt snapshots and sold unit prices stay frozen.
- A variation's per-platform prices live in `products.platform_prices`; the first row is the main price and must equal `products.price` (the one sales pull). Compute platform fee, profit and margin only through `src/lib/platform-prices.ts`, passing the saved rates from `usePlatformFees` (`store_settings.platform_fees`), so the form and the model page never diverge.

- Platform price estimates exclude legacy `ads`, preserving that stored value without converting it to other costs; store the optional `otherDescription` alongside `other` in the existing price JSON so edits retain the cost explanation.
