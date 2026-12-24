"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { requireCompanyPermission } from "@/lib/companies";
import { getDb } from "@/lib/database/client";
import { tasks } from "@/lib/database/schema";

const scheduleSchema = z.object({ taskId: z.string().uuid(), dueDate: z.iso.date() });

export async function scheduleTaskAction(formData: FormData) {
  const parsed = scheduleSchema.safeParse({ taskId: formData.get("taskId"), dueDate: formData.get("dueDate") });
  if (!parsed.success) redirect("/calendar?error=invalid");

  const user = await requireUser();
  const access = await requireCompanyPermission(user.id, "company:write");
  if (!access.ok) redirect("/calendar?error=forbidden");

  const dueAt = new Date(`${parsed.data.dueDate}T12:00:00.000Z`);
  await getDb().update(tasks).set({ dueAt })
    .where(and(eq(tasks.id, parsed.data.taskId), eq(tasks.companyId, access.company.id)));

  revalidatePath("/calendar");
  revalidatePath("/missions");
  redirect("/calendar?saved=1");
}
