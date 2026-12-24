import { Suspense, type ReactNode } from "react";
import type { Metadata } from "next";
import { WorkspaceShell } from "@/components/layout/workspace-shell";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

async function AuthGate({ children }: { children: ReactNode }) {
  return <WorkspaceShell>{children}</WorkspaceShell>;
}

export default function BoardroomLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={<div className="h-[57px] border-b border-black/[.08] dark:border-white/[.145]" />}
    >
      <AuthGate>{children}</AuthGate>
    </Suspense>
  );
}
