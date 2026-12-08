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
