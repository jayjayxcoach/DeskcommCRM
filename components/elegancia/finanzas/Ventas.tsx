/**
 * Pestaña VENTAS de Finanzas (Elegancia, 11-dic-2026): solo lo que entra.
 * Cobros reales del rango, filtro por cuenta (método = quién tiene la plata),
 * «Para revisar», y la tabla mes a mes que se abre por día con cada venta como
 * un recibo. Sin lecturas: recibe los cobros ya filtrados por la página.
 */
import Link from "next/link";

import { Card } from "@/components/ui/card";
import { CorregirCobro } from "@/components/elegancia/finanzas/CorregirCobro";
import { dinero, EVENTOS_ORDEN, nombreDelMes } from "@/lib/elegancia/datos";
import {
  agruparPor,
  cuenta,
  diaLocal,
  fechaCorta,
  mesLocal,
  METODOS,
  montoOriginal,
  ORDEN_METODOS,
  totales,
  type Cobro,
  type Metodo,
} from "@/lib/elegancia/finanzas";

export type ParamsDeFinanzas = { tab?: string; rango?: string; desde?: string; hasta?: string; metodo?: string };
type Params = ParamsDeFinanzas;

export function usd(c: number) {
  return dinero(c, "USD", 2);
}

function nombreDeLaVenta(c: Cobro): string {
  const p = c.partes.find((x) => !x.es_adicional) ?? c.partes[0];
  return c.clienta ?? (p?.titulo ?? "Cobro sin negocio").replace(/^Adicional ·\s*/, "").split(" · ")[0] ?? "Cobro";
}

/** Lo que pagó: «XV de Niralys», o el adicional si es lo único del pago. */
function queCompro(c: Cobro): string | null {
  const p = c.partes.find((x) => !x.es_adicional) ?? c.partes[0];
  if (!p?.titulo) return null;
  const partes = p.titulo.replace(/^Adicional ·\s*/, "").split(" · ");
  return partes.slice(1).join(" · ") || null;
}

export interface VentaSinComprobante {
  id: string;
  titulo: string;
  usd_cents: number;
  cerrado_at: string;
}

function Captura({ id }: { id: string }) {
  const src = `/api/v1/messages/${id}/media`;
  return (
    <a href={src} target="_blank" rel="noreferrer" className="block shrink-0" title="Ver la captura del pago">
      {/* eslint-disable-next-line @next/next/no-img-element -- la ruta firma la imagen con la sesión; next/image no aplica */}
      <img src={src} alt="Captura del pago" loading="lazy" className="h-24 w-16 rounded-lg border border-border object-cover" />
    </a>
  );
}

export function Kpi({ titulo, valor, detalle, tono }: { titulo: string; valor: string; detalle?: string; tono?: "bien" | "mal" }) {
  return (
    <Card className="p-5">
      <div className="text-sm text-text-muted">{titulo}</div>
      <div className={`mt-2 text-3xl font-semibold tracking-tight ${tono === "bien" ? "text-[var(--color-success)]" : tono === "mal" ? "text-error" : ""}`}>{valor}</div>
      {detalle && <div className="mt-2 text-xs text-text-muted">{detalle}</div>}
    </Card>
  );
}

