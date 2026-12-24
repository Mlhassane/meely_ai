import { describe, expect, it } from "vitest";
import { MISSION_TRANSITIONS } from "./lifecycle";
import { MISSION_STATUSES } from "./types";

describe("MISSION_TRANSITIONS", () => {
  it("couvre le cycle nominal complet", () => {
    expect(MISSION_TRANSITIONS.CREATED).toContain("UNDERSTANDING");
    expect(MISSION_TRANSITIONS.UNDERSTANDING).toContain("CONTEXT_RETRIEVAL");
    expect(MISSION_TRANSITIONS.CONTEXT_RETRIEVAL).toContain("PLANNING");
    expect(MISSION_TRANSITIONS.PLANNING).toContain("ASSIGNED");
    expect(MISSION_TRANSITIONS.ASSIGNED).toContain("IN_PROGRESS");
    expect(MISSION_TRANSITIONS.IN_PROGRESS).toContain("REVIEW");
    expect(MISSION_TRANSITIONS.EXECUTION).toContain("COMPLETED");
  });

  it("ne référence que des statuts connus", () => {
    const known = new Set<string>(MISSION_STATUSES);
    for (const targets of Object.values(MISSION_TRANSITIONS)) {
      for (const target of targets ?? []) {
        expect(known.has(target)).toBe(true);
      }
    }
  });

  it("permet l'annulation depuis les étapes précoces", () => {
    expect(MISSION_TRANSITIONS.CREATED).toContain("CANCELLED");
    expect(MISSION_TRANSITIONS.PLANNING).toContain("CANCELLED");
  });

  it("permet la reprise ou l'annulation depuis les états d'exception", () => {
    expect(MISSION_TRANSITIONS.NEEDS_CLARIFICATION).toContain("UNDERSTANDING");
    expect(MISSION_TRANSITIONS.NEEDS_CLARIFICATION).toContain("CANCELLED");
    expect(MISSION_TRANSITIONS.BLOCKED).toContain("IN_PROGRESS");
    expect(MISSION_TRANSITIONS.BLOCKED).toContain("CANCELLED");
    expect(MISSION_TRANSITIONS.FAILED).toContain("IN_PROGRESS");
  });
});
