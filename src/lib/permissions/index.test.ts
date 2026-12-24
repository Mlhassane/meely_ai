import { describe, expect, it } from "vitest";
import { hasPermission } from "./index";

describe("hasPermission", () => {
  it("autorise toutes les décisions critiques au rôle ceo", () => {
    expect(hasPermission("ceo", "company:write")).toBe(true);
    expect(hasPermission("ceo", "agents:write")).toBe(true);
    expect(hasPermission("ceo", "boardroom:convene")).toBe(true);
    expect(hasPermission("ceo", "approvals:decide")).toBe(true);
    expect(hasPermission("ceo", "missions:approve")).toBe(true);
  });

  it("limite admin et member sur les actions réservées au CEO", () => {
    expect(hasPermission("admin", "boardroom:convene")).toBe(true);
    expect(hasPermission("admin", "approvals:decide")).toBe(false);
    expect(hasPermission("admin", "missions:approve")).toBe(false);
    expect(hasPermission("admin", "agents:write")).toBe(false);

    expect(hasPermission("member", "missions:create")).toBe(true);
    expect(hasPermission("member", "boardroom:convene")).toBe(false);
    expect(hasPermission("member", "approvals:decide")).toBe(false);
    expect(hasPermission("member", "company:write")).toBe(false);
  });
});
