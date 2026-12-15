import { NextResponse } from "next/server";
import { requireUser, isAuthError } from "@/lib/supabase/requireUser";

// Active/desactive un agent de menage (pas de suppression definitive, voir
// commentaire dans app/api/agents-menage/route.ts).
export async function POST(request: Request) {
  const auth = await requireUser();
  if (isAuthError(auth)) return auth;
  const { supabase, user } = auth;

  const { agent_id, actif } = await request.json();

  if (!agent_id || typeof actif !== "boolean") {
    return NextResponse.json({ error: "Paramètres invalides" }, { status: 400 });
  }

  const { data: agent } = await supabase
    .from("agents_menage")
    .select("id, host_id")
    .eq("id", agent_id)
    .single();

  if (!agent || agent.host_id !== user.id) {
    return NextResponse.json({ error: "Agent introuvable" }, { status: 404 });
  }

  const { error } = await supabase
    .from("agents_menage")
    .update({ actif })
    .eq("id", agent_id);

  if (error) {
    return NextResponse.json({ error: "Échec de la mise à jour" }, { status: 500 });
  }

  return NextResponse.json({ ok: true, actif });
}
