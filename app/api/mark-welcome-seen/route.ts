import { NextResponse } from "next/server";
import { requireUser, isAuthError } from "@/lib/supabase/requireUser";
import { sendMetaEvent } from "@/lib/metaCapi";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

export async function POST() {
  const auth = await requireUser();
  if (isAuthError(auth)) return auth;
  const { supabase, user } = auth;

  // Update conditionne a welcome_seen = false : garantit un seul envoi de
  // l'evenement cote serveur meme si /welcome est rechargee avant la
  // redirection (double appel possible depuis le client).
  const { data } = await supabase
    .from("hosts")
    .update({ welcome_seen: true })
    .eq("id", user.id)
    .eq("welcome_seen", false)
    .select("email")
    .single();

  if (data?.email) {
    await sendMetaEvent("CompleteRegistration", `reg_${user.id}`, data.email, 0);
  }

  return NextResponse.json({ ok: true });
}
