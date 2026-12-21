# Google Drive för Fammis – steg för steg

Den här guiden kopplar Fammis till en mapp på din Google Drive. Sedan kan du:

- **Hämta nya recept:** recept som en AI-assistent har sparat som `.json`-filer (med bild) i mappen läses in som utkast.
- **Spara länkar till Instagram-recept:** länken läggs till i filen `new-instagram-links.txt`, som AI-assistenten sedan gör recept av.

Det tar ungefär **15–20 minuter** och är **gratis**. Du behöver inget betalkort.

> ⚠️ **Använd ditt privata Google-konto**, samma som har din Drive. Ett jobbkonto har ofta regler som stoppar det här.

---

## Steg 1 – Skapa mapparna på Drive

1. Gå till **drive.google.com**.
2. Klicka på **+ Ny → Ny mapp** och döp den till **`Fammis`**.
3. Öppna `Fammis` och skapa en mapp inuti den: **`Recept-inkorg`**.
4. Öppna `Recept-inkorg` och skapa två mappar inuti den: **`Importerat`** och **`Fel`**.

Så här ska det se ut:

```
Fammis/
└── Recept-inkorg/
    ├── Importerat/
    ├── Fel/
    └── new-instagram-links.txt   ← skapas i steg 2
```

**Varför skapar du mapparna själv?** Google låter inte Fammis "robotkonto" skapa nya filer eller mappar i en privat Drive. Det kan bara läsa, flytta och ändra det som redan finns.

## Steg 2 – Lägg in textfilen för Instagram-länkar

Filen måste vara en **vanlig textfil**, inte ett Google-dokument.

1. Öppna **Terminal** på Macen och kör:
   ```bash
   touch ~/Desktop/new-instagram-links.txt
   ```
   Det skapar en tom fil på skrivbordet.
2. Dra filen från skrivbordet in i mappen **`Recept-inkorg`** på Drive i webbläsaren.
3. Kontrollera att filen heter exakt **`new-instagram-links.txt`**.

## Steg 3 – Skapa ett Google Cloud-projekt

1. Gå till **console.cloud.google.com** och logga in med samma Google-konto.
2. Första gången: välj land **Sverige**, godkänn villkoren och klicka på **Agree and continue**.
3. ⚠️ Om det dyker upp en ruta om **"Free trial"** eller **"Start free"**: **klicka inte** på den. Den behövs inte.
4. Klicka på projektväljaren högst upp, bredvid Google Cloud-loggan → **New project**.
5. **Project name:** `fammis` → **Create**.
6. Vänta några sekunder. Kontrollera sedan att **fammis** är valt i projektväljaren.

## Steg 4 – Slå på Google Drive API

1. Klicka på menyn **☰** uppe till vänster → **APIs & Services** → **Library**.
2. Sök på **Google Drive API** och klicka på den.
3. Klicka på **Enable**.

> Om Google ber dig lägga in betalning här har du hamnat fel. Avbryt och kontrollera att projektet **fammis** är valt.

## Steg 5 – Skapa tjänstekontot (Fammis "robotkonto")

1. **☰** → **IAM & Admin** → **Service Accounts**.
2. Klicka på **+ Create service account**.
3. **Service account name:** `fammis-drive` → **Create and continue**.
4. Under "Grant this service account access…" lägger du **inte** till någon roll. Klicka bara på **Continue** och sedan **Done**.
5. I listan ser du nu en e-postadress i stil med `fammis-drive@fammis-123456.iam.gserviceaccount.com`. **Kopiera den.** Du behöver den i steg 7.

## Steg 6 – Skapa nyckeln till tjänstekontot

1. Klicka på `fammis-drive` i listan → fliken **Keys**.
2. **Add key** → **Create new key** → välj **JSON** → **Create**.
3. En fil laddas ner till **Hämtade filer**, med ett namn som `fammis-123456-abcdef123456.json`.

> 🔒 **Filen är en hemlig nyckel.** Skicka den inte till någon, lägg den inte i projektmappen och klistra inte in den i en chatt.
>
> Om du får meddelandet *"Service account key creation is disabled"* är du inloggad med ett konto som har företagsregler. Byt till ditt privata Google-konto.

## Steg 7 – Dela mappen med tjänstekontot

1. Gå tillbaka till **drive.google.com**.
2. Högerklicka på mappen **`Recept-inkorg`** → **Dela** → **Dela**.
3. Klistra in tjänstekontots e-postadress från steg 5.
4. Välj behörigheten **Redigerare**.
5. Bocka **ur** "Meddela personer", eftersom tjänstekontot ändå inte läser mejl.
6. Klicka på **Dela** (eller **Skicka**).

