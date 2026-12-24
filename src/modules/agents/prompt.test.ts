import { describe, expect, it } from "vitest";
import { buildAgentGreeting, buildAgentSystemPrompt, type CompanyContext } from "./prompt";
import { AGENT_DEFINITIONS } from "./definitions";

const mira = AGENT_DEFINITIONS.find((a) => a.slug === "mira")!;
const agent = {
  slug: mira.slug,
  name: mira.name,
  role: mira.role,
  department: mira.department,
  capabilities: mira.responsibilities,
};

const baseContext: CompanyContext = {
  name: "Sorci Digit",
  products: [],
};

describe("buildAgentGreeting", () => {
  it("se présente quand l'activité est connue", () => {
    const greeting = buildAgentGreeting(agent, { ...baseContext, activity: "Agence web" });
    expect(greeting).toContain("Mira");
    expect(greeting).toContain("Sorci Digit");
  });

  it("demande des infos quand l'activité est inconnue", () => {
    const greeting = buildAgentGreeting(agent, baseContext);
    expect(greeting).toContain("Je ne connais pas encore");
  });
});

describe("buildAgentSystemPrompt", () => {
  it("inclut les faits CEO et les domaines", () => {
    const prompt = buildAgentSystemPrompt(agent, {
      ...baseContext,
      facts: [{ label: "Trésorerie", value: "200 dollars" }],
    });
    expect(prompt).toContain("Trésorerie");
    expect(prompt).toContain("200 dollars");
    expect(prompt).toContain("Marketing strategy");
  });

  it("interdit l'invention de chiffres", () => {
    const prompt = buildAgentSystemPrompt(agent, baseContext);
    expect(prompt.toLowerCase()).toContain("n'invente jamais");
  });
});
