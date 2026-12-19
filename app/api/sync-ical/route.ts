import { NextResponse } from "next/server";
import { requireUser, isAuthError } from "@/lib/supabase/requireUser";

export async function POST(request: Request) {
  const auth = await requireUser();
  if (isAuthError(auth)) return auth;
  const { supabase, user } = auth;

  const { property_id } = await request.json();

  if (!property_id) {
    return NextResponse.json({ error: "Paramètres manquants" }, { status: 400 });
  }

  const { data: property, error: fetchError } = await supabase
    .from("properties")
    .select("id, host_id, cle_unique_airtable, ical_url")
    .eq("id", property_id)
    .single();

  if (fetchError || !property || property.host_id !== user.id) {
    return NextResponse.json({ error: "Logement introuvable" }, { status: 404 });
  }

  if (!property.ical_url) {
    return NextResponse.json(
      { error: "Aucun lien iCal connecté pour ce logement" },
      { status: 400 }
    );
  }

  const res = await fetch(process.env.N8N_ICAL_WEBHOOK_URL!, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Webhook-Secret": process.env.N8N_WEBHOOK_SECRET!,
    },
    body: JSON.stringify({
      id_logement: property.cle_unique_airtable,
      ical_url: property.ical_url,
    }),
  });

  if (!res.ok) {
    return NextResponse.json(
      { error: "Échec de la synchronisation" },
      { status: 502 }
    );
  }

  return NextResponse.json({ ok: true });
}
