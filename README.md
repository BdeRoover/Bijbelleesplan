# Bijbelleesplan

Gedeeld bijbelleesplan (Nieuwe Testament in een jaar) voor een groep. Statische site op GitHub Pages met Firebase (Cloud Firestore en anonieme aanmelding, gratis Spark-plan). Niemand heeft een account nodig.

## Eenmalig instellen

1. **Project.** Maak op <https://console.firebase.google.com> een project (Spark, Google Analytics niet nodig).
2. **Aanmelding.** Authentication → Sign-in method → zet **Anonymous** aan.
3. **Database.** Firestore Database → Create database, productiemodus, locatie in Europa.
4. **Regels.** Firestore → Rules: plak de inhoud van `firestore.rules` en klik **Publish**.
5. **Config.** Projectinstellingen → Jouw apps → Web-app toevoegen. Zet de waarden in `config.js` en commit dat. Ze zijn niet geheim.
6. **Groepscode.** Maak er een op je eigen computer, bijvoorbeeld met `openssl rand -hex 16`, of in de console van je browser:
   `Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')`
7. **Groep aanmaken.** Firestore → Data → Start collection `groups`, met als **Document ID** de groepscode en één veld, bijvoorbeeld `actief` = `true`.
8. **Pages.** GitHub → Settings → Pages → *Deploy from a branch*, `main`, map `/ (root)`. Voor een privérepository is een betaald GitHub-plan nodig; anders moet de repository openbaar zijn.

De uitnodigingslink is `https://<gebruiker>.github.io/<repository>/#<groepscode>`.

**Zet de groepscode nooit in de repository** (ook niet in een issue of commitbericht).

## Twee plannen

- **NT-plan:** `.../#<groepscode>`
- **Chronologisch** (hele Bijbel, 1 januari 2027 t/m 31 december 2028): `.../?plan=chrono#<groepscode>`. De lezingen staan in `plan-chrono.js`, naar het rooster van www.kaleo.nl (versie 2.0).

Maak voor elk plan een **eigen groepscode** (stap 6 en 7), anders lopen de vinkjes door elkaar.

## Toegang

- De groepscode moet minstens 20 tekens zijn en als document onder `groups` bestaan. Wie de code heeft, ziet alle deelnemers.
- Ieder wijzigt of verwijdert alleen zichzelf.
- Gedachten bij een hoofdstuk zijn zichtbaar voor de hele groep; ieder heeft er een per hoofdstuk per jaar. Iedereen kan erop reageren. Wie zijn gedachte verwijdert, verwijdert ook de reacties erop.
- Elke deelnemer krijgt een herstelcode (100 bits) om op een andere telefoon verder te gaan. Die is niet op te vragen of op te sommen.
- Een code intrekken: verwijder het document `groups/<code>`. De gegevens eronder blijven bewaard maar zijn niet meer bereikbaar.
- Als beheerder kun je in de Firebase-console alles zien en verwijderen.

## Gegevens

```
groups/{code}
  readers/{id}    name, years.y2026["1221"] = 1 of 0
  devices/{uid}   reader, key        (alleen zelf leesbaar)
  secrets/{key}   reader             (wel opzoeken, niet opsommen)
  thoughts/{id}   reader, year, day, text (max. 500), at
  replies/{id}    reader, thought, text (max. 300), at
```

De regels staan elke datum toe in de jaren 2025 t/m 2040.

## Berichten

De startpagina toont de laatste drie gedachten. `?berichten` (knop **Alle berichten**) toont ze allemaal, met de reacties. Wat nieuw is sinds je laatst keek, wordt per toestel onthouden; pushmeldingen zijn er niet.

Delen en de herstelcode staan in het menu **Instellingen** rechtsboven.

**Voor ontwikkelaars:** volg geen los document met `onSnapshot` als het ook geschreven wordt. Komt er dan een andere luisteraar bij, dan kan de SDK het als "bestaat niet" bewaren. Gebruik een zoekopdracht.

## Offline

Na één bezoek met internet opent de pagina ook zonder verbinding (`sw.js`), en afvinken werkt dan ook; de wijzigingen worden verstuurd zodra je weer verbinding hebt. De allereerste keer en het koppelen met een herstelcode vragen internet.

Wijzigingen aan `index.html` en `config.js` komen vanzelf aan. Verander je de SDK-versie, pas die dan aan in `index.html` en `sw.js` en verhoog `CACHE` in `sw.js`.

## Testen (alleen voor ontwikkeling)

Vereist Node en Java 21. De site zelf heeft geen buildstap.

```
cd test
npm install
npm test           # de Firestore-regels
npm run test:app   # de pagina in Chromium (vereist Playwright)
```

## Bron

© 2005 by Discipleship Journal. All Rights Reserved. The 5x5x5 Bible Reading Plan materials crafted by Bill Mowry. The New Testament Bible Reading Plan developed by Mark Bogart and Peter Mayberry. Nederlandse vertaling en bewerking, alleen voor niet-commercieel gebruik.
