import { Search } from "@/components/icons";
import { Aviso, Cabecalho, Cartao, Trilha, Vazio } from "@/components/contribuinte/portal-shell";
import { contextoContribuinte } from "@/lib/contribuinte/contexto";
import { formatarDocumento } from "@/lib/contribuinte/formato";
import { nomeMunicipio } from "@/lib/contribuinte/municipios";
import { filtrarEmpresas } from "@/lib/contribuinte/busca-empresa";
import { escolherEmpresa } from "./actions";

export const metadata = { title: "Escolher empresa" };

export default async function EscolherEmpresaPage({ searchParams }: { searchParams: Promise<{ q?: string; voltar?: string }> }) {
  const [{ empresas, empresa }, { q, voltar }] = await Promise.all([contextoContribuinte(), searchParams]);
  const lista = filtrarEmpresas(empresas, q ?? "");
  return <>
    <Trilha itens={["Escolher empresa"]} />
    <Cabecalho titulo="Para qual empresa você vai trabalhar?" subtitulo="A empresa escolhida vale para emitir e consultar notas." />
    <Cartao titulo="Empresas" acoes={<form className="pc-busca" method="get">{voltar ? <input type="hidden" name="voltar" value={voltar} /> : null}<input name="q" defaultValue={q} placeholder="Pesquisar por razão social, CNPJ ou código" aria-label="Pesquisar empresa" /><button className="pc-botao secundario" type="submit">Pesquisar</button></form>}>
      {!empresas.length ? <Aviso>Nenhuma empresa disponível para o seu usuário.</Aviso> : null}
      {empresas.length && !lista.length ? <Vazio icone={Search} titulo="Nenhuma empresa encontrada" texto={<>Nada encontrado para “{q}”. Tente o código, parte da razão social ou do CNPJ.</>} /> : null}
      <ul className="pc-empresas">
        {lista.map((item) => (
          <li key={item.id} className={empresa?.id === item.id ? "atual" : undefined}>
            <form action={escolherEmpresa}>
              <input type="hidden" name="empresa" value={item.id} />
              {voltar ? <input type="hidden" name="voltar" value={voltar} /> : null}
              <button type="submit">
                <span><strong>{item.razaoSocial}</strong><small>{item.codigo ? `Cód. ${item.codigo} · ` : ""}{formatarDocumento(item.cnpj)} · {nomeMunicipio(item.municipio)}</small></span>
                {empresa?.id === item.id ? <em className="pc-selo ok">Atual</em> : item.emissaoBloqueada ? <em className="pc-selo alerta">Emissão bloqueada</em> : !item.podeEmitir ? <em className="pc-selo neutro">Só consulta</em> : null}
              </button>
            </form>
          </li>
        ))}
      </ul>
    </Cartao>
  </>;
}
