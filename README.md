# Fammis

En webbapp (PWA) för familjen: recept, veckoplan och inköpslistor för vuxna, och
uppgifter med poäng och veckopeng för barnen. Appen läggs till på hemskärmen på
iPhone och iPad.

Byggd med React, Vite, TypeScript, Tailwind CSS och Supabase. Publiceras på
GitHub Pages.

## Kom igång lokalt

1. Installera Node.js 24.
2. Installera beroenden:
   ```bash
   npm install
   ```
3. Kopiera `.env.example` till `.env.local` och fyll i Supabase-projektets URL och
   publika nyckel (publishable key).
4. Starta utvecklingsservern:
   ```bash
   npm run dev
   ```

## Kommandon

| Kommando | Vad det gör |
|---|---|
| `npm run dev` | Startar en lokal utvecklingsserver |
| `npm run build` | Typkontroll och produktionsbygge till `dist/` |
| `npm run lint` | Kör lint (oxlint) |
| `npm run typecheck` | Kör bara typkontrollen |
| `npm run icons` | Skapar om platshållarikonerna |

## Publicering

Allt publiceras automatiskt med GitHub Actions när en ändring hamnar på `main`:

1. **Supabase deploy** kör databasmigreringar och publicerar Edge Functions.
2. **Pages deploy** bygger appen och publicerar den på GitHub Pages, men bara om
   steg 1 lyckades.

Varje pull request kontrolleras av **CI** (lint, typkontroll och bygge).

### Inställningar i GitHub-repot

| Typ | Namn |
|---|---|
| Secret | `SUPABASE_ACCESS_TOKEN` |
| Secret | `SUPABASE_DB_PASSWORD` |
| Secret | `SUPABASE_PROJECT_ID` |
| Variable | `VITE_SUPABASE_URL` |
| Variable | `VITE_SUPABASE_PUBLISHABLE_KEY` |

Under **Settings → Pages** ska källan (Source) vara **GitHub Actions**.

> Repot är offentligt. Lägg aldrig nycklar, lösenord eller personuppgifter i koden.
