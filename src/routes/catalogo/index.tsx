import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/catalogo/")({
  component: Catalogo,
  head: () => ({
    meta: [
      { title: "Catálogo | iaslu_hm" },
      { name: "description", content: "Veja o catálogo iaslu_hm em formato vertical ou horizontal." },
      { property: "og:title", content: "Catálogo | iaslu_hm" },
      { property: "og:description", content: "Veja o catálogo iaslu_hm em formato vertical ou horizontal." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function Catalogo() {
  const [orientation, setOrientation] = useState<"vertical" | "horizontal">("vertical");
  const vertical = orientation === "vertical";

  return (
    <main lang="pt-BR" className="min-h-screen bg-background px-4 py-8 text-foreground sm:px-8">
      <header className="mb-6 text-center">
        <h1 className="text-3xl font-semibold tracking-tight">iaslu_hm</h1>
        <div className="mt-5 flex justify-center gap-3" role="group" aria-label="Formato do catálogo">
          <Button type="button" variant={vertical ? "default" : "outline"} aria-pressed={vertical} aria-controls="catalogo-imagem" onClick={() => setOrientation("vertical")}>
            Vertical
          </Button>
          <Button type="button" variant={vertical ? "outline" : "default"} aria-pressed={!vertical} aria-controls="catalogo-imagem" onClick={() => setOrientation("horizontal")}>
            Horizontal
          </Button>
        </div>
      </header>
      {!vertical && (
        <p id="catalogo-instrucao" className="mb-3 text-center text-sm text-muted-foreground">
          Deslize para o lado para ver todo o catálogo.
        </p>
      )}
      <section
        aria-label="Imagem do catálogo"
        aria-describedby={vertical ? undefined : "catalogo-instrucao"}
        tabIndex={vertical ? undefined : 0}
        className="mx-auto max-w-[1920px] overflow-x-auto rounded-lg border border-border focus-visible:outline-2 focus-visible:outline-ring"
      >
        <img
          id="catalogo-imagem"
          src={vertical ? "/catalogo/catalogo-vertical.png" : "/catalogo/catalogo-horizontal.jpg"}
          alt={vertical ? "Catálogo vertical iaslu_hm" : "Catálogo horizontal iaslu_hm"}
          width={vertical ? 480 : 1920}
          height={vertical ? 1920 : 853}
          fetchPriority="high"
          className={vertical ? "mx-auto block h-auto w-full max-w-[480px]" : "block h-auto w-[1920px] max-w-none"}
        />
      </section>
    </main>
  );
}