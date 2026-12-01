import { describe, expect, it } from "vitest";
import { validarIss, validarValores, type EntradaIss, type Erros } from "@/lib/contribuinte/dps";
import { extrasDoRascunho, rascunhoDosExtras } from "@/lib/contribuinte/extras-dps";
import { buildDpsXml } from "@/lib/nfse/dps/xml";
import { validateDpsXml } from "@/lib/nfse/dps/xsd";
import type { DpsModel } from "@/lib/nfse/dps/model";

const vazio: EntradaIss = { retencao: "1", aliquota: "", suspensa: "0", tipoSuspensao: "", processo: "", beneficio: "0", numeroBeneficio: "", regimeEspecial: "0" };
const ctx = { temTomador: true, temIntermediario: false, aliquotaObrigatoria: false };

describe("ISSQN da nota (passo Valores)", () => {
  it("não retido: só a retenção e o regime", () => {
    const erros: Erros = {};
    expect(validarIss(vazio, ctx, erros)).toEqual({ retencao: "1", regimeEspecial: "0" });
    expect(erros).toEqual({});
  });
  it("retido pelo tomador com alíquota informada", () => {
    const erros: Erros = {};
    expect(validarIss({ ...vazio, retencao: "2", aliquota: "2,01" }, ctx, erros)).toMatchObject({ retencao: "2", aliquotaBp: 201 });
    expect(erros).toEqual({});
  });
  it("retenção pelo tomador exige tomador identificado; pelo intermediário, o intermediário", () => {
    const erros: Erros = {};
    validarIss({ ...vazio, retencao: "2" }, { ...ctx, temTomador: false }, erros);
    expect(erros.issRetencao).toMatch(/tomador/);
    const erros2: Erros = {};
    validarIss({ ...vazio, retencao: "3" }, ctx, erros2);
    expect(erros2.issRetencao).toMatch(/intermediário/);
  });
  it("Simples com retenção: alíquota obrigatória", () => {
    const erros: Erros = {};
    validarIss({ ...vazio, retencao: "2" }, { ...ctx, aliquotaObrigatoria: true }, erros);
    expect(erros.issAliquota).toBeTruthy();
  });
  it("suspensão completa o processo com zeros (30 dígitos) e benefício exige 14 dígitos", () => {
    const erros: Erros = {};
    const iss = validarIss({ ...vazio, suspensa: "1", tipoSuspensao: "1", processo: "0012345-67.2026", beneficio: "1", numeroBeneficio: "123" }, ctx, erros);
    expect(iss?.suspensao).toEqual({ tipo: "1", processo: "0012345672026".padStart(30, "0") });
    expect(erros.issBeneficio).toBeTruthy();
  });
  it("vai e volta pelos extras da nota", () => {
    const v = validarValores({ valor: "1.000,00", aliquota: "", fonte: "", exigeAliquota: false, iss: { entrada: { ...vazio, retencao: "2", aliquota: "3", regimeEspecial: "6" }, ...ctx } });
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    const { extras } = extrasDoRascunho({ valores: v.valor }, false);
    expect(extras?.iss).toEqual({ withholding: "2", rateBasisPoints: 300, specialRegime: "6" });
    expect(rascunhoDosExtras(extras, 100000).valores?.iss).toEqual({ retencao: "2", aliquotaBp: 300, regimeEspecial: "6" });
  });
});

describe("DPS com ISSQN retido", () => {
  it("sai com tpRetISSQN 2, pAliq, exigSusp e BM válidos no XSD", async () => {
    const model: DpsModel = {
      layout: "PUBLISHED", id: "DPS330455724024189500017000001000000000000005", environment: "2", emittedAt: "2026-09-02T12:00:00-03:00", applicationVersion: "test", series: "00001", number: 5n, competence: "2026-09-02", issuingMunicipalityCode: "3304557",
      issuer: { taxId: "40241895000170", municipalRegistration: "01910680", emitMunicipalRegistration: false, name: "EMPRESA TESTE", address: { street: "Av. Rio Branco", number: "99", neighborhood: "Centro", postalCode: "20040004", municipalityCode: "3304557", stateOrProvince: "RJ", countryCode: "BR" } },
      customer: { taxId: "68644533000140", name: "TOMADOR TESTE", address: { street: "Rua A", number: "1", neighborhood: "Centro", postalCode: "22610141", municipalityCode: "3304557", stateOrProvince: "RJ", countryCode: "BR" } },
      service: { location: { municipalityCode: "3304557" }, nationalTaxCode: "171901", municipalTaxCode: "001", nbsCode: "113022100", description: "Serviços contábeis" }, amountCents: 100000,
      fiscal: { regime: { simpleNational: "3", simpleAssessment: "1", special: "0" }, iss: { taxation: "1", withholding: "2", rateSource: "EMITTER_PROVIDED", rateBasisPoints: 201, suspension: { type: "1", processNumber: "0".repeat(29) + "1" }, benefit: { number: "33045570400001" } }, totalTaxes: { indicator: "0" } },
    } as DpsModel;
    const xml = buildDpsXml(model);
    expect(xml).toContain("<tpRetISSQN>2</tpRetISSQN>");
    expect(xml).toContain("<pAliq>2.01</pAliq>");
    expect(xml).toMatch(/<exigSusp><tpSusp>1<\/tpSusp><nProcesso>0{29}1<\/nProcesso><\/exigSusp>/);
    expect((await validateDpsXml(xml, "PRODUCTION")).errors).toEqual([]);
  });
});
