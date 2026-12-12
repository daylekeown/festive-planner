# 🎄 Festive Planner

A shared planner for the two of us, for Christmas and beyond. It installs on iPhone and Android from the web, with no app store.

**First time?** Follow [SETUP.md](SETUP.md).

## What it does

- **Events:** events we're going to, with the date, time, place, host, dietary needs and notes.
  - **Dishes:** paste a recipe or YouTube link and the ingredients are imported, or type them in. Scale a recipe to the number of people.
  - **Also bringing:** a checklist (wine, chilly bin, the dish to return). Any item can be sent to the shopping list.
- **Meal costs:** each dish shows an estimated cost from NZ supermarket prices.
  - Tick ingredients you already have and they come off the cost and the list.
  - Weights and volumes are turned into packs (450ml cream = 2 × 300ml).
- **Shopping list:** built from the meals you tick.
  - The same ingredient across recipes is combined.
  - Items are sorted by supermarket section, produce first. The section order can be changed to suit your store.
  - Add extra items, change the number of packs, tick things off in the store (it updates live on both phones) and share the list.
- **Gifts:** who we're buying for. Each gift goes To buy → Bought → Wrapped → Given, with a price, link and notes.
  - Budgets per person and for the year.
  - A per-person history, to answer "what did we get Mum last year?"
- **Cards:** who to send to, sent and received ticks, postal addresses, and a "they sent us one but we haven't sent ours" alert. One tap adds a card for everyone.
- **To-dos:** anything else with a date, such as ordering the ham or a birthday.
- **Reminders:** a phone notification starting a week before each date, then every day until it's done.
  - A heads-up the day before each event.
  - A **calendar** that starts at today and runs forward.

## How it's built

- Plain HTML, CSS and JavaScript (Preact + htm, kept in `js/vendor/`). There's no build step, and it's served by GitHub Pages.
- **Supabase** stores the data in one `items` table and syncs it live between phones. Signing in is required.
- The app is a PWA with offline support: the service worker in `sw.js` caches the app, and changes made offline sync when you're back online.
- `supabase/functions/import-recipe` reads recipe data published by recipe sites (schema.org) and YouTube video descriptions.
- `.github/workflows/reminders.yml` runs every hour and sends Web Push notifications (`scripts/send-reminders.mjs`).

### Try it locally

Serve the folder with any static server, for example:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000. With an empty `js/config.js`, the app runs in local-only mode and saves data in the browser.
