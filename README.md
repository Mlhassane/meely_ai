# Meely — AI Workforce

Application Next.js pour une équipe d'agents IA d'entreprise. Le dépôt contient aujourd'hui l'authentification, l'onboarding, les conversations d'agents, le Boardroom et les missions. Les traitements sont encore exécutés dans l'application web ; Inngest, le stockage S3 et l'indexation documentaire ne sont pas branchés.

## Prérequis

- Node.js 20 ou plus récent
- pnpm 10
- PostgreSQL avec l'extension `vector` (PostgreSQL local ou Neon)

## Démarrage local

```bash
pnpm install
cp .env.example .env.local
```

Renseigne `DATABASE_URL` et `BETTER_AUTH_SECRET` dans `.env.local`. Pour créer un secret local :

```bash
openssl rand -base64 32
```

`pnpm db:up` démarre le service Homebrew `postgresql@18` s'il est installé. Sinon, démarre PostgreSQL avec ton installation ou Docker. Crée ensuite le rôle et la base de données référencés par `DATABASE_URL` (l'exemple utilise `meely:meely` sur `localhost:5432/meely`).

Applique le schéma, charge le catalogue des agents puis lance l'application :

```bash
pnpm db:migrate
pnpm db:seed
pnpm dev
```

Ouvre [http://localhost:3000](http://localhost:3000). Groq est facultatif pour démarrer l'interface ; sans `GROQ_API_KEY`, les fonctions IA qui en dépendent affichent leur état non configuré ou utilisent leur repli déterministe. Avec une clé, l'application et les données restent locales, mais les demandes de génération sont envoyées à l'API Groq via Internet.

## Commandes

| Commande | Rôle |
|---|---|
| `pnpm dev` | Serveur de développement |
| `pnpm lint` | ESLint |
| `pnpm test` | Tests Vitest |
| `pnpm build` | Build de production Next.js |
| `pnpm db:up` / `pnpm db:down` | Démarrer / arrêter PostgreSQL Homebrew 18 |
| `pnpm db:generate` | Générer une migration Drizzle |
| `pnpm db:migrate` | Appliquer les migrations |
| `pnpm db:seed` | Charger les définitions et compétences des agents (idempotent) |
| `pnpm db:studio` | Ouvrir Drizzle Studio |

## Configuration

- `NEXT_PUBLIC_SITE_URL` : origine publique du site, utilisée pour les URLs canoniques, Open Graph et le sitemap. En production, remplace `http://localhost:3000` par le domaine HTTPS réel.
- `DATABASE_URL` : connexion PostgreSQL. Pour Neon, utilise une URL avec pooler pour l'application ; les migrations doivent utiliser l'URL directe.
- `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` : session et URL d'authentification.
- `GROQ_API_KEY`, `GROQ_MODEL` : fournisseur IA et modèle optionnel.
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` : OAuth Google pour Gmail. Déclare le callback `http://localhost:3000/api/integrations/gmail/callback` dans le client OAuth local.
- `INTEGRATION_TOKEN_ENCRYPTION_KEY` : clé base64 de 32 octets pour chiffrer les jetons Gmail (`openssl rand -base64 32`).
- Les polices utilisent les familles système ; le démarrage et le build local ne téléchargent pas de police Google.
- Inngest et S3 sont des composants prévus, mais non configurés dans la version actuelle.

### Connecteur Gmail

Depuis **Intégrations**, le CEO peut connecter Gmail, accorder la lecture aux agents choisis et ajouter séparément le droit de créer des brouillons. Les conversations explicites sur Gmail recherchent les messages récents (30 jours, cinq résultats maximum) ; un brouillon est créé seulement si la demande cible un seul résultat. Meely ne dispose d'aucune fonction d'envoi ni de suppression. Configure un client OAuth Google de type application Web et autorise le callback indiqué dans `.env.example`. Google peut demander une validation OAuth et des contrôles supplémentaires avant d'autoriser les utilisateurs hors de la liste de test.

Ne committe jamais `.env.local` ni de secrets.

## Architecture du code

- `src/app` : pages Next.js et Server Actions
- `src/lib` : accès aux données, authentification, permissions et services applicatifs
- `src/modules` : logique métier des agents, de l'orchestrateur, du Boardroom et des missions
- `src/lib/database/schema` : schéma Drizzle
- `drizzle` : migrations SQL

Les règles produit et les exigences d'architecture sont décrites dans [`AGENTS.md`](./AGENTS.md).
# meely_ai
