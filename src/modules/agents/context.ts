import { getCompanyProfile, getCompanyProducts } from "@/lib/companies/profile";
import { listCompanyFacts } from "./facts";
import type { CompanyContext } from "./prompt";

/** Charge le contexte entreprise réel (profil + produits) à fournir aux agents. */
export async function loadCompanyContext(
  companyId: string,
  companyName: string,
): Promise<CompanyContext> {
  const [profile, productRows, factRows] = await Promise.all([
    getCompanyProfile(companyId),
    getCompanyProducts(companyId),
    listCompanyFacts(companyId),
  ]);

  return {
    name: companyName,
    activity: profile?.activity ?? null,
    businessModel: profile?.businessModel ?? null,
    description: profile?.description ?? null,
    location: profile?.location ?? null,
    foundedYear: profile?.foundedYear ?? null,
    offer: profile?.offer ?? null,
    targetCustomers: profile?.targetCustomers ?? null,
    salesChannels: profile?.salesChannels ?? null,
    objectives: profile?.objectives ?? null,
    teamInfo: profile?.teamInfo ?? null,
    financialInfo: profile?.financialInfo ?? null,
    operationalInfo: profile?.operationalInfo ?? null,
    mainChallenge: profile?.mainChallenge ?? null,
    positioning: profile?.positioning ?? null,
    competitors: profile?.competitors ?? null,
    opportunities: profile?.opportunities ?? null,
    availableBudgetAmount: profile?.availableBudgetAmount ?? null,
    budgetCurrency: profile?.budgetCurrency ?? null,
    facts: factRows.map((fact) => ({ label: fact.label, value: fact.value })),
    products: productRows.map((product) => ({
      name: product.name,
      priceAmount: product.priceAmount,
      currency: product.currency,
    })),
  };
}
