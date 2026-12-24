import { getCurrentUser } from "@/lib/auth";
import { getUserCompany } from "@/lib/companies";

/** Entreprise courante de l'utilisateur connecté (null si onboarding pas encore fait). */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: "Non authentifié" }, { status: 401 });
  }
  const company = await getUserCompany(user.id);
  return Response.json({ company });
}
