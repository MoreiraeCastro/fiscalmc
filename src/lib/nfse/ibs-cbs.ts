// IBS/CBS (reforma tributária): quando é obrigatório e os valores padrão para serviços. Funções puras.
import type { NFSeEnvironment } from "./types";

/**
 * A partir desta competência o emissor não deixa sair nota sem IBS/CBS.
 * Produção: Simples e MEI só em 01/03/2027 (Ato Conjunto RFB/CGIBS nº 27/2026, § 1º); os demais em 01/01/2027.
 * Restrita: a SEFIN recusa para todos os regimes desde 10/2026 (visto em 20/10/2026).
 * Simples que optou por pagar IBS/CBS por fora segue o prazo dos demais: quem emite marca "Sim" na nota.
 */
const OBRIGATORIO_DESDE: Record<NFSeEnvironment, { simples: string; demais: string }> = {
  PRODUCTION: { simples: "2027-03-01", demais: "2027-01-01" },
  PRODUCTION_RESTRICTED: { simples: "2026-10-01", demais: "2026-10-01" },
};

/** Antes disso o IBS/CBS é permitido (opcional) desde a competência 12/2025. */
export const IBS_CBS_PERMITIDO_DESDE = "2025-12-01";

export function ibsCbsObrigatorioDesde(environment: NFSeEnvironment, simples: boolean) {
  return OBRIGATORIO_DESDE[environment][simples ? "simples" : "demais"];
}

export function ibsCbsObrigatorio(environment: NFSeEnvironment, competencia: string, simples: boolean) {
  return competencia >= ibsCbsObrigatorioDesde(environment, simples);
}

export function ibsCbsPermitido(competencia: string) {
  return competencia >= IBS_CBS_PERMITIDO_DESDE;
}

/** Padrão para serviços tributados integralmente (o mesmo que o Emissor Nacional sugere para contabilidade). */
export const IBS_CBS_PADRAO = { finalConsumer: "0", operationIndicator: "100301", destinationIndicator: "0", cst: "000", classification: "000001" } as const;

/** Códigos de Situação Tributária do IBS/CBS (lista do Emissor Nacional). */
export const CST_IBS_CBS: Record<string, string> = {
  "000": "Tributação integral",
  "010": "Tributação com alíquotas uniformes",
  "011": "Tributação com alíquotas uniformes reduzidas",
  "200": "Alíquota reduzida",
  "220": "Alíquota fixa",
  "221": "Alíquota fixa proporcional",
  "222": "Redução de base de cálculo",
  "400": "Isenção",
  "410": "Imunidade e não incidência",
  "510": "Diferimento",
  "515": "Diferimento com redução de alíquota",
  "550": "Suspensão",
  "800": "Transferência de crédito",
  "811": "Ajustes",
  "820": "Tributação em declaração de regime específico",
  "830": "Exclusão da base de cálculo",
};
