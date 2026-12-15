/**
 * POST /api/v1/elegancia/retiros — anotar un retiro de una cuenta (Elegancia de Amor, 14-dic-2026).
 *
 * Cada vez que alguien saca plata de una cuenta (Nequi, Santiago, PayPhone) y la reporta, se anota
 * para que Finanzas diga cuánto falta reportar. La moneda la pone el servidor según la cuenta
 * (Nequi en pesos, las demás en dólares). Solo gerente o administrador. La organización sale de la
 * sesión, nunca del body.
 */
import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { z } from "zod";

import { fail, ok } from "@/lib/api/wrappers";
import { audit } from "@/lib/audit";
import { requireRole } from "@/lib/auth/require-role";
import { mfaEmDivida } from "@/lib/auth/server";
import { CUENTAS_DE_RETIRO, MONEDA_DE_CUENTA } from "@/lib/elegancia/retiros";
import { requireSupportWrite } from "@/lib/impersonate/support";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const cuerpoSchema = z
  .object({
    metodo: z.enum(CUENTAS_DE_RETIRO as [string, ...string[]]),
    monto_cents: z.number().int().min(1).max(100_000_000_000),
    retirado_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    nota: z.string().trim().max(300).nullable().optional(),
  })
  .strict();

export async function POST(req: NextRequest): Promise<Response> {
  const denied = await requireSupportWrite();
  if (denied) return denied;
  const requestId = randomUUID();
  const auth = await requireRole("manager", { requestId, resource: "elegancia_retiros" });
  if (!auth.ok) return auth.response;
  if (await mfaEmDivida()) return fail("mfa_required", "Confirma la verificación en dos pasos.", 403, { requestId });

  const cuerpo = cuerpoSchema.safeParse(await req.json().catch(() => null));
  if (!cuerpo.success) {
    return fail("validation_failed", "Revisa los datos del retiro", 400, { requestId, details: cuerpo.error.flatten() });
  }
  const c = cuerpo.data;

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("elegancia_retiros")
    .insert({
      organization_id: auth.org.orgId,
      metodo: c.metodo,
      monto_cents: c.monto_cents,
      moneda: MONEDA_DE_CUENTA[c.metodo as keyof typeof MONEDA_DE_CUENTA],
      retirado_at: c.retirado_at,
      nota: c.nota || null,
      registrado_por: auth.user.id,
    })
    .select("id, metodo, monto_cents, moneda, retirado_at")
    .single();
  if (error || !data) return fail("internal_error", "No se pudo guardar el retiro", 500, { requestId });

  void audit({
    action: "elegancia.retiro_registrado",
    actorUserId: auth.user.id,
    organizationId: auth.org.orgId,
    resourceType: "elegancia_retiro",
    resourceId: data.id,
    requestId,
    bypassedRls: true,
    metadata: { metodo: data.metodo, moneda: data.moneda },
  });
  return ok(data, { requestId });
}
