import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { RecordSearch } from "@/components/record-search";
import { RecordDates } from "@/components/record-dates";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { suppliersQueryOptions } from "@/components/products/product-form";
import { COLORS, LEGACY_SHOE_STYLE, MATERIALS, PATTERNS, PRODUCT_TYPES, SHOE_STYLES, SIZES, STYLES } from "@/lib/clothing";
import { listProducts } from "@/lib/products.functions";
import { matchesCodeSearch, productCodeFields, productModelCodes } from "@/lib/code-catalog";
import { recordSearchFields } from "@/lib/search";

const productsQueryOptions = queryOptions({ queryKey: ["products"], queryFn: () => listProducts() });

export const Route = createFileRoute("/_authenticated/codigos")({
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(suppliersQueryOptions),
      context.queryClient.ensureQueryData(productsQueryOptions),
    ]);
  },
  component: CodesPage,
  head: () => ({
    meta: [
      { title: "Códigos - Nexus 360" },
      { name: "description", content: "Catálogo de produtos, códigos de modelo, SKUs e referências da loja Nexus 360." },
      { property: "og:title", content: "Códigos - Nexus 360" },
      { property: "og:description", content: "Pesquise nomes de produtos, modelos, fornecedores, estilos, cores e SKUs." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

const PARTS = [
  ["VE", "Categoria", "Vestido"],
  ["CM", "Estilo", "Camadas/Babados"],
  ["BR", "Cor", "Branco"],
  ["B", "Padrão", "Bordado"],
  ["01", "Modelo nº", "1º modelo com o mesmo estilo e padrão"],
  ["U", "Tamanho", "Único (os demais tamanhos aparecem como estão: P, M, 38...)"],
] as const;

function CodeTable({
  title,
  rows,
}: {
  title: string;
  rows: readonly { code: string; label: string }[];
}) {
  return (
    <section className="min-w-0 space-y-3">
        <h2 className="text-lg font-semibold">{title}</h2>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-24">Código</TableHead>
              <TableHead>Significado</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.code + r.label}>
                <TableCell className="font-mono">{r.code}</TableCell>
                <TableCell>{r.label}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
    </section>
  );
}

function CodesPage() {
  const { data: suppliers } = useSuspenseQuery(suppliersQueryOptions);
  const { data: products } = useSuspenseQuery(productsQueryOptions);
  const [query, setQuery] = useState("");
  const toRows = (l: readonly { value: string; code: string }[]) =>
    l.map((i) => ({ code: i.code, label: i.value }));
  const sourceGroups: {
    title: string;
    rows: { code: string; label: string; searchFields?: string[] }[];
  }[] = [
    { title: "Categorias", rows: [{ code: "VE", label: "Vestido / peças do catálogo" }] },
    {
      title: "Fornecedores",
      rows: suppliers.map((s) => ({
        code: s.code,
        label: s.name,
        searchFields: recordSearchFields(s),
      })),
    },
    { title: "Tipos de produto", rows: PRODUCT_TYPES.map((t) => ({ code: "—", label: t })) },
    { title: "Estilos", rows: toRows(STYLES.filter((s) => s.value !== LEGACY_SHOE_STYLE)) },
    { title: "Estilos de calçado", rows: toRows(SHOE_STYLES) },
    { title: "Materiais", rows: MATERIALS.map((m) => ({ code: "—", label: m })) },
    { title: "Cores", rows: toRows(COLORS) },
    { title: "Padrões", rows: toRows(PATTERNS) },
    { title: "Tamanhos", rows: SIZES.map((s) => ({ code: s === "Único" ? "U" : s, label: s })) },
  ];
  const groups = sourceGroups.map((group) => ({
    ...group,
    rows: group.rows.filter((row) =>
      matchesCodeSearch(row.searchFields ?? [row.code, row.label], query),
    ),
  }));
  const filteredProducts = products.filter((product) => matchesCodeSearch(productCodeFields(product), query));
  const hasResults = filteredProducts.length > 0 || groups.some((group) => group.rows.length > 0);

  return (
    <div className="min-w-0 space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Códigos</h1>
      </div>

      <RecordSearch query={query} onQueryChange={setQuery} suggestions={[]} placeholder="Pesquisar por qualquer palavra ou informação..." />

      {filteredProducts.length > 0 && <section className="min-w-0 space-y-3">
        <h2 className="text-lg font-semibold">Produtos <span className="text-sm font-normal text-muted-foreground">({filteredProducts.length})</span></h2>
        <Table>
          <TableHeader><TableRow>
            <TableHead>Produto</TableHead><TableHead>Código do modelo</TableHead><TableHead>SKU</TableHead><TableHead>Detalhes</TableHead>
          </TableRow></TableHeader>
          <TableBody>{filteredProducts.map((product) => <TableRow key={product.id}>
            <TableCell className="min-w-48 whitespace-normal">
              <Link to="/produtos/$id" params={{ id: product.id }} className="font-medium text-primary hover:underline">{product.name}</Link>
              <RecordDates createdAt={product.created_at} />
            </TableCell>
            <TableCell className="font-mono">{productModelCodes(product).join(", ") || "Não informado"}
              {product.code && <div className="mt-1 text-xs text-muted-foreground">Código: {product.code}</div>}
            </TableCell>
            <TableCell className="min-w-40 break-all whitespace-normal font-mono">{product.sku || "Não preenchido"}</TableCell>
            <TableCell className="min-w-40 whitespace-normal text-muted-foreground">{[product.product_type, product.style, product.color, product.pattern, product.size].filter(Boolean).join(" · ")}</TableCell>
          </TableRow>)}</TableBody>
        </Table>
      </section>}

      {!hasResults && <p className="py-8 text-center text-muted-foreground">Nenhum código ou produto encontrado.</p>}

      <div className="grid gap-6 md:grid-cols-2">
        {groups.filter((group) => group.rows.length > 0).map((group) => <CodeTable key={group.title} title={group.title} rows={group.rows} />)}
      </div>

      {!query.trim() && <section className="min-w-0 space-y-3 border-t pt-6">
          <h2 className="text-lg font-semibold">Estrutura do SKU</h2>
          <p className="break-all font-mono text-xl font-semibold">VE-CM-BR-B01-U</p>
          <p className="text-sm text-muted-foreground">
            O fornecedor não faz mais parte do SKU: ele fica registrado em cada compra. Os SKUs antigos, com o
            código do fornecedor depois de VE (ex.: VE-F01-CM-BR-B01-U), continuam valendo como estão.
          </p>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-24">Parte</TableHead>
                <TableHead>O que é</TableHead>
                <TableHead>No exemplo</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {PARTS.map(([code, what, example]) => (
                <TableRow key={what}>
                  <TableCell className="font-mono">{code}</TableCell>
                  <TableCell>{what}</TableCell>
                  <TableCell>{example}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
      </section>}
    </div>
  );
}
