"use client";

import { useActionState, useState } from "react";
import { salvarValores, type EstadoPasso } from "@/app/contribuinte/dps/actions";
import { CST_PIS_COFINS, CST_SEM_VALOR, MOTIVOS_SUBSTITUICAO, REGIME_ESPECIAL_ISSQN, SUSPENSAO_ISSQN, type IssRascunho, PADRAO_PIS_COFINS, RETENCAO_PIS_COFINS, aliquotaEmPontosBase, centavosParaTexto, debitosPisCofins, mascaraValor, valorEmCentavos, type FederalRascunho, type RegimeFederal } from "@/lib/contribuinte/dps";
import { Cartao } from "./portal-shell";
import { Campo, FaixaValidacao, Leitura, Rodape } from "./campos";

export type PreviaTela = { tributacao: string; retencao: string; aliquota: string; aliquotaBp?: number; origem: string; aviso?: string; retencaoPadrao?: "1" | "2" | "3"; regimeEspecialPadrao?: string } | null;
/** ISSQN da nota: o que já está no rascunho e quem pode reter (tomador identificado, intermediário). */
export type IssTela = { inicial: IssRascunho | null; temTomador: boolean; temIntermediario: boolean; aliquotaObrigatoria: boolean };

export function FormValores({ rascunhoId, inicial, simples, regime = null, exigeAliquota, previa, iss, substituicao }: { rascunhoId: string; iss: IssTela; inicial: { valor: string; aliquota: string; fonte: string; descIncond: string; descCond: string; federal: FederalRascunho | null }; simples: boolean; regime?: RegimeFederal; exigeAliquota: boolean; previa: PreviaTela; substituicao?: { motivoCodigo: string; motivo: string } }) {
  const [estado, enviar, salvando] = useActionState<EstadoPasso, FormData>(salvarValores.bind(null, rascunhoId), { erros: {} });
  const [valor, setValor] = useState(inicial.valor);
  // Campos controlados: o React 19 limpa o formulário depois da action, e a validação não pode apagar o que foi digitado.
  const [aliquota, setAliquota] = useState(inicial.aliquota);
  const [fonte, setFonte] = useState(inicial.fonte);
  const [descIncond, setDescIncond] = useState(inicial.descIncond);
  const [descCond, setDescCond] = useState(inicial.descCond);
  const [motivoCodigo, setMotivoCodigo] = useState(substituicao?.motivoCodigo ?? "");
  const [motivo, setMotivo] = useState(substituicao?.motivo ?? "");
  const erros = estado.erros;
  return <form action={enviar} className="pc-form" noValidate>
    <FaixaValidacao erros={erros} mensagem={estado.mensagem} />
    {substituicao ? <Cartao titulo="Motivo da substituição">
      <div className="pc-grade">
        <Campo rotulo="Código de justificativa" obrigatorio erro={erros.motivoCodigo} id="motivoCodigo" largura="inteira">
          <select id="motivoCodigo" name="motivoCodigo" className="pc-input" value={motivoCodigo} onChange={(e) => setMotivoCodigo(e.target.value)}>
            <option value="">Selecione</option>
            {Object.entries(MOTIVOS_SUBSTITUICAO).map(([codigo, rotulo]) => <option key={codigo} value={codigo}>{codigo} - {rotulo}</option>)}
          </select>
        </Campo>
        <Campo rotulo="Descrição do motivo" obrigatorio={motivoCodigo === "99"} erro={erros.motivo} dica="De 15 a 255 caracteres. Obrigatória em 99 - Outros." id="motivo" largura="inteira">
          <textarea id="motivo" name="motivo" rows={3} maxLength={255} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          <small className="pc-contador">{motivo.length} / 255</small>
        </Campo>
      </div>
    </Cartao> : null}
    <Cartao titulo="Valores do serviço prestado">
      <div className="pc-grade">
        <Campo rotulo="Valor do serviço prestado (R$)" obrigatorio erro={erros.valor} id="valor" largura="terco">
          <input id="valor" name="valor" inputMode="numeric" className="num" placeholder="0,00" value={valor} readOnly={Boolean(substituicao)} title={substituicao ? "Na substituição o valor é o da nota original" : undefined} onChange={(e) => setValor(mascaraValor(e.target.value))} />
        </Campo>
        <Campo rotulo="Desconto incondicionado (R$)" erro={erros.descIncond} dica="Reduz a base de cálculo do ISSQN." id="descIncond" largura="terco">
          <input id="descIncond" name="descIncond" inputMode="numeric" className="num" placeholder="0,00" value={descIncond} onChange={(e) => setDescIncond(mascaraValor(e.target.value))} />
        </Campo>
        <Campo rotulo="Desconto condicionado (R$)" erro={erros.descCond} id="descCond" largura="terco">
          <input id="descCond" name="descCond" inputMode="numeric" className="num" placeholder="0,00" value={descCond} onChange={(e) => setDescCond(mascaraValor(e.target.value))} />
        </Campo>
      </div>
    </Cartao>
    {simples ? <div className="pc-aviso">Empresa optante pelo Simples Nacional: o ISSQN é apurado pelo Simples, conforme o regime de apuração da empresa.</div> : null}
    <TributacaoMunicipal previa={previa} iss={iss} exigeAliquota={exigeAliquota} valor={valor} descIncond={descIncond} erros={erros}>
      {exigeAliquota ? <>
        <div className="pc-aviso alerta">Não há de/para municipal para este serviço: confirme a alíquota do ISSQN e a fonte (ex.: lei municipal, consulta à prefeitura). Fica registrado na auditoria.</div>
        <div className="pc-grade">
          <Campo rotulo="Alíquota do ISSQN (%)" obrigatorio erro={erros.aliquota} id="aliquota" largura="terco">
            <input id="aliquota" name="aliquota" inputMode="decimal" placeholder="Ex.: 2,00" value={aliquota} onChange={(e) => setAliquota(e.target.value)} />
          </Campo>
          <Campo rotulo="Fonte da alíquota" obrigatorio erro={erros.fonte} id="fonte" largura="inteira">
            <input id="fonte" name="fonte" maxLength={500} value={fonte} onChange={(e) => setFonte(e.target.value)} />
          </Campo>
        </div>
      </> : null}
    </TributacaoMunicipal>
    <TributacaoFederal inicial={inicial.federal} valorServico={valor} descIncond={descIncond} erros={erros} regime={regime} />
    <Rodape voltar={`/contribuinte/dps/${rascunhoId}/servico`}><button className="pc-botao" type="submit" disabled={salvando}>{salvando ? "Salvando…" : "Avançar"}</button></Rodape>
  </form>;
}

