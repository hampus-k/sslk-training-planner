# SSLK Pass

Träningsplanering för Sundsvalls slalomklubb, U12–U16.

- **Åkare** öppnar appen och ser direkt nästa pass för sin grupp, med beskrivning och alla övningsvideor inbäddade. De behöver inte logga in.
- **Tränare** loggar in med användarnamn och lösenord och lägger upp pass: datum, tid, plats, grupper, en kort beskrivning och övningar ur övningsbanken. Varje övning kan få en egen text (syfte, antal åk osv.). Pass kan sparas som utkast eller publiceras.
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
3. **Miljövariabler:** under *Settings → Environment variables* i Static Web App, lägg till:
   - `STORAGE_CONNECTION_STRING` – connection string från steg 1
   - `ADMIN_USERNAME` – första admins användarnamn, t.ex. `hampus`
   - `ADMIN_PASSWORD` – första admins lösenord (används bara vid allra första inloggningen)
   - `SESSION_SECRET` – en lång slumpmässig text, minst 16 tecken. Används för att signera inloggningen; byts den loggas alla ut.
4. **Fyll övningsbanken:**
   ```bash
   cd api && npm ci
   STORAGE_CONNECTION_STRING="<connection string>" npm run seed
   ```
5. **Logga in som admin:** öppna appen, gå till *Tränare* och logga in med `ADMIN_USERNAME`/`ADMIN_PASSWORD`. Första gången skapas admin-kontot. Gå sedan till *Användare* och lägg till tränarna. Byt gärna ditt eget lösenord där också.

Därefter publiceras varje push till `main` automatiskt. Pull requests får en egen förhandsadress.

## Köra lokalt

Kräver bara [Node.js 20 eller nyare](https://nodejs.org) och git. Allt annat (lagringsemulator, Functions och SWA CLI) installeras i projektet.

```bash
git clone https://github.com/hampus-k/sslk-training-planner.git
cd sslk-training-planner
npm install
npm start
```

Öppna http://localhost:4280. Första starten fyller övningsbanken automatiskt. Det du skapar sparas i mappen `.azurite/` mellan körningar. `npm run reset` raderar det.

**Logga in lokalt:** gå till *Tränare* och logga in med `admin` / `admin`. Under *Användare* kan du lägga till fler.

Tester: `npm test`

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

## Inloggning

Tränare och admin loggar in med användarnamn och lösenord. Åkare loggar aldrig in.

- **Admin** kan allt som tränare kan, och dessutom lägga till och ta bort användare, sätta nytt lösenord och ändra roll (sidan *Användare*).
- Lösenord sparas som scrypt-hash i tabellen `Users`. Inloggningen hålls i en signerad HttpOnly-cookie i 30 dagar.
- Första admin skapas automatiskt vid första inloggningen med `ADMIN_USERNAME`/`ADMIN_PASSWORD`, men bara om det inte finns några användare alls.
- Glömt admin-lösenordet? En annan admin kan sätta ett nytt. Finns ingen annan: ta bort raden i tabellen `Users` (t.ex. med Azure Storage Explorer), så gäller `ADMIN_USERNAME`/`ADMIN_PASSWORD` igen.

## API

| Metod | Sökväg | Behörighet |
|---|---|---|
| POST | `/api/auth/login`, `/api/auth/logout` | alla |
| GET | `/api/auth/me` | alla |
| GET | `/api/sessions?group=U14`, `/api/sessions/{id}` | alla (utkast endast inloggade) |
| POST, PUT, DELETE | `/api/sessions[/{id}]` | tränare, admin |
| GET | `/api/exercises` | alla |
| POST, PUT, DELETE | `/api/exercises[/{id}]` | tränare, admin |
| GET | `/api/templates` | tränare, admin |
| GET, POST, PUT, DELETE | `/api/users[/{användarnamn}]` | admin |
