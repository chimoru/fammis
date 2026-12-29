# Fammis – byggplan för Claude Code

> Ge den här filen till Claude Code och be den följa planen **fas för fas**. Efter varje fas ska den stanna, sammanfatta vad som gjorts och vänta på godkännande innan nästa fas börjar.

---

## 1. Vad vi bygger

En webbapp (PWA) för familjen som sparas på hemskärmen på iPhone och iPad. Två huvuddelar:

1. **Mat (bara vuxna):** receptbibliotek med betyg, veckoplan för middagar och inköpslistor.
2. **Uppgifter (barn):** föräldrar ger barnen uppgifter som ger poäng. Barnet markerar en uppgift som klar och en förälder bekräftar den eller markerar "Ej utfört".

Föräldrar och barn har egna inloggningar och ser helt olika saker. Barnen delar en iPad.

---

## 2. Arbetsregler för Claude Code

- **All text i gränssnittet ska vara på svenska.** Kod, variabelnamn, tabeller och kommentarer skrivs på engelska.
- **Tidszon:** Europe/Stockholm. Veckan börjar på måndag och veckonummer följer ISO-standarden.
- **Databasändringar görs bara via migrationer** i `supabase/migrations/` med Supabase CLI. Inga manuella ändringar i dashboarden utöver de som anges i planen.
- **Varje tabell ska ha Row Level Security påslaget**, utan undantag. Skriv RLS-policyn i samma migration som tabellen.
- **Service role-nyckeln och andra hemligheter får aldrig hamna i frontend eller i repot.** De ligger bara som secrets för Edge Functions. Repot är offentligt.
- Skapa och underhåll en `CLAUDE.md` med de här reglerna och en kort beskrivning av projektets struktur.
- Bygg det enklaste som fungerar. Lägg inte till funktioner som inte står i planen.
- **Inga personuppgifter i repot.** Repot är offentligt. Skriv aldrig personuppgifter i kod, testdata, seed-data, kommentarer, commit-meddelanden, pull requests, `CLAUDE.md` eller andra filer som laddas upp till GitHub. Det gäller till exempel riktiga namn (även barnens), e-postadresser, telefonnummer, adresser, födelsedatum, bilder på familjen och PIN-koder. Använd påhittade exempel som "Förälder 1" och "Barn 1". Riktiga uppgifter läggs bara in i databasen via appen. Fråga mig om du är osäker.
- **Kontrollera innan varje commit och push** att inga personuppgifter, nycklar eller `.env`-filer följer med. `.env*` ska finnas i `.gitignore` från start.
- **Håll en statussektion i `CLAUDE.md` uppdaterad** efter varje arbetspass: vilken fas vi är i, vad som är klart, vad som återstår och viktiga beslut. Den ska bara innehålla tekniska anteckningar, inga personuppgifter.
- Avsluta varje fas med att köra `npm run build` och lint, och lista vad jag ska testa manuellt.
- **Projektet utvecklas främst lokalt i Claude Code på datorn**, men ibland från mobilen via Claude Code i molnet, som saknar direkt åtkomst till Supabase. Därför gäller:
  - All ändring av databas och Edge Functions sker via filer i repot och deployas av GitHub Actions när en ändring hamnar på `main`.
  - Varje ändring görs på en egen branch med en pull request. Pusha aldrig direkt till `main`.
  - Migrationer ska vara **framåtkompatibla**: lägg till kolumner och tabeller, och ta inte bort eller döp om något utan att först fråga mig. Databasen är skarp, det finns ingen testmiljö.
  - Skriv i varje pull request en kort sammanfattning på svenska av vad som ändrats och vad jag ska testa.

---

## 3. Teknikval

| Del | Val |
|---|---|
| Frontend | React + Vite + TypeScript |
| Styling | Tailwind CSS |
| Routing | React Router med **HashRouter** (krävs för GitHub Pages) |
| Datahämtning | TanStack Query + `@supabase/supabase-js` |
| Validering | zod |
| Datum | date-fns med svensk locale |
| PWA | `vite-plugin-pwa` med strategin `injectManifest` (egen service worker för push) |
| Backend | Supabase gratisnivå: Auth, Postgres, Edge Functions, Realtime, pg_cron |
| Hosting | GitHub Pages i ett offentligt repo, deploy via GitHub Actions |

