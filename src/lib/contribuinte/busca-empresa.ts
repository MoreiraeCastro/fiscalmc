// Busca de empresa no seletor e na tela "Escolher empresa": razão social, CNPJ ou código do escritório. Pura (servidor e navegador).

type Pesquisavel = { razaoSocial: string; cnpj: string; codigo?: string | null };

/** Filtra pela razão social, pelo CNPJ (3+ dígitos) ou pelo código; o código exato vem primeiro. */
export function filtrarEmpresas<T extends Pesquisavel>(empresas: T[], busca: string): T[] {
  const termo = busca.trim().toLocaleLowerCase("pt-BR");
  if (!termo) return empresas;
  const digitos = termo.replace(/\D/g, "");
  const soCodigo = /^\d+$/.test(termo);
  const achadas = empresas.filter((e) => e.razaoSocial.toLocaleLowerCase("pt-BR").includes(termo)
    || (digitos.length >= 3 && e.cnpj.includes(digitos))
    || (soCodigo && Boolean(e.codigo?.startsWith(termo))));
  const peso = (e: T) => (e.codigo === termo ? 0 : soCodigo && e.codigo?.startsWith(termo) ? 1 : 2);
  return soCodigo ? [...achadas].sort((a, b) => peso(a) - peso(b)) : achadas;
}
