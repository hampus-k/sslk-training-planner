# SSLK Coachen – bakgrund för Claude

Träningsplanering för **Sundsvalls slalomklubb (SSLK)**, alpint, grupperna **U8, U10, U12, U14, U16**.
Ägaren är tränare i klubben och skriver på svenska. Appen och all text i den är på svenska; svara på svenska.

Den här filen samlar beslut och arbetssätt från utvecklingen. Teknisk beskrivning, API-tabell och
Azure-uppsättning finns i `README.md` – läs den också.

## Vad appen gör

- **Åkare** (ungdomar) ser planerade pass **utan inloggning**: `/` (gruppväljare) eller gruppadress som `/u14`
  (skiftlägesokänslig, bara den gruppens pass). Närmaste pass är förvalt; varje övning visar video inbäddat.
- **Åkare med personlig länk** (`/a/<nyckel>`, upp till 6 åkare per telefon) ser dessutom sina egna filmer
  (fliken *Mina filmer* och under passet). Det befintliga utan inloggning ska alltid fungera som förut.
- **Tränare** loggar in och planerar pass ur övningsbanken (YouTube, Instagram, metodiska banor) och mallar,
  hanterar åkare, filmer och övningar.
- Mobilen först, men ska fungera bra på dator.

## Roller

| Roll | Får |
|---|---|
| Tränare | pass, åkare och filmer i sina grupper; övningsbanken; **kategorier** |
| Gruppadmin | som tränare + hanterar tränare i sina grupper (lägga till, egna grupper, lösenord/ta bort bara för tränare som enbart har gruppadminens grupper). Inte roller, admins eller mallar |
| Admin | allt: användare, roller, **mallar** (bara admin). Admin utan grupper = alla grupper; admin med grupper är begränsad till dem för pass/åkare/filmer men har kvar adminrättigheterna |

Behörigheter kontrolleras alltid på servern (`server/src/auth.ts`, `routes.ts`, `riders.ts`); appen döljer bara knappar.

## Beslut att hålla fast vid

- **Metodiska banor** (21 st, `data/banor.json`) kommer från SSF:s Ledarguide på Kunskapsarenan. Bilderna
  **länkas** från `cms.kunskapsarenan.se` med källhänvisning – kopiera dem inte in i repot (kräver SSF:s tillstånd).
  Banor visas bara under filtret *Metodiska banor*.
- **Övningsbeskrivningar** läggs in för hand. Ingen automatisk hämtning från YouTube (byggdes och togs bort på begäran).
- **Instagram**: bara publika inlägg/Reels via Instagrams officiella inbäddning (`instagram.com/…/embed`), laddas först vid tryck.
- **Filmer på åkare**: olistade YouTube-länkar, kopplas till åkare och/eller hela grupper, valfritt till ett pass.
  Åkarnas API får aldrig avslöja andra åkares namn. Ta bort film = direkt med *Ångra* i 10 s.
- **Åkaranalys**: stillbild ur en lokal film eller en skärmdump (aldrig ur YouTube-spelaren), med streck och kommentar.
  Bilden lagras i databasen (tabellen `images`), strecken som koordinater. Delas bara med valda åkare, aldrig hela grupper.
  Hör analysen till en film visas den under filmen hos åkaren. Appen AlpineCam skickar analyser via samma API, med strecken
  inritade i bilden eller med bara text. Den synken är enkelriktad: ändringar här kan skrivas över av AlpineCam.
- **Tävlingslik bana** (0–100 % per pass) visas bara för tränare, aldrig för åkare. Totalen per grupp viktas på
  passens längd; säsong = 1 augusti–31 juli.
- **Kategorier** är data (inte kod), med färg; alla tränare får hantera dem.
- Ingen säkerhetskopiering behövs (ägarens beslut). Säkerheten är "rimlig", inte bank-nivå.

## Arbetssätt

- **Visa förslag innan större ändringar publiceras**: bygg, ta skärmbilder (Playwright, mobil + dator) och lägg
  utkastet på en egen gren `forslag/<namn>`. Push till `main` publicerar direkt till Azure.
- Små rättningar kan pushas direkt till `main` när ägaren bett om dem.
- Innan push: `npm test` (servertester med `node --test`, apptester med vitest) och `npm run build`.
- Testa i webbläsaren lokalt:
  `SSLK_DATA=<tom mapp> PORT=8099 ADMIN_USERNAME=admin ADMIN_PASSWORD=admin1 node server/dist/server.mjs`
- Svara kort och konkret, på svenska, med vad som ändrats, hur det testats och vad ägaren behöver göra.
- Ägaren arbetar annars med C/inbyggda system – förklara webb- och Azure-saker steg för steg när det behövs.
- Be aldrig om lösenord, publiceringsprofiler eller API-nycklar i chatten; de hör hemma i Azure/GitHub-inställningar.

## Teknik i korthet

- `app/` – React 18 + Vite + TypeScript, react-router. Sidor i `app/src/pages`, delat i `app/src/lib`.
- `server/` – Node 24, `node:http` med egen router, `node:sqlite` (en tabell `docs(kind, id, data JSON)`),
  byggs med esbuild till `server/dist/server.mjs`.
- Engångsuppdateringar av data i befintlig databas görs med markörer i `meta` (se `store.ts`), aldrig genom att radera.
- Azure: App Service `sslk-pass` (Windows, iisnode), SQLite under `D:\home\data`. GitHub Actions
  (`.github/workflows/azure.yml`) testar och publicerar vid push till `main`.
