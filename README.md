# SaluteVault PHR - Clinical Follow-Up Calendar Reminder

MVP interattivo sviluppato con **React 19**, **TypeScript**, **Tailwind CSS** e **Lucide React** per la gestione e l'aggiunta al calendario dei promemoria di visite ed esami medici di controllo.

## Funzionalità
- 📅 **Apple Calendar / iCal (`.ics`)**: Download diretto del file standard RFC 5545, con allarme a 7 giorni (`-P7D`), timezone e line-folding (75 byte max).
- 🌐 **Google Calendar**: Apertura automatica in webmail con evento e date precompilate.
- ✉️ **Outlook Web**: Link diretto a `outlook.live.com`.
- 🏢 **Microsoft 365**: Supporto per account aziendali/istituzionali `outlook.office.com`.
- ⚡ **Anteprima Live**: Modifica istantanea dei parametri clinici e ispezione in tempo reale del codice `.ics` generato.

## Sviluppo Locale
```bash
npm install
npm run dev
```

## Build di Produzione
```bash
npm run build
```
