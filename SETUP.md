# Setting up Festive Planner

About 20 minutes, once. Everything here is free.

You'll use:
- **GitHub**, which hosts the app and sends the daily reminders.
- **Supabase**, a free online database that keeps both phones in sync. You can sign in to it with your GitHub account.

---

## 1. Turn on the website (GitHub Pages)

1. Open the repository on github.com and go to **Settings → Pages**.
2. Under **Build and deployment**, set **Source** to *Deploy from a branch*. Set **Branch** to *main* and the folder to */ (root)*, then press **Save**.
3. After a minute the page shows your app's address, something like
   `https://YOUR-USERNAME.github.io/festive-planner/`.

> The repository has to be **public** for free GitHub Pages. That's fine: only the app's code is public. Your events, gifts and addresses are stored in Supabase, behind your login.

## 2. Create the database (Supabase)

1. Go to **supabase.com**, then **Start your project**, and sign in with GitHub.
2. Choose **New project**:
   - Name: `festive-planner`
   - Database password: press **Generate**. You won't need it again.
   - Region: **Sydney** (the closest to NZ)
   - Then **Create new project** and wait about a minute.
3. Copy the **Project ID** from **Project Settings → General**. It looks like `abcdefghijklmnopqrst`.
4. Copy the **secret key** from **Project Settings → API Keys**. It starts with `sb_secret_…`; press the eye or copy icon. On older projects it's called the `service_role` key.
5. Create an access token: click your profile picture (top right), then **Account → Access Tokens → Generate new token**. Name it `festive setup` and copy it.

## 3. Give GitHub the two keys

In the GitHub repository, go to **Settings → Secrets and variables → Actions → New repository secret** and add:

| Name | Value |
|---|---|
| `SUPABASE_ACCESS_TOKEN` | the access token from step 2.5 |
| `SUPABASE_SERVICE_ROLE_KEY` | the secret key from step 2.4 |

Secrets stay hidden. Nobody can read them back, including you.

## 4. Run the automatic setup

1. In the repository, open the **Actions** tab. If GitHub asks, press **I understand my workflows, go ahead and enable them**.
2. Choose **Setup Supabase** on the left, then **Run workflow**.
3. Paste the **Project ID** from step 2.3 and press the green **Run workflow** button.
4. Wait for the green tick, about 2 minutes.

The setup does four things:
- creates the database tables
- creates the keys for phone notifications
- turns off public sign-ups, so only the two of you can get in
- deploys the recipe-link importer
- connects the app to the database

## 5. Create your two logins

In Supabase, go to **Authentication → Users → Add user → Create new user**.
Enter an email and password, tick **Auto Confirm User**, then press **Create user**. Do this once for each of you.

## 6. Install on your phones

Open the app address from step 1.

**Android (Chrome)**
1. Sign in.
2. Tap **⋮ → Add to Home screen** (or **Install app**).
3. Open the app from the new icon, then go to **More → Reminders & settings → Turn on reminders**.

**iPhone (Safari; needs iOS 16.4 or newer)**
1. Tap the **Share** button, then **Add to Home Screen**.
2. Open the app **from the new icon** and sign in.
3. Go to **More → Reminders & settings → Turn on reminders** and allow notifications.

> On iPhone, notifications only work when the app is opened from the Home Screen icon, not inside Safari.

## 7. Test the reminders

In GitHub, go to **Actions → Daily reminders → Run workflow → Run workflow**. Both phones should get a notification within a minute or so.

---

## How the reminders work

- A gift, card or to-do with a date starts reminding you **7 days before** that date.
- After that you get a reminder **every day** at the time set in the app (8am by default) until it's marked done.
  - A gift counts as done when it's marked *Bought*.
  - A card counts as done when it's marked *Sent*.
  - A to-do counts as done when it's ticked off.
- You also get a heads-up the day before, and on the day of, each event, with what you're bringing.
- The reminder job runs every hour on GitHub. GitHub sometimes runs scheduled jobs late, so reminders can arrive up to about an hour after the set time.

## Good to know

- **Costs:** none. Supabase's free plan and GitHub's free plan are more than enough.
- **Sleeping database:** free Supabase projects pause after a week without use. The hourly reminder job keeps yours awake.
- **Updates:** a change pushed to the repository shows up the next time the app is opened.
- **Prices** are rough NZ supermarket estimates. Change any price in the app and it's remembered for both of you.
- **Recipe links:** most recipe websites work. For YouTube, the app reads the ingredient list from the video description if there is one. If the description links to a written recipe, it offers to import that instead. A few sites block importing; for those, paste the ingredients in.
