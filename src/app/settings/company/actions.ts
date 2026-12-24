"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { requireCompanyPermission } from "@/lib/companies/create-company";
import { updateCompanySettings } from "@/lib/companies/profile";
import { getDb } from "@/lib/database/client";
import { users } from "@/lib/database/schema";

const optionalText = (max: number) => z.string().trim().max(max).transform((value) => value || null);
const settingsSchema = z.object({
  ceoName: z.string().trim().min(1).max(120),
  companyName: z.string().trim().min(1).max(160),
  activity: optionalText(240),
  businessModel: optionalText(2000),
  description: optionalText(4000),
  offer: optionalText(4000),
  targetCustomers: optionalText(2000),
  salesChannels: optionalText(2000),
  objectives: optionalText(4000),
  teamInfo: optionalText(2000),
  financialInfo: optionalText(4000),
  operationalInfo: optionalText(4000),
  location: optionalText(240),
  mainChallenge: optionalText(2000),
  positioning: optionalText(2000),
  competitors: optionalText(2000),
  opportunities: optionalText(4000),
  availableBudgetAmount: z.union([z.literal(""), z.string().trim().regex(/^\d+(\.\d{1,2})?$/)]).transform((value) => value || null),
  budgetCurrency: z.string().trim().max(3).transform((value) => value.toUpperCase() || null),
  websiteUrl: z.union([z.literal(""), z.string().trim().url().max(500)]).transform((value) => value || null),
  defaultCurrency: z.string().trim().max(3).transform((value) => value.toUpperCase() || null),
  foundedYear: z.union([z.literal(""), z.coerce.number().int().min(1800).max(new Date().getFullYear())]).transform((value) => value === "" ? null : value),
});

export async function saveCompanySettings(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const access = await requireCompanyPermission(user.id, "company:write");
  if (!access.ok) redirect("/settings/company?error=forbidden");

  const parsed = settingsSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) redirect("/settings/company?error=invalid");
  const value = parsed.data;

  await getDb().update(users).set({ name: value.ceoName }).where(eq(users.id, user.id));
  await updateCompanySettings({
    companyId: access.company.id,
    name: value.companyName,
    profile: {
      activity: value.activity,
      businessModel: value.businessModel,
      description: value.description,
      offer: value.offer,
      targetCustomers: value.targetCustomers,
      salesChannels: value.salesChannels,
      objectives: value.objectives,
      teamInfo: value.teamInfo,
      financialInfo: value.financialInfo,
      operationalInfo: value.operationalInfo,
      location: value.location,
      mainChallenge: value.mainChallenge,
      positioning: value.positioning,
      competitors: value.competitors,
      opportunities: value.opportunities,
      availableBudgetAmount: value.availableBudgetAmount,
      budgetCurrency: value.budgetCurrency,
      websiteUrl: value.websiteUrl,
      defaultCurrency: value.defaultCurrency,
      foundedYear: value.foundedYear,
    },
  });

  revalidatePath("/settings/company");
  revalidatePath("/dashboard");
  redirect("/settings/company?saved=1");
}
