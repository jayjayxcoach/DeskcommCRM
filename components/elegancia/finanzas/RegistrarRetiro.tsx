"use client";

/**
 * Anotar un retiro (Elegancia, 14-dic-2026): de qué cuenta se sacó la plata, cuánto (en la moneda
 * de la cuenta), qué día y una nota. Y el botón para anular uno mal anotado. Guarda por
 * `/api/v1/elegancia/retiros` y recarga la pantalla.
 */
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { METODOS } from "@/lib/elegancia/finanzas";
import { MONEDA_DE_CUENTA, type CuentaDeRetiro } from "@/lib/elegancia/retiros";

const CUENTAS: CuentaDeRetiro[] = ["nequi", "transferencia_ec", "payphone"];

/** «400.000» → 400000 · «49,50» → 49.5 · «49.5» → 49.5 (punto de miles solo si va en grupos de 3). */
function numero(t: string): number {
  const s = t.trim().replace(/\s/g, "");
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) return Number(s.replace(/\./g, "").replace(",", "."));
  return Number(s.replace(",", "."));
}

function hoyEnEcuador(): string {
  return new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 10);
}

async function pedir(url: string, init: RequestInit): Promise<string | null> {
  const r = await fetch(url, { ...init, headers: { "content-type": "application/json" } });
  if (r.ok) return null;
  const j = (await r.json().catch(() => null)) as { error?: { message?: string } } | null;
  return j?.error?.message ?? "No se pudo guardar";
}

export function RegistrarRetiro() {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [cuenta, setCuenta] = useState<CuentaDeRetiro>("nequi");
  const [error, setError] = useState<string | null>(null);
  const [pendiente, empezar] = useTransition();
  const moneda = MONEDA_DE_CUENTA[cuenta];

  if (!abierto) {
    return (
      <button type="button" onClick={() => setAbierto(true)} className="rounded-full bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground">
        Registrar un retiro
      </button>
    );
  }

  return (
    <form
      className="flex flex-wrap items-end gap-2 rounded-2xl border border-border p-3 text-xs"
      onSubmit={(ev) => {
        ev.preventDefault();
        const f = new FormData(ev.currentTarget);
        const monto = numero(String(f.get("monto")));
        if (!Number.isFinite(monto) || monto <= 0) return setError(`Escribe cuánto se retiró, en ${moneda}`);
        empezar(async () => {
          setError(null);
          const e = await pedir("/api/v1/elegancia/retiros", {
            method: "POST",
            body: JSON.stringify({
              metodo: cuenta,
              monto_cents: Math.round(monto * 100),
              retirado_at: String(f.get("fecha")),
              nota: String(f.get("nota") || "") || null,
            }),
          });
          if (e) return setError(e);
          setAbierto(false);
          router.refresh();
        });
      }}
    >
      <label className="flex flex-col gap-1">
        Cuenta
        <select value={cuenta} onChange={(e) => setCuenta(e.target.value as CuentaDeRetiro)} className="rounded-lg border border-border bg-surface px-2 py-1.5">
          {CUENTAS.map((m) => (
            <option key={m} value={m}>
              {METODOS[m].titular.split(" · ")[0]} ({MONEDA_DE_CUENTA[m]})
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1">
        Monto retirado ({moneda})
        <input name="monto" inputMode="decimal" required placeholder={moneda === "COP" ? "400.000" : "100,00"} className="w-32 rounded-lg border border-border bg-surface px-2 py-1.5" />
      </label>
      <label className="flex flex-col gap-1">
        Día del retiro
        <input name="fecha" type="date" required defaultValue={hoyEnEcuador()} className="rounded-lg border border-border bg-surface px-2 py-1.5" />
      </label>
      <label className="flex min-w-40 flex-1 flex-col gap-1">
        Nota (quién retiró, a quién se reportó)
        <input name="nota" maxLength={300} className="rounded-lg border border-border bg-surface px-2 py-1.5" />
      </label>
      <button type="submit" disabled={pendiente} className="rounded-full bg-accent px-3 py-1.5 font-semibold text-accent-foreground disabled:opacity-50">
        {pendiente ? "Guardando…" : "Guardar"}
      </button>
      <button type="button" onClick={() => setAbierto(false)} className="rounded-full border border-border px-3 py-1.5 font-semibold">
        Cancelar
      </button>
      {error && <p className="w-full text-error">{error}</p>}
    </form>
  );
}

export function AnularRetiro({ id }: { id: string }) {
  const router = useRouter();
  const [pendiente, empezar] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        disabled={pendiente}
        onClick={() => {
          if (!window.confirm("¿Anular este retiro? Deja de restar en lo que falta reportar.")) return;
          empezar(async () => {
            const e = await pedir(`/api/v1/elegancia/retiros/${id}`, { method: "DELETE" });
            if (e) setError(e);
            else router.refresh();
          });
        }}
        className="text-[11px] font-semibold text-error disabled:opacity-50"
      >
        {pendiente ? "Anulando…" : "Anular"}
      </button>
      {error && <span className="ml-1 text-[11px] text-error">{error}</span>}
    </>
  );
}
