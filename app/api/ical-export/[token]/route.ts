import { createClient } from "@supabase/supabase-js";

// Empeche Next.js de mettre en cache les appels fetch (utilises en interne
// par le client Supabase) : sans ça, le calendrier exporté peut rester figé
// sur les données de la toute première requête au lieu de refléter les
// modifications de réservations.
export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

// Route publique (pas de session hote) : Outlook ne peut pas envoyer de
// cookie/jeton d'auth pour un abonnement calendrier, donc l'acces est
// protege uniquement par le jeton aleatoire dans l'URL (properties.ical_export_token),
// jamais par le code_logement (qui lui est partage avec les voyageurs et
// ne doit pas donner acces a tout le calendrier de reservations).
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

function toIcsDate(isoDate: string) {
  return isoDate.replaceAll("-", "").slice(0, 8);
}

// Les clients calendrier (Outlook, Google) resument la plage d'un evenement
// "journee entiere" par son dernier jour OCCUPE (29/12 -> 31/12 pour un
// depart le 1er janvier), ce qui peut preter a confusion pour quelqu'un qui
// doit savoir a partir de quand le logement est libre. On ecrit donc la
// vraie date de depart explicitement dans le titre et la description.
function formatDateFr(isoDate: string) {
  const [year, month, day] = isoDate.slice(0, 10).split("-");
  return `${day}/${month}/${year}`;
}

function escapeIcsText(text: string) {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;")
    .replace(/\n/g, "\\n");
}

export async function GET(
  _request: Request,
  { params }: { params: { token: string } }
) {
  // Outlook exige une URL se terminant par .ics pour accepter l'abonnement ;
  // le token reste le meme, on retire juste le suffixe ajoute cote client.
  const token = params.token.replace(/\.ics$/i, "");

  const { data: property } = await supabase
    .from("properties")
    .select("id, nom, adresse")
    .eq("ical_export_token", token)
    .single();

  if (!property) {
    return new Response("Not found", { status: 404 });
  }

  const { data: reservations } = await supabase
    .from("reservations")
    .select(
      "cle_unique, date_debut, date_fin, nom_voyageur, telephone_voyageur, nombre_personnes, description"
    )
    .eq("logement_id", property.id);

  const now =
    new Date()
      .toISOString()
      .replace(/[-:]/g, "")
      .split(".")[0] + "Z";

  const events = (reservations ?? [])
    .filter((r) => r.date_debut && r.date_fin)
    .map((r) => {
      const baseSummary = r.nom_voyageur?.trim() || "Réservation";
      const summaryWithCount = r.nombre_personnes
        ? `${baseSummary} (${r.nombre_personnes} pers.)`
        : baseSummary;
      const summary = escapeIcsText(
        `${summaryWithCount} - Départ ${formatDateFr(r.date_fin)}`
      );
      const uid = `${r.cle_unique}@yourguestai.com`;

      const descriptionLines = [
        `Départ : ${formatDateFr(r.date_fin)}`,
        r.telephone_voyageur?.trim()
          ? `Téléphone voyageur : ${r.telephone_voyageur.trim()}`
          : null,
        property.adresse ? `Adresse : ${property.adresse}` : null,
        r.description?.trim() ? r.description.trim() : null,
      ].filter(Boolean);
      const description = escapeIcsText(descriptionLines.join("\n"));

      return [
        "BEGIN:VEVENT",
        `UID:${uid}`,
        `DTSTAMP:${now}`,
        `DTSTART;VALUE=DATE:${toIcsDate(r.date_debut)}`,
        `DTEND;VALUE=DATE:${toIcsDate(r.date_fin)}`,
        `SUMMARY:${summary}`,
        description ? `DESCRIPTION:${description}` : null,
        "END:VEVENT",
      ]
        .filter(Boolean)
        .join("\r\n");
    })
    .join("\r\n");

  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//YourGuestAI//Reservations//FR",
    "CALSCALE:GREGORIAN",
    `X-WR-CALNAME:${escapeIcsText(property.nom)} - Reservations`,
    events,
    "END:VCALENDAR",
  ]
    .filter(Boolean)
    .join("\r\n");

  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Cache-Control": "no-store",
      "Content-Disposition": `inline; filename="${token}.ics"`,
    },
  });
}

// Certains clients (dont Outlook) envoient d'abord une requete HEAD pour
// verifier que l'URL existe avant de s'abonner ; sans handler explicite,
// Next.js renvoie 405 sur HEAD et l'abonnement echoue silencieusement.
export async function HEAD(
  request: Request,
  context: { params: { token: string } }
) {
  const res = await GET(request, context);
  return new Response(null, { status: res.status, headers: res.headers });
}
