import { NextResponse } from "next/server";
import { requireUser, isAuthError } from "@/lib/supabase/requireUser";
import { targetsPrivateNetwork } from "@/lib/ical/targetsPrivateNetwork";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

// Seuls les domaines Airbnb sont acceptés : on ne sait parser que la
// structure JSON-LD propre à Airbnb (cf. app/api/import-listing/route.ts).
// Un domaine arbitraire serait un risque SSRF inutile pour un parsing
// qu'on ne saurait de toute façon pas interpréter.
const ALLOWED_HOSTS = /^(www\.)?airbnb\.(fr|com|[a-z]{2,3}(\.[a-z]{2})?)$/i;

function parseListingUrl(url: string): URL | null {
  if (!url || !/^https:\/\//.test(url)) return null;
  try {
    const parsed = new URL(url);
    if (targetsPrivateNetwork(parsed.hostname)) return null;
    if (!ALLOWED_HOSTS.test(parsed.hostname)) return null;
    return parsed;
  } catch {
    return null;
  }
}

type JsonLdListing = {
  "@type"?: string;
  name?: string;
  description?: string;
  image?: string[];
  address?: { addressLocality?: string };
  containsPlace?: { occupancy?: { value?: number } };
};

function extractJsonLd(html: string): JsonLdListing[] {
  const blocks: JsonLdListing[] = [];
  const re = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    try {
      blocks.push(JSON.parse(m[1]));
    } catch {
      // Bloc JSON-LD malformé ou inattendu : on l'ignore plutôt que de
      // faire échouer tout l'import pour un seul bloc.
    }
  }
  return blocks;
}

export async function POST(request: Request) {
  const auth = await requireUser();
  if (isAuthError(auth)) return auth;
  const { supabase, user } = auth;

  const { property_id, listing_url } = await request.json();

  const parsedUrl = parseListingUrl(listing_url);
  if (!property_id || !parsedUrl) {
    return NextResponse.json(
      { error: "Lien invalide. Seuls les liens Airbnb sont pris en charge pour l'instant." },
      { status: 400 }
    );
  }

  const { data: property, error: fetchError } = await supabase
    .from("properties")
    .select("id, host_id")
    .eq("id", property_id)
    .single();

  if (fetchError || !property || property.host_id !== user.id) {
    return NextResponse.json({ error: "Logement introuvable" }, { status: 404 });
  }

  let html: string;
  try {
    const res = await fetch(parsedUrl.toString(), {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept-Language": "fr-FR,fr;q=0.9",
      },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) {
      return NextResponse.json(
        { error: "Impossible de récupérer cette annonce (" + res.status + ")" },
        { status: 502 }
      );
    }
    html = await res.text();
  } catch {
    return NextResponse.json(
      { error: "Impossible de récupérer cette annonce. Vérifie le lien." },
      { status: 502 }
    );
  }

  const blocks = extractJsonLd(html);
  // Airbnb publie deux blocs JSON-LD (VacationRental puis Product) avec un
  // contenu très proche ; VacationRental est le plus complet (ville, GPS,
  // capacité), donc on le préfère quand il existe.
  const listing =
    blocks.find((b) => b["@type"] === "VacationRental") ||
    blocks.find((b) => b["@type"] === "Product");

  if (!listing) {
    return NextResponse.json(
      { error: "Aucune donnée exploitable trouvée sur cette page." },
      { status: 422 }
    );
  }

  return NextResponse.json({
    nom: listing.name ?? "",
    description: listing.description ?? "",
    ville: listing.address?.addressLocality ?? "",
    photos: Array.isArray(listing.image) ? listing.image : [],
    capacite: listing.containsPlace?.occupancy?.value ?? null,
  });
}
