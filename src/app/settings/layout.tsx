import { Suspense, type ReactNode } from "react";
import type { Metadata } from "next";
import { WorkspaceShell } from "@/components/layout/workspace-shell";

export const metadata: Metadata = { robots: { index: false, follow: false } };

async function SettingsGate({ children }: { children: ReactNode }) {
  return <WorkspaceShell>{children}</WorkspaceShell>;
}

export default function SettingsLayout({ children }: { children: ReactNode }) {
  return <Suspense fallback={<div className="h-14 border-b" />}><SettingsGate>{children}</SettingsGate></Suspense>;
}
