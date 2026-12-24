import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getUserCompany } from "@/lib/companies";

/** Évite d'afficher les formulaires login/signup si la session existe déjà. */
export async function redirectAuthenticatedUser(): Promise<void> {
  const user = await getCurrentUser();
  if (!user) return;
  const company = await getUserCompany(user.id);
  redirect(company ? "/dashboard" : "/onboarding");
}
