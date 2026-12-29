import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Point de retour OAuth (Google, etc.) : Supabase redirige ici avec un
// "code" dans l'URL après que l'utilisateur s'est authentifié chez le
// fournisseur ; on l'échange contre une session puis on redirige vers
// le tableau de bord.
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/dashboard";

  if (code) {
    const supabase = createClient();
    await supabase.auth.exchangeCodeForSession(code);
  }

  return NextResponse.redirect(`${origin}${next}`);
}