**Miljövariabler i frontend** (som GitHub Actions-variabler, injiceras vid build):

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY` (den publika nyckeln, som är ofarlig att exponera)

---

## 4. Roller och inloggning

### Föräldrar
- Loggar in med e-post och lösenord.
- **Öppen registrering ska stängas av i Supabase.** Den första föräldern skapas manuellt i dashboarden. Den andra föräldern bjuds in från appen via en Edge Function (`invite-parent`) som använder `auth.admin.inviteUserByEmail`.
- Föräldrar har full åtkomst till allt inom sitt hushåll.

### Barn
- Ett barn är en **familjemedlem** (`members`) och behöver inte ha något konto. Det yngsta barnet finns i appen bara för att få receptbetyg.
- En förälder kan när som helst ge ett barn en inloggning med en **PIN-kod på 4 siffror**.
- Bakom kulisserna får barnet ett Supabase-konto med en påhittad e-postadress (`<member_id>@barn.fammis.invalid`) och ett slumpat starkt lösenord som aldrig visas.

### Barnens enhet (iPad-läge)
Kallas "Barnens enhet" i appen, eftersom det kan vara en iPad eller en telefon. Föräldern väljer läge när enheten görs till barnens (beslut i fas 4):

- **Ett barns enhet:** föräldern väljer vilket barn. Appen öppnas direkt på barnets sida, utan profilväljare och utan PIN-kod. Enhetstokenen är kopplad till just det barnet (`kid_devices.member_id`) och är det som skyddar. Ingen "Byt profil".
- **Delad enhet:** profilväljare och PIN-kod enligt stegen nedan.

Barnet förblir inloggat tills någon trycker på "Byt profil" eller enheten återkallas. På barnens skärmar finns ett litet, diskret hänglås för föräldrar. Det leder till inloggningen först efter en multiplikationsfråga, så att barnen inte hamnar där av misstag.

1. En förälder loggar in på enheten och väljer **"Gör till barnens enhet"** under Inställningar, och väljer läge.
2. Edge Function `kid-device-register` skapar en slumpad enhetstoken. Tokenen sparas i enhetens localStorage och som hash i tabellen `kid_devices`. Föräldern loggas sedan ut.
3. Enheten visar en **profilväljare** med barnen som har inloggning (hämtas via `kid-profiles` med enhetstoken).
4. Barnet trycker på sin profil och skriver in sin PIN-kod. `kid-login` kontrollerar enhetstoken och PIN-koden och skapar en magisk länk med `auth.admin.generateLink({ type: 'magiclink' })`. Därefter returneras `hashed_token`, och klienten loggar in med `supabase.auth.verifyOtp({ token_hash, type: 'magiclink' })`.
5. **Skydd mot gissning:** efter 5 felaktiga PIN-försök låses profilen i 5 minuter.
6. Barnet kan trycka på "Byt profil" för att komma tillbaka till profilväljaren.
7. En förälder kan återkalla en enhet under Inställningar.

---

## 5. Datamodell

Alla tabeller har `household_id` (utom rena undertabeller) samt `created_at`.

```
households          id, name
members             id, household_id, user_id (null, unique), display_name,
                    role ('parent'|'child'), avatar_emoji, color, sort_order
member_secrets      member_id (PK), pin_hash, failed_attempts, locked_until
                    → INGEN åtkomst från klienten, bara från Edge Functions
kid_devices         id, household_id, token_hash, name, member_id (null = delad), created_by,
                    last_used_at, revoked_at

recipes             id, household_id, title, source_url, servings, time_minutes,
                    steps (text[]), tags (text[]), image_path (null, sökväg i Storage),
                    status ('draft'|'published'), created_by, updated_at
recipe_ingredients  id, recipe_id, position, amount (numeric null), unit (text null),
                    name, note, group_name
recipe_ratings      recipe_id, member_id, rating (1–5), rated_by, PK(recipe_id, member_id)
pantry_staples      id, household_id, name           ← basvaror (salt, vatten, olja …)

