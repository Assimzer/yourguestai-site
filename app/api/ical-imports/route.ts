import { NextResponse } from "next/server";
import { requireUser, isAuthError } from "@/lib/supabase/requireUser";
import { parseIcalUrl } from "@/lib/ical/targetsPrivateNetwork";

// Liste tous les liens d'import iCal (toutes plateformes confondues, pour
// tous les logements de l'hote) en un seul aller-retour -- suit le meme
// principe que /api/messages et /api/guide-views (un fetch groupe cote
// LogementsGrid plutot qu'un fetch par carte).
export async function GET() {
  const auth = await requireUser();
  if (isAuthError(auth)) return auth;
  const { supabase, user } = auth;

  const { data: properties } = await supabase
    .from("properties")
    .select("id")
    .eq("host_id", user.id);

  const propertyIds = (properties ?? []).map((p) => p.id);
  if (propertyIds.length === 0) {
    return NextResponse.json({ imports: [] });
  }

  const { data: imports, error } = await supabase
    .from("property_ical_imports")
    .select("id, property_id, label, ical_url")
    .in("property_id", propertyIds)
    .order("created_at", { ascending: true });

  if (error) {
    return NextResponse.json({ error: "Échec du chargement" }, { status: 500 });
  }

  return NextResponse.json({ imports });
}

export async function POST(request: Request) {
  const auth = await requireUser();
  if (isAuthError(auth)) return auth;
  const { supabase, user } = auth;

  const { property_id, label, ical_url } = await request.json();

  if (!property_id || !label || !ical_url || !parseIcalUrl(ical_url)) {
    return NextResponse.json({ error: "Lien iCal invalide" }, { status: 400 });
  }

  const { data: property, error: fetchError } = await supabase
    .from("properties")
    .select("id, host_id, cle_unique_airtable")
    .eq("id", property_id)
    .single();

  if (fetchError || !property || property.host_id !== user.id) {
    return NextResponse.json({ error: "Logement introuvable" }, { status: 404 });
  }

  const { data: created, error: insertError } = await supabase
    .from("property_ical_imports")
    .insert({ property_id, label, ical_url })
    .select("id, property_id, label, ical_url")
    .single();

  if (insertError || !created) {
    return NextResponse.json(
      { error: "Échec de l'enregistrement" },
      { status: 500 }
    );
  }

  // Declenche la synchro immediate de ce lien cote n8n, en plus du balayage
  // planifie -- meme principe que /api/connect-ical.
  try {
    await fetch(process.env.N8N_ICAL_WEBHOOK_URL!, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Webhook-Secret": process.env.N8N_WEBHOOK_SECRET!,
      },
      body: JSON.stringify({
        id_logement: property.cle_unique_airtable,
        ical_url,
      }),
    });
  } catch {
    // Supabase reste la source de verite meme si la notification n8n echoue.
  }

  return NextResponse.json({ import: created });
}
