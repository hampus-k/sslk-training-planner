# SSLK Coachen

Träningsplanering för Sundsvalls slalomklubb, U8–U16.

- **Åkare** öppnar appen och ser direkt nästa pass för sin grupp, med beskrivning och alla övningsvideor inbäddade. Ingen inloggning.
  Gruppadresser som `/u10`, `/u12`, `/u14` och `/u16` visar bara den gruppens pass (utan gruppväljare) – bra att dela med åkarna.
- **Tränare** loggar in med användarnamn och lösenord och lägger upp pass: datum, tid, plats, grupper, kort beskrivning och övningar ur övningsbanken, med en egen text per övning. Pass kan sparas som utkast eller publiceras.
- **Gruppadmin** är tränare som dessutom hanterar tränarna i sina grupper (sidan *Användare*): lägga till tränare, ge eller ta bort sina grupper, byta lösenord och ta bort tränare som bara har gruppadminens grupper. Gruppadmin kan inte ändra roller, admins eller mallar.
- **Admin** kan dessutom lägga till och ta bort användare och tilldela tränare och admins en eller flera grupper (sidan *Användare*), samt skapa, ändra och ta bort passmallar (sidan *Mallar*, eller *Spara som mall* i passredigeraren). Alla tränare kan hantera övningarnas kategorier (*Övningar → Kategorier*): lägga till, byta namn, sortera och ta bort. Tas en kategori bort försvinner den från övningarna, men övningarna finns kvar. Varje kategori har en färg som admin kan byta.

Övningsbanken innehåller både videoövningar och Svenska Skidförbundets 21 **metodiska banor** ur
Ledarguiden (filtret *Metodiska banor*). En bana visar skiss, ålder, nivå, fokus, hur banan sätts, uppgift,
syfte och hur man utmanar. Skisserna visas direkt från Kunskapsarenan (`cms.kunskapsarenan.se`) med
källhänvisning – inga kopior av förbundets bilder ligger i repot. Parallelslalom har en egen skiss
(`app/public/banor/parallelslalom.svg`). Banorna finns i `data/banor.json` och läggs in en gång vid start,
även i en befintlig databas; banor som tagits bort kommer inte tillbaka.

Grupper: **U8, U10, U12, U14, U16**. En tränare kan bara skapa, ändra och ta bort pass där *alla* passets
grupper är tränarens egna. Passlistan visar tränarens grupper som standard (knappen *Visa alla grupper*
visar övriga pass, som då är skrivskyddade). En admin utan tilldelade grupper hanterar alla grupper; en admin med grupper hanterar pass, åkare och filmer bara i dem (men har kvar adminrättigheterna för användare och mallar). Övningsbanken är gemensam. En övning kan länka till en YouTube-video eller ett publikt Instagram-inlägg/en Reel (Instagrams officiella inbäddning, laddas först när man trycker).

I varje pass kan tränaren ange hur stor del (0–100 %) som var i **tävlingslik bana**. Procenten syns bara för inloggade tränare och admin. Överst på Tränare-sidan visas andelen per grupp för alla pass där procent är angiven, viktat på passens längd. Man väljer säsong (1 augusti–31 juli, standard är innevarande) eller alla säsonger.
- **Övningsbanken** innehåller YouTube-videorna från säsongsplaneringen och går att utöka i appen.

## Struktur

```
app/        Webbappen: React + Vite + TypeScript (mobil först, fungerar på dator)
server/     Node-server (inga ramverk): API, inloggning och webbappen. Data i SQLite (node:sqlite).
data/       seed.json – övningsbank och passmallar, fylls i automatiskt första gången
scripts/    start, utveckling, Azure-paket och import från Excel
```

Kräver **Node.js 24**. Servern har inga beroenden i drift: den buntas till en fil (`server.mjs`).

## Köra lokalt

```bash
git clone https://github.com/hampus-k/sslk-training-planner.git
cd sslk-training-planner
npm install
npm start
```

Öppna http://localhost:8080 och logga in under *Tränare* med **admin / admin**.

- Data sparas i `.data/` mellan körningar. `npm run reset` raderar den.
- `npm run dev` startar med snabb omladdning på http://localhost:5173 (för att ändra i koden).
- `npm test` kör alla tester.

## Azure (App Service, samma upplägg som psl-timing)

Appen körs som en vanlig webbapp i App Service-planen **ASP-Bytesmarknad** (Windows, B1) och sparar
sin data i en SQLite-fil under `D:\home\data`, som ligger kvar vid omstart och ny version. Inget
lagringskonto behövs.

### 1. Skapa webbappen

Portalen → **Skapa en resurs** → **Webbapp**:

| Fält | Värde |
|---|---|
| Resursgrupp | Bytesmarknad |
| Namn | `sslk-pass` (blir sslk-pass.azurewebsites.net) |
| Publicera | Kod |
| Körningsstack | Node 24 LTS |
| Operativsystem | Windows |
| Region | Samma som planen (North Europe) |
| App Service-plan | ASP-Bytesmarknad |

### 2. Inställningar

