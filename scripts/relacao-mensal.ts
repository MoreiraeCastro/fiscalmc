// Rotina mensal (dia 1º e de novo no dia 5): para cada empresa com NFS-e na competência anterior, gera e põe na fila do
// SharePoint, separado em Emitidas e Recebidas: a Relação completa (Excel), a de Retenções (Relatório), o XML e o PDF de
// cada nota. Quem sobe é o relacao_sharepoint.py (pasta SETOR FISCAL2/Relação de NFS-e/<Código - Nome>/<AAAA-MM>/...).
// Só leitura no banco e no ADN; repetir a rodada substitui os arquivos (mesmo nome).
// Rodar no servidor (pelo relacao-mensal.timer):
//   node_modules/.bin/tsx --env-file=.env.local --import ./scripts/server-only-shim.mjs scripts/relacao-mensal.ts [AAAA-MM] [--seco] [--cnpj=...]
import { readdir, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { createAdminClient } from "@/lib/supabase/admin";
import { getConfiguredNFSeEnvironment } from "@/lib/nfse/environments";
import { gerarArquivosNotas, gerarRelacao, intervaloDaCompetencia, RelacaoGrandeDemais, type TipoRelacao } from "@/lib/contribuinte/relacao-notas";
import { enfileirarRelacao, type PastaRelacao } from "@/lib/contribuinte/relacao-sharepoint";

const args = process.argv.slice(2);
const SECO = args.includes("--seco");
const SO_CNPJ = args.find((a) => a.startsWith("--cnpj="))?.slice(7).replace(/\D/g, "");
const FILA = process.env.RELACAO_SHAREPOINT_FILA;
/** Fila com mais que isto espera o envio ao SharePoint andar (o disco do servidor é pequeno). */
const MAX_FILA = 60;

function competenciaAnterior(): string {
  const [ano, mes] = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit" }).format(new Date()).split("-").map(Number);
  return mes === 1 ? `${ano - 1}-12` : `${ano}-${String(mes - 1).padStart(2, "0")}`;
}
const competencia = args.find((a) => /^\d{4}-(0[1-9]|1[0-2])$/.test(a)) ?? competenciaAnterior();
const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));
const log = (...m: unknown[]) => console.log(new Date().toISOString().slice(11, 19), ...m);

async function esperarFila() {
  if (!FILA || SECO) return;
  for (let i = 0; i < 360; i++) {
    const n = (await readdir(FILA).catch(() => [])).filter((f) => f.endsWith(".arquivo")).length;
    if (n <= MAX_FILA) return;
    if (i % 6 === 0) log(`fila com ${n} arquivos; esperando o envio ao SharePoint`);
    await dormir(10_000);
  }
  throw new Error("A fila do SharePoint não andou em 1 hora.");
}

/** Empresas com alguma NFS-e (emitida ou recebida) na competência: pelo ADN e pelas nossas notas. */
async function empresasDoMes(): Promise<string[]> {
  const db = createAdminClient();
  const ambiente = getConfiguredNFSeEnvironment();
  const { de, ate } = intervaloDaCompetencia(competencia);
  const ids = new Set<string>();
  for (let i = 0; ; i += 1000) {
    const { data, error } = await db.from("received_documents").select("organization_id").eq("environment", ambiente).eq("document_type", "NFSE")
      .gte("competence", de).lte("competence", ate).order("organization_id").range(i, i + 999);
    if (error) throw new Error(error.message);
    for (const r of data ?? []) ids.add(r.organization_id as string);
    if (!data || data.length < 1000) break;
  }
  const { data: nossas } = await db.from("invoices").select("organization_id").eq("environment", ambiente).in("status", ["ISSUED", "CANCELLED"]).gte("service_date", de).lte("service_date", ate);
  for (const r of nossas ?? []) ids.add(r.organization_id as string);
  return [...ids];
}

const PASTAS: Array<{ pasta: PastaRelacao; gerar: (e: { id: string; razao: string }, tipo: TipoRelacao) => Promise<{ arquivo: Uint8Array; nome: string; quantidade: number }> }> = [
  { pasta: "Excel", gerar: (e, tipo) => gerarRelacao({ empresaId: e.id, razaoSocial: e.razao, tipo, modelo: "completa", competencia }) },
  { pasta: "Relatório", gerar: (e, tipo) => gerarRelacao({ empresaId: e.id, razaoSocial: e.razao, tipo, modelo: "retencoes", competencia }) },
  { pasta: "XML", gerar: (e, tipo) => gerarArquivosNotas({ empresaId: e.id, razaoSocial: e.razao, tipo, formato: "xml", competencia }) },
  { pasta: "PDF", gerar: (e, tipo) => gerarArquivosNotas({ empresaId: e.id, razaoSocial: e.razao, tipo, formato: "pdf", competencia }) },
];

const db = createAdminClient();
const ids = await empresasDoMes();
const { data: orgs } = await db.from("organizations").select("id,legal_name,tax_id").in("id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
const empresas = (orgs ?? []).filter((o) => !SO_CNPJ || o.tax_id === SO_CNPJ).sort((a, b) => String(a.legal_name).localeCompare(String(b.legal_name)));
log(`Relação mensal ${competencia}: ${empresas.length} empresa(s)${SECO ? " (seco: não põe na fila)" : ""}`);

const resumo = { competencia, inicio: new Date().toISOString(), empresas: empresas.length, emitidas: 0, recebidas: 0, arquivos: 0, falhas: [] as string[] };
for (const [n, org] of empresas.entries()) {
  const e = { id: org.id as string, razao: String(org.legal_name), cnpj: String(org.tax_id) };
  const partes: string[] = [];
  for (const tipo of ["emitidas", "recebidas"] as const) {
    try {
      for (const { pasta, gerar } of PASTAS) {
        const gerado = await gerar(e, tipo);
        if (!gerado.quantidade) break; // sem nota deste tipo no mês: nem cria a pasta
        if (pasta === "Excel") { resumo[tipo] += gerado.quantidade; partes.push(`${tipo} ${gerado.quantidade}`); }
        if (!SECO) {
          await esperarFila();
          await enfileirarRelacao({ cnpj: e.cnpj, razaoSocial: e.razao, competencia, nome: gerado.nome, formato: pasta === "XML" ? "xml" : pasta === "PDF" ? "pdf" : "excel", tipo, pasta, arquivo: gerado.arquivo });
        }
        resumo.arquivos++;
      }
    } catch (error) {
      const motivo = error instanceof RelacaoGrandeDemais ? "notas demais para um arquivo" : error instanceof Error ? error.message : String(error);
      resumo.falhas.push(`${e.cnpj} ${e.razao} (${tipo}): ${motivo}`);
      partes.push(`${tipo} FALHOU`);
    }
  }
  log(`[${n + 1}/${empresas.length}] ${e.razao}: ${partes.join(", ") || "nada"}`);
}
const fim = { ...resumo, fim: new Date().toISOString() };
log("Resumo:", JSON.stringify({ ...fim, falhas: fim.falhas.length }));
for (const f of fim.falhas) log("  falha:", f);
if (FILA && !SECO) {
  const pasta = path.join(path.dirname(path.resolve(FILA)), "mensal");
  await mkdir(pasta, { recursive: true });
  await writeFile(path.join(pasta, `${competencia}.json`), JSON.stringify(fim, null, 1));
}
