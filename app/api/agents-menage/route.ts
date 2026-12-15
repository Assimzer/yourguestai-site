import { NextResponse } from "next/server";
import { requireUser, isAuthError } from "@/lib/supabase/requireUser";

// Gestion simple des agents de menage d'un hote : lister (GET) et creer
// (POST). Pas de suppression definitive -- on desactive plutot (actif=false)
// via /api/agents-menage/toggle, pour ne jamais casser une reference depuis
// properties.agent_menage_id ou l'historique menages.
export async function GET() {
  const auth = await requireUser();
  if (isAuthError(auth)) return auth;
  const { supabase, user } = auth;

  const { data, error } = await supabase
    .from("agents_menage")
    .select("id, nom, telephone_whatsapp, actif")
    .eq("host_id", user.id)
    .order("nom");

  if (error) {
    return NextResponse.json({ error: "Impossible de charger les agents" }, { status: 500 });
  }

  return NextResponse.json({ ok: true, agents: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireUser();
  if (isAuthError(auth)) return auth;
  const { supabase, user } = auth;

  const { nom, telephone_whatsapp } = await request.json();

  if (!nom?.trim() || !telephone_whatsapp?.trim()) {
    return NextResponse.json({ error: "Nom et téléphone requis" }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("agents_menage")
    .insert({
      host_id: user.id,
      nom: nom.trim(),
      telephone_whatsapp: telephone_whatsapp.trim(),
      actif: true,
    })
    .select("id, nom, telephone_whatsapp, actif")
    .single();

  if (error) {
    return NextResponse.json({ error: "Échec de la création" }, { status: 500 });
  }

  return NextResponse.json({ ok: true, agent: data });
}
