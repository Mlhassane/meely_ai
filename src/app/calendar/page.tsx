import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { and, asc, eq } from "drizzle-orm";
import { CalendarDays, ChevronLeft, ChevronRight, Clock3 } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { getUserCompany } from "@/lib/companies";
import { getUserCompanyMembership } from "@/lib/companies/create-company";
import { getDb } from "@/lib/database/client";
import { agentDefinitions, companyAgents, missions, taskAssignments, tasks } from "@/lib/database/schema";
import { hasPermission } from "@/lib/permissions";
import { scheduleTaskAction } from "./actions";

export const metadata: Metadata = { title: "Calendrier de l’équipe | Meely", robots: { index: false, follow: false } };

const ACTIVE_STATUSES = ["TODO", "IN_PROGRESS", "REVIEW", "BLOCKED", "FAILED"] as const;
const STATUS_LABEL: Record<string, string> = { TODO: "À faire", IN_PROGRESS: "En cours", REVIEW: "En revue", BLOCKED: "Bloquée", FAILED: "Échouée" };
const TIME_ZONE = "Africa/Algiers";

type CalendarTask = { id: string; missionId: string; missionTitle: string; title: string; status: string; dueAt: Date | null; assignees: string[] };

function dateKey(date: Date) { return date.toISOString().slice(0, 10); }
function parseMonth(value?: string) {
  const match = value?.match(/^(\d{4})-(\d{2})$/);
  const year = Number(match?.[1]); const month = Number(match?.[2]);
  if (!match || month < 1 || month > 12 || year < 2000 || year > 2200) return new Date();
  return new Date(Date.UTC(year, month - 1, 1, 12));
}
function monthString(date: Date) { return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`; }
function shiftMonth(date: Date, amount: number) { return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + amount, 1, 12)); }
function formatDate(date: Date, options: Intl.DateTimeFormatOptions) { return new Intl.DateTimeFormat("fr-FR", { ...options, timeZone: TIME_ZONE }).format(date); }

type PageProps = { searchParams: Promise<{ month?: string; saved?: string; error?: string }> };

async function CalendarContent({ searchParams }: PageProps) {
  const [{ month: monthParam, saved, error }, user] = await Promise.all([searchParams, requireUser()]);
  const [company, membership] = await Promise.all([getUserCompany(user.id), getUserCompanyMembership(user.id)]);
  const canEdit = !!membership && hasPermission(membership.role, "company:write");
  if (!company) return <main className="mx-auto max-w-5xl px-6 py-12"><h1 className="text-3xl font-semibold">Calendrier d’équipe</h1><p className="mt-3 text-zinc-600">Crée ton entreprise pour planifier le travail des agents.</p><Link className="mt-5 inline-block underline" href="/onboarding">Configurer mon entreprise →</Link></main>;

  const currentMonth = parseMonth(monthParam);
  const firstOfMonth = new Date(Date.UTC(currentMonth.getUTCFullYear(), currentMonth.getUTCMonth(), 1, 12));
  const mondayOffset = (firstOfMonth.getUTCDay() + 6) % 7;
  const gridStart = new Date(Date.UTC(firstOfMonth.getUTCFullYear(), firstOfMonth.getUTCMonth(), 1 - mondayOffset, 12));
  const gridDays = Array.from({ length: 42 }, (_, index) => new Date(Date.UTC(gridStart.getUTCFullYear(), gridStart.getUTCMonth(), gridStart.getUTCDate() + index, 12)));
  const monthStart = new Date(Date.UTC(currentMonth.getUTCFullYear(), currentMonth.getUTCMonth(), 1, 12));
  const lastOfMonth = new Date(Date.UTC(currentMonth.getUTCFullYear(), currentMonth.getUTCMonth() + 1, 0, 12));

  const rows = await getDb().select({
    id: tasks.id, missionId: missions.id, missionTitle: missions.title, title: tasks.title,
    status: tasks.status, dueAt: tasks.dueAt, agentName: agentDefinitions.name,
  }).from(tasks)
    .innerJoin(missions, eq(tasks.missionId, missions.id))
    .leftJoin(taskAssignments, eq(taskAssignments.taskId, tasks.id))
    .leftJoin(companyAgents, and(eq(companyAgents.id, taskAssignments.companyAgentId), eq(companyAgents.companyId, company.id)))
    .leftJoin(agentDefinitions, eq(companyAgents.definitionId, agentDefinitions.id))
    .where(eq(tasks.companyId, company.id))
    .orderBy(asc(tasks.dueAt), asc(tasks.createdAt));

  const taskMap = new Map<string, CalendarTask>();
  for (const row of rows) {
    const task = taskMap.get(row.id) ?? { id: row.id, missionId: row.missionId, missionTitle: row.missionTitle, title: row.title, status: row.status, dueAt: row.dueAt, assignees: [] };
    if (row.agentName && !task.assignees.includes(row.agentName)) task.assignees.push(row.agentName);
    taskMap.set(row.id, task);
  }
  const taskList = [...taskMap.values()];
  const activeTasks = taskList.filter((task) => ACTIVE_STATUSES.includes(task.status as typeof ACTIVE_STATUSES[number]));
  const scheduled = taskList.filter((task) => task.dueAt);
  const byDay = new Map<string, CalendarTask[]>();
  for (const task of scheduled) {
    const key = dateKey(task.dueAt!);
    const list = byDay.get(key) ?? []; list.push(task); byDay.set(key, list);
  }
  const previous = monthString(shiftMonth(currentMonth, -1));
  const next = monthString(shiftMonth(currentMonth, 1));
  const prevHref = `/calendar?month=${previous}`; const nextHref = `/calendar?month=${next}`;

  return <main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div><p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-600">Organisation</p><h1 className="mt-2 flex items-center gap-3 text-3xl font-semibold tracking-tight"><CalendarDays className="size-7 text-violet-600" />Calendrier d’équipe</h1><p className="mt-2 text-sm text-zinc-600">Les tâches planifiées de tes agents et leurs échéances, rassemblées au même endroit.</p></div>
      <div className="flex items-center gap-2"><Link href={prevHref} aria-label="Mois précédent" className="rounded-lg border p-2 hover:bg-zinc-50"><ChevronLeft className="size-4" /></Link><span className="min-w-36 text-center font-medium capitalize">{formatDate(currentMonth, { month: "long", year: "numeric" })}</span><Link href={nextHref} aria-label="Mois suivant" className="rounded-lg border p-2 hover:bg-zinc-50"><ChevronRight className="size-4" /></Link></div>
    </header>
    {saved ? <p role="status" className="mt-5 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">L’échéance a été enregistrée dans le calendrier.</p> : null}
    {error ? <p role="alert" className="mt-5 rounded-xl bg-red-50 p-3 text-sm text-red-900">La tâche ou la date est invalide, ou tu n’as pas les droits pour la modifier.</p> : null}

    <section className="mt-7 overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
      <div className="grid grid-cols-7 border-b bg-zinc-50 text-center text-xs font-semibold text-zinc-500">{["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"].map((day) => <div key={day} className="py-3">{day}</div>)}</div>
      <div className="grid grid-cols-7">
        {gridDays.map((day) => {
          const key = dateKey(day); const entries = byDay.get(key) ?? []; const inMonth = day.getUTCMonth() === currentMonth.getUTCMonth();
          return <div key={key} className={`min-h-28 border-b border-r border-zinc-100 p-1.5 sm:min-h-36 sm:p-2 ${inMonth ? "bg-white" : "bg-zinc-50/70"}`}>
            <div className={`mb-1 grid size-7 place-items-center rounded-full text-xs ${inMonth ? "font-medium text-zinc-800" : "text-zinc-400"}`}>{formatDate(day, { day: "numeric" })}</div>
            <div className="space-y-1">{entries.slice(0, 3).map((task) => <Link key={task.id} href={`/missions/${task.missionId}`} title={`${task.title} · ${task.assignees.join(", ") || "Non assignée"}`} className={`block truncate rounded-md px-1.5 py-1 text-[10px] leading-4 sm:text-xs ${task.status === "COMPLETED" ? "bg-emerald-50 text-emerald-800" : "bg-violet-50 text-violet-800 hover:bg-violet-100"}`}><span className="font-semibold">{task.assignees[0] ?? "Équipe"}:</span> {task.title}</Link>)}{entries.length > 3 ? <span className="px-1 text-[10px] text-zinc-500">+{entries.length - 3} tâches</span> : null}</div>
          </div>;
        })}
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-2 border-t bg-zinc-50 px-4 py-3 text-xs text-zinc-600"><span><i className="mr-1.5 inline-block size-2 rounded-full bg-violet-400" />Tâche planifiée</span><span>{scheduled.length} planifiée(s) · {activeTasks.length} tâche(s) active(s)</span><Link href="/missions" className="font-medium text-violet-700 hover:underline">Voir les missions →</Link></div>
    </section>

    <section className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 sm:p-6"><div className="flex items-center gap-2"><Clock3 className="size-4 text-violet-600" /><h2 className="font-semibold">À planifier ou à reprogrammer</h2></div><p className="mt-1 text-sm text-zinc-500">Choisis une tâche issue d’une mission et fixe son échéance.</p>
        {activeTasks.length === 0 ? <p className="mt-5 rounded-xl bg-zinc-50 p-4 text-sm text-zinc-500">Aucune tâche active à planifier. Les tâches des nouvelles missions apparaîtront ici.</p> : canEdit ? <form action={scheduleTaskAction} className="mt-5 flex flex-col gap-3 sm:flex-row"><label className="min-w-0 flex-1 text-xs font-medium text-zinc-600">Tâche<select name="taskId" required className="mt-1 block w-full rounded-lg border border-zinc-200 bg-white px-3 py-2.5 text-sm text-zinc-900">{activeTasks.map((task) => <option key={task.id} value={task.id}>{task.assignees.length ? `${task.assignees.join(", ")} · ` : "Non assignée · "}{task.title} — {task.missionTitle}{task.dueAt ? ` (actuelle : ${dateKey(task.dueAt)})` : " (sans date)"}</option>)}</select></label><label className="text-xs font-medium text-zinc-600">Échéance<input name="dueDate" type="date" required defaultValue={activeTasks[0]?.dueAt ? dateKey(activeTasks[0].dueAt) : ""} className="mt-1 block rounded-lg border border-zinc-200 px-3 py-2.5 text-sm text-zinc-900" /></label><button className="self-end rounded-lg bg-zinc-950 px-4 py-2.5 text-sm font-semibold text-white hover:bg-zinc-800">Enregistrer</button></form> : <p className="mt-5 text-sm text-zinc-500">Seul le CEO peut planifier les échéances.</p>}
      </div>
      <aside className="rounded-2xl border border-violet-200 bg-violet-50/60 p-5"><h2 className="font-semibold text-zinc-900">Comment ça marche</h2><ol className="mt-3 space-y-2 text-sm leading-5 text-zinc-600"><li>1. Le CEO crée une mission.</li><li>2. L’orchestrateur découpe le travail et l’assigne aux agents.</li><li>3. Les échéances définies ici apparaissent au calendrier de toute l’équipe.</li></ol><Link href="/missions" className="mt-4 inline-flex rounded-lg bg-white px-3 py-2 text-sm font-medium text-violet-800 shadow-sm">Créer une mission</Link></aside>
    </section>
    <div className="sr-only">Mois affiché du {formatDate(monthStart, { dateStyle: "long" })} au {formatDate(lastOfMonth, { dateStyle: "long" })}</div>
  </main>;
}

export default function CalendarPage(props: PageProps) {
  return <Suspense fallback={<main className="mx-auto max-w-7xl px-6 py-10"><div className="h-9 w-72 animate-pulse rounded bg-zinc-200" /><div className="mt-6 h-[620px] animate-pulse rounded-2xl bg-zinc-100" /></main>}><CalendarContent {...props} /></Suspense>;
}
