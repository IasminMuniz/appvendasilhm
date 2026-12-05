import { createFileRoute, redirect } from "@tanstack/react-router";
import { AuthForm } from "@/components/auth/auth-form";
import { supabase } from "@/integrations/supabase/client";

function safeNext(value: unknown): string | undefined {
  return typeof value === "string" && value.startsWith("/") && !value.startsWith("//")
    ? value
    : undefined;
}

export const Route = createFileRoute("/auth")({
  component: AuthPage,
  validateSearch: (s: Record<string, unknown>) => ({ next: safeNext(s.next) }),
  beforeLoad: async ({ search }) => {
    const { data } = await supabase.auth.getUser();
    if (data.user) {
      const next = safeNext(search.next);
      if (next) throw redirect({ href: next });
      throw redirect({ to: "/dashboard" });
    }
  },
  head: () => ({
    meta: [
      { title: "Entrar - Nexus 360" },
      { name: "description", content: "Acesse sua conta no app de vendas comercial." },
      { property: "og:title", content: "Entrar - Nexus 360" },
      { property: "og:description", content: "Acesse sua conta no app de vendas comercial." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function AuthPage() {
  const { next } = Route.useSearch();
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-12">
      <AuthForm next={next} />
    </div>
  );
}
