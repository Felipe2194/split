<div align="center">

<img src="public/icon-192.png" width="88" alt="Split" />

# Split

**Split bills without the math.**

Add what everyone spent and Split tells you who pays whom. No sign-up, no servers, no ads.

[**Try Split →**](https://split-hwkg4u.amplify.app) &nbsp;·&nbsp; [Español](README.md)

<img src="docs/preview-en.png" alt="Split screens: welcome, expense list, bubbles splitting a bill and the per-outing summary" />

</div>

## That simple

1. **Add the bill.** Who paid and how much: “the lake house, $480”.
2. **Bring in who is sharing.** Drag your friends into the bubble and tap each one to note what they put in: Lucy $100 on drinks, Max $160 on the BBQ.
3. **Done.** Split shares the total evenly, tells you who pays whom (everyone pays whoever put in the most, and they pass on the rest) and writes the message for your group chat.

There are no accounts or passwords. The only thing it asks the first time is your name, to sign the messages you send.

## What it does

- **Bubbles that split.** The bill is a bubble; drag each friend in and the total is shared live, with a liquid effect. Pull someone out and the bubble stretches and lets go.
- **Many payers, one bill.** Each person can have their own expenses inside the same outing (BBQ, drinks, gas…), and the split accounts for all of them.
- **Who pays whom.** For each outing and for the whole group: everyone who owes pays their whole part to whoever put in the most, and if someone else also put in extra, that person passes them the difference. Nobody who owes pays two people.
- **A message ready for the group.** One tap opens WhatsApp (or any app) with the details: what everyone put in and how much each one sends to whom. Send the overall balance or one outing on its own.
- **Balances with everyone.** What you are owed and what you owe, friend by friend, across all bills. Mark a transfer as done and balances update (and it can be undone).
- **Settled bills.** When an outing is paid off, mark it settled and it stops counting in balances.
- **Your whole address book.** On Android your contacts open so you can search them and pick several at once. On iPhone you import your contacts once (a .vcf file exported by the Contacts app) and then find anyone by typing. You can also add someone by hand.
- **Made for the phone.** The keyboard does not push the screen around, amounts get thousands separators as you type (100,000) and everything works with one hand.

## Install it on your phone

Split is an installable web app: no App Store or Google Play needed. Add it from the browser and it gets its own icon, opens full screen and works offline.

| iPhone (Safari) | Android (Chrome) |
| --- | --- |
| Open [split-hwkg4u.amplify.app](https://split-hwkg4u.amplify.app), tap **Share**, then **Add to Home Screen**. | Open [split-hwkg4u.amplify.app](https://split-hwkg4u.amplify.app) and tap **Install** on the app's banner (or menu ⋮ → **Install app**). |

## Speaks your language

Split adapts to the phone's language and country on its own:

- **Language:** Spanish (Rioplatense), English or Portuguese. Any other language gets English.
- **Currency:** the phone's country currency: pesos in Argentina, reais in Brazil, euros in Spain, dollars in the US, pounds in the UK, and so on.
- **Numbers and dates:** written the local way (`100,000` in the US, `100.000` in Argentina).

## Your data stays yours

Everything is stored **only on your phone** (in the browser's storage). Split has no server and no accounts, and it never sends your data anywhere: not your expenses, not your friends, not your contacts. Clearing the browser's data or uninstalling the app deletes everything.

## How it adds up

- A bill's total is the sum of what everyone put in. It is split evenly in whole units; any leftover goes to whoever paid first, so the shares always add up exactly.
- For each person: **what they put in − their share**. Positive, they get money back; negative, they pay.
- Every transfer goes to whoever is owed the most, who then passes each of the others who put in extra what they are owed. So each person who owes makes a single transfer, and the ones who put in extra settle among themselves (`src/settle.ts`, tested in `tests/`: `npm test`).

## For developers

Built with React 19, Vite, TypeScript and Tailwind CSS 4, using components from [Liquid Glass UI](https://liquidglass.onemorethink.dev).

```bash
npm install
npm run dev          # http://localhost:5173
npm run dev:https    # HTTPS on port 5443, to try the contact picker from a phone
npm run build        # builds dist/
npm run i18n:check   # reports any text missing a translation
```

```
src/
  App.tsx          main screen: expenses, balances and friends
  SplitSheet.tsx   the bill with its bubbles, the expense editor and the summary
  AddFriend.tsx    contact picker (imported address book, system contacts or by hand)
  Welcome.tsx      welcome screen that asks for the name
  data.ts          model, shares, balances and the group message
  settle.ts        who pays whom to get everyone square
  i18n.ts          language, currency and formats from the phone
  i18n.dict.ts     English and Portuguese texts (keyed by the Spanish text)
  vcard.ts         .vcf address book reader (iPhone and Android)
  install.ts       installing on Android and iPhone
public/sw.js       service worker: installing and offline use
```

**Adding a language:** add a dictionary in `src/i18n.dict.ts` with the same keys, add the language to `LANG` (`src/i18n.ts`) and run `npm run i18n:check`.

**Deployment:** AWS Amplify Hosting publishes every change on `main` as a static site. The configuration lives in `amplify.jsonc`.

## Credits

- Interface built with [Liquid Glass UI](https://github.com/bilalgursen/liquid-glass) by Bilal Abdullah Gürşen (MIT). Its files live in `src/components/liquid-glass`, unmodified, with their license.
- The bubble-splitting idea was inspired by a concept by [@heysatya_](https://x.com/heysatya_).

## License

[MIT](LICENSE): use, copy and modify Split, for your own projects too, keeping the license notice.
