# Fammis

En webbapp (PWA) för familjen: recept, veckoplan och inköpslistor för vuxna, och
uppgifter med poäng och veckopeng för barnen. Appen läggs till på hemskärmen på
iPhone och iPad.

Byggd med React, Vite, TypeScript, Tailwind CSS och Supabase. Publiceras på
GitHub Pages.

## Funktioner

**För vuxna**
- Startsida med dagens middag, veckans plan, uppgifter att granska, barnens poäng och senaste inköpslistan
- Receptbibliotek med bilder, sökning, taggar och betyg per familjemedlem
- Import av recept: skriv själv, klistra in JSON, länk till receptsida (JSON-LD), hämta från Google Drive och spara Instagram-länkar till Drive
- Veckoplan för middagar och inköpslistor som skapas från veckan, med realtidssynk
- Uppgifter med poäng, granskning ("Bekräfta" / "Ej utfört") och veckopeng
- Notiser och badge när ett barn har gjort en uppgift

**För barn**
- Egen sida med veckans uppgifter, "Veckans uppdrag" och veckopengsmätare
- Barnens enhet: ett barns enhet (utan PIN) eller delad enhet (profilväljare och PIN)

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
| `npm run test:db` | Kör RLS-testerna mot en Postgres i minnet |

## Publicering

Allt publiceras automatiskt med GitHub Actions när en ändring hamnar på `main`:

1. **Supabase deploy** kör databasmigreringar och publicerar Edge Functions.
2. **Pages deploy** bygger appen och publicerar den på GitHub Pages, men bara om
   steg 1 lyckades.

Varje pull request kontrolleras av **CI** (lint, typkontroll, bygge och RLS-tester).

**Keepalive** anropar Supabase två gånger i veckan, så att gratisprojektet inte pausas.

### Inställningar i GitHub-repot

| Typ | Namn |
|---|---|
| Secret | `SUPABASE_ACCESS_TOKEN` |
| Secret | `SUPABASE_DB_PASSWORD` |
| Secret | `SUPABASE_PROJECT_ID` |
| Variable | `VITE_SUPABASE_URL` |
| Variable | `VITE_SUPABASE_PUBLISHABLE_KEY` |
| Variable | `VITE_VAPID_PUBLIC_KEY` |

Under **Settings → Pages** ska källan (Source) vara **GitHub Actions**.

### Hemligheter i Supabase (Edge Functions)

Läggs in med `npx supabase secrets set`, aldrig i koden:
`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (notiser) och
`GOOGLE_SERVICE_ACCOUNT_KEY`, `DRIVE_INBOX_FOLDER_ID` (Google Drive, se
[docs/google-drive-setup.md](docs/google-drive-setup.md)).

> Repot är offentligt. Lägg aldrig nycklar, lösenord eller personuppgifter i koden.
