"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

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

const IMPORT_LABELS = ["Airbnb", "Booking.com", "Outlook", "Google", "Autre"];

function formatViewRelative(iso: string) {
  const diffMs = Date.now() - new Date(iso).getTime();
  const diffHours = diffMs / 3_600_000;
  if (diffHours < 1) return "à l'instant";
  if (diffHours < 24) return `il y a ${Math.floor(diffHours)}h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return "hier";
  return `il y a ${diffDays}j`;
}

export default function PropertyCard({
  property,
  messageCount = null,
  guideView = null,
  agents = [],
  icalImports = [],
  onIcalImportsChange,
}: {
  property: Property;
  // Passe par le parent (un seul fetch groupe via /api/messages) plutot que
  // par un fetch individuel ici : evite de multiplier les appels a
  // /api/message-stats (un par carte -> limite de debit Airtable atteinte
  // des 5-6 logements charges en meme temps).
  messageCount?: number | null;
  guideView?: GuideView | null;
  agents?: Agent[];
  icalImports?: IcalImport[];
  onIcalImportsChange?: (imports: IcalImport[]) => void;
}) {
  const router = useRouter();
  const [actif, setActif] = useState(property.actif);
  const [demandeAvis, setDemandeAvis] = useState(property.demande_avis);
  const [togglingAvis, setTogglingAvis] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [icalMode, setIcalMode] = useState<"import" | "export">("import");
  const [newImportLabel, setNewImportLabel] = useState(IMPORT_LABELS[0]);
  const [newImportUrl, setNewImportUrl] = useState("");
  const [addingImport, setAddingImport] = useState(false);
  const [addImportError, setAddImportError] = useState<string | null>(null);
  const [deletingImportId, setDeletingImportId] = useState<string | null>(null);
  const [syncingAll, setSyncingAll] = useState(false);
  const [syncedAll, setSyncedAll] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [toggleError, setToggleError] = useState<string | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [nomDraft, setNomDraft] = useState(property.nom);
  const [nom, setNom] = useState(property.nom);
  const [savingNom, setSavingNom] = useState(false);
  const [renameError, setRenameError] = useState<string | null>(null);
  const [showShare, setShowShare] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [guideLinkCopied, setGuideLinkCopied] = useState(false);
  const [codeLogement, setCodeLogement] = useState(property.code_logement);
  const [icalExportToken, setIcalExportToken] = useState<string | null>(null);
  const [generatingIcalExport, setGeneratingIcalExport] = useState(false);
  const [icalExportLinkCopied, setIcalExportLinkCopied] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [confirmingRegenerate, setConfirmingRegenerate] = useState(false);
  const [regenerateError, setRegenerateError] = useState<string | null>(null);
  const [agentMenageId, setAgentMenageId] = useState(property.agent_menage_id);
  const [savingAgent, setSavingAgent] = useState(false);

  // Meme numero WhatsApp que WhatsappQrCard.tsx : un seul numero pour tous
  // les logements, le voyageur est identifie via le code_logement pre-rempli
  // dans le lien plutot que par le numero appele.
  const shareLink = codeLogement
    ? `https://wa.me/33624099289?text=${encodeURIComponent(codeLogement)}`
    : null;
  const guideLink = codeLogement
    ? `${process.env.NEXT_PUBLIC_URL || ""}/guide/${codeLogement}`
    : null;

  async function copyShareLink() {
    if (!shareLink) return;
    try {
      await navigator.clipboard.writeText(shareLink);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
    } catch {
      // Presse-papiers indisponible : le lien reste affiche et selectionnable a la main.
    }
  }

  async function copyGuideLink() {
    if (!guideLink) return;
    try {
      await navigator.clipboard.writeText(guideLink);
      setGuideLinkCopied(true);
      setTimeout(() => setGuideLinkCopied(false), 2000);
    } catch {
      // Presse-papiers indisponible : le lien reste affiche et selectionnable a la main.
    }
  }

  async function handleRegenerateCode() {
    setRegenerating(true);
    setRegenerateError(null);
    try {
      const res = await fetch("/api/regenerate-code-logement", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ property_id: property.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Échec de la génération");
      setCodeLogement(data.code_logement);
      setConfirmingRegenerate(false);
    } catch (e) {
      setRegenerateError(e instanceof Error ? e.message : "Erreur inconnue");
    } finally {
      setRegenerating(false);
    }
  }

  async function handleToggle() {
    const next = !actif;
    setToggling(true);
    setToggleError(null);
    setActif(next); // optimiste

    const res = await fetch("/api/toggle-property", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ property_id: property.id, actif: next }),
    });

    if (!res.ok) {
      setActif(actif); // rollback si echec
      if (res.status === 402) {
        setToggleError("Un abonnement actif est requis pour activer ce logement.");
      } else {
        setToggleError("Une erreur est survenue, réessayez.");
      }
    }
    setToggling(false);
  }

  async function handleToggleAvis() {
    const next = !demandeAvis;
    setTogglingAvis(true);
    setDemandeAvis(next); // optimiste

    const res = await fetch("/api/toggle-avis", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ property_id: property.id, demande_avis: next }),
    });

    if (!res.ok) setDemandeAvis(demandeAvis); // rollback si echec
    setTogglingAvis(false);
  }

  async function handleAssignAgent(e: React.ChangeEvent<HTMLSelectElement>) {
    const next = e.target.value || null;
    const previous = agentMenageId;
    setAgentMenageId(next);
    setSavingAgent(true);

    const res = await fetch("/api/assign-agent-menage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ property_id: property.id, agent_menage_id: next }),
    });

    if (!res.ok) setAgentMenageId(previous); // rollback si echec
    setSavingAgent(false);
  }

  async function handleAddImport(e: React.FormEvent) {
    e.preventDefault();
    setAddingImport(true);
    setAddImportError(null);

    try {
      const res = await fetch("/api/ical-imports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          property_id: property.id,
          label: newImportLabel,
          ical_url: newImportUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Lien iCal invalide");

      onIcalImportsChange?.([...icalImports, data.import]);
      setNewImportUrl("");
    } catch (err) {
      setAddImportError(err instanceof Error ? err.message : "Erreur inconnue");
    } finally {
      setAddingImport(false);
    }
  }

  async function handleDeleteImport(importId: string) {
    setDeletingImportId(importId);
    try {
      const res = await fetch(`/api/ical-imports/${importId}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      onIcalImportsChange?.(icalImports.filter((i) => i.id !== importId));
    } catch {
      alert("Échec de la suppression. Réessayez dans un instant.");
    } finally {
      setDeletingImportId(null);
    }
  }

  async function handleSyncAll() {
    setSyncingAll(true);
    setSyncedAll(false);
    try {
      const res = await fetch("/api/ical-imports/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ property_id: property.id }),
      });
      if (res.ok) setSyncedAll(true);
    } finally {
      setSyncingAll(false);
    }
  }

  async function handleGenerateIcalExport() {
    setGeneratingIcalExport(true);
    try {
      const res = await fetch("/api/ical-export-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ property_id: property.id }),
      });
      const data = await res.json();
      if (res.ok) setIcalExportToken(data.token);
    } finally {
      setGeneratingIcalExport(false);
    }
  }

  const icalExportUrl = icalExportToken
    ? `${process.env.NEXT_PUBLIC_URL || ""}/api/ical-export/${icalExportToken}.ics`
    : null;

  async function handleRename() {
    const trimmed = nomDraft.trim();
    if (trimmed.length < 2 || trimmed === nom) {
      setRenaming(false);
      setNomDraft(nom);
      return;
    }

    setSavingNom(true);
    setRenameError(null);

    const res = await fetch("/api/rename-property", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ property_id: property.id, nom: trimmed }),
    });

    setSavingNom(false);

    if (res.ok) {
      setNom(trimmed);
      setRenaming(false);
    } else {
      const data = await res.json().catch(() => ({}));
      setRenameError(data.error ?? "Une erreur est survenue.");
    }
  }

  async function handleDelete() {
    setDeleting(true);

    const res = await fetch("/api/delete-property", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ property_id: property.id }),
    });

    if (res.ok) {
      router.refresh(); // recharge la liste, la carte disparait
    } else {
      setDeleting(false);
      setConfirmingDelete(false);
    }
  }

  return (
    <div className="rounded-2xl border border-night-600 bg-night-900 p-6">
      <div className="flex items-center justify-between">
        <div className="min-w-0 flex-1">
          {renaming ? (
            <div className="flex items-center gap-2">
              <input
                autoFocus
                value={nomDraft}
                onChange={(e) => setNomDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleRename();
                  if (e.key === "Escape") {
                    setRenaming(false);
                    setNomDraft(nom);
                  }
                }}
                className="rounded-lg border border-night-600 bg-night-800 px-2 py-1 font-display text-lg text-white focus:border-porch-500"
              />
              <button
                onClick={handleRename}
                disabled={savingNom}
                className="rounded-md bg-porch-500 px-2.5 py-1 text-xs font-semibold text-night-950 transition hover:bg-porch-400 disabled:opacity-60"
              >
                {savingNom ? "..." : "OK"}
              </button>
              <button
                onClick={() => {
                  setRenaming(false);
                  setNomDraft(nom);
                }}
                disabled={savingNom}
                className="text-xs text-mist-400 hover:text-white"
              >
                Annuler
              </button>
            </div>
          ) : (
            <p className="flex items-center gap-2 font-display text-lg text-white">
              {nom}
              <button
                onClick={() => {
                  setNomDraft(nom);
                  setRenameError(null);
                  setRenaming(true);
                }}
                title="Renommer ce logement"
                className="text-mist-500 transition hover:text-porch-400"
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                  <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4Z" />
                </svg>
              </button>
            </p>
          )}
          {renameError && <p className="mt-1 text-xs text-warn">{renameError}</p>}
          {/* Affichage du compteur de messages */}
          {messageCount !== null && (
            <p className="text-xs text-mist-400 mt-1">
              Messages répondus : <span className="text-porch-500 font-medium">{messageCount}</span>
            </p>
          )}
          {property.code_logement && guideView && (
            <p className="mt-1 text-xs text-ok">
              👁 Livret consulté ({guideView.view_count}×) — dernière fois{" "}
              {formatViewRelative(guideView.last_viewed_at)}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleToggle}
            disabled={toggling}
            aria-pressed={actif}
            className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition disabled:opacity-60 ${
              actif
                ? "border-ok/40 bg-ok/10 text-ok"
                : "border-night-600 bg-night-800 text-mist-500"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                actif ? "bg-ok" : "bg-mist-500"
              }`}
            />
            {actif ? "LÉO actif" : "LÉO en pause"}
          </button>

          <button
            onClick={handleToggleAvis}
            disabled={togglingAvis}
            aria-pressed={demandeAvis}
            title="Envoyer un message de remerciement + demande d'avis à la fin du séjour"
            className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition disabled:opacity-60 ${
              demandeAvis
                ? "border-porch-500/40 bg-porch-500/10 text-porch-400"
                : "border-night-600 bg-night-800 text-mist-500"
            }`}
          >
            <span>⭐</span>
            {demandeAvis ? "Avis activé" : "Avis désactivé"}
          </button>

          <button
            onClick={() => setConfirmingDelete(true)}
            title="Supprimer ce logement"
            className="rounded-full border border-night-600 p-1.5 text-mist-500 transition hover:border-warn/40 hover:text-warn"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6h14Z" />
            </svg>
          </button>
        </div>
      </div>

      {toggleError && (
        <p className="mt-3 text-xs text-warn">
          {toggleError}{" "}
          {toggleError.includes("abonnement") && (
            <Link href="/dashboard/compte" className="underline">
              Gérer mon abonnement
            </Link>
          )}
        </p>
      )}

      <div className="mt-5 inline-flex items-center gap-1 self-start rounded-full border border-night-600 bg-night-900 p-1">
        <button
          type="button"
          onClick={() => setIcalMode("import")}
          className={`rounded-full px-3 py-1 text-xs font-medium transition ${
            icalMode === "import"
              ? "bg-porch-500 text-night-950"
              : "text-mist-400 hover:text-white"
          }`}
        >
          Importer (Airbnb, Booking...)
        </button>
        <button
          type="button"
          onClick={() => setIcalMode("export")}
          className={`rounded-full px-3 py-1 text-xs font-medium transition ${
            icalMode === "export"
              ? "bg-porch-500 text-night-950"
              : "text-mist-400 hover:text-white"
          }`}
        >
          Exporter (Outlook, Google)
        </button>
      </div>

      {icalMode === "import" && (
        <div className="mt-3 flex flex-col gap-2">
          {icalImports.length > 0 && (
            <ul className="flex flex-col gap-1.5">
              {icalImports.map((imp) => (
                <li
                  key={imp.id}
                  className="flex items-center gap-2 rounded-lg border border-night-600 bg-night-800 px-3 py-2"
                >
                  <span className="shrink-0 rounded-full bg-night-700 px-2 py-0.5 text-[11px] font-medium text-mist-300">
                    {imp.label}
                  </span>
                  <span className="flex-1 truncate font-mono text-xs text-mist-400">
                    {imp.ical_url}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDeleteImport(imp.id)}
                    disabled={deletingImportId === imp.id}
                    className="shrink-0 text-xs text-mist-500 hover:text-warn disabled:opacity-60"
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          )}

          <form onSubmit={handleAddImport} className="flex flex-col gap-2">
            <div className="flex gap-2">
              <select
                value={newImportLabel}
                onChange={(e) => setNewImportLabel(e.target.value)}
                className="rounded-lg border border-night-600 bg-night-800 px-2 py-2 text-xs text-white"
              >
                {IMPORT_LABELS.map((label) => (
                  <option key={label} value={label}>
                    {label}
                  </option>
                ))}
              </select>
              <input
                type="url"
                value={newImportUrl}
                onChange={(e) => {
                  setNewImportUrl(e.target.value);
                  setAddImportError(null);
                }}
                placeholder="https://www.airbnb.fr/calendar/ical/..."
                className="flex-1 rounded-lg border border-night-600 bg-night-800 px-3 py-2 font-mono text-xs text-white placeholder:text-mist-500 focus:border-porch-500"
              />
            </div>
            <button
              type="submit"
              disabled={addingImport || !newImportUrl}
              className="self-start rounded-lg border border-night-600 px-3 py-1.5 text-xs font-medium text-mist-300 transition hover:bg-night-800 disabled:opacity-60"
            >
              {addingImport ? "Ajout..." : "+ Ajouter ce lien"}
            </button>
            {addImportError && (
              <p className="text-xs text-warn">{addImportError}</p>
            )}
          </form>

          {icalImports.length > 0 && (
            <button
              type="button"
              onClick={handleSyncAll}
              disabled={syncingAll}
              className="self-start rounded-lg bg-night-600 px-4 py-2 text-xs font-medium text-white transition hover:bg-night-700/60 disabled:opacity-60"
            >
              {syncingAll ? "Synchronisation..." : "🔄 Forcer la synchronisation"}
            </button>
          )}
          {syncedAll && <p className="text-xs text-ok">Calendriers synchronisés.</p>}
        </div>
      )}

      {icalMode === "export" && (
      <div className="mt-3 flex flex-col gap-2">
        {icalExportUrl ? (
          <div className="flex gap-2">
            <input
              readOnly
              value={icalExportUrl}
              onFocus={(e) => e.target.select()}
              className="flex-1 rounded-lg border border-night-600 bg-night-800 px-3 py-2 font-mono text-xs text-white"
            />
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(icalExportUrl);
                setIcalExportLinkCopied(true);
                setTimeout(() => setIcalExportLinkCopied(false), 2000);
              }}
              className="rounded-lg bg-night-600 px-4 py-2 text-xs font-medium text-white transition hover:bg-night-700/60"
            >
              {icalExportLinkCopied ? "Copié !" : "Copier"}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={handleGenerateIcalExport}
            disabled={generatingIcalExport}
            className="self-start rounded-lg border border-night-600 px-3 py-1.5 text-xs font-medium text-mist-300 transition hover:bg-night-800 disabled:opacity-60"
          >
            {generatingIcalExport ? "..." : "Générer le lien d'export"}
          </button>
        )}
        {icalExportUrl && (
          <p className="text-xs text-mist-500">
            Colle ce lien dans Outlook (Paramètres → Calendrier → Ajouter un
            calendrier → S&apos;abonner depuis le web) pour voir tes
            réservations de ce logement sur ton calendrier.
          </p>
        )}
      </div>
      )}

      <label className="mt-4 flex flex-col gap-1">
        <span className="text-xs text-mist-400">
          🧹 Agent de ménage assigné
        </span>
        <select
          value={agentMenageId ?? ""}
          onChange={handleAssignAgent}
          disabled={savingAgent}
          className="rounded-lg border border-night-600 bg-night-800 px-3 py-2 text-sm text-white disabled:opacity-60"
        >
          <option value="">Aucun</option>
          {agents
            .filter((a) => a.actif || a.id === agentMenageId)
            .map((a) => (
              <option key={a.id} value={a.id}>
                {a.nom}
                {!a.actif ? " (inactif)" : ""}
              </option>
            ))}
        </select>
      </label>

      <div className="mt-4 flex gap-2 border-t border-night-700 pt-4">
        <Link
          href={`/dashboard/logements/${property.id}/guide`}
          className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-night-600 bg-night-800 px-4 py-2.5 text-xs font-medium text-mist-400 transition hover:border-porch-500/40 hover:text-white"
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
            <polyline points="14 2 14 8 20 8"/>
            <line x1="16" y1="13" x2="8" y2="13"/>
            <line x1="16" y1="17" x2="8" y2="17"/>
            <polyline points="10 9 9 9 8 9"/>
          </svg>
          Éditer le logement
        </Link>

        {shareLink && (
          <button
            type="button"
            onClick={() => setShowShare((v) => !v)}
            className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-night-600 bg-night-800 px-4 py-2.5 text-xs font-medium text-mist-400 transition hover:border-porch-500/40 hover:text-white"
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="18" cy="5" r="3" />
              <circle cx="6" cy="12" r="3" />
              <circle cx="18" cy="19" r="3" />
              <line x1="8.6" y1="10.5" x2="15.4" y2="6.5" />
              <line x1="8.6" y1="13.5" x2="15.4" y2="17.5" />
            </svg>
            Partager
          </button>
        )}
      </div>

      {showShare && shareLink && (
        <div className="mt-3 rounded-lg border border-night-600 bg-night-950 p-3">
          <p className="text-xs text-mist-400">
            Collez ce lien dans le message automatique d&apos;accueil Airbnb
            (ou Booking). Le voyageur n&apos;aura qu&apos;à cliquer : WhatsApp
            s&apos;ouvre avec le code{" "}
            <span className="font-mono text-porch-400">{codeLogement}</span>{" "}
            déjà prêt à être envoyé.
          </p>
          <div className="mt-2 flex gap-2">
            <input
              readOnly
              value={shareLink}
              onFocus={(e) => e.target.select()}
              className="flex-1 rounded-lg border border-night-600 bg-night-800 px-3 py-2 font-mono text-xs text-white"
            />
            <button
              type="button"
              onClick={copyShareLink}
              className="shrink-0 rounded-lg bg-porch-500 px-3 py-2 text-xs font-semibold text-night-950 transition hover:bg-porch-400"
            >
              {linkCopied ? "Copié ✓" : "Copier"}
            </button>
          </div>

          {guideLink && (
            <div className="mt-3 border-t border-night-700 pt-3">
              <p className="text-xs text-mist-400">
                Ou partagez directement la page du livret d&apos;accueil
                (consultable sans WhatsApp) :
              </p>
              <div className="mt-2 flex gap-2">
                <input
                  readOnly
                  value={guideLink}
                  onFocus={(e) => e.target.select()}
                  className="flex-1 rounded-lg border border-night-600 bg-night-800 px-3 py-2 font-mono text-xs text-white"
                />
                <button
                  type="button"
                  onClick={copyGuideLink}
                  className="shrink-0 rounded-lg bg-porch-500 px-3 py-2 text-xs font-semibold text-night-950 transition hover:bg-porch-400"
                >
                  {guideLinkCopied ? "Copié ✓" : "Copier"}
                </button>
                <a
                  href={`/guide/${codeLogement}`}
                  target="_blank"
                  rel="noreferrer"
                  className="shrink-0 rounded-lg border border-night-600 px-3 py-2 text-xs font-semibold text-mist-200 transition hover:bg-night-800"
                >
                  Voir
                </a>
              </div>
            </div>
          )}

          {!confirmingRegenerate ? (
            <button
              type="button"
              onClick={() => setConfirmingRegenerate(true)}
              className="mt-3 text-xs text-mist-400 underline decoration-night-600 underline-offset-4 hover:text-white"
            >
              Générer un nouveau code
            </button>
          ) : (
            <div className="mt-3 rounded-lg border border-warn/30 bg-warn/10 p-2.5">
              <p className="text-xs text-white">
                L&apos;ancien code ({codeLogement}) ne fonctionnera plus. Mets
                à jour le lien collé dans ton message Airbnb/Booking après
                cette action.
              </p>
              <div className="mt-2 flex gap-2">
                <button
                  onClick={handleRegenerateCode}
                  disabled={regenerating}
                  className="rounded-md bg-warn px-3 py-1.5 text-xs font-semibold text-night-950 transition hover:opacity-90 disabled:opacity-60"
                >
                  {regenerating ? "Génération…" : "Confirmer"}
                </button>
                <button
                  onClick={() => setConfirmingRegenerate(false)}
                  disabled={regenerating}
                  className="rounded-md border border-night-600 px-3 py-1.5 text-xs text-mist-400 transition hover:text-white"
                >
                  Annuler
                </button>
              </div>
              {regenerateError && (
                <p className="mt-1.5 text-xs text-warn">{regenerateError}</p>
              )}
            </div>
          )}
        </div>
      )}

      {confirmingDelete && (
        <div className="mt-4 rounded-lg border border-warn/30 bg-warn/10 p-3">
          <p className="text-xs text-white">
            Supprimer &laquo; {nom} &raquo; ? Cette action est
            définitive.
          </p>
          <div className="mt-2 flex gap-2">
            <button
              onClick={handleDelete}
              disabled={deleting}
              className="rounded-md bg-warn px-3 py-1.5 text-xs font-semibold text-night-950 transition hover:opacity-90 disabled:opacity-60"
            >
              {deleting ? "Suppression..." : "Confirmer"}
            </button>
            <button
              onClick={() => setConfirmingDelete(false)}
              disabled={deleting}
              className="rounded-md border border-night-600 px-3 py-1.5 text-xs text-mist-400 transition hover:text-white"
            >
              Annuler
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
