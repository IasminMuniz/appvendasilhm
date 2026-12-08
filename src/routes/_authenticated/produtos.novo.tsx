import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  BatchFields, ModelFields, emptyBatch, emptyModel, toBatchInput,
} from "@/components/products/model-form";
import { createModel } from "@/lib/models.functions";
import { useDraft } from "@/hooks/use-draft";
import { DraftNotice } from "@/components/draft-notice";

export const Route = createFileRoute("/_authenticated/produtos/novo")({
  component: NewModelPage,
  head: () => ({
    meta: [
      { title: "Novo modelo - Nexus 360" },
      { name: "description", content: "Cadastre o modelo uma vez e crie as variações de cor e tamanho de uma só vez." },
      { property: "og:title", content: "Novo modelo - Nexus 360" },
      { property: "og:description", content: "Cadastro de modelos com cores, tamanhos e SKU automático." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

const DRAFT_KEY = "modelo-novo";

function NewModelPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [model, setModel] = useState(emptyModel);
  const [batch, setBatch] = useState(emptyBatch);
  const [error, setError] = useState<string | null>(null);
  const value = useMemo(() => ({ model, batch }), [model, batch]);
  const draft = useDraft(DRAFT_KEY, value, {
    onRestore: (d) => {
      if (d.model) setModel({ ...emptyModel, ...d.model });
      if (d.batch) setBatch({ ...emptyBatch, ...d.batch });
    },
    isEmpty: (v) => JSON.stringify(v) === JSON.stringify({ model: emptyModel, batch: emptyBatch }),
  });

  const mutation = useMutation({
    mutationFn: createModel,
    onSuccess: (created) => {
      draft.clear();
      queryClient.invalidateQueries({ queryKey: ["products"] });
      toast.success("Modelo criado com as variações. Agora adicione as fotos.");
      navigate({ to: "/produtos/modelo/$id", params: { id: created.id } });
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Erro ao criar o modelo."),
  });

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Button variant="ghost" asChild>
        <Link to="/produtos">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Voltar
        </Link>
      </Button>
      <form
        className="space-y-6"
        onSubmit={(e) => {
          e.preventDefault();
          setError(null);
          if (!batch.color) return setError("Escolha a cor.");
          if (!Object.keys(batch.sizes).length) return setError("Marque pelo menos um tamanho.");
          mutation.mutate({ data: { model, batch: toBatchInput(batch) } });
        }}
      >
        {draft.restored && (
          <DraftNotice
            onDiscard={() => {
              draft.clear();
              setModel(emptyModel);
              setBatch(emptyBatch);
            }}
          />
        )}
        <Card>
          <CardHeader>
            <CardTitle>1. Modelo</CardTitle>
            <p className="text-sm text-muted-foreground">
              A peça em si, cadastrada uma única vez: vale para todas as cores e tamanhos.
            </p>
          </CardHeader>
          <CardContent>
            <ModelFields value={model} onChange={setModel} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>2. Cor e tamanhos</CardTitle>
            <p className="text-sm text-muted-foreground">
              Escolha a primeira cor e marque os tamanhos. Outras cores você adiciona depois, na tela do modelo.
            </p>
          </CardHeader>
          <CardContent>
            <BatchFields value={batch} onChange={setBatch} />
          </CardContent>
        </Card>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="submit" className="w-full" disabled={mutation.isPending}>
          {mutation.isPending ? "Salvando..." : "Salvar modelo e criar variações"}
        </Button>
      </form>
    </div>
  );
}
