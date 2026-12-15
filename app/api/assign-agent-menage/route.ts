import { NextResponse } from "next/server";
import { requireUser, isAuthError } from "@/lib/supabase/requireUser";

// Assigne (ou retire, si agent_menage_id est null) l'agent de menage par
// defaut d'un logement. C'est cet agent que n8n notifiera par WhatsApp a
// chaque depart de voyageur sur ce logement.
export async function POST(request: Request) {
  const auth = await requireUser();
  if (isAuthError(auth)) return auth;
  const { supabase, user } = auth;

  const { property_id, agent_menage_id } = await request.json();

  if (!property_id) {
    return NextResponse.json({ error: "Paramètre manquant" }, { status: 400 });
  }

  const { data: property } = await supabase
    .from("properties")
    .select("id, host_id")
    .eq("id", property_id)
    .single();

  if (!property || property.host_id !== user.id) {
    return NextResponse.json({ error: "Logement introuvable" }, { status: 404 });
  }

  if (agent_menage_id) {
    const { data: agent } = await supabase
      .from("agents_menage")
      .select("id, host_id")
      .eq("id", agent_menage_id)
      .single();

    if (!agent || agent.host_id !== user.id) {
      return NextResponse.json({ error: "Agent introuvable" }, { status: 404 });
    }
  }

  const { error } = await supabase
    .from("properties")
    .update({ agent_menage_id: agent_menage_id ?? null })
    .eq("id", property_id);

  if (error) {
    return NextResponse.json({ error: "Échec de la mise à jour" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