meal_plan_entries   id, household_id, date, recipe_id (null), free_text (null),
                    servings, UNIQUE(household_id, date)   ← bara middag

shopping_lists      id, household_id, week_start (date), title
shopping_list_items id, list_id, name, amount, unit, note, checked, used_in,
                    source ('plan'|'manual'), position

tasks               id, household_id, member_id, title, emoji, points,
                    recurrence ('daily'|'weekly'|'once'),
                    weekdays (smallint[], för daily; default alla 7),
                    once_date (för once), active, created_by,
                    is_super, only_week (måndag, null = varje vecka),
                    day_part ('morning'|'day'|'after_school'|'evening')
task_instances      id, household_id, task_id, member_id, due_date,
                    status ('todo'|'pending'|'approved'|'failed'),
                    completed_at, reviewed_by, reviewed_at, points_awarded,
                    rejected_count, UNIQUE(task_id, due_date)

push_subscriptions  id, member_id, endpoint (unique), p256dh, auth, user_agent
```

**Betyg:** ett och samma system för alla. Varje familjemedlem kan ha ett betyg per recept. Föräldrar sätter sina egna betyg och sätter även barnens, oavsett om barnet har konto. Receptkortet visar de vuxnas snittbetyg plus ett betyg per barn.

**Veckouppgifter** får `due_date` = söndag i aktuell vecka. Barnet kan göra dem när som helst under veckan.

**Generering av uppgiftsinstanser:** en idempotent RPC-funktion `ensure_task_instances(week_start date)` (security definer) skapar saknade instanser för veckan. Den anropas när en vecka visas, både av barnet och av föräldern.

**Poäng:** en vy `weekly_points` med summan av `points_awarded` per medlem och ISO-vecka, för instanser med status `approved`. Poängen räknas till veckan för uppgiftens `due_date`, även om föräldern godkänner den först efter söndag.

**Veckopeng:** inställningar per barn, eftersom barnen kan ha olika belopp och mål:

```
allowance_settings  member_id (PK), weekly_amount (numeric, kr), points_goal (int),
                    active (bool), updated_by, updated_at
allowance_weeks     member_id, week_start (date), points (int),
                    amount (numeric), goal (int), reached (bool),
                    paid_at (null), paid_by (null), PK(member_id, week_start)
