import { timestamp } from "drizzle-orm/pg-core";

/** Horodatages standard (création + mise à jour automatique). */
export const timestamps = () => ({
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
});

/** Pour les enregistrements immuables (messages, journaux, exécutions). */
export const createdOnly = () => ({
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
