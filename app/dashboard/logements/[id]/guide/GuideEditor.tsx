"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type GuideFields = {
  adresse: string;
  ville: string;
  photo_url: string;
  brand_logo_url: string;
  brand_color: string;
  description_logement: string;
  checkin_heure: string;
  checkout_heure: string;
  instructions_arrivee: string;
  code_acces: string;
  wifi_nom: string;
  wifi_code: string;
  parking_info: string;
  parking_photo_url: string;
  equipements: string;
  equipements_photo_url: string;
  regles_maison: string;
  recommandations: string;
  contact_urgence: string;
};

const EMPTY: GuideFields = {
  adresse: "",
  ville: "",
  photo_url: "",
  brand_logo_url: "",
  brand_color: "",
  description_logement: "",
  checkin_heure: "",
  checkout_heure: "",
  instructions_arrivee: "",
  code_acces: "",
  wifi_nom: "",
  wifi_code: "",
  parking_info: "",
  parking_photo_url: "",
  equipements: "",
  equipements_photo_url: "",
  regles_maison: "",
  recommandations: "",
  contact_urgence: "",
};

type AddressSuggestion = {
  label: string;
  city: string;
};

export default function GuideEditor({
  propertyId,
  propertyNom,
  userId,
}: {
  propertyId: string;
  propertyNom: string;
  userId: string;
}) {
  const [fields, setFields] = useState<GuideFields>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [logoError, setLogoError] = useState("");
  const [showPhotoUrlInput, setShowPhotoUrlInput] = useState(false);

  const [addressSuggestions, setAddressSuggestions] = useState<AddressSuggestion[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const addressDebounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [listingUrl, setListingUrl] = useState("");
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState("");
  const [imported, setImported] = useState<{
    nom: string;
    description: string;
    ville: string;
    photos: string[];
    capacite: number | null;
  } | null>(null);

  async function handleImportListing() {
    setImporting(true);
    setImportError("");
    try {
      const res = await fetch("/api/import-listing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ property_id: propertyId, listing_url: listingUrl }),
      });
      const data = await res.json();
      if (!res.ok) {
        setImportError(data.error ?? "Échec de l'import.");
        return;
      }
      setImported(data);
      setFields((prev) => ({
        ...prev,
        ville: data.ville || prev.ville,
        photo_url: data.photos?.[0] || prev.photo_url,
        description_logement: data.description || prev.description_logement,
      }));
      setSaved(false);
    } catch {
      setImportError("Échec de l'import. Vérifie le lien et réessaie.");
    } finally {
      setImporting(false);
    }
  }

  useEffect(() => {
    setLoading(true);
    setError("");
    fetch(`/api/get-guide?property_id=${propertyId}`)
      .then((r) => r.json())
      .then((data) => {
        // Colonnes lues directement depuis Supabase (properties) --
        // les noms correspondent exactement, plus besoin de fallback
        // vers d'anciens noms de champs Airtable.
        const f = data.fields ?? {};
        setFields({
          adresse: f.adresse ?? "",
          ville: f.ville ?? "",
          photo_url: f.photo_url ?? "",
          brand_logo_url: f.brand_logo_url ?? "",
          brand_color: f.brand_color ?? "",
          description_logement: f.description_logement ?? "",
          checkin_heure: f.checkin_heure ?? "",
          checkout_heure: f.checkout_heure ?? "",
          instructions_arrivee: f.instructions_arrivee ?? "",
          code_acces: f.code_acces ?? "",
          wifi_nom: f.wifi_nom ?? "",
          wifi_code: f.wifi_code ?? "",
          parking_info: f.parking_info ?? "",
          parking_photo_url: f.parking_photo_url ?? "",
          equipements: f.equipements ?? "",
          equipements_photo_url: f.equipements_photo_url ?? "",
          regles_maison: f.regles_maison ?? "",
          recommandations: f.recommandations ?? "",
          contact_urgence: f.contact_urgence ?? "",
        });
      })
      .catch(() => setError("Impossible de charger les données du livret."))
      .finally(() => setLoading(false));
  }, [propertyId]);

  function set(key: keyof GuideFields) {
    return (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      setFields((prev) => ({ ...prev, [key]: e.target.value }));
      setSaved(false);
    };
  }

  function handleAddressChange(e: React.ChangeEvent<HTMLInputElement>) {
    const value = e.target.value;
    setFields((prev) => ({ ...prev, adresse: value }));
    setSaved(false);

    if (addressDebounce.current) clearTimeout(addressDebounce.current);

    if (value.trim().length < 3) {
      setAddressSuggestions([]);
      setShowSuggestions(false);
      return;
    }

    // API Adresse du gouvernement (data.gouv.fr) : gratuite, publique, sans
    // clé — adaptee puisque le service cible la France. Debounce simple pour
    // eviter une requete a chaque frappe.
    addressDebounce.current = setTimeout(async () => {
      try {
        const res = await fetch(
          `https://api-adresse.data.gouv.fr/search/?q=${encodeURIComponent(value)}&limit=5`
        );
        if (!res.ok) return;
        const data = await res.json();
        const suggestions: AddressSuggestion[] = (data.features ?? []).map(
          (f: { properties: { label: string; city?: string } }) => ({
            label: f.properties.label,
            city: f.properties.city ?? "",
          })
        );
        setAddressSuggestions(suggestions);
        setShowSuggestions(suggestions.length > 0);
      } catch {
        // Pas bloquant : l'hôte peut toujours taper l'adresse à la main.
      }
    }, 300);
  }

  function selectAddress(suggestion: AddressSuggestion) {
    setFields((prev) => ({
      ...prev,
      adresse: suggestion.label,
      ville: suggestion.city || prev.ville,
    }));
    setShowSuggestions(false);
    setAddressSuggestions([]);
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // permet de re-sélectionner le même fichier ensuite
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setPhotoError("Merci de choisir un fichier image (jpeg, png...).");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setPhotoError("Image trop lourde (5 Mo max).");
      return;
    }

    setUploadingPhoto(true);
    setPhotoError("");

    try {
      const supabase = createClient();
      const extension = file.name.split(".").pop() || "jpg";
      // Chemin préfixé par l'id de l'hôte : les règles d'accès du bucket
      // n'autorisent chaque hôte à écrire que dans son propre dossier.
      const path = `${userId}/${propertyId}/cover.${extension}`;

      const { error: uploadError } = await supabase.storage
        .from("logement-photos")
        .upload(path, file, { upsert: true, cacheControl: "3600" });

      if (uploadError) {
        setPhotoError("Échec de l'envoi. Réessaie.");
        return;
      }

      const {
        data: { publicUrl },
      } = supabase.storage.from("logement-photos").getPublicUrl(path);

      // Évite que le navigateur affiche une version mise en cache de
      // l'ancienne photo après un remplacement (même chemin de fichier).
      setFields((prev) => ({ ...prev, photo_url: `${publicUrl}?t=${Date.now()}` }));
      setSaved(false);
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setLogoError("Merci de choisir un fichier image (jpeg, png...).");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setLogoError("Image trop lourde (2 Mo max).");
      return;
    }

    setUploadingLogo(true);
    setLogoError("");

    try {
      const supabase = createClient();
      const extension = file.name.split(".").pop() || "png";
      const path = `${userId}/${propertyId}/logo.${extension}`;

      const { error: uploadError } = await supabase.storage
        .from("logement-photos")
        .upload(path, file, { upsert: true, cacheControl: "3600" });

      if (uploadError) {
        setLogoError("Échec de l'envoi. Réessaie.");
        return;
      }

      const {
        data: { publicUrl },
      } = supabase.storage.from("logement-photos").getPublicUrl(path);

      setFields((prev) => ({ ...prev, brand_logo_url: `${publicUrl}?t=${Date.now()}` }));
      setSaved(false);
    } finally {
      setUploadingLogo(false);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setSaved(false);

    const res = await fetch("/api/update-guide", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ property_id: propertyId, ...fields }),
    });

    setSaving(false);
    if (res.ok) {
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } else {
      setError("Erreur lors de la sauvegarde. Réessaie.");
    }
  }

  if (loading) {
    return (
      <div className="py-12 text-center text-sm text-mist-400">
        Chargement du livret…
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display text-xl text-white">
            Éditer le logement — {propertyNom}
          </h2>
          <p className="mt-1 text-sm text-mist-400">
            Ces informations sont utilisées par LÉO et apparaissent dans le guide envoyé à vos voyageurs.
          </p>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-porch-500 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-porch-600 disabled:opacity-60"
        >
          {saving ? "Enregistrement…" : saved ? "✓ Enregistré" : "Enregistrer"}
        </button>
      </div>

      {error && (
        <p className="rounded-lg border border-warn/30 bg-warn/10 px-4 py-3 text-sm text-warn">
          {error}
        </p>
      )}

      {/* Section : Import Airbnb */}
      <Section title="⬇️ Importer depuis Airbnb">
        <p className="text-xs text-mist-500">
          Colle le lien de ton annonce Airbnb publique : la ville et la photo de couverture seront
          remplies automatiquement, et le reste (description, photos) s&apos;affichera ci-dessous
          pour que tu puisses le copier-coller dans les bons champs.
        </p>
        <div className="flex gap-2">
          <input
            type="url"
            value={listingUrl}
            onChange={(e) => setListingUrl(e.target.value)}
            placeholder="https://www.airbnb.fr/rooms/…"
            className="flex-1 rounded-lg border border-night-600 bg-night-800 px-3 py-2.5 text-sm text-white placeholder:text-mist-500 focus:border-porch-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={handleImportListing}
            disabled={importing || !listingUrl}
            className="shrink-0 rounded-lg bg-porch-500 px-4 py-2.5 text-sm font-semibold text-night-950 transition hover:brightness-110 disabled:opacity-50"
          >
            {importing ? "Import…" : "Importer"}
          </button>
        </div>
        {importError && <p className="text-xs text-warn">{importError}</p>}

        {imported && (
          <div className="rounded-lg border border-night-600 bg-night-950 p-4 text-xs text-mist-300">
            <p className="mb-2 font-semibold text-white">
              Référence Airbnb — {imported.nom}
              {imported.capacite ? ` · ${imported.capacite} voyageurs max` : ""}
            </p>
            <p className="mb-3 whitespace-pre-wrap select-text">{imported.description}</p>
            {imported.photos.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {imported.photos.map((url) => (
                  <img
                    key={url}
                    src={url}
                    alt="Photo Airbnb"
                    className="h-16 w-24 cursor-pointer rounded-lg object-cover transition hover:opacity-80"
                    title="Cliquer pour utiliser comme photo de couverture"
                    onClick={() => {
                      setFields((prev) => ({ ...prev, photo_url: url }));
                      setSaved(false);
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </Section>

      {/* Section : Description */}
      <Section title="📝 Description du logement">
        <Field
          label="Présentation du logement"
          hint="Visible par le voyageur en haut du livret. Rempli automatiquement par l'import Airbnb ci-dessus, modifiable librement."
        >
          <textarea
            rows={5}
            value={fields.description_logement}
            onChange={set("description_logement")}
            placeholder="Charmante maison lumineuse au centre-ville, à deux pas des commerces…"
          />
        </Field>
      </Section>

      {/* Section : Localisation */}
      <Section title="📍 Localisation & photo">
        <div className="relative">
          <Field label="Adresse du logement">
            <input
              type="text"
              value={fields.adresse}
              onChange={handleAddressChange}
              onFocus={() => setShowSuggestions(addressSuggestions.length > 0)}
              onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
              placeholder="12 rue de la Paix, 75002 Paris"
              autoComplete="off"
            />
          </Field>
          {showSuggestions && (
            <ul className="absolute z-10 mt-1 w-full overflow-hidden rounded-lg border border-night-600 bg-night-800 shadow-lg">
              {addressSuggestions.map((s) => (
                <li key={s.label}>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => selectAddress(s)}
                    className="block w-full px-3 py-2 text-left text-sm text-mist-300 hover:bg-night-700 hover:text-white"
                  >
                    {s.label}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-mist-400">
            Photo de couverture
          </label>
          <p className="mb-2 text-xs text-mist-500">
            Dépose une image depuis ton ordinateur.
          </p>

          <div className="flex items-center gap-3">
            {fields.photo_url && (
              <img
                src={fields.photo_url}
                alt="Aperçu"
                className="h-14 w-20 rounded-lg object-cover"
              />
            )}
            <label className="cursor-pointer rounded-lg border border-night-600 bg-night-800 px-3 py-2 text-xs font-medium text-mist-300 transition hover:border-porch-500/40 hover:text-white">
              {uploadingPhoto
                ? "Envoi..."
                : fields.photo_url
                ? "Changer la photo"
                : "Choisir un fichier"}
              <input
                type="file"
                accept="image/*"
                onChange={handlePhotoUpload}
                disabled={uploadingPhoto}
                className="hidden"
              />
            </label>
          </div>
          {photoError && <p className="mt-2 text-xs text-warn">{photoError}</p>}

          {showPhotoUrlInput ? (
            <div className="mt-3">
              <Field
                label="Lien externe (Airbnb, Imgur...)"
                hint="À utiliser plutôt qu'un dépôt de fichier — cette adresse reste visible telle quelle."
              >
                <input
                  type="url"
                  value={fields.photo_url}
                  onChange={set("photo_url")}
                  placeholder="https://…/photo.jpg"
                />
              </Field>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowPhotoUrlInput(true)}
              className="mt-2 text-xs text-mist-500 underline decoration-night-600 underline-offset-4 hover:text-mist-300"
            >
              Utiliser un lien externe à la place
            </button>
          )}
        </div>
      </Section>

      {/* Section : Personnalisation du livret public */}
      <Section title="🎨 Personnalisation du livret">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-mist-400">
            Logo
          </label>
          <p className="mb-2 text-xs text-mist-500">
            Affiché en haut de la page du livret consultée par le voyageur.
          </p>
          <div className="flex items-center gap-3">
            {fields.brand_logo_url && (
              <img
                src={fields.brand_logo_url}
                alt="Aperçu du logo"
                className="h-14 w-14 rounded-lg border border-night-600 object-contain bg-night-950 p-1"
              />
            )}
            <label className="cursor-pointer rounded-lg border border-night-600 bg-night-800 px-3 py-2 text-xs font-medium text-mist-300 transition hover:border-porch-500/40 hover:text-white">
              {uploadingLogo
                ? "Envoi..."
                : fields.brand_logo_url
                ? "Changer le logo"
                : "Choisir un fichier"}
              <input
                type="file"
                accept="image/*"
                onChange={handleLogoUpload}
                disabled={uploadingLogo}
                className="hidden"
              />
            </label>
          </div>
          {logoError && <p className="mt-2 text-xs text-warn">{logoError}</p>}
        </div>

        <Field
          label="Couleur d'accent"
          hint="Utilisée pour le bouton WhatsApp et les titres de section sur la page du livret."
        >
          <div className="flex items-center gap-3">
            <input
              type="color"
              value={fields.brand_color || "#E8A33D"}
              onChange={set("brand_color")}
              className="h-10 w-14 cursor-pointer rounded-lg border border-night-600 bg-night-800 p-1"
            />
            {fields.brand_color && (
              <button
                type="button"
                onClick={() => setFields((prev) => ({ ...prev, brand_color: "" }))}
                className="text-xs text-mist-500 underline decoration-night-600 underline-offset-4 hover:text-mist-300"
              >
                Revenir à la couleur par défaut
              </button>
            )}
          </div>
        </Field>
      </Section>

      {/* Section : Arrivée / Départ */}
      <Section title="🕐 Arrivée & départ">
        <div className="grid grid-cols-2 gap-4">
          <Field label="Heure d'arrivée">
            <input
              type="text"
              value={fields.checkin_heure}
              onChange={set("checkin_heure")}
              placeholder="15h"
            />
          </Field>
          <Field label="Heure de départ">
            <input
              type="text"
              value={fields.checkout_heure}
              onChange={set("checkout_heure")}
              placeholder="11h"
            />
          </Field>
        </div>
        <Field
          label="Instructions d'arrivée"
          hint="Itinéraire, où se garer en arrivant, comment récupérer les clés… LÉO les transmettra au voyageur."
        >
          <textarea
            rows={4}
            value={fields.instructions_arrivee}
            onChange={set("instructions_arrivee")}
            placeholder="En arrivant, prenez la deuxième rue à droite après la boulangerie. La boîte à clés se trouve à côté de la porte d'entrée…"
          />
        </Field>
      </Section>

      {/* Section : Accès */}
      <Section title="🔑 Accès & Wi-Fi">
        <Field label="Code d'accès / boîte à clés">
          <input
            type="text"
            value={fields.code_acces}
            onChange={set("code_acces")}
            placeholder="1234"
          />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Nom du réseau Wi-Fi">
            <input
              type="text"
              value={fields.wifi_nom}
              onChange={set("wifi_nom")}
              placeholder="Livebox_BF88"
            />
          </Field>
          <Field label="Mot de passe Wi-Fi">
            <input
              type="text"
              value={fields.wifi_code}
              onChange={set("wifi_code")}
              placeholder="azzevlk,gg20v"
            />
          </Field>
        </div>
      </Section>

      {/* Section : Stationnement */}
      <Section title="🚗 Stationnement">
        <Field label="Informations parking">
          <textarea
            rows={3}
            value={fields.parking_info}
            onChange={set("parking_info")}
            placeholder="Sur place devant la maison, gratuit…"
          />
        </Field>
        <PhotoUploadField
          label="Photo preuve du parking"
          hint="LÉO pourra partager ce lien aux voyageurs qui demandent où se garer."
          value={fields.parking_photo_url}
          onChange={(url) => {
            setFields((prev) => ({ ...prev, parking_photo_url: url }));
            setSaved(false);
          }}
          userId={userId}
          propertyId={propertyId}
          fileSuffix="parking"
        />
      </Section>

      {/* Section : Équipements */}
      <Section title="🏠 Équipements">
        <Field label="Liste des équipements disponibles">
          <textarea
            rows={5}
            value={fields.equipements}
            onChange={set("equipements")}
            placeholder="Lave-linge, sèche-linge, poêle à bois, TV…"
          />
        </Field>
        <PhotoUploadField
          label="Photo des équipements"
          hint="LÉO pourra partager ce lien aux voyageurs qui demandent une preuve visuelle des équipements."
          value={fields.equipements_photo_url}
          onChange={(url) => {
            setFields((prev) => ({ ...prev, equipements_photo_url: url }));
            setSaved(false);
          }}
          userId={userId}
          propertyId={propertyId}
          fileSuffix="equipements"
        />
      </Section>

      {/* Section : Règles */}
      <Section title="📋 Règles de la maison">
        <Field label="Règles à respecter">
          <textarea
            rows={5}
            value={fields.regles_maison}
            onChange={set("regles_maison")}
            placeholder="Ordures à jeter à la fin du séjour…"
          />
        </Field>
      </Section>

      {/* Section : Recommandations */}
      <Section title="⭐ À proximité">
        <Field
          label="Recommandations locales"
          hint="Restaurants, activités, bonnes adresses — LÉO les citera dans ses réponses."
        >
          <textarea
            rows={5}
            value={fields.recommandations}
            onChange={set("recommandations")}
            placeholder="Bistrot Paul Bert (cuisine française traditionnelle), Marché d'Aligre (marché couvert et brocante le matin)…"
          />
        </Field>
      </Section>

      {/* Section : Contact urgence */}
      <Section title="🚨 Contact d'urgence">
        <Field label="Numéro ou contact en cas d'urgence">
          <input
            type="text"
            value={fields.contact_urgence}
            onChange={set("contact_urgence")}
            placeholder="0612345678"
          />
        </Field>
      </Section>

      {/* Bouton bas de page */}
      <div className="flex justify-end border-t border-night-700 pt-6">
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-porch-500 px-6 py-3 text-sm font-semibold text-white transition hover:bg-porch-600 disabled:opacity-60"
        >
          {saving ? "Enregistrement…" : saved ? "✓ Enregistré" : "Enregistrer les modifications"}
        </button>
      </div>
    </form>
  );
}

/* ── Composants internes ── */

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-night-700 bg-night-900 p-6">
      <h3 className="mb-5 text-sm font-semibold text-white">{title}</h3>
      <div className="space-y-4">{children}</div>
    </div>
  );
}

function PhotoUploadField({
  label,
  hint,
  value,
  onChange,
  userId,
  propertyId,
  fileSuffix,
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (url: string) => void;
  userId: string;
  propertyId: string;
  fileSuffix: string;
}) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // permet de re-sélectionner le même fichier ensuite
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setError("Merci de choisir un fichier image (jpeg, png...).");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Image trop lourde (5 Mo max).");
      return;
    }

    setUploading(true);
    setError("");

    try {
      const supabase = createClient();
      const extension = file.name.split(".").pop() || "jpg";
      const path = `${userId}/${propertyId}/${fileSuffix}.${extension}`;

      const { error: uploadError } = await supabase.storage
        .from("logement-photos")
        .upload(path, file, { upsert: true, cacheControl: "3600" });

      if (uploadError) {
        setError("Échec de l'envoi. Réessaie.");
        return;
      }

      const {
        data: { publicUrl },
      } = supabase.storage.from("logement-photos").getPublicUrl(path);

      // Évite que le navigateur affiche une version mise en cache de
      // l'ancienne image après un remplacement (même chemin de fichier).
      onChange(`${publicUrl}?t=${Date.now()}`);
    } finally {
      setUploading(false);
    }
  }

  return (
    <div>
      <label className="mb-1.5 block text-xs font-medium text-mist-400">
        {label}
      </label>
      {hint && <p className="mb-2 text-xs text-mist-500">{hint}</p>}
      <div className="flex items-center gap-3">
        {value && (
          <img
            src={value}
            alt="Aperçu"
            className="h-14 w-20 rounded-lg object-cover"
          />
        )}
        <label className="cursor-pointer rounded-lg border border-night-600 bg-night-800 px-3 py-2 text-xs font-medium text-mist-300 transition hover:border-porch-500/40 hover:text-white">
          {uploading ? "Envoi..." : value ? "Changer l'image" : "Déposer une image"}
          <input
            type="file"
            accept="image/*"
            onChange={handleUpload}
            disabled={uploading}
            className="hidden"
          />
        </label>
      </div>
      {error && <p className="mt-2 text-xs text-warn">{error}</p>}
    </div>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactElement;
}) {
  const child = children as React.ReactElement<React.HTMLAttributes<HTMLElement>>;
  const styledChild = {
    ...child,
    props: {
      ...child.props,
      className:
        "w-full rounded-lg border border-night-600 bg-night-800 px-3 py-2.5 text-sm text-white placeholder:text-mist-500 focus:border-porch-500 focus:outline-none font-mono resize-none",
    },
  };

  return (
    <div>
      <label className="mb-1.5 block text-xs font-medium text-mist-400">
        {label}
      </label>
      {hint && <p className="mb-2 text-xs text-mist-500">{hint}</p>}
      {styledChild}
    </div>
  );
}