```

- Regeln är tröskel: når barnet `points_goal` under veckan får barnet hela `weekly_amount`, annars 0 kr.
- `allowance_weeks` är veckans **låsta resultat**. Raden skapas när föräldern stänger veckan (se 7.5), med belopp och mål som gällde då. Ändrade inställningar påverkar alltså inte gamla veckor.
- RLS: föräldrar har full åtkomst. Barn kan läsa sina egna rader i `allowance_settings` och `allowance_weeks`, men inte ändra något.

---

## 6. Säkerhet (RLS)

Skapa hjälpfunktioner (security definer, `stable`):

- `my_member_id()`
- `my_household_id()`
- `is_parent()`

**Regler:**

| Data | Förälder | Barn |
|---|---|---|
| households, members | läsa och skriva i eget hushåll | läsa namn och avatar i eget hushåll |
| member_secrets, kid_devices | ingen klientåtkomst (bara Edge Functions) | ingen |
| recipes, ingredienser, betyg, basvaror | allt | **ingenting** |
| meal_plan_entries, shopping_* | allt | **ingenting** |
| tasks | allt | läsa sina egna |
| task_instances | allt | läsa sina egna. Ändringar bara via RPC: `complete_task(id)` (todo → pending) och `undo_complete(id)` (pending → todo) |
| push_subscriptions | sina egna | sina egna |

**Föräldrarnas RPC-funktioner:**

- `approve_task(id)`: pending → approved och `points_awarded = tasks.points`
- `reject_task(id)`: pending → todo och `rejected_count + 1`

**Skriv SQL-tester** (eller ett testskript) som loggar in som barn och verifierar att recept, veckoplan och inköpslistor returnerar 0 rader.

---

## 7. Funktioner i detalj

### 7.1 Startsida
- **Förälder:** dagens middag, veckans plan i kort form, antal uppgifter som väntar på granskning (med badge), barnens poäng den här veckan och senaste inköpslistan.
- **Barn:** ingen separat startsida. Barnet kommer direkt till sin uppgiftssida.

### 7.2 Receptbibliotek (vuxna)
- Lista med sökning, filter på taggar och sortering på vuxnas betyg eller ett visst barns betyg.
- Biblioteket visas som kort med receptets bild. Recept utan bild får en neutral platshållare med emoji.
- Receptsidan visar bilden överst, ingredienser (grupperade efter `group_name`), steg, källa, tid och portioner, samt stjärnor (1–5) för varje familjemedlem som kan sättas direkt.
- Bilden kan bytas eller tas bort i formuläret (se 7.9).
- **Lägg till recept** på fyra sätt:
  1. **Skriv själv:** formulär med titel, portioner, tid, ingredienser (mängd, enhet, vara, notering, grupp), steg och taggar.
  2. **Klistra in JSON:** i det format som finns i bilaga A.
  3. **Klistra in länk:** Edge Function `import-recipe-url` hämtar sidan och läser schema.org Recipe (JSON-LD). Ingrediensraderna tolkas till mängd, enhet och vara med en enkel parser.
  4. **Hämta från Google Drive:** se 7.6.
- Alla importerade recept sparas som **utkast** och öppnas i formuläret för granskning innan de publiceras. En lista visar utkast som väntar.
- Tillåtna enheter: `st, g, kg, ml, dl, l, tsk, msk, krm, nypa, förp, burk, klyfta`. Okända enheter sparas som de är, med en varning i formuläret.

### 7.3 Veckoplan (vuxna)
- Vy för en vecka i taget (mån–sön) med veckonummer och pilar för att byta vecka.
- För varje dag väljs ett recept med en sökbar väljare som visar barnens betyg, eller så skrivs fri text in ("Rester", "Pizza ute").
- Antalet portioner per dag har receptets portioner som standard.
- Knapp: **"Skapa inköpslista"**.

### 7.4 Inköpslistor (vuxna)
- Egen flik med alla listor, den senaste överst.
- **Generering från en vecka:**
  - Skala mängder efter `dagens portioner / receptets portioner`.
  - Slå ihop rader med samma normaliserade namn (gemener, trimmat).
  - Räkna om inom samma enhetsfamilj: volym (krm = 1 ml, tsk = 5 ml, msk = 15 ml, dl, l) och vikt (g, kg). Visa resultatet i en rimlig enhet.
  - Olika familjer slås inte ihop. Till exempel blir "2 st lök" och "200 g lök" två rader.
  - Rader utan mängd listas utan mängd.
  - **Basvaror** (`pantry_staples`) läggs i en hopfälld sektion, "Basvaror – har du hemma?", längst ner.
- **Varorna sorteras efter sort** (frukt och grönt, kött och chark, mejeri och ägg, kryddor osv.) i samma ordning som i en butik. Okända varor hamnar under "Övrigt".
- En knapp till höger om varan visar **vilka recept den ska användas till**, med dag och mängd.
- Varor kan bockas av och man kan lägga till egna varor.
- **Synkas i realtid** mellan föräldrarna via Supabase Realtime.
- Basvarorna hanteras under Inställningar. Föreslå några standardvaror: salt, peppar, vatten, olja, socker.

### 7.5 Uppgifter

**Föräldervy:**
- Skapa, ändra och arkivera uppgifter per barn: titel, emoji, poäng, typ (daglig med val av veckodagar, veckovis eller en gång med datum).
- **Superuppgift:** en uppgift med en del per vald veckodag. Poängen delas ut en gång, när alla veckans delar är godkända. En missad dag eller "Ej utfört" gör att Superuppgiften misslyckas för veckan. Föräldern kan rätta en dag i efterhand.
- Uppgifter på valda dagar och veckouppdrag kan återkomma varje vecka eller gälla bara en vecka.
- Varje uppgift (utom veckouppdrag) ligger i en del av dagen: Morgon, Under dagen, Efter skolan eller Kväll.
- **"Att granska":** en lista med uppgifter i status `pending`, där varje uppgift har knapparna **Bekräfta** och **Ej utfört**.
- Föräldern kan också markera en uppgift som klar direkt å barnets vägnar, så att den godkänns med en gång.
- Poängöversikt per barn och vecka.
- **Veckopeng (Inställningar → Barn):** per barn ställs belopp (kr/vecka), antal poäng som krävs och på/av in.
- **Veckans resultat:** efter söndag visas en ruta per barn med poäng, mål och belopp, till exempel "Nådde målet: 50 kr". Föräldern trycker **"Stäng veckan"**, vilket låser resultatet i `allowance_weeks`, och sedan **"Markera som utbetald"**.
- Väntande uppgifter från veckan ska granskas innan veckan stängs. Visa en varning om det finns sådana kvar.
- Historik per barn med veckor, poäng, belopp och om beloppet är utbetalt.

**Barnvy (iPad):**
- Barnets vecka mån–sön, där dagens dag är markerad och öppen.
- Dagliga uppgifter och engångsuppgifter visas per dag, uppdelade i Morgon, Under dagen, Efter skolan och Kväll (delar utan uppgifter visas inte). Veckouppgifter ligger i en egen sektion, **"Veckans uppdrag"**, med texten "klart senast söndag".
- Barnet kan bara markera uppgifter för **i dag** (och veckouppgifter hela veckan). Tidigare dagar visas men kan inte ändras.
- Tillstånd: att göra → **väntar på mamma/pappa** (kan ångras) → **godkänd ⭐**. När en uppgift får "Ej utfört" går den tillbaka till "att göra".
- **Veckopengsmätare** högst upp: en förloppsindikator som visar "45 av 60 poäng" och "50 kr när du når målet". När målet är nått visas ett firande, till exempel "Du har klarat veckan! 50 kr ⭐".
- Poäng för uppgifter som väntar på godkännande visas som ljusare "på väg in" i mätaren, men räknas inte förrän de är godkända.
- Är veckopeng avstängd för barnet visas bara veckans poäng.
- Stora tryckytor och enkel, glad design. Den riktiga designen görs i ett senare steg, så håll komponenterna lätta att styla om.

### 7.6 Import från Google Drive
- En AI-assistent sparar recept som `.json`-filer (formatet i bilaga A) i mappen `Fammis/Recept-inkorg` på Drive. Varje recept kan ha en bild bredvid sig: en `.webp`-fil med **samma filnamn** (till exempel `recept-kinesisk-farspanna.json` och `recept-kinesisk-farspanna.webp`).
- Mappen identifieras med sitt **ID**, inte sitt namn. ID:t ligger som secret i `DRIVE_INBOX_FOLDER_ID`, så mappen kan döpas om utan att något går sönder. Undermapparna `Importerat` och `Fel` letas upp, eller skapas, inuti den mappen.
- Edge Function `drive-import` loggar in med ett **Google-tjänstekonto** (nyckeln ligger som secret) som bara har fått tillgång till den mappen. Funktionen:
  - listar `.json`-filer,
  - validerar varje fil med zod (både `group` och `grupp` accepteras),
  - letar efter bilden, i första hand den som anges i `image_file` och annars en `.webp` med samma namn som JSON-filen,
  - laddar upp bilden till Storage (se 7.9). En bild som saknas eller är trasig stoppar inte importen, receptet sparas bara utan bild,
  - sparar varje recept som utkast,
  - flyttar JSON-filen och bilden till undermappen `Importerat`, eller till `Fel` om valideringen misslyckas.
- **Bilder till recept utan bild:** alla recept som saknar bild, även egna, listas i textfilen `missing-images.txt` i inkorgsmappen, med titel, ingredienser och bildens filnamn. En AI-assistent skapar bilderna i samma mapp, och `drive-import` kopplar dem till recepten. En bild som redan finns ersätts aldrig. Fammis skriver om hela filen när ett recept sparas eller tas bort och vid varje hämtning.
- Funktionen startas med knappen **"Hämta nya recept"** under Recept. Schemalagd körning med pg_cron byggs **inte** nu, men koden ska kunna anropas från pg_cron senare.
- Skriv en steg-för-steg-guide i `docs/google-drive-setup.md`: skapa ett Google Cloud-projekt, aktivera Drive API, skapa ett tjänstekonto, dela mappen med det (som redaktör) och lägg in nyckeln samt mappens ID (`DRIVE_INBOX_FOLDER_ID`, från mappens URL) som Supabase-secrets.

### 7.7 Notiser
- Web Push med VAPID-nycklar. Den publika nyckeln ligger i frontend och den privata som secret.
- Under Inställningar finns knappen **"Aktivera notiser"**. Behörigheten måste begäras från ett användartryck, och knappen visas bara när appen körs från hemskärmen (standalone). Annars visas en instruktion om hur man lägger till appen på hemskärmen.
- En Database Webhook på `task_instances` (när status blir `pending`) anropar Edge Function `notify-parents`, som skickar push till alla föräldrars prenumerationer: "⭐ [Namn] har gjort: [uppgift]". Prenumerationer som är ogiltiga tas bort.
- **Badge på appikonen:** service workern sätter `navigator.setAppBadge(antal)` när en push tas emot. Appen uppdaterar badgen till antalet uppgifter som väntar när den öppnas och efter granskning.
- Använd `npm:web-push` i Deno. Fungerar det inte, välj ett Deno-kompatibelt alternativ och dokumentera valet.

### 7.8 PWA
- Manifest med svenskt namn, ikoner (inklusive `apple-touch-icon`), `display: standalone` och temafärg.
- iOS-metataggar för fullskärmsläge och statusfält.
- Service workern cachar appens skal så att den startar snabbt. Data hämtas alltid färskt från nätet.
- En sida, **"Installera"**, med bildinstruktioner för "Dela → Lägg till på hemskärmen".

### 7.9 Receptbilder
- Bilderna lagras i ett **privat** Storage-bucket, `recipe-images`. Sökvägen är `<household_id>/<recipe_id>.webp`.
- Storage-policyer: bara föräldrar i rätt hushåll får läsa, ladda upp och ta bort. Barn har ingen åtkomst.
- Bilderna visas via signerade URL:er, som cachas i TanStack Query.
- Standardformat: **WebP, 1024×1280 (stående 4:5), cirka 100–120 KB**. I listan visas kort med `object-cover`.
- **Manuell uppladdning** i receptformuläret: bilden väljs från kameran eller bildbiblioteket, beskärs till 4:5 och skalas om till 1024×1280 WebP i webbläsaren (canvas) innan den laddas upp. Det gör att iPhone-bilder på flera MB aldrig sparas som de är.
- Bilder från Drive som inte är 4:5 eller är större än 300 KB används ändå, men komprimeras inte om på servern.
- När ett recept tas bort tas även bilden bort.
- Gratisnivån har 1 GB lagring, vilket räcker till flera tusen recept.

### 7.10 Håll Supabase vaket
- Gratisprojekt pausas efter ungefär en veckas inaktivitet.
- GitHub Action `keepalive.yml` körs två gånger i veckan och gör en enkel läsning mot en publik hälsokontroll (till exempel en RPC `ping()` som returnerar `true`).
- GitHub stänger av schemalagda workflows i repon utan aktivitet på 60 dagar. Lös det med en månatlig automatisk commit (till exempel en tidsstämpelfil) eller en känd keepalive-action.

---

## 8. Faser

Varje fas avslutas med build, en lista över vad som ska testas manuellt och **stopp för godkännande**.

### Fas 0 – Grund
- Vite + React + TS + Tailwind + React Router (HashRouter) + TanStack Query.
- `vite-plugin-pwa`, grundläggande manifest och ikoner (platshållare).
- Supabase CLI, mappen `supabase/` och koppling till mitt projekt (fråga mig efter projektreferensen).
- GitHub Actions-workflow för deploy till GitHub Pages, med rätt `base` för repots namn.
- **GitHub Actions-workflow för Supabase** (`supabase-deploy.yml`): vid push till `main` körs `supabase db push` (migrationer) och `supabase functions deploy`. Workflowen använder repo-secrets `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD` och `SUPABASE_PROJECT_ID`. Själva Pages-deployen ska vänta tills Supabase-jobbet har lyckats.
- Lägg till en CI-workflow som kör lint, typkontroll och build på varje pull request.
- `CLAUDE.md` och `README.md`.

### Fas 1 – Familj och föräldrar
- Tabellerna `households` och `members`, hjälpfunktionerna och RLS.
- Inloggning för föräldrar, utloggning och "glömt lösenord".
- Inställningar → Familj: lägg till, ändra och ta bort familjemedlemmar (barn utan konto).
- `invite-parent` för den andra föräldern.
- Grundläggande layout med flikar för föräldrar: Hem, Recept, Veckoplan, Inköp, Uppgifter, Inställningar.

### Fas 2 – Recept
- Recepttabellerna, betyg och basvaror.
- Bibliotek, receptsida, formulär (skriv själv) och betyg per familjemedlem.
- Receptbilder: Storage-bucket med policyer och uppladdning med beskärning och WebP-konvertering i webbläsaren.
- JSON-import genom inklistring, med utkastflöde.

### Fas 3 – Veckoplan och inköpslistor
- Veckovy, receptväljare med barnens betyg och fri text.
- Generering av inköpslista (skalning, sammanslagning, basvaror), avbockning, egna varor och realtidssynk.

### Fas 4 – Barninloggning och iPad-läge
- `member_secrets`, `kid_devices` och Edge Functions för registrering, profiler, inloggning och att skapa barninloggning.
- Profilväljare, PIN-skärm, spärr efter felaktiga försök och "Byt profil".
- Verifiera med test att ett barn inte kommer åt någon matdata.

### Fas 5 – Uppgifter och poäng
- `tasks`, `task_instances`, RPC-funktionerna och vyn `weekly_points`.
- `allowance_settings`, `allowance_weeks`, inställningar för veckopeng, att stänga veckan, utbetalning och historik.
- Föräldrarnas hantering, granskningslistan och poängöversikten.
- Barnvyn med veckan, "Veckans uppdrag" och veckopengsmätaren.

### Fas 6 – Notiser och badge
- VAPID, prenumerationer, `notify-parents`, webhooken, badge och knappen "Aktivera notiser".

### Fas 7 – Import från länk och Drive
- `import-recipe-url` (JSON-LD).
- `drive-import` och guiden `docs/google-drive-setup.md`.

### Fas 8 – Startsida och finputs
- Startsidan för föräldrar.
- Keepalive-workflow.
- Installationssidan och genomgång av tomma tillstånd, laddning och felmeddelanden på svenska.

---

## 9. Inte med nu (senare)

- Direkt import från Instagram (vi går via AI-assistenten och Drive i stället).
- AI-tolkning av recept via API.
- Den riktiga, roligare designen för barnvyn.
- Inloggning för det yngre barnet (stöds redan av datamodellen, bara att aktivera).
- Schemalagd Drive-import med pg_cron.

---

## Bilaga A – Receptformat (JSON)

Det här formatet används både för inklistrad JSON och för filer från Drive.

```json
{
  "title": "Kinesisk färspanna",
  "source_url": "https://www.coop.se/recept/kinesisk-farspanna/",
  "servings": 4,
  "time_minutes": 25,
  "ingredients": [
    { "amount": 500, "unit": "g", "name": "köttfärs", "note": null, "group": null },
    { "amount": 2, "unit": "klyfta", "name": "vitlök", "note": "rivna", "group": null },
    { "amount": 200, "unit": "g", "name": "vitkål", "note": "eller salladskål", "group": null },
    { "amount": null, "unit": null, "name": "färsk persilja", "note": null, "group": "Garnering" }
  ],
  "steps": ["Hetta upp oljan och bryn färsen.", "Tillsätt vitlök …"],
  "tags": ["vardag", "middag", "köttfärs"],
  "image_file": "recept-kinesisk-farspanna.webp"
}
```

**Valideringsregler:**

- `title` är obligatoriskt och övriga fält får vara `null` eller saknas.
- `amount` är ett tal eller `null`.
- `group` accepteras även som `grupp`.
- `image_file` är frivilligt. Det är filnamnet på en bild i samma Drive-mapp. Vid inklistrad JSON ignoreras fältet.
- Okända fält ignoreras.
- Använd det här receptet som testdata i fas 2.
