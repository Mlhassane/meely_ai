import { asc, eq } from "drizzle-orm";
import { getDb, type Database } from "@/lib/database/client";
import { companies, companyProfiles, products } from "@/lib/database/schema/index";

/**
 * Persistance de l'onboarding progressif (agent.md §8) :
 * chaque étape est sauvegardée en base dès sa validation — le wizard est reprenable,
 * et un champ laissé vide reste null (on n'invente jamais l'information manquante).
 */
export interface OnboardingProductInput {
  name: string;
  description?: string;
  priceAmount?: string;
  currency?: string;
}

export interface OnboardingStepValues {
  name?: string;
  activity?: string;
  businessModel?: string;
  description?: string;
  offer?: string;
  products?: OnboardingProductInput[];
  targetCustomers?: string;
  salesChannels?: string;
  objectives?: string;
  teamInfo?: string;
  financialInfo?: string;
  operationalInfo?: string;
  location?: string;
  foundedYear?: number | null;
  mainChallenge?: string;
}

export type CompanyProfileRow = typeof companyProfiles.$inferSelect;

function clean(value: string | undefined): string | null | undefined {
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

export async function getCompanyProfile(
  companyId: string,
): Promise<CompanyProfileRow | null> {
  const [row] = await getDb()
    .select()
    .from(companyProfiles)
    .where(eq(companyProfiles.companyId, companyId))
    .limit(1);
  return row ?? null;
}

export async function getCompanyProducts(companyId: string) {
  return getDb()
    .select()
    .from(products)
    .where(eq(products.companyId, companyId))
    .orderBy(asc(products.createdAt));
}

export interface ProfileCompletion {
  filled: number;
  total: number;
  percent: number;
}

/** 9 critères de complétion (les infos financières/opérationnelles restent optionnelles, jamais comptées). */
export function computeCompletion(input: {
  companyName: string | null;
  profile: CompanyProfileRow | null;
  productsCount: number;
}): ProfileCompletion {
  const p = input.profile;
  const criteria = [
    Boolean(input.companyName?.trim()),
    Boolean(p?.activity),
    Boolean(p?.businessModel),
    Boolean(p?.description),
    Boolean(p?.offer) || input.productsCount > 0,
    Boolean(p?.targetCustomers),
    Boolean(p?.salesChannels),
    Boolean(p?.objectives),
    Boolean(p?.teamInfo),
  ];
  const filled = criteria.filter(Boolean).length;
  return { filled, total: criteria.length, percent: Math.round((filled / criteria.length) * 100) };
}

/** Première étape incomplète (1..5), ou 6 (revue) si tout est rempli. */
export function firstIncompleteStep(input: {
  companyName: string | null;
  profile: CompanyProfileRow | null;
  productsCount: number;
}): number {
  const p = input.profile;
  if (!input.companyName?.trim() || !p?.activity) return 1;
  if (!p?.businessModel || !p?.description) return 2;
  if (!p?.offer && input.productsCount === 0) return 3;
  if (!p?.targetCustomers || !p?.salesChannels) return 4;
  if (!p?.objectives || !p?.teamInfo) return 5;
  return 6;
}

async function upsertProfile(
  tx: Database,
  companyId: string,
  fields: Partial<Omit<CompanyProfileRow, "id" | "companyId" | "createdAt" | "updatedAt">>,
) {
  // Drizzle lève "No values to set" si tout le set est undefined : on ne garde que les champs définis.
  const defined = Object.fromEntries(
    Object.entries(fields).filter(([, value]) => value !== undefined),
  ) as typeof fields;

  if (Object.keys(defined).length === 0) {
    await tx.insert(companyProfiles).values({ companyId }).onConflictDoNothing();
    return;
  }

  await tx
    .insert(companyProfiles)
    .values({ companyId, ...defined })
    .onConflictDoUpdate({ target: companyProfiles.companyId, set: defined });
}

/** Sauvegarde les champs d'UNE étape (les champs absents restent inchangés). Transactionnel. */
export async function updateProfileStep(
  companyId: string,
  step: number,
  values: OnboardingStepValues,
): Promise<void> {
  const db = getDb();

  await db.transaction(async (tx) => {
    if (step === 1) {
      const name = clean(values.name);
      if (name) {
        await tx.update(companies).set({ name }).where(eq(companies.id, companyId));
      }
      await upsertProfile(tx, companyId, { activity: clean(values.activity) });
    } else if (step === 2) {
      await upsertProfile(tx, companyId, {
        businessModel: clean(values.businessModel),
        description: clean(values.description),
        location: clean(values.location),
        mainChallenge: clean(values.mainChallenge),
        foundedYear: values.foundedYear === undefined ? undefined : values.foundedYear,
      });
    } else if (step === 3) {
      await upsertProfile(tx, companyId, { offer: clean(values.offer) });
      if (values.products !== undefined) {
        await tx.delete(products).where(eq(products.companyId, companyId));
        const rows = values.products
          .map((product) => ({
            name: product.name.trim(),
            description: clean(product.description) ?? null,
            priceAmount: clean(product.priceAmount) ?? null,
            currency: clean(product.currency) ?? null,
          }))
          .filter((product) => product.name.length > 0);
        if (rows.length > 0) {
          await tx.insert(products).values(
            rows.map((product) => ({ companyId, ...product })),
          );
        }
      }
    } else if (step === 4) {
      await upsertProfile(tx, companyId, {
        targetCustomers: clean(values.targetCustomers),
        salesChannels: clean(values.salesChannels),
      });
    } else if (step === 5) {
      await upsertProfile(tx, companyId, {
        objectives: clean(values.objectives),
        teamInfo: clean(values.teamInfo),
        financialInfo: clean(values.financialInfo),
        operationalInfo: clean(values.operationalInfo),
      });
    }
  });
}

/** Mise à jour atomique des informations modifiables depuis les paramètres CEO. */
export async function updateCompanySettings(input: {
  companyId: string;
  name: string;
  profile: Partial<Omit<CompanyProfileRow, "id" | "companyId" | "createdAt" | "updatedAt" | "onboardingCompletedAt">>;
}): Promise<void> {
  const db = getDb();
  await db.transaction(async (tx) => {
    await tx.update(companies).set({ name: input.name.trim() }).where(eq(companies.id, input.companyId));
    await upsertProfile(tx, input.companyId, { ...input.profile, updatedAt: new Date() });
  });
}

/** Valide l'onboarding : horodate la complétion (le profil reste modifiable ensuite). */
export async function finishOnboarding(companyId: string): Promise<void> {
  const db = getDb();
  await db
    .insert(companyProfiles)
    .values({ companyId, onboardingCompletedAt: new Date() })
    .onConflictDoUpdate({
      target: companyProfiles.companyId,
      set: { onboardingCompletedAt: new Date() },
    });
}
