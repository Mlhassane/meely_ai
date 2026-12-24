import type { ReactNode } from "react";
import { requireUser } from "@/lib/auth";
import { WorkspaceSidebar } from "./workspace-sidebar";

export async function WorkspaceShell({ children }: { children: ReactNode }) {
  const user = await requireUser();
  return (
    <div className="flex min-h-screen w-full flex-col bg-[#fafafa] lg:flex-row">
      <WorkspaceSidebar email={user.email} />
      <div className="flex min-w-0 flex-1 flex-col">{children}</div>
    </div>
  );
}
