import { NextResponse } from "next/server";
import { requireUser, isAuthError } from "@/lib/supabase/requireUser";

export async function DELETE(
  _request: Request,
  { params }: { params: { id: string } }
) {
  const auth = await requireUser();
  if (isAuthError(auth)) return auth;
  const { supabase, user } = auth;

  // Verifie que ce lien appartient bien a un logement de l'hote avant de le
  // supprimer (jointure via properties.host_id, jamais de confiance dans un
  // id passe tel quel par le client).
  const { data: link, error: fetchError } = await supabase
    .from("property_ical_imports")
    .select("id, properties!inner(host_id)")
    .eq("id", params.id)
    .single();

  if (
    fetchError ||
    !link ||
    (link.properties as unknown as { host_id: string }).host_id !== user.id
  ) {
    return NextResponse.json({ error: "Lien introuvable" }, { status: 404 });
  }

  const { error: deleteError } = await supabase
    .from("property_ical_imports")
    .delete()
    .eq("id", params.id);

  if (deleteError) {
    return NextResponse.json(
      { error: "Échec de la suppression" },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true });
}
