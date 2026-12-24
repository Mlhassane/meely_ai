import { eq } from "drizzle-orm";
import { getDb } from "../src/lib/database/client";
import { agentCapabilities, agentDefinitions } from "../src/lib/database/schema/agents";
import { AGENT_DEFINITIONS } from "../src/modules/agents/definitions";
import { loadLocalEnv } from "./load-local-env";

async function main() {
  loadLocalEnv();
  const db = getDb();
  let definitions = 0;
  let capabilities = 0;

  for (const agent of AGENT_DEFINITIONS) {
    await db
      .insert(agentDefinitions)
      .values({
        slug: agent.slug,
        name: agent.name,
        department: agent.department,
        role: agent.role,
      })
      .onConflictDoNothing({ target: agentDefinitions.slug });
    definitions += 1;

    const [definition] = await db
      .select({ id: agentDefinitions.id })
      .from(agentDefinitions)
      .where(eq(agentDefinitions.slug, agent.slug))
      .limit(1);
    if (!definition) throw new Error(`Définition introuvable après insert : ${agent.slug}`);

    for (const label of agent.responsibilities) {
      await db
        .insert(agentCapabilities)
        .values({ definitionId: definition.id, label })
        .onConflictDoNothing({
          target: [agentCapabilities.definitionId, agentCapabilities.label],
        });
      capabilities += 1;
    }
  }

  console.log(`Seed OK : ${definitions} définitions d'agents, ${capabilities} compétences (idempotent).`);
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
