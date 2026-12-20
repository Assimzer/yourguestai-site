"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import CalendarView from "./CalendarView";

type Reservation = {
  id: string;
  cle_unique: string;
  property_id: string;
  logement: string;
  nom_voyageur: string;
  telephone_voyageur: string;
  date_debut: string;
  date_fin: string;
  nombre_personnes: number | null;
  description: string;
};

function formatDate(iso: string) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
  });
}

// Une réservation est incluse si son séjour chevauche la plage [from, to]
// choisie (comparaison sur le jour civil, au format "YYYY-MM-DD").
function overlapsDateRange(debut: string, fin: string, from: string, to: string) {
  if (!from && !to) return true;
  const start = debut ? debut.slice(0, 10) : "";
  const end = fin ? fin.slice(0, 10) : start;
  if (to && start && start > to) return false;
  if (from && end && end < from) return false;
  return true;
}

const PAGE_SIZE = 10;

type Property = { id: string; nom: string };

export default function ReservationsList({
  initialReservations,
  initialError,
  properties,
}: {
  // Rendu initial fourni par le Server Component parent (un seul aller-retour
  // au chargement de la page, plutot qu'un fetch client + spinner) ; `load()`
  // reste utilise pour les rafraichissements apres une action (suppression,
  // generation de code...).
  initialReservations: Reservation[];
  initialError: string | null;
  properties: Property[];
}) {
  const [reservations, setReservations] = useState<Reservation[]>(initialReservations);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(initialError);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [newPropertyId, setNewPropertyId] = useState(properties[0]?.id ?? "");
  const [newNomVoyageur, setNewNomVoyageur] = useState("");
  const [newTelephone, setNewTelephone] = useState("");
  const [newDateDebut, setNewDateDebut] = useState("");
  const [newDateFin, setNewDateFin] = useState("");
  const [newNombrePersonnes, setNewNombrePersonnes] = useState("");

  async function createReservation(e: FormEvent) {
    e.preventDefault();
    setCreating(true);
    setCreateError(null);
    try {
      const res = await fetch("/api/reservations/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          property_id: newPropertyId,
          nom_voyageur: newNomVoyageur,
          telephone_voyageur: newTelephone,
          date_debut: newDateDebut,
          date_fin: newDateFin,
          nombre_personnes: newNombrePersonnes ? Number(newNombrePersonnes) : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Échec de la création");

      setNewNomVoyageur("");
      setNewTelephone("");
      setNewDateDebut("");
      setNewDateFin("");
      setNewNombrePersonnes("");
      setShowCreateForm(false);
      await load();
    } catch (e) {
      setCreateError(e instanceof Error ? e.message : "Erreur inconnue");
    } finally {
      setCreating(false);
    }
  }

  const [logementFilter, setLogementFilter] = useState("tous");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);
  const [view, setView] = useState<"liste" | "calendrier">("liste");
  const [includePast, setIncludePast] = useState(false);

  async function load(includePastOverride = includePast) {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/reservations${includePastOverride ? "?include_past=1" : ""}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Erreur inconnue");
      setReservations(data.reservations);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur inconnue");
    } finally {
      setLoading(false);
    }
  }

  async function toggleIncludePast() {
    const next = !includePast;
    setIncludePast(next);
    await load(next);
  }

  async function updateName(r: Reservation, nom: string) {
    // Ne rien faire si la valeur n'a pas changé (évite un appel réseau inutile
    // à chaque clic hors du champ).
    if (nom === r.nom_voyageur) return;
    await updateReservation(r, { nom_voyageur: nom });
  }

  async function updateDescription(r: Reservation, description: string) {
    if (description === r.description) return;
    await updateReservation(r, { description });
  }

  async function updateTelephone(r: Reservation, telephone: string) {
    if (telephone === r.telephone_voyageur) return;
    await updateReservation(r, { telephone_voyageur: telephone });
  }

  async function updateNombrePersonnes(r: Reservation, value: string) {
    const nombre = value === "" ? null : Math.max(1, Math.trunc(Number(value)));
    if (nombre === r.nombre_personnes) return;
    await updateReservation(r, { nombre_personnes: nombre });
  }

  async function updateDateDebut(r: Reservation, dateDebut: string) {
    if (!dateDebut || dateDebut === r.date_debut.slice(0, 10)) return;
    if (dateDebut > r.date_fin.slice(0, 10)) {
      alert("La date d'arrivée doit être avant la date de départ.");
      await load();
      return;
    }
    await updateReservation(r, { date_debut: dateDebut });
  }

  async function updateDateFin(r: Reservation, dateFin: string) {
    if (!dateFin || dateFin === r.date_fin.slice(0, 10)) return;
    if (dateFin < r.date_debut.slice(0, 10)) {
      alert("La date de départ doit être après la date d'arrivée.");
      await load();
      return;
    }
    await updateReservation(r, { date_fin: dateFin });
  }

  async function updateReservation(
    r: Reservation,
    patch: Partial<
      Pick<
        Reservation,
        | "nom_voyageur"
        | "telephone_voyageur"
        | "date_debut"
        | "date_fin"
        | "nombre_personnes"
        | "description"
      >
    >
  ) {
    setReservations((prev) =>
      prev.map((res) => (res.id === r.id ? { ...res, ...patch } : res))
    );
    setSavingId(r.id);
    setSavedId(null);

    try {
      const res = await fetch("/api/reservations/update-name", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          property_id: r.property_id,
          cle_unique: r.cle_unique,
          ...patch,
        }),
      });
      if (!res.ok) throw new Error();
      setSavedId(r.id);
      setTimeout(() => setSavedId((id) => (id === r.id ? null : id)), 2000);
    } catch {
      // Laisse la valeur affichée telle quelle mais n'affiche pas de
      // confirmation — l'hôte peut réessayer en cliquant à nouveau hors du champ.
      await load();
    } finally {
      setSavingId(null);
    }
  }

  async function deleteReservation(r: Reservation) {
    const confirmed = window.confirm(
      `Supprimer la réservation "${r.logement}" (${formatDate(r.date_debut)} — ${formatDate(r.date_fin)}) ? Cette action est définitive.`
    );
    if (!confirmed) return;

    setDeletingId(r.id);
    try {
      const res = await fetch("/api/reservations/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          property_id: r.property_id,
          cle_unique: r.cle_unique,
        }),
      });
      if (!res.ok) throw new Error();
      setReservations((prev) => prev.filter((res) => res.id !== r.id));
    } catch {
      alert("Échec de la suppression. Réessayez dans un instant.");
    } finally {
      setDeletingId(null);
    }
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAllFiltered() {
    setSelectedIds((prev) => {
      const allSelected = filtered.length > 0 && filtered.every((r) => prev.has(r.id));
      return allSelected ? new Set() : new Set(filtered.map((r) => r.id));
    });
  }

  async function bulkDelete() {
    if (selectedIds.size === 0) return;
    const confirmed = window.confirm(
      `Supprimer ${selectedIds.size} réservation(s) ? Cette action est définitive.`
    );
    if (!confirmed) return;

    setBulkDeleting(true);
    try {
      const res = await fetch("/api/reservations/bulk-delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: Array.from(selectedIds) }),
      });
      if (!res.ok) throw new Error();
      setReservations((prev) => prev.filter((r) => !selectedIds.has(r.id)));
      setSelectedIds(new Set());
    } catch {
      alert("Échec de la suppression groupée. Réessayez dans un instant.");
    } finally {
      setBulkDeleting(false);
    }
  }

  const logements = useMemo(
    () => Array.from(new Set(reservations.map((r) => r.logement))).sort(),
    [reservations]
  );

  const filtered = useMemo(() => {
    return reservations.filter((r) => {
      if (logementFilter !== "tous" && r.logement !== logementFilter) return false;
      if (!overlapsDateRange(r.date_debut, r.date_fin, dateFrom, dateTo)) return false;
      return true;
    });
  }, [reservations, logementFilter, dateFrom, dateTo]);

  const hasActiveFilters =
    logementFilter !== "tous" || Boolean(dateFrom) || Boolean(dateTo);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const paginated = filtered.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  useEffect(() => {
    setPage(1);
  }, [logementFilter, dateFrom, dateTo]);

  if (loading) {
    return <p className="text-sm text-mist-400">Chargement des réservations…</p>;
  }

  if (error) {
    return (
      <p className="text-sm text-warn">
        Impossible de charger les réservations : {error}
      </p>
    );
  }

  const createSection = (
    <div className="rounded-2xl border border-night-600 bg-night-900 p-4">
      <button
        type="button"
        onClick={() => setShowCreateForm((v) => !v)}
        className="text-sm font-medium text-porch-400 hover:text-porch-300"
      >
        {showCreateForm ? "Annuler" : "+ Nouvelle réservation"}
      </button>

      {showCreateForm && (
        <form onSubmit={createReservation} className="mt-4 flex flex-col gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-xs text-mist-400">Logement</span>
            <select
              required
              value={newPropertyId}
              onChange={(e) => setNewPropertyId(e.target.value)}
              className="rounded-lg border border-night-600 bg-night-800 px-3 py-2 text-sm text-white"
            >
              <option value="" disabled>
                Choisir un logement
              </option>
              {properties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nom}
                </option>
              ))}
            </select>
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1">
              <span className="text-xs text-mist-400">Arrivée</span>
              <input
                type="date"
                required
                value={newDateDebut}
                onChange={(e) => setNewDateDebut(e.target.value)}
                className="rounded-lg border border-night-600 bg-night-800 px-3 py-2 text-sm text-white"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs text-mist-400">Départ</span>
              <input
                type="date"
                required
                value={newDateFin}
                onChange={(e) => setNewDateFin(e.target.value)}
                className="rounded-lg border border-night-600 bg-night-800 px-3 py-2 text-sm text-white"
              />
            </label>
          </div>

          <input
            type="text"
            value={newNomVoyageur}
            onChange={(e) => setNewNomVoyageur(e.target.value)}
            placeholder="Ex : Paul, 4 adultes 2 enfants"
            className="rounded-lg border border-night-600 bg-night-800 px-3 py-2 text-sm text-white placeholder:text-mist-500"
          />
          <input
            type="tel"
            value={newTelephone}
            onChange={(e) => setNewTelephone(e.target.value)}
            placeholder="Téléphone du voyageur (optionnel)"
            className="rounded-lg border border-night-600 bg-night-800 px-3 py-2 text-sm text-white placeholder:text-mist-500"
          />
          <input
            type="number"
            min={1}
            value={newNombrePersonnes}
            onChange={(e) => setNewNombrePersonnes(e.target.value)}
            placeholder="Nombre de personnes (optionnel)"
            className="rounded-lg border border-night-600 bg-night-800 px-3 py-2 text-sm text-white placeholder:text-mist-500"
          />

          {createError && <p className="text-xs text-warn">{createError}</p>}

          <button
            type="submit"
            disabled={creating || !newPropertyId}
            className="self-start rounded-lg bg-porch-500 px-4 py-2 text-sm font-semibold text-night-950 transition hover:bg-porch-400 disabled:opacity-50"
          >
            {creating ? "Création…" : "Créer la réservation"}
          </button>
        </form>
      )}
    </div>
  );

  if (reservations.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        {createSection}
        <label className="flex w-fit items-center gap-2 text-sm text-mist-300">
          <input
            type="checkbox"
            checked={includePast}
            onChange={toggleIncludePast}
            className="h-4 w-4 rounded border-night-600 bg-night-800"
          />
          Afficher les réservations passées
        </label>
        <div className="rounded-2xl border border-dashed border-night-600 px-6 py-12 text-center">
          <p className="text-sm text-mist-400">
            {includePast
              ? "Aucune réservation, passée ou à venir."
              : "Aucune réservation à venir."}
          </p>
        </div>
      </div>
    );
  }

  const calendarReservations =
    logementFilter === "tous"
      ? reservations
      : reservations.filter((r) => r.logement === logementFilter);

  return (
    <div className="flex flex-col gap-6">
      {createSection}

      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-night-600 bg-night-900 p-4">
        <button
          type="button"
          onClick={() => setView((v) => (v === "liste" ? "calendrier" : "liste"))}
          className="self-end rounded-lg border border-night-600 bg-night-800 px-3 py-1.5 text-sm font-medium text-mist-200 transition hover:bg-night-700"
        >
          {view === "liste" ? "📅 Afficher le calendrier" : "☰ Afficher la liste"}
        </button>

        <label className="flex flex-col gap-1">
          <span className="text-xs text-mist-400">Logement</span>
          <select
            value={logementFilter}
            onChange={(e) => setLogementFilter(e.target.value)}
            className="rounded-lg border border-night-600 bg-night-800 px-3 py-1.5 text-sm text-white"
          >
            <option value="tous">Tous les logements</option>
            {logements.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </label>

        <label className="flex items-center gap-2 self-end pb-1.5 text-sm text-mist-300">
          <input
            type="checkbox"
            checked={includePast}
            onChange={toggleIncludePast}
            className="h-4 w-4 rounded border-night-600 bg-night-800"
          />
          Afficher les passées
        </label>

        {view === "liste" && (
          <>
            <label className="flex flex-col gap-1">
              <span className="text-xs text-mist-400">Du</span>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="rounded-lg border border-night-600 bg-night-800 px-3 py-1.5 text-sm text-white"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-xs text-mist-400">Au</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="rounded-lg border border-night-600 bg-night-800 px-3 py-1.5 text-sm text-white"
              />
            </label>
          </>
        )}

        {hasActiveFilters && (
          <button
            onClick={() => {
              setLogementFilter("tous");
              setDateFrom("");
              setDateTo("");
            }}
            className="pb-1.5 text-xs text-mist-400 underline hover:text-white"
          >
            Réinitialiser
          </button>
        )}
      </div>

      {view === "liste" && filtered.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-night-600 bg-night-900 p-4">
          <label className="flex items-center gap-2 text-sm text-mist-300">
            <input
              type="checkbox"
              checked={filtered.every((r) => selectedIds.has(r.id))}
              onChange={toggleSelectAllFiltered}
              className="h-4 w-4 rounded border-night-600 bg-night-800"
            />
            Tout sélectionner ({filtered.length})
          </label>

          {selectedIds.size > 0 && (
            <>
              <span className="text-sm text-mist-400">
                {selectedIds.size} sélectionnée(s)
              </span>
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="text-xs text-mist-400 underline hover:text-white"
              >
                Désélectionner tout
              </button>
              <button
                type="button"
                onClick={bulkDelete}
                disabled={bulkDeleting}
                className="ml-auto rounded-lg border border-warn px-3 py-1.5 text-xs font-medium text-warn transition hover:bg-warn/10 disabled:opacity-50"
              >
                {bulkDeleting ? "Suppression…" : "🗑 Supprimer la sélection"}
              </button>
            </>
          )}
        </div>
      )}

      {view === "calendrier" ? (
        <CalendarView reservations={calendarReservations} />
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-night-600 px-6 py-12 text-center">
          <p className="text-sm text-mist-400">
            Aucune réservation ne correspond à ces filtres.
          </p>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-3">
            {paginated.map((r) => (
              <div
                key={r.id}
                className="rounded-2xl border border-night-600 bg-night-900 p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(r.id)}
                      onChange={() => toggleSelect(r.id)}
                      className="mt-1 h-4 w-4 rounded border-night-600 bg-night-800"
                      aria-label="Sélectionner la réservation"
                    />
                    <div>
                    <p className="font-display text-sm text-white">{r.logement}</p>
                    <div className="mt-1.5 flex items-center gap-2 text-xs text-mist-400">
                      <label className="flex items-center gap-1">
                        Arrivée
                        <input
                          type="date"
                          defaultValue={r.date_debut.slice(0, 10)}
                          onBlur={(e) => updateDateDebut(r, e.target.value)}
                          className="rounded-lg border border-night-600 bg-night-950 px-2 py-1 text-xs text-white focus:border-porch-500 focus:outline-none"
                        />
                      </label>
                      <label className="flex items-center gap-1">
                        Départ
                        <input
                          type="date"
                          defaultValue={r.date_fin.slice(0, 10)}
                          onBlur={(e) => updateDateFin(r, e.target.value)}
                          className="rounded-lg border border-night-600 bg-night-950 px-2 py-1 text-xs text-white focus:border-porch-500 focus:outline-none"
                        />
                      </label>
                    </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => deleteReservation(r)}
                      disabled={deletingId === r.id}
                      aria-label="Supprimer la réservation"
                      className="rounded-lg border border-night-600 p-1.5 text-mist-500 transition hover:border-warn hover:text-warn disabled:opacity-50"
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="h-3.5 w-3.5"
                      >
                        <path d="M3 6h18" />
                        <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                        <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                      </svg>
                    </button>
                  </div>
                </div>

                <div className="mt-3 flex gap-2">
                  <input
                    type="text"
                    defaultValue={r.nom_voyageur}
                    placeholder="Ex : Paul, 4 adultes 2 enfants"
                    onBlur={(e) => updateName(r, e.target.value)}
                    className="flex-1 rounded-lg border border-night-600 bg-night-950 px-3 py-2 text-sm text-white placeholder:text-mist-500 focus:border-porch-500 focus:outline-none"
                  />
                  <input
                    type="number"
                    min={1}
                    defaultValue={r.nombre_personnes ?? ""}
                    placeholder="Pers."
                    title="Nombre de personnes"
                    onBlur={(e) => updateNombrePersonnes(r, e.target.value)}
                    className="w-20 rounded-lg border border-night-600 bg-night-950 px-3 py-2 text-sm text-white placeholder:text-mist-500 focus:border-porch-500 focus:outline-none"
                  />
                </div>

                <input
                  type="tel"
                  defaultValue={r.telephone_voyageur}
                  placeholder="Téléphone du voyageur (optionnel)"
                  onBlur={(e) => updateTelephone(r, e.target.value)}
                  className="mt-2 w-full rounded-lg border border-night-600 bg-night-950 px-3 py-2 text-sm text-white placeholder:text-mist-500 focus:border-porch-500 focus:outline-none"
                />

                <input
                  type="text"
                  defaultValue={r.description}
                  placeholder="Note interne (visible uniquement dans le calendrier exporté, jamais par LÉO ni le voyageur)"
                  onBlur={(e) => updateDescription(r, e.target.value)}
                  className="mt-2 w-full rounded-lg border border-night-600 bg-night-950 px-3 py-2 text-xs text-mist-300 placeholder:text-mist-600 focus:border-porch-500 focus:outline-none"
                />
                {savingId === r.id && (
                  <p className="mt-1.5 text-xs text-mist-500">Enregistrement…</p>
                )}
                {savedId === r.id && (
                  <p className="mt-1.5 text-xs text-ok">Enregistré.</p>
                )}
              </div>
            ))}
          </div>

          {pageCount > 1 && (
            <div className="flex items-center justify-center gap-1.5">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="rounded-lg border border-night-600 px-3 py-1.5 text-xs text-mist-300 transition hover:bg-night-800 disabled:opacity-40"
              >
                Précédent
              </button>
              {Array.from({ length: pageCount }, (_, i) => i + 1).map((p) => (
                <button
                  key={p}
                  onClick={() => setPage(p)}
                  className={`rounded-lg border px-3 py-1.5 text-xs transition ${
                    p === currentPage
                      ? "border-porch-500 bg-porch-500/20 text-porch-400"
                      : "border-night-600 text-mist-300 hover:bg-night-800"
                  }`}
                >
                  {p}
                </button>
              ))}
              <button
                onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
                disabled={currentPage === pageCount}
                className="rounded-lg border border-night-600 px-3 py-1.5 text-xs text-mist-300 transition hover:bg-night-800 disabled:opacity-40"
              >
                Suivant
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
