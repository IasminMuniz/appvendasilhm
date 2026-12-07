import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Copy, Megaphone } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { AD_KINDS, type AdKind, type AdProduct, DEFAULT_AD_SETTINGS, buildAdText } from "@/lib/ad-text";
import { getAdSettings, saveAdSettings } from "@/lib/store.functions";

/** Gerador de anúncio em texto puro, com os dois tipos e as estações do Metrô editáveis. */
export function AdDialog({ product }: { product: AdProduct }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<AdKind>("informal");
  const [ad, setAd] = useState("");
  const [editing, setEditing] = useState(false);
  const [stations, setStations] = useState("");
  const fetchSettings = useServerFn(getAdSettings);
  const { data: settings } = useQuery({
    queryKey: ["ad-settings"],
    queryFn: () => fetchSettings(),
    enabled: open,
  });
  const current = settings ?? DEFAULT_AD_SETTINGS;

  useEffect(() => {
    if (open) setAd(buildAdText(product, kind, current));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, kind, current.metroStations]);

  const save = useServerFn(saveAdSettings);
  const saveStations = useMutation({
    mutationFn: (metroStations: string) => save({ data: { metroStations } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ad-settings"] });
      setEditing(false);
      toast.success("Estações atualizadas para todos os anúncios.");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Não foi possível salvar."),
  });

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setEditing(false); }}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Megaphone className="mr-2 h-4 w-4" />
          Gerar anúncio
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Anúncio</DialogTitle>
          <DialogDescription>Texto puro, pronto para copiar e colar.</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="ad-kind">Tipo de anúncio</Label>
          <Select value={kind} onValueChange={(v) => setKind(v as AdKind)}>
            <SelectTrigger id="ad-kind"><SelectValue /></SelectTrigger>
            <SelectContent>
              {AD_KINDS.map((k) => <SelectItem key={k.value} value={k.value}>{k.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="ad-text">Texto do anúncio</Label>
          <Textarea id="ad-text" rows={14} value={ad} onChange={(e) => setAd(e.target.value)} />
        </div>
        {kind === "informal" && (
          editing ? (
            <div className="space-y-2 rounded-md border p-3">
              <Label htmlFor="ad-stations">Estações do Metrô (uma por linha)</Label>
              <Textarea id="ad-stations" rows={3} maxLength={600} value={stations} onChange={(e) => setStations(e.target.value)} />
              <div className="flex justify-end gap-2">
                <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>Cancelar</Button>
                <Button size="sm" disabled={saveStations.isPending || !stations.trim()} onClick={() => saveStations.mutate(stations)}>
                  Salvar estações
                </Button>
              </div>
            </div>
          ) : (
            <Button variant="link" size="sm" className="h-auto justify-start p-0" onClick={() => { setStations(current.metroStations); setEditing(true); }}>
              Editar estações
            </Button>
          )
        )}
        <DialogFooter>
          <Button
            onClick={async () => {
              await navigator.clipboard.writeText(ad);
              toast.success("Anúncio copiado!");
            }}
          >
            <Copy className="mr-2 h-4 w-4" />
            Copiar anúncio
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