Undermapparna `Importerat` och `Fel` och textfilen delas automatiskt, eftersom de ligger i mappen.

## Steg 8 – Hitta mappens ID

1. Öppna mappen **`Recept-inkorg`** på Drive.
2. Titta i adressfältet. Adressen ser ut så här:
   `https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz`
3. Allt efter `folders/` är mappens ID. I exemplet är det `1AbCdEfGhIjKlMnOpQrStUvWxYz`. Kopiera det.

Mappen identifieras med sitt ID, så du kan döpa om den senare utan att något går sönder.

## Steg 9 – Lägg in nyckeln och mappens ID i Supabase

Öppna en terminal i projektmappen (Fammis) och kör de två kommandona nedan. Byt ut texten mellan `<` och `>` mot dina egna värden.

```bash
npx supabase secrets set DRIVE_INBOX_FOLDER_ID=<mappens-id>
```

```bash
npx supabase secrets set GOOGLE_SERVICE_ACCOUNT_KEY="$(cat ~/Downloads/<nyckelfilens-namn>.json)"
```

För varje kommando:
- Kontrollera att det står **project Fammis**, inte något annat projekt.
- Flytta markeringen till **Yes** med vänsterpil och tryck på **Enter**.
- Det ska stå **"Finished supabase secrets set"**.

> 💡 **Tips:** filnamnet behöver du inte skriva helt själv. Skriv `~/Downloads/fammis` och tryck på **Tab**, så fyller terminalen i resten.

## Steg 10 – Städa bort nyckelfilen

1. Spara gärna innehållet i nyckelfilen i din **lösenordshanterare** som backup.
2. **Radera** filen från Hämtade filer och töm papperskorgen.

Behöver du en ny nyckel någon gång gör du bara om steg 6 och 9.

## Steg 11 – Testa

1. Öppna Fammis → **Recept → Importera**.
2. Tryck på **Hämta nya recept**. Det ska stå *"Inga nya recept i mappen"*.
3. Klistra in en Instagram-länk under **Klistra in länk till Instagram-recept** → **Spara**.
4. Öppna `new-instagram-links.txt` på Drive. Där ska det finnas en ny rad med datum, ditt namn och länken.

---

## Instruktion till AI-assistenten

Så här kan du be en AI-assistent med tillgång till din Drive göra recept av länkarna:

> Läs filen `Fammis/Recept-inkorg/new-instagram-links.txt` på min Google Drive. Öppna varje länk som jag inte redan har bett dig om. Skriv receptet på svenska som en JSON-fil enligt formatet nedan och spara den i `Fammis/Recept-inkorg` som `recept-<kort-namn>.json`. Om det finns en bra bild, spara den bredvid som `recept-<kort-namn>.webp` (helst stående format, ungefär 1024×1280) och skriv filnamnet i `image_file`.

Formatet (bilaga A i `PLAN.md`):

```json
{
  "title": "Kinesisk färspanna",
  "source_url": "https://…",
  "servings": 4,
  "time_minutes": 25,
  "ingredients": [
    { "amount": 500, "unit": "g", "name": "köttfärs", "note": null, "group": null }
  ],
  "steps": ["Hetta upp oljan och bryn färsen."],
  "tags": ["vardag", "middag"],
  "image_file": "recept-kinesisk-farspanna.webp"
}
```

Tillåtna enheter: `st, g, kg, ml, dl, l, tsk, msk, krm, nypa, förp, burk, klyfta`.

Tryck sedan på **Hämta nya recept** i Fammis. Recepten öppnas som utkast, och filerna flyttas till `Importerat`. Filer som inte följer formatet flyttas till `Fel`, och appen visar vad som var fel.

---

## Felsökning

| Felmeddelande i Fammis | Vad du gör |
|---|---|
| *Google Drive är inte inställt än* | Steg 9 är inte klart. Kör kommandona igen. |
| *Fammis kunde inte logga in hos Google* | Nyckeln är fel eller borttagen. Gör om steg 6 och det andra kommandot i steg 9. |
| *Fammis hittar inte Drive-mappen* | Kontrollera mappens ID (steg 8) och att mappen är delad med tjänstekontot som **Redigerare** (steg 7). |
| *Skapa undermapparna Importerat och Fel* | Steg 1, punkt 4. |
| *Filen new-instagram-links.txt finns inte* | Steg 2. Kontrollera att namnet stämmer exakt. |
| *…måste vara en vanlig textfil* | Filen har blivit ett Google-dokument. Ta bort den och gör om steg 2. |
| *Kunde inte flytta …* | Receptet är ändå importerat, och Fammis importerar det inte igen. Flytta filen till `Importerat` själv. |