const percentual = (bp: number | undefined) => (bp === undefined ? "" : (bp / 100).toFixed(2).replace(".", ","));

/**
 * Tributação federal, como no Emissor Nacional: PIS/COFINS (débito, não entra no líquido) e as retenções.
 * "Contribuições sociais retidas" é o total de PIS/COFINS/CSLL retido (vRetCSLL), que a Receita desconta do líquido.
 */
export function TributacaoFederal({ inicial, valorServico, descIncond, erros, regime = null }: { inicial: FederalRascunho | null; valorServico: string; descIncond: string; erros: Record<string, string>; regime?: RegimeFederal }) {
  // O regime da empresa decide o bloco: Simples não tem PIS/COFINS na nota; presumido e real já vêm com CST 01 e as alíquotas do regime.
  const padrao = regime === "presumido" || regime === "real" ? PADRAO_PIS_COFINS[regime] : null;
  const [cst, setCst] = useState(inicial?.cst ?? (padrao ? "01" : "00"));
  const [base, setBase] = useState(inicial?.baseCentavos ? centavosParaTexto(inicial.baseCentavos) : "");
  const [baseEditada, setBaseEditada] = useState(Boolean(inicial?.baseCentavos));
  const [pis, setPis] = useState(percentual(inicial?.pisBp) || percentual(padrao?.pisBp ?? 65));
  const [cofins, setCofins] = useState(percentual(inicial?.cofinsBp) || percentual(padrao?.cofinsBp ?? 300));
  const [retencao, setRetencao] = useState(inicial?.retencaoPisCofins ?? "0");
  const [irrf, setIrrf] = useState(inicial?.irrfCentavos ? centavosParaTexto(inicial.irrfCentavos) : "");
  const [cs, setCs] = useState(inicial?.csCentavos ? centavosParaTexto(inicial.csCentavos) : "");
  const [cp, setCp] = useState(inicial?.cpCentavos ? centavosParaTexto(inicial.cpCentavos) : "");
  const servico = valorEmCentavos(valorServico) ?? 0;
  const baseSugerida = Math.max(servico - (valorEmCentavos(descIncond) ?? 0), 0);
  // A base acompanha o valor do serviço (menos o desconto incondicionado) até alguém digitar outra.
  const baseTela = baseEditada ? base : (baseSugerida ? centavosParaTexto(baseSugerida) : "");
  const debitos = debitosPisCofins({ baseCentavos: valorEmCentavos(baseTela) ?? 0, pisBp: aliquotaEmPontosBase(pis) ?? 0, cofinsBp: aliquotaEmPontosBase(cofins) ?? 0 });
  const semValor = CST_SEM_VALOR.includes(cst);
  // Atalhos das retenções mais comuns sobre o valor do serviço (IRRF 1,5%; PIS/COFINS/CSLL 4,65%).
  const sugerir = (bp: number, definir: (valor: string) => void) => servico
    ? <button type="button" className="pc-link botao" onClick={() => definir(centavosParaTexto(Math.round((servico * bp) / 10000)))}>{percentual(bp)}% do serviço</button> : null;
  const dinheiro = (id: string, valor: string, definir: (valor: string) => void) =>
    <input id={id} name={id} inputMode="numeric" className="num" placeholder="0,00" value={valor} onChange={(e) => definir(mascaraValor(e.target.value))} />;
  const retencoes = <>
    <Campo rotulo="IRRF retido (R$)" erro={erros.irrf} id="irrf" largura="terco">{dinheiro("irrf", irrf, setIrrf)}{sugerir(150, setIrrf)}</Campo>
    <Campo rotulo="Contribuições sociais retidas (R$)" dica="Total de PIS/COFINS/CSLL retido pelo tomador." erro={erros.cs} id="cs" largura="terco">{dinheiro("cs", cs, setCs)}{sugerir(465, setCs)}</Campo>
    <Campo rotulo="Contribuição previdenciária retida (R$)" erro={erros.cp} id="cp" largura="terco">{dinheiro("cp", cp, setCp)}</Campo>
  </>;

  if (regime === "simples") return <Cartao titulo="Retenções federais">
    <input type="hidden" name="cst" value="00" />
    <p className="pc-nota">Simples Nacional: PIS e COFINS vão no DAS. Preencha só se houve retenção.</p>
    <div className="pc-grade">{retencoes}</div>
  </Cartao>;

  return <Cartao titulo="Tributação federal">
    {padrao && !inicial ? <p className="pc-nota">{regime === "real" ? "Lucro real" : "Lucro presumido"}: CST 01, PIS {percentual(padrao.pisBp)}% e COFINS {percentual(padrao.cofinsBp)}%.</p> : null}
    <div className="pc-grade">
      <Campo rotulo="Situação Tributária do PIS/COFINS" obrigatorio erro={erros.cst} id="cst" largura="inteira">
        <select id="cst" name="cst" className="pc-input" value={cst} onChange={(e) => setCst(e.target.value)}>
          {Object.entries(CST_PIS_COFINS).map(([codigo, rotulo]) => <option key={codigo} value={codigo}>{codigo} - {rotulo}</option>)}
        </select>
      </Campo>
      {cst !== "00" && !semValor ? <>
        <Campo rotulo="Base de cálculo do PIS/COFINS (R$)" obrigatorio erro={erros.base} id="basePisCofins" largura="terco">{dinheiro("basePisCofins", baseTela, (valor) => { setBaseEditada(true); setBase(valor); })}</Campo>
        <Campo rotulo="Alíquota do PIS (%)" obrigatorio erro={erros.pis} id="aliqPis" largura="terco"><input id="aliqPis" name="aliqPis" inputMode="decimal" value={pis} onChange={(e) => setPis(e.target.value)} /></Campo>
        <Campo rotulo="Alíquota da COFINS (%)" obrigatorio erro={erros.cofins} id="aliqCofins" largura="terco"><input id="aliqCofins" name="aliqCofins" inputMode="decimal" value={cofins} onChange={(e) => setCofins(e.target.value)} /></Campo>
        <Leitura rotulo="Valor do PIS (R$)" valor={centavosParaTexto(debitos.pis) || "0,00"} largura="terco" />
        <Leitura rotulo="Valor da COFINS (R$)" valor={centavosParaTexto(debitos.cofins) || "0,00"} largura="terco" />
      </> : null}
      {cst !== "00" ? <Campo rotulo="Tipo de retenção do PIS/COFINS/CSLL" obrigatorio erro={erros.retencao} id="retencaoPisCofins" largura="terco">
        <select id="retencaoPisCofins" name="retencaoPisCofins" className="pc-input" value={retencao} onChange={(e) => setRetencao(e.target.value)}>
          {Object.entries(RETENCAO_PIS_COFINS).map(([codigo, rotulo]) => <option key={codigo} value={codigo}>{codigo} - {rotulo}</option>)}
        </select>
      </Campo> : null}
      {semValor ? <p className="pc-nota">CST {cst}: sem base nem valores de PIS/COFINS.</p> : null}
      {retencoes}
    </div>
    <p className="pc-nota">Retenções reduzem o líquido. O PIS/COFINS acima, não.</p>
  </Cartao>;
}

