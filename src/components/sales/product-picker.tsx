import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronsUpDown, ImageOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { listPrimaryImages } from "@/lib/products.functions";
import { formatCurrency } from "@/lib/commercial-constants";
import { cn } from "@/lib/utils";

export interface PickerProduct {
  id: string;
  name: string;
  color?: string | null;
  size?: string | null;
  sku?: string | null;
  stock?: number | null;
  price?: number | null;
}

const details = (p: PickerProduct) =>
  [p.color, p.size && `Tam. ${p.size}`, p.sku, `estoque ${p.stock ?? 0}`, formatCurrency(Number(p.price ?? 0))]
    .filter(Boolean)
    .join(" · ");

const plain = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
/** Busca sem acento: todas as palavras digitadas precisam aparecer. */
const matches = (value: string, search: string) =>
  plain(search).split(/\s+/).filter(Boolean).every((w) => plain(value).includes(w)) ? 1 : 0;

function Thumb({ src, className }: { src: string | undefined; className: string }) {
  return src ? (
    <img src={src} alt="" loading="lazy" className={cn("shrink-0 rounded-md border object-cover", className)} />
  ) : (
    <span className={cn("flex shrink-0 items-center justify-center rounded-md border bg-muted text-muted-foreground", className)}>
      <ImageOff className="h-4 w-4" />
    </span>
  );
}

/** Escolha do produto/variação da venda, com foto, busca e dados sempre lidos do cadastro. */
export function ProductPicker({
  products,
  value,
  onChange,
  label,
}: {
  products: readonly PickerProduct[];
  value: string;
  onChange: (id: string) => void;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const { data: photos } = useQuery({
    queryKey: ["product-primary-images"],
    queryFn: () => listPrimaryImages(),
    staleTime: 30 * 60 * 1000,
  });
  const selected = products.find((p) => p.id === value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-label={label}
          className="h-auto min-h-14 w-full min-w-0 justify-between gap-2 px-2 py-1.5 text-left font-normal"
        >
          {selected ? (
            <span className="flex min-w-0 items-center gap-2">
              <Thumb src={photos?.[selected.id]} className="h-11 w-11" />
              <span className="min-w-0">
                <span className="block truncate font-medium">{selected.name}</span>
                <span className="block truncate text-xs text-muted-foreground">{details(selected)}</span>
              </span>
            </span>
          ) : (
            <span className="px-1 text-muted-foreground">Selecione o produto</span>
          )}
          <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--radix-popover-trigger-width) min-w-72 p-0">
        <Command filter={matches}>
          <CommandInput placeholder="Buscar por nome, cor, tamanho ou SKU" />
          <CommandList className="max-h-80">
            <CommandEmpty>Nenhum produto encontrado.</CommandEmpty>
            {products.map((p) => (
              <CommandItem
                key={p.id}
                value={`${p.name} ${p.color ?? ""} ${p.size ?? ""} ${p.sku ?? ""} ${p.id}`}
                onSelect={() => {
                  onChange(p.id);
                  setOpen(false);
                }}
                className="gap-3"
              >
                <Thumb src={photos?.[p.id]} className="h-16 w-16" />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{p.name}</span>
                  <span className="block text-xs text-muted-foreground">{details(p)}</span>
                </span>
                <Check className={cn("h-4 w-4 shrink-0", p.id === value ? "opacity-100" : "opacity-0")} />
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
