import { describe, expect, it } from "vitest";
import { buildOrchestrationPlan, selectAgentsForMessage } from "./engine";
import { AGENT_DEFINITIONS } from "@/modules/agents/definitions";
import type { AgentWorkspace } from "@/lib/conversations";

const agents: AgentWorkspace[] = AGENT_DEFINITIONS.map((definition) => ({
  companyAgentId: `${definition.slug}-id`,
  slug: definition.slug,
  name: definition.name,
  role: definition.role,
  department: definition.department,
  isActive: true,
  capabilities: [...definition.responsibilities],
}));

describe("selectAgentsForMessage", () => {
  it("sélectionne la finance sur « trésorerie »", () => {
    const selected = selectAgentsForMessage({
      message: "On a assez de trésorerie pour la pub ?",
      agents,
    });
    expect(selected.map((a) => a.slug)).toContain("nadiya");
  });

  it("sélectionne plusieurs agents sur plusieurs mots-clés", () => {
    const selected = selectAgentsForMessage({
      message: "préparer une campagne et vérifier le solde",
      agents,
    });
    const slugs = selected.map((a) => a.slug);
    expect(slugs).toContain("mira");
    expect(slugs).toContain("nadiya");
  });

  it("ne sélectionne rien sur un simple salut", () => {
    const selected = selectAgentsForMessage({ message: "salut", agents });
    expect(selected).toHaveLength(0);
  });

  it("ignore les agents en pause", () => {
    const withPaused = agents.map((a) =>
      a.slug === "nadiya" ? { ...a, isActive: false } : a,
    );
    const selected = selectAgentsForMessage({ message: "trésorerie", agents: withPaused });
    expect(selected.map((a) => a.slug)).not.toContain("nadiya");
  });

  it("évite les faux positifs de sous-chaînes (ex. public, république)", () => {
    const selected = selectAgentsForMessage({
      message: "Adapter notre offre au secteur public de la république",
      agents,
    });
    expect(selected.map((a) => a.slug)).not.toContain("mira");
  });

  it("sélectionne les agents nommés explicitement", () => {
    const selected = selectAgentsForMessage({
      message: "Voir avec Mira et Adam pour ce lancement",
      agents,
    });
    const slugs = selected.map((a) => a.slug);
    expect(slugs).toContain("mira");
    expect(slugs).toContain("adam");
  });
});

describe("buildOrchestrationPlan", () => {
  it("produit un plan complet quand des agents sont sélectionnés", () => {
    const plan = buildOrchestrationPlan({
      message: "lancer une campagne ads de 50 $",
      agents,
    });
    expect(plan.requiredAgents).toContain("mira");
    expect(plan.plan.length).toBeGreaterThanOrEqual(4);
    expect(plan.needsClarification).toBe(false);
    expect(plan.recommendation).toContain("Mira");
    expect(plan.recommendation).not.toContain("Aucun agent sélectionné");
    expect(plan.steps).toContain("DECISION_CONSOLIDATION");
  });

  it("demande une clarification quand aucun agent ne matche", () => {
    const plan = buildOrchestrationPlan({ message: "salut ça va ?", agents });
    expect(plan.requiredAgents).toHaveLength(0);
    expect(plan.needsClarification).toBe(true);
  });
});
