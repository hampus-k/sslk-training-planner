# SSLK Pass

Träningsplanering för Sundsvalls slalomklubb, U12–U16.

- **Åkare** öppnar appen och ser direkt nästa pass för sin grupp, med beskrivning och alla övningsvideor inbäddade. De behöver inte logga in.
- **Tränare** loggar in och lägger upp pass: datum, tid, plats, grupper, en kort beskrivning och övningar ur övningsbanken. Varje övning kan få en egen text (syfte, antal åk osv.). Pass kan sparas som utkast eller publiceras.
- **Övningsbanken** innehåller YouTube-videorna från säsongsplaneringen och går att utöka i appen.

## Struktur

```
app/        Frontend: React + Vite + TypeScript (mobil först, fungerar på dator)
api/        Azure Functions (Node 20, TypeScript): /api/sessions, /api/exercises, /api/templates
data/       seed.json – övningsbank och passmallar importerade från Excel
scripts/    import_excel.py – läser cellkommentarerna i säsongsplaneringen
.github/    GitHub Actions: test + publicering till Azure Static Web Apps
```

Datan ligger i Azure Table Storage (tabellerna `Sessions`, `Exercises` och `Templates`).
Åkarnas gruppval sparas bara i webbläsaren. Appen lagrar inga uppgifter om barnen.

Videor bäddas in via `youtube-nocookie.com` och laddas först när man trycker på dem.

## Publicera på Azure (första gången)

1. **Lagringskonto:** skapa ett Storage account (Standard, LRS) i Azure-portalen. Kopiera dess *Connection string* under *Access keys*.
2. **Static Web App:** skapa en Static Web App (gratisnivån räcker).
   - Välj GitHub som källa och peka ut detta repo och grenen `main`.
   - Build presets: *Custom*, App location `app`, Api location `api`, Output location `dist`.

   Azure lägger då till secret-värdet `AZURE_STATIC_WEB_APPS_API_TOKEN` i repot. Det finns redan ett workflow här (`.github/workflows/azure-static-web-apps.yml`), så ta bort det extra workflow som Azure skapar.
3. **Miljövariabel:** under *Settings → Environment variables* i Static Web App, lägg till `STORAGE_CONNECTION_STRING` med connection string från steg 1.
4. **Fyll övningsbanken:**
   ```bash
   cd api && npm ci
   STORAGE_CONNECTION_STRING="<connection string>" npm run seed
   ```
5. **Bjud in tränare:** under *Settings → Role management* i Static Web App:
   - välj *Invite*, provider Microsoft eller GitHub, tränarens e-post/användarnamn och rollen **`tranare`**,
   - skicka länken till tränaren. När de har öppnat den och loggat in kan de lägga upp pass under fliken *Tränare*.

Därefter publiceras varje push till `main` automatiskt. Pull requests får en egen förhandsadress.

## Utveckla lokalt

Kräver Node 20, [Azure Functions Core Tools v4](https://learn.microsoft.com/azure/azure-functions/functions-run-local), [Azurite](https://learn.microsoft.com/azure/storage/common/storage-use-azurite) och [SWA CLI](https://azure.github.io/static-web-apps-cli/).

```bash
npm install -g @azure/static-web-apps-cli azure-functions-core-tools@4 azurite
```

```bash
azurite --silent --location /tmp/azurite &
```

```bash
cp api/local.settings.example.json api/local.settings.json
(cd api && npm install && npm run build && STORAGE_CONNECTION_STRING=UseDevelopmentStorage=true npm run seed)
(cd app && npm install)
```

```bash
swa start sslk-pass
```

Öppna http://localhost:4280. SWA CLI emulerar inloggningen: under */tranare* väljer du *Logga in* och skriver in rollen `tranare` i formuläret.

Tester:

```bash
(cd api && npm test) && (cd app && npm test)
```

## Uppdatera övningsbanken från Excel

```bash
python3 -I scripts/import_excel.py "Säsongsplanering_U14_2026-27.xlsx" data/seed.json
```

```bash
cd api && STORAGE_CONNECTION_STRING="..." npm run seed
```

Skriptet läser Blad2:
- Övningar under rad 15 får kategori efter kolumn (fram–bak, sida–sida, upp–ned, rotation).
- Passbeskrivningar på rad 2–10 blir passmallar.
- Dubbletter slås ihop på YouTube-id.
- Google-omdirigeringslänkar packas upp.
- Kända stavfel rättas.

Seed skriver över övningar och mallar med samma id, men rör aldrig passen.

**Att göra efter första importen:** fem videor förekommer bara i passbeskrivningarna och saknar namn i arket. De heter t.ex. *Övning nr 20 i spellistan*. Ge dem namn under *Övningar → Namnge övningen*.

## API

| Metod | Sökväg | Behörighet |
|---|---|---|
| GET | `/api/sessions?group=U14` | alla (utkast endast för tränare) |
| GET | `/api/sessions/{id}` | alla (utkast endast för tränare) |
| POST, PUT, DELETE | `/api/sessions[/{id}]` | `tranare` |
| GET | `/api/exercises` | alla |
| POST, PUT, DELETE | `/api/exercises[/{id}]` | `tranare` |
| GET | `/api/templates` | `tranare` |

Behörigheten kontrolleras både i `staticwebapp.config.json` och i varje funktion.
