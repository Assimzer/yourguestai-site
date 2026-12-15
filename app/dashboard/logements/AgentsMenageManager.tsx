"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export type AgentMenage = {
  id: string;
  nom: string;
  telephone_whatsapp: string;
  actif: boolean;
};

export default function AgentsMenageManager({
  initialAgents,
}: {
  initialAgents: AgentMenage[];
}) {
  const router = useRouter();
  const [agents, setAgents] = useState(initialAgents);
  const [open, setOpen] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [nom, setNom] = useState("");
  const [telephone, setTelephone] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  async function createAgent(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setError("");

    const res = await fetch("/api/agents-menage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nom, telephone_whatsapp: telephone }),
    });
    const data = await res.json();

    setCreating(false);
    if (!res.ok) {
      setError(data.error ?? "Erreur inconnue");
      return;
    }

    setAgents((prev) => [...prev, data.agent]);
    setNom("");
    setTelephone("");
    setShowForm(false);
    router.refresh(); // pour que les menus deroulants des logements se mettent a jour
  }

  async function toggleActif(agent: AgentMenage) {
    const next = !agent.actif;
    setAgents((prev) =>
      prev.map((a) => (a.id === agent.id ? { ...a, actif: next } : a))
    );

    const res = await fetch("/api/agents-menage/toggle", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ agent_id: agent.id, actif: next }),
    });

    if (!res.ok) {
      setAgents((prev) =>
        prev.map((a) => (a.id === agent.id ? { ...a, actif: agent.actif } : a))
      );
    } else {
      router.refresh();
    }
  }

  return (
    <div className="rounded-2xl border border-night-600 bg-night-900 p-4">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between text-left"
      >
        <span className="text-sm font-medium text-white">
          🧹 Agents de ménage
          <span className="ml-2 text-xs font-normal text-mist-500">
            ({agents.filter((a) => a.actif).length} actif
            {agents.filter((a) => a.actif).length > 1 ? "s" : ""})
          </span>
        </span>
        <span className="text-mist-500">{open ? "▲" : "▼"}</span>
      </button>

      {open && (
        <div className="mt-4 flex flex-col gap-2">
          {agents.length === 0 && (
            <p className="text-xs text-mist-500">
              Aucun agent de ménage pour l&apos;instant.
            </p>
          )}

          {agents.map((agent) => (
            <div
              key={agent.id}
              className="flex items-center justify-between gap-3 rounded-lg border border-night-700 bg-night-950 px-3 py-2"
            >
              <div className="min-w-0">
                <p className="truncate text-sm text-white">{agent.nom}</p>
                <p className="truncate text-xs text-mist-500">
                  {agent.telephone_whatsapp}
                </p>
              </div>
              <button
                type="button"
                onClick={() => toggleActif(agent)}
                className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                  agent.actif
                    ? "border-ok/40 bg-ok/10 text-ok"
                    : "border-night-600 bg-night-800 text-mist-500"
                }`}
              >
                {agent.actif ? "Actif" : "Inactif"}
              </button>
            </div>
          ))}

          {showForm ? (
            <form onSubmit={createAgent} className="mt-2 flex flex-col gap-2">
              <input
                type="text"
                required
                value={nom}
                onChange={(e) => setNom(e.target.value)}
                placeholder="Nom (ex: Fatima)"
                className="rounded-lg border border-night-600 bg-night-800 px-3 py-2 text-sm text-white placeholder:text-mist-500"
              />
              <input
                type="tel"
                required
                value={telephone}
                onChange={(e) => setTelephone(e.target.value)}
                placeholder="Format international, ex: 33612345678"
                className="rounded-lg border border-night-600 bg-night-800 px-3 py-2 text-sm text-white placeholder:text-mist-500"
              />
              <p className="text-xs text-mist-500">
                Indicatif pays + numéro, sans espace ni « + » (ex: 33612345678
                pour la France).
              </p>
              {error && <p className="text-xs text-warn">{error}</p>}
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-lg bg-porch-500 px-4 py-2 text-xs font-semibold text-night-950 transition hover:bg-porch-400 disabled:opacity-60"
                >
                  {creating ? "Création…" : "Ajouter"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="rounded-lg border border-night-600 px-4 py-2 text-xs text-mist-400 hover:text-white"
                >
                  Annuler
                </button>
              </div>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setShowForm(true)}
              className="mt-1 self-start text-xs font-medium text-porch-400 hover:text-porch-300"
            >
              + Ajouter un agent de ménage
            </button>
          )}
        </div>
      )}
    </div>
  );
}