**Konfiguration → Allmänna inställningar:** Always on *På*, Plattform *64 bitar*,
SCM Basic Auth Publishing Credentials *På* (behövs för GitHub Actions). Kör en instans.

**Inställningar → Miljövariabler:**

| Namn | Värde |
|---|---|
| `ADMIN_USERNAME` | första admins användarnamn, t.ex. `hampus` |
| `ADMIN_PASSWORD` | första admins lösenord (används bara när det inte finns några användare) |
| `SESSION_SECRET` | minst 16 slumpmässiga tecken. Byts den loggas alla ut. |
| `SCM_DO_BUILD_DURING_DEPLOYMENT` | `false` (paketet är färdigbyggt) |
| `WEBSITE_NODE_DEFAULT_VERSION` | `~24` |

### 3. Publicera med GitHub Actions

1. Webbappen → **Översikt** → **Ladda ned publiceringsprofil**.
2. GitHub → repot → *Settings → Secrets and variables → Actions*:
   - **Secret** `AZURE_WEBAPP_PUBLISH_PROFILE`: hela innehållet i filen.
   - **Variable** `AZURE_WEBAPP_NAME`: `sslk-pass`.
3. *Actions* → **Test och publicering** → **Run workflow**.

Därefter publiceras varje push till `main` automatiskt (efter att testerna gått igenom).

**För hand:** `npm run package:azure` ger `release/sslk-pass-azure.zip`. Dra den till
`https://sslk-pass.scm.azurewebsites.net/ZipDeployUI`.

### 4. Logga in

Öppna `https://sslk-pass.azurewebsites.net`, gå till *Tränare* och logga in med
`ADMIN_USERNAME`/`ADMIN_PASSWORD`. Admin-kontot skapas då. Lägg till tränarna under *Användare*.

Övningsbanken (32 övningar och 9 passmallar) fylls i automatiskt vid första starten.

### Felsökning

- **Loggar:** appen → Övervakning → Loggström, eller `D:\home\site\wwwroot\iisnode\` via Kudu.
- **Glömt admin-lösenord:** en annan admin kan sätta nytt. Annars: Kudu → ta bort `D:\home\data\sslk-pass.db`
  (då försvinner även passen – ta en kopia först) eller be om hjälp att ändra i filen.

## Inloggning

- Lösenord sparas som scrypt-hash. Inloggningen hålls i en signerad HttpOnly-cookie i 30 dagar.
- Webbappen AlpineCam ligger på en annan adress (`server/src/cors.ts`). Den får inloggningen i svaret från `/api/auth/login`
  och skickar den som `Authorization: Bearer …`. Cookies tillåts aldrig därifrån.
- Användaren slås upp vid varje anrop, så en borttagen användare loggas ut direkt.
- Admin kan inte ta bort sig själv eller ta bort sin egen admin-roll.

## Uppdatera övningsbanken från Excel

```bash
python3 -I scripts/import_excel.py "Säsongsplanering_U14_2026-27.xlsx" data/seed.json
```

`seed.json` läses bara in när övningsbanken är tom. Nya övningar läggs annars enklast till i appen.

Skriptet läser cellkommentarerna i Blad2:
- Övningar under rad 15 får kategori efter kolumn (fram–bak, sida–sida, upp–ned, rotation).
- Passbeskrivningar på rad 2–10 blir passmallar.
- Dubbletter slås ihop på YouTube-id, Google-omdirigeringslänkar packas upp och kända stavfel rättas.

Fem videor finns bara i passbeskrivningarna och saknar namn (t.ex. *Övning nr 20 i spellistan*).
Ge dem namn under *Övningar → Namnge övningen*.

## API

| Metod | Sökväg | Behörighet |
|---|---|---|
| POST | `/api/auth/login`, `/api/auth/logout` | alla |
| GET | `/api/auth/me` | alla |
| GET | `/api/sessions?group=U14`, `/api/sessions/{id}` | alla (utkast bara inloggade) |
| POST, PUT, DELETE | `/api/sessions[/{id}]` | tränare och admin (egna grupper; admin utan grupper: alla) |
| GET | `/api/exercises` | alla |
| POST, PUT, DELETE | `/api/exercises[/{id}]` | tränare, admin |
| GET | `/api/templates` | tränare, admin |
| POST, PUT, DELETE | `/api/templates[/{id}]` | admin |
| GET | `/api/categories` | alla |
| POST, PUT, DELETE | `/api/categories[/{id}]` (PUT utan id = ny ordning) | tränare, gruppadmin, admin |
| GET, POST, PUT, DELETE | `/api/analyses[/{id}]` (`videoId` kopplar till en film; `image` och `height` kan utelämnas, vid PUT ligger bilden då kvar) | tränare, gruppadmin, admin (egna grupper) |
| GET | `/api/analyses/{id}/image` | valda åkare och tränare i deras grupper |
| GET | `/api/rider/analyses` | åkare med personlig länk |
| GET, POST, PUT, DELETE | `/api/users[/{användarnamn}]` | admin; gruppadmin för tränare i sina grupper |