export function Ventas({
  cobros,
  meses,
  filtro,
  enlace,
  sinComprobante = [],
}: {
  cobros: Cobro[];
  meses: string[];
  filtro: Metodo | null;
  enlace: (c: Partial<Params>) => string;
  sinComprobante?: VentaSinComprobante[];
}) {
  const visibles = filtro ? cobros.filter((c) => c.metodo === filtro) : cobros;
  const t = totales(visibles);
  const revisar = cobros.filter((c) => c.estado === "posible_duplicado" || c.estado === "revisar" || c.estado === "por_confirmar");
  const porMes = agruparPor(visibles, (c) => mesLocal(c.pagado_at));
  const metodosPresentes = ORDEN_METODOS.filter((m) => cobros.some((c) => c.metodo === m));

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Link href={enlace({ metodo: undefined })} className={`rounded-full px-3 py-1.5 text-sm ${!filtro ? "bg-surface-elevated font-semibold" : "border border-border text-text-muted"}`}>
          Todas las cuentas
        </Link>
        {metodosPresentes.map((m) => (
          <Link
            key={m}
            href={enlace({ metodo: m })}
            className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-sm ${filtro === m ? "bg-surface-elevated font-semibold" : "border border-border text-text-muted"}`}
          >
            <span className="h-2 w-2 rounded-full" style={{ background: METODOS[m].color }} />
            {METODOS[m].nombre} · {METODOS[m].titular.split(" · ")[0]}
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <Kpi titulo={filtro ? `Entró a ${METODOS[filtro].titular}` : "Ventas brutas"} valor={usd(t.bruto)} detalle={`${t.ventas} pagos con captura`} />
        <Kpi titulo="Comisiones de las plataformas" valor={`−${usd(t.comision)}`} detalle="PayPhone 2,82 por cada 49 (5,76 %)" />
        <Kpi titulo="Ventas netas" valor={usd(t.neto)} tono="bien" detalle="Bruto menos comisiones" />
        <Kpi titulo="Principal · adicionales" valor={`${usd(t.principal)}`} detalle={`Adicionales ${usd(t.adicionales)}`} />
      </div>

      {revisar.length > 0 && (
        <Card className="border-[var(--color-warning,#c99a13)] p-5">
          <h2 className="mb-1 text-[15px] font-semibold">Para revisar ({revisar.length})</h2>
          <p className="mb-4 text-xs text-text-muted">
            Los «¿es el mismo pago?» y las capturas que aún no se aprueban NO suman hasta que digas que cuentan. Los que solo
            tienen un dato pendiente sí suman.
          </p>
          <ul className="flex flex-col gap-4">
            {revisar.map((c) => (
              <li key={c.id} className="flex flex-col gap-2 border-t border-border pt-3 first:border-0 first:pt-0">
                {c.captura_id && <Captura id={c.captura_id} />}
                <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                  <span className="font-semibold">{nombreDeLaVenta(c)}</span>
                  <span>
                    {fechaCorta(c.pagado_at)} · {montoOriginal(c)} · <b>{usd(c.usd_cents)}</b>
                  </span>
                </div>
                <p className="text-xs text-text-muted">{c.motivo ?? "Revisar"}</p>
                <CorregirCobro
                  id={c.id}
                  estado={c.estado}
                  metodo={c.metodo}
                  usdCents={c.usd_cents}
                  montoCents={c.monto_cents}
                  moneda={c.moneda}
                  pagadoAt={c.pagado_at}
                  pais={c.pais}
                  comprobante={c.comprobante}
                  preguntaDuplicado={c.estado === "posible_duplicado"}
                />
              </li>
            ))}
          </ul>
        </Card>
      )}

      {sinComprobante.length > 0 && (
        <Card className="p-5">
          <h2 className="mb-1 text-[15px] font-semibold">En Pagado sin captura ({sinComprobante.length})</h2>
          <p className="mb-3 text-xs text-text-muted">
            Estos negocios están en Pagado pero ninguna captura de pago les corresponde, así que NO suman. Suele ser un adicional
            registrado dos veces o un valor de más. Si el pago sí entró, que la clienta mande la captura por el chat.
          </p>
          <ul className="flex flex-col gap-1 text-sm">
            {sinComprobante.map((v) => (
              <li key={v.id} className="flex justify-between gap-2 border-t border-border pt-1 first:border-0">
                <span>
                  <Link href={`/app/leads/${v.id}`} className="underline-offset-2 hover:underline">
                    {v.titulo}
                  </Link>{" "}
                  <span className="text-xs text-text-muted">· {fechaCorta(v.cerrado_at)}</span>
                </span>
                <span className="text-text-muted">{usd(v.usd_cents)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card className="p-5">
        <h2 className="mb-1 text-[15px] font-semibold">Mes a mes</h2>
        <p className="mb-4 text-xs text-text-muted">Toca un mes para verlo por día: cada captura de pago es un recibo.</p>
        <div className="grid grid-cols-[1.4fr_1fr_1fr_1fr_0.6fr] gap-2 px-2 pb-2 text-[11px] font-semibold uppercase tracking-wider text-text-subtle">
          <span>Mes</span>
          <span className="text-right">Brutas</span>
          <span className="text-right">Comisiones</span>
          <span className="text-right">Netas</span>
          <span className="text-right">Nº</span>
        </div>
        {meses.map((m) => {
          const delMes = porMes.get(m) ?? [];
          const tm = totales(delMes);
          const porDia = agruparPor(delMes, (c) => diaLocal(c.pagado_at));
          return (
            <details key={m} className="group border-t border-border" open={meses.length === 1}>
              <summary className="grid cursor-pointer list-none grid-cols-[1.4fr_1fr_1fr_1fr_0.6fr] gap-2 px-2 py-3 text-sm">
                <span className="capitalize">
                  <span className="mr-1 inline-block transition group-open:rotate-90">▸</span>
                  {nombreDelMes(m)}
                </span>
                <span className="text-right font-semibold">{usd(tm.bruto)}</span>
                <span className="text-right text-text-muted">−{usd(tm.comision)}</span>
                <span className="text-right font-semibold text-[var(--color-success)]">{usd(tm.neto)}</span>
                <span className="text-right">{tm.ventas}</span>
              </summary>
              <div className="flex flex-col gap-4 pb-4 pl-2">
                {delMes.length === 0 && <p className="text-sm text-text-muted">Sin cobros este mes.</p>}
                {[...porDia.entries()].map(([dia, cs]) => (
                  <div key={dia}>
                    <div className="mb-2 flex justify-between text-xs font-semibold uppercase tracking-wider text-text-subtle">
                      <span>{fechaCorta(`${dia}T17:00:00Z`, false)}</span>
                      <span>{usd(totales(cs).bruto)}</span>
                    </div>
                    <div className="grid gap-2 md:grid-cols-2">
                      {cs.map((c) => (
                        <Recibo key={c.id} c={c} />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </details>
          );
        })}
        <div className="grid grid-cols-[1.4fr_1fr_1fr_1fr_0.6fr] gap-2 border-t-2 border-border px-2 py-3 text-sm font-semibold">
          <span>Total del rango</span>
          <span className="text-right">{usd(t.bruto)}</span>
          <span className="text-right text-text-muted">−{usd(t.comision)}</span>
          <span className="text-right text-[var(--color-success)]">{usd(t.neto)}</span>
          <span className="text-right">{t.ventas}</span>
        </div>
      </Card>
    </>
  );
}

function Recibo({ c }: { c: Cobro }) {
  const m = METODOS[c.metodo];
  const evento = EVENTOS_ORDEN.find((e) => e.tag === c.partes[0]?.evento)?.nombre ?? "Otro evento";
  const noCuenta = !cuenta(c.estado);
  return (
    <div className={`rounded-2xl border border-border p-4 text-sm ${noCuenta ? "opacity-60" : ""}`}>
      <div className="flex items-start justify-between gap-3">
        {c.captura_id && <Captura id={c.captura_id} />}
        <div className="flex-1">
          <div className="font-semibold">{nombreDeLaVenta(c)}</div>
          {queCompro(c) && <div className="text-xs">{queCompro(c)}</div>}
          <div className="text-xs text-text-muted">
            {fechaCorta(c.pagado_at)} · {evento} · {c.pais ?? "sin país"}
          </div>
        </div>
        <div className="text-right">
          <div className="font-semibold">{usd(c.usd_cents)}</div>
          {c.moneda !== "USD" && <div className="text-xs text-text-muted">{montoOriginal(c)}</div>}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
        <span className="flex items-center gap-1.5 rounded-full bg-surface-elevated px-2 py-1">
          <span className="h-2 w-2 rounded-full" style={{ background: m.color }} />
          {m.nombre} → {m.titular}
        </span>
        {c.estado === "anulado" && <span className="rounded-full bg-error/10 px-2 py-1 text-error">No cuenta</span>}
        {c.estado === "posible_duplicado" && <span className="rounded-full bg-error/10 px-2 py-1 text-error">¿Mismo pago?</span>}
        {c.estado === "revisar" && <span className="rounded-full bg-surface-elevated px-2 py-1">Falta un dato</span>}
        {c.estado === "por_confirmar" && <span className="rounded-full bg-surface-elevated px-2 py-1">Pago aún sin aprobar</span>}
        {!c.captura_id && <span className="rounded-full bg-error/10 px-2 py-1 text-error">Sin captura</span>}
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-1 text-xs">
        <dt className="text-text-muted">Bruto</dt>
        <dt className="text-text-muted">Comisión</dt>
        <dt className="text-text-muted">Neto</dt>
        <dd>{usd(c.usd_cents)}</dd>
        <dd>−{usd(c.comision_cents)}</dd>
        <dd className="font-semibold">{usd(c.usd_cents - c.comision_cents)}</dd>
      </dl>
      {c.partes.length > 0 && (
        <ul className="mt-3 flex flex-col gap-1 border-t border-border pt-2 text-xs">
          {c.partes.map((p) => (
            <li key={p.lead_id} className="flex justify-between gap-2">
              <span>
                <span className={`mr-1.5 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${p.es_adicional ? "bg-accent/15" : "bg-surface-elevated"}`}>
                  {p.es_adicional ? "Adicional" : "Principal"}
                </span>
                {p.es_adicional ? (p.titulo ?? "").split(" · ").slice(2).join(" · ") || "adicional" : "invitación"}
              </span>
              <span>{usd(p.usd_cents)}</span>
            </li>
          ))}
        </ul>
      )}
      {(c.comprobante || c.nota) && (
        <p className="mt-2 text-xs text-text-muted">
          {c.comprobante && <>Comprobante {c.comprobante}. </>}
          {c.nota}
        </p>
      )}
      <div className="mt-3">
        <CorregirCobro
          id={c.id}
          estado={c.estado}
          metodo={c.metodo}
          usdCents={c.usd_cents}
          montoCents={c.monto_cents}
          moneda={c.moneda}
          pagadoAt={c.pagado_at}
          pais={c.pais}
          comprobante={c.comprobante}
          preguntaDuplicado={c.estado === "posible_duplicado"}
        />
      </div>
    </div>
  );
}

