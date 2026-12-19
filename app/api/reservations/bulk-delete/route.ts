import { NextResponse } from "next/server";
import { requireUser, isAuthError } from "@/lib/supabase/requireUser";

export async function POST(request: Request) {
  const auth = await requireUser();
  if (isAuthError(auth)) return auth;
  const { supabase, user } = auth;

  const { ids } = await request.json();

  if (!Array.isArray(ids) || ids.length === 0) {
    return NextResponse.json({ error: "Paramètres manquants" }, { status: 400 });
  }

  const { data: properties } = await supabase
    .from("properties")
    .select("id")
    .eq("host_id", user.id);

  const ownedPropertyIds = new Set((properties ?? []).map((p) => p.id));

  const { data: reservations } = await supabase
    .from("reservations")
    .select("id, logement_id")
    .in("id", ids);

  // Ne garde que les réservations qui appartiennent bien à un logement de
  // l'hôte connecté, même si des ids d'autres hôtes sont passés par erreur.
  const idsToDelete = (reservations ?? [])
    .filter((r) => ownedPropertyIds.has(r.logement_id))
    .map((r) => r.id);

  if (idsToDelete.length === 0) {
    return NextResponse.json(
      { error: "Aucune réservation à supprimer" },
      { status: 404 }
    );
  }

  const { error: deleteError } = await supabase
    .from("reservations")
    .delete()
    .in("id", idsToDelete);

  if (deleteError) {
    return NextResponse.json(
      { error: "Échec de la suppression" },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, deleted: idsToDelete.length });
}
