import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import Logo from "../components/Logo";
import WelcomePixel from "./WelcomePixel";

export const dynamic = "force-dynamic";

// Page affichee une seule fois, juste apres la creation d'un compte, pour
// mesurer les inscriptions cote Meta (pixel + API Conversions). Un hote qui
// revient dessus plus tard (welcome_seen deja a true) est renvoye direct
// vers /dashboard, sans flash de contenu.
export default async function WelcomePage() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  let { data: host } = await supabase
    .from("hosts")
    .select("welcome_seen")
    .eq("id", user.id)
    .single();

  // Filet de securite : la ligne "hosts" est censee etre creee par le
  // trigger Postgres handle_new_host des la creation du compte, mais si
  // elle manque pour une raison quelconque (trigger non declenche), on la
  // cree nous-memes plutot que de laisser le compte orphelin et de
  // masquer silencieusement la page de bienvenue (et l'evenement Meta).
  if (!host) {
    const { data: created } = await supabase
      .from("hosts")
      .insert({
        id: user.id,
        email: user.email,
        nom_complet: user.user_metadata?.nom_complet ?? null,
        telephone: user.user_metadata?.telephone ?? null,
      })
      .select("welcome_seen")
      .single();
    host = created;
  }

  if (!host || host.welcome_seen) {
    redirect("/dashboard");
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-night-950 px-6 text-center">
      <Logo className="mb-8 text-xl" />
      <h1 className="font-display text-2xl text-white">
        Bienvenue sur YOURGUESTAI !
      </h1>
      <p className="mt-3 max-w-sm text-sm text-mist-400">
        Votre compte est prêt. On vous emmène vers votre tableau de bord...
      </p>
      <WelcomePixel userId={user.id} />
    </main>
  );
}
