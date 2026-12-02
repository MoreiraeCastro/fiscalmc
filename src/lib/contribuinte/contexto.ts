import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requirePortalSession } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";

/** Empresa escolhida no seletor do topo (o Fiscal emite por várias; o cliente só tem a dele). */
export const COOKIE_EMPRESA = "contribuinte_empresa";

export type EmpresaContribuinte = {
  id: string;
  razaoSocial: string;
  cnpj: string;
  municipio: string;
  uf: string | null;
  email: string | null;
  telefone: string | null;
  emissaoBloqueada: boolean;
  /** Código da empresa no escritório (base principal do portal, core.companies); só para o escritório. */
  codigo?: string | null;
  /** Escritório emite por qualquer empresa; cliente, só pela dele (ver resolveIssuanceContextFromMemberships). */
  podeEmitir: boolean;
};

export type ContextoContribuinte = {
  usuario: string;
  usuarioId: string;
  escritorio: boolean;
  empresas: EmpresaContribuinte[];
  empresa: EmpresaContribuinte | null;
};

/** Códigos do escritório por CNPJ, da base principal do portal (mesmo banco). Guardados 10 minutos: mudam pouco. */
let codigosEmMemoria: { ate: number; mapa: Map<string, string> } | null = null;
async function codigosPorCnpj() {
  if (codigosEmMemoria && codigosEmMemoria.ate > Date.now()) return codigosEmMemoria.mapa;
  const mapa = new Map<string, string>();
  try {
    const db = createAdminClient().schema("core");
    for (let de = 0; ; de += 1000) {
      const { data, error } = await db.from("companies").select("document,code").not("code", "is", null).not("document", "is", null).range(de, de + 999);
      if (error) throw error;
      for (const item of data ?? []) if (!mapa.has(item.document as string)) mapa.set(item.document as string, String(item.code));
      if (!data || data.length < 1000) break;
    }
    codigosEmMemoria = { ate: Date.now() + 10 * 60_000, mapa };
  } catch { /* sem o código, a busca segue por razão social e CNPJ */ }
  return mapa;
}

export const contextoContribuinte = cache(async (): Promise<ContextoContribuinte> => {
  const session = await requirePortalSession();
  const escritorio = session.memberships.some((item) => item.role === "SUPER_ADMIN" || item.role === "OFFICE_STAFF");
  // RLS: o escritório enxerga todas as empresas; o cliente, só as dele.
  let query = session.client.from("organizations")
    .select("id,legal_name,tax_id,municipality_code,state,email,phone,emission_blocked")
    .order("legal_name").limit(1000);
  if (!escritorio) query = query.in("id", session.memberships.map((item) => item.organizationId));
  const [{ data }, codigos] = await Promise.all([query, escritorio ? codigosPorCnpj() : Promise.resolve(new Map<string, string>())]);
  const vinculos = new Map(session.memberships.map((item) => [item.organizationId, item.role]));
  const empresas: EmpresaContribuinte[] = (data ?? []).map((item) => {
    const papel = vinculos.get(item.id);
    return {
      id: item.id, razaoSocial: item.legal_name, cnpj: item.tax_id, municipio: item.municipality_code, uf: item.state,
      email: item.email, telefone: item.phone, emissaoBloqueada: item.emission_blocked, codigo: codigos.get(item.tax_id) ?? null,
      podeEmitir: escritorio || papel === "CLIENT_USER",
    };
  });
  const escolhida = (await cookies()).get(COOKIE_EMPRESA)?.value;
  const empresa = empresas.find((item) => item.id === escolhida) ?? (empresas.length === 1 ? empresas[0] : null);
  return { usuario: session.displayName, usuarioId: session.userId, escritorio, empresas, empresa };
});

/** Para as páginas que dependem de uma empresa: sem empresa escolhida, vai para o seletor. */
export async function exigirEmpresa() {
  const contexto = await contextoContribuinte();
  if (!contexto.empresa) redirect("/contribuinte/empresa");
  return { ...contexto, empresa: contexto.empresa };
}

/** Links que ainda apontam para as telas atuais, até o emissor novo ter a sua versão (passos 2 e 3). */
export function rotasLegadas(escritorio: boolean) {
  return {
    visualizar: (id: string) => `/contribuinte/nfse/${id}`,
    documento: (id: string, tipo: "NFSE_XML" | "PDF" | "CANCELLATION_EVENT_XML") => (escritorio ? `/api/admin/invoices/${id}/artifacts/${tipo}` : `/api/invoices/${id}/artifacts/${tipo}`),
  };
}
