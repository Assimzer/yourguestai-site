import { NextResponse } from "next/server";
import { requireUser, isAuthError } from "@/lib/supabase/requireUser";

// Force la synchro immediate de TOUS les liens iCal d'import d'un logement
// (Airbnb + Booking + ... en une seule fois), en appelant le webhook n8n une
// fois par lien -- le workflow planifie n8n balaie en plus tous les liens
// automatiquement (cf. instructions de migration n8n), donc ce webhook sert
// uniquement a accelerer la premiere synchro sans attendre le prochain
// passage planifie.
export async function POST(request: Request) {
  const auth = await requireUser();
  if (isAuthError(auth)) return auth;
  const { supabase, user } = auth;

  const { property_id } = await request.json();

  if (!property_id) {
    return NextResponse.json({ error: "Logement manquant" }, { status: 400 });
  }

  const { data: property, error: fetchError } = await supabase
    .from("properties")
    .select("id, host_id, cle_unique_airtable")
    .eq("id", property_id)
    .single();

  if (fetchError || !property || property.host_id !== user.id) {
    return NextResponse.json({ error: "Logement introuvable" }, { status: 404 });
  }

  const { data: imports, error: importsError } = await supabase
    .from("property_ical_imports")
    .select("ical_url")
    .eq("property_id", property_id);

  if (importsError) {
    return NextResponse.json({ error: "Échec du chargement" }, { status: 500 });
  }

  await Promise.allSettled(
    (imports ?? []).map((link) =>
      fetch(process.env.N8N_ICAL_WEBHOOK_URL!, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Webhook-Secret": process.env.N8N_WEBHOOK_SECRET!,
        },
        body: JSON.stringify({
          id_logement: property.cle_unique_airtable,
          ical_url: link.ical_url,
        }),
      })
    )
  );

  return NextResponse.json({ ok: true, synced: imports?.length ?? 0 });
}
