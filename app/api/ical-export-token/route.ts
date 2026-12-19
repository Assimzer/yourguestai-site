import { NextResponse } from "next/server";
import { requireUser, isAuthError } from "@/lib/supabase/requireUser";
import { randomBytes } from "crypto";

export async function POST(request: Request) {
  const auth = await requireUser();
  if (isAuthError(auth)) return auth;
  const { supabase, user } = auth;

  const { property_id } = await request.json();

  if (!property_id) {
    return NextResponse.json({ error: "Paramètres manquants" }, { status: 400 });
  }

  const { data: property, error } = await supabase
    .from("properties")
    .select("id, host_id, ical_export_token")
    .eq("id", property_id)
    .single();

  if (error || !property || property.host_id !== user.id) {
    return NextResponse.json({ error: "Logement introuvable" }, { status: 404 });
  }

  // Reutilise le jeton existant s'il y en a deja un (lien stable, pas besoin
  // de re-abonner Outlook a chaque fois qu'on reaffiche le bouton).
  if (property.ical_export_token) {
    return NextResponse.json({ ok: true, token: property.ical_export_token });
  }

  const token = randomBytes(24).toString("hex");

  const { error: updateError } = await supabase
    .from("properties")
    .update({ ical_export_token: token })
    .eq("id", property_id);

  if (updateError) {
    return NextResponse.json(
      { error: "Échec de la génération du lien" },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, token });
}