/**
 * Tributação municipal como no Emissor Nacional: regime especial, exigibilidade suspensa, retenção (tomador ou intermediário),
 * benefício municipal e a alíquota / BC / valor do ISSQN. Com retenção, a alíquota pode (Simples: deve) ser informada na nota.
 */
function TributacaoMunicipal({ previa, iss, exigeAliquota, valor, descIncond, erros, children }: { previa: PreviaTela; iss: IssTela; exigeAliquota: boolean; valor: string; descIncond: string; erros: Record<string, string>; children: React.ReactNode }) {
  const ini = iss.inicial;
  const padrao = ini?.retencao ?? previa?.retencaoPadrao ?? "1";
  const [retido, setRetido] = useState(padrao !== "1");
  const [quem, setQuem] = useState<"2" | "3">(padrao === "3" ? "3" : iss.temTomador || !iss.temIntermediario ? "2" : "3");
  const [aliq, setAliq] = useState(percentual(ini?.aliquotaBp));
  const [suspensa, setSuspensa] = useState(Boolean(ini?.suspensao));
  const [tipoSusp, setTipoSusp] = useState<string>(ini?.suspensao?.tipo ?? "");
  const [processo, setProcesso] = useState(ini?.suspensao?.processo.replace(/^0+(?=\d)/, "") ?? "");
  const [beneficio, setBeneficio] = useState(Boolean(ini?.beneficio));
  const [nBM, setNBM] = useState(ini?.beneficio ?? "");
  const [regime, setRegime] = useState(ini?.regimeEspecial ?? previa?.regimeEspecialPadrao ?? "0");
  const retencao = retido ? quem : "1";
  // Prévia: base = valor − desconto incondicionado; alíquota digitada (com retenção) ou a do município.
  const base = Math.max(0, (valorEmCentavos(valor) ?? 0) - (valorEmCentavos(descIncond) ?? 0));
  const bpDigitado = retido && aliq.trim() ? aliquotaEmPontosBase(aliq) : null;
  const bp = bpDigitado ?? previa?.aliquotaBp;
  const issqn = bp === undefined || bp === null ? null : Math.round((base * bp) / 10000);
  const simNao = (nome: string, sim: boolean, mudar: (v: boolean) => void, legenda: string, erro?: string) => <fieldset className="pc-opcoes pc-campo inteira">
    <legend>{legenda}<span className="pc-obrigatorio"> *</span></legend>
    <label><input type="radio" name={nome} value="0" checked={!sim} onChange={() => mudar(false)} /> Não</label>
    <label><input type="radio" name={nome} value="1" checked={sim} onChange={() => mudar(true)} /> Sim</label>
    {erro ? <small className="pc-erro" role="alert">{erro}</small> : null}
  </fieldset>;
  return <Cartao titulo="Tributação municipal">
    <input type="hidden" name="issRetencao" value={retencao} />
    <div className="pc-grade">
      <Leitura rotulo="Tributação do ISSQN sobre o serviço prestado" valor={previa?.tributacao} largura="meia" />
      <Campo rotulo="Regime Especial de Tributação" obrigatorio erro={erros.issRegimeEspecial} id="issRegimeEspecial" largura="meia">
        <select id="issRegimeEspecial" name="issRegimeEspecial" className="pc-input" value={regime} onChange={(e) => setRegime(e.target.value)}>
          {Object.entries(REGIME_ESPECIAL_ISSQN).map(([c, r]) => <option key={c} value={c}>{r}</option>)}
        </select>
      </Campo>
      {simNao("issSuspensa", suspensa, setSuspensa, "A exigibilidade do recolhimento do ISSQN devido nesta operação está suspensa?")}
      {suspensa ? <>
        <Campo rotulo="Motivo da suspensão" obrigatorio erro={erros.issTipoSuspensao} id="issTipoSuspensao" largura="terco">
          <select id="issTipoSuspensao" name="issTipoSuspensao" className="pc-input" value={tipoSusp} onChange={(e) => setTipoSusp(e.target.value)}>
            <option value="">Selecione</option>
            {Object.entries(SUSPENSAO_ISSQN).map(([c, r]) => <option key={c} value={c}>{r}</option>)}
          </select>
        </Campo>
        <Campo rotulo="Número do processo" obrigatorio erro={erros.issProcesso} id="issProcesso" largura="meia">
          <input id="issProcesso" name="issProcesso" inputMode="numeric" maxLength={30} value={processo} onChange={(e) => setProcesso(e.target.value.replace(/\D/g, ""))} />
        </Campo>
      </> : null}
      {simNao("issRetido", retido, setRetido, "Há retenção do ISSQN pelo Tomador ou pelo Intermediário?", erros.issRetencao)}
      {retido ? <Campo rotulo="Retido por" obrigatorio id="issQuem" largura="terco">
        <select id="issQuem" className="pc-input" value={quem} onChange={(e) => setQuem(e.target.value as "2" | "3")}>
          <option value="2" disabled={!iss.temTomador}>Tomador{iss.temTomador ? "" : " (sem tomador identificado)"}</option>
          <option value="3" disabled={!iss.temIntermediario}>Intermediário{iss.temIntermediario ? "" : " (sem intermediário)"}</option>
        </select>
      </Campo> : null}
      {simNao("issBeneficio", beneficio, setBeneficio, "Este serviço prestado está amparado por algum benefício municipal?")}
      {beneficio ? <Campo rotulo="Número do benefício municipal" obrigatorio erro={erros.issBeneficio} dica="14 dígitos, como cadastrado pelo município no Sistema Nacional." id="issNumeroBeneficio" largura="meia">
        <input id="issNumeroBeneficio" name="issNumeroBeneficio" inputMode="numeric" maxLength={14} value={nBM} onChange={(e) => setNBM(e.target.value.replace(/\D/g, ""))} />
      </Campo> : null}
      {!exigeAliquota ? <>
        {retido ? <Campo rotulo="Alíquota (%)" obrigatorio={iss.aliquotaObrigatoria} erro={erros.issAliquota} dica={iss.aliquotaObrigatoria ? "Simples Nacional: a alíquota efetiva do ISS na faixa do Simples." : "Em branco, vale a alíquota do município."} id="issAliquota" largura="terco">
          <input id="issAliquota" name="issAliquota" inputMode="decimal" placeholder={previa?.aliquotaBp !== undefined ? percentual(previa.aliquotaBp) : "Ex.: 2,00"} value={aliq} onChange={(e) => setAliq(e.target.value)} />
        </Campo> : <Leitura rotulo="Alíquota (%)" valor={previa?.aliquota} largura="terco" />}
        <Leitura rotulo="BC ISSQN (R$)" valor={centavosParaTexto(base)} largura="terco" />
        <Leitura rotulo="Valor ISSQN (R$)" valor={issqn === null ? "—" : centavosParaTexto(issqn)} largura="terco" />
      </> : null}
    </div>
    {previa?.origem && !exigeAliquota && !bpDigitado ? <p className="pc-nota">Alíquota: {previa.origem}.</p> : null}
    {retido && issqn !== null ? <p className="pc-nota">ISSQN retido de R$ {centavosParaTexto(issqn)} sai do valor líquido.</p> : null}
    {previa?.aviso && !exigeAliquota ? <div className="pc-aviso alerta">{previa.aviso}</div> : null}
    {children}
  </Cartao>;
}
