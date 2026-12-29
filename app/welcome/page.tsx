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

  const { data: host } = await supabase
    .from("hosts")
    .select("welcome_seen")
    .eq("id", user.id)
    .single();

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
