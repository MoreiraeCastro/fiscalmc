import Link from "next/link";
import { CopyPlus, Eye } from "@/components/icons";
import { emitirDeNovoAction } from "@/app/contribuinte/nfse/actions";
import { apiUrl } from "@/lib/base-path";
import { rotasLegadas } from "@/lib/contribuinte/contexto";
import { formatarCompetencia, formatarDataHora, formatarValor, pessoa, situacaoNota } from "@/lib/contribuinte/formato";
import type { NotaLinha } from "@/lib/contribuinte/notas";
import { MenuNota } from "./menu-nota";

export function SituacaoNota({ status }: { status: string }) {
  const situacao = situacaoNota(status);
  return <span className={`pc-situacao ${situacao.tom}`}><i aria-hidden />{situacao.rotulo}</span>;
}

/** Nota emitida fora do nosso emissor: abre pela tela de leitura do XML do ADN. */
const externa = { visualizar: (id: string) => `/contribuinte/notas/emitidas/externa/${id}`, documento: (id: string, tipo: "xml" | "pdf") => apiUrl(`/api/contribuinte/recebidas/${id}/${tipo}`) };

/** Emitida num mês depois da competência: aparece no mês da competência e no da emissão. */
export function SeloRetroativa() {
  return <em className="pc-selo alerta" title="Emitida em mês posterior ao da competência">Retroativa</em>;
}

function SeloExterna() {
  return <em className="pc-selo neutro" title="Emitida fora deste emissor (Emissor Nacional ou outro sistema)">externa</em>;
}

/** Tabela "NFS-e Emitidas": Geração · Emitida para · Competência · Município Emissor · Preço Serviço · Situação · ⋮ */
export function TabelaNotas({ linhas, municipio, escritorio }: { linhas: NotaLinha[]; municipio: string; escritorio: boolean }) {
  const rotas = rotasLegadas(escritorio);
  return <div className="pc-tabela-rolagem">
    <table className="pc-tabela">
      <thead><tr><th>Geração</th><th>Emitida para</th><th>Competência</th><th>Município Emissor</th><th className="num">Preço Serviço (R$)</th><th>Situação</th><th><span className="sr-only">Ações</span></th></tr></thead>
      <tbody>{linhas.map((nota) => {
        const gerada = nota.status === "ISSUED" || nota.status === "CANCELLED";
        return <tr key={nota.id}>
          <td className="nowrap">{formatarDataHora(nota.geracao)}{nota.teste ? <em className="pc-selo neutro" title="Ambiente de Produção Restrita, sem valor fiscal">teste</em> : null}{nota.externa ? <SeloExterna /> : null}</td>
          <td>{pessoa(nota.emitidaPara.documento, nota.emitidaPara.nome)}</td>
          <td className="nowrap">{formatarCompetencia(nota.competencia)}{nota.retroativa ? <SeloRetroativa /> : null}</td>
          <td>{municipio}</td>
          <td className="num">{formatarValor(nota.valorCentavos)}</td>
          <td><SituacaoNota status={nota.status} /></td>
          <td className="acoes">{nota.externa
            ? <MenuNota visualizar={externa.visualizar(nota.id)} xml={externa.documento(nota.id, "xml")} danfse={externa.documento(nota.id, "pdf")} gerada emitida={false} />
            : <MenuNota visualizar={rotas.visualizar(nota.id)} xml={apiUrl(rotas.documento(nota.id, "NFSE_XML"))} danfse={apiUrl(rotas.documento(nota.id, "PDF"))} gerada={gerada} emitida={nota.status === "ISSUED"} notaId={nota.id} />}</td>
        </tr>;
      })}</tbody>
    </table>
  </div>;
}

/** Versão curta da Página Principal: Geração · Emitida para · Valor · 👁 */
export function TabelaUltimas({ linhas, escritorio }: { linhas: NotaLinha[]; escritorio: boolean }) {
  const rotas = rotasLegadas(escritorio);
  return <div className="pc-tabela-rolagem">
    <table className="pc-tabela">
      <thead><tr><th>Geração</th><th>Emitida para</th><th className="num">Valor (R$)</th><th><span className="sr-only">Visualizar</span></th></tr></thead>
      <tbody>{linhas.map((nota) => <tr key={nota.id}>
        <td className="nowrap">{formatarDataHora(nota.geracao)}{nota.externa ? <SeloExterna /> : null}</td>
        <td>{pessoa(nota.emitidaPara.documento, nota.emitidaPara.nome)}</td>
        <td className="num">{formatarValor(nota.valorCentavos)}</td>
        <td className="acoes">
          {nota.status === "ISSUED" && !nota.externa ? <form action={emitirDeNovoAction} className="pc-inline"><input type="hidden" name="notaId" value={nota.id} /><button type="submit" className="pc-icone-acao" title="Emitir de novo" aria-label="Emitir de novo"><CopyPlus size={17} aria-hidden /></button></form> : null}
          <Link className="pc-icone-acao" href={nota.externa ? externa.visualizar(nota.id) : rotas.visualizar(nota.id)} title="Visualizar" aria-label="Visualizar"><Eye size={17} aria-hidden /></Link>
        </td>
      </tr>)}</tbody>
    </table>
  </div>;
}
