import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { NFSeEnvironment } from "../types";

/**
 * Empresa que já emitia por outro sistema (Fintel, Emissor Nacional…) pode ter usado a mesma série.
 * Antes de reservar, leva a nossa sequência para depois do maior nº de DPS que o ADN mostra emitido
 * fora nessa série (senão a SEFIN recusa com E0014). Falha aqui não impede a emissão.
 */
export async function skipExternalDpsNumbers(input: { organizationId: string; taxId: string; series: string; environment: NFSeEnvironment }) {
  try {
    const admin = createAdminClient();
    const { data } = await admin.from("received_documents").select("xml")
      .eq("organization_id", input.organizationId).eq("environment", input.environment).eq("role", "PRESTADOR")
      .like("xml", `%${input.taxId}${input.series}%`)
      .order("issued_at", { ascending: false, nullsFirst: false }).limit(40);
    const re = new RegExp(`Id="DPS\\d{7}\\d${input.taxId}${input.series}(\\d{15})"`);
    let maior = 0;
    for (const row of data ?? []) {
      const m = re.exec(row.xml as string);
      if (m) maior = Math.max(maior, Number(m[1]));
    }
    if (!maior) return;
    const { data: seq } = await admin.from("dps_sequences").select("next_number")
      .eq("organization_id", input.organizationId).eq("environment", input.environment).eq("series", input.series).maybeSingle();
    if (!seq) {
      await admin.from("dps_sequences").insert({ organization_id: input.organizationId, environment: input.environment, series: input.series, next_number: maior + 1 });
    } else if (Number(seq.next_number) <= maior) {
      await admin.from("dps_sequences").update({ next_number: maior + 1 })
        .eq("organization_id", input.organizationId).eq("environment", input.environment).eq("series", input.series).lte("next_number", maior);
    }
  } catch { /* segue com a sequência atual */ }
}
