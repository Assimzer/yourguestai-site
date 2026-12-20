"use client";

import { useEffect, useState } from "react";
import PropertyCard from "../PropertyCard";

type Property = {
  id: string;
  nom: string;
  actif: boolean;
  ical_url: string | null;
  code_logement: string | null;
  demande_avis: boolean;
  agent_menage_id: string | null;
};

type Agent = { id: string; nom: string; telephone_whatsapp: string; actif: boolean };

type GuideView = { view_count: number; last_viewed_at: string };

type IcalImport = { id: string; property_id: string; label: string; ical_url: string };

export default function LogementsGrid({
  properties,
  agents,
}: {
  properties: Property[];
  agents: Agent[];
}) {
  // Un seul fetch groupe pour tous les logements, plutot qu'un appel
  // /api/message-stats par carte (qui multipliait les requetes Airtable et
  // finissait par declencher un 429 RATE_LIMIT_REACHED cote n8n).
  const [countsByLogement, setCountsByLogement] = useState<Record<string, number>>({});
  const [viewsByProperty, setViewsByProperty] = useState<Record<string, GuideView>>({});
  const [importsByProperty, setImportsByProperty] = useState<Record<string, IcalImport[]>>({});

  useEffect(() => {
    fetch("/api/messages", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (data.error || !Array.isArray(data.by_logement)) return;
        const map: Record<string, number> = {};
        for (const l of data.by_logement as { logement: string; message_count: number }[]) {
          map[l.logement] = l.message_count;
        }
        setCountsByLogement(map);
      })
      .catch(() => {
        // Pas bloquant : les cartes s'affichent simplement sans compteur.
      });

    fetch("/api/guide-views", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (data.error || !Array.isArray(data.views)) return;
        const map: Record<string, GuideView> = {};
        for (const v of data.views as {
          property_id: string;
          view_count: number;
          last_viewed_at: string;
        }[]) {
          map[v.property_id] = { view_count: v.view_count, last_viewed_at: v.last_viewed_at };
        }
        setViewsByProperty(map);
      })
      .catch(() => {
        // Pas bloquant : les cartes s'affichent simplement sans indicateur.
      });

    fetch("/api/ical-imports", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (data.error || !Array.isArray(data.imports)) return;
        const map: Record<string, IcalImport[]> = {};
        for (const i of data.imports as IcalImport[]) {
          (map[i.property_id] ??= []).push(i);
        }
        setImportsByProperty(map);
      })
      .catch(() => {
        // Pas bloquant : les cartes s'affichent simplement sans liens d'import.
      });
  }, []);

  function handleImportsChange(propertyId: string, imports: IcalImport[]) {
    setImportsByProperty((prev) => ({ ...prev, [propertyId]: imports }));
  }

  return (
    <div className="mt-8 grid gap-5 sm:grid-cols-2">
      {properties.map((p) => (
        <PropertyCard
          key={p.id}
          property={p}
          messageCount={countsByLogement[p.nom] ?? null}
          guideView={viewsByProperty[p.id] ?? null}
          agents={agents}
          icalImports={importsByProperty[p.id] ?? []}
          onIcalImportsChange={(imports) => handleImportsChange(p.id, imports)}
        />
      ))}
    </div>
  );
}
