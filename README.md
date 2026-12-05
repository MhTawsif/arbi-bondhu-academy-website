# Arabi Bondhu Academy Website (Deployable Copy)

A standalone Node.js version of the Arabi Bondhu Academy website, mirroring the
academy Space feature for feature: public Bengali site, guardian accounts with
two-level IDs, in-site admission and fee payment, admin approval, Madhu Points
ledger with monthly leaderboards, classroom with YouTube lessons and
resume-where-stopped, and a full admin panel.

Stack: Node.js + Express, Postgres (`pg`), bcrypt password hashing
(`bcryptjs`), cookie sessions stored in Postgres. No build step.

## Run locally

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create a Postgres database and set the environment variables:

   ```bash
   export DATABASE_URL='postgres://user:password@localhost:5432/academy'
   export ADMIN_EMAIL='you@example.com'
   export ADMIN_PASSWORD='a-strong-password'
   export PORT=3000
   ```

   For a local database the app connects without SSL. For hosted databases
   (Neon, Render) SSL is used automatically.

3. Start:

   ```bash
   npm start
   ```

   Tables are created automatically on first boot (idempotent migrations in
   `lib/db.js`). Open http://localhost:3000.

## Environment variables

| Name             | Required | Notes                                                        |
| ---------------- | -------- | ------------------------------------------------------------ |
| `PORT`           | no       | Render sets this automatically. Defaults to 3000.            |
| `DATABASE_URL`   | yes      | Postgres connection string. Hosted: include `sslmode=require`. |
| `ADMIN_EMAIL`    | yes      | Admin panel login email (seeded from env, not stored in DB). |
| `ADMIN_PASSWORD` | yes      | Admin panel login password. Use a strong, unique password.   |

See `.env.example`. Never commit real values.

## Neon setup (database)

1. Sign up at https://neon.tech and create a project (any region close to
   Bangladesh, for example Singapore or Mumbai if offered).
2. In the project dashboard, open **Connection Details** and copy the pooled
   connection string. It looks like:
   `postgres://user:password@ep-xxxx-pooler.region.aws.neon.tech/dbname?sslmode=require`
3. Keep it for the Render step below. That is all: the app creates its own
   tables on first boot, and Neon free databases do not expire.

## Render setup (hosting, free web service)

1. Push this repository to GitHub.
2. Sign up at https://render.com and choose **New +** then **Web Service**.
3. Connect the GitHub repository.
4. Settings:
   - Runtime: **Node**
   - Build command: `npm install`
   - Start command: `npm start`
   - Instance type: **Free**
5. Add environment variables under **Environment**:
   - `DATABASE_URL` = the Neon connection string from above
   - `ADMIN_EMAIL` and `ADMIN_PASSWORD` = the admin login
   - (`PORT` is set by Render automatically; do not add it.)
6. Create the service. First deploy takes a few minutes. The site will be live
   at `https://<service-name>.onrender.com`.

Note: on the free plan the service **sleeps after 15 minutes without
visitors**. The next visitor then waits about a minute while it wakes up.
All data stays safe in Neon. To remove the sleep, upgrade the web service to
any paid instance later; nothing else changes.

## Custom domain: arbibondhu.com at Spaceship

1. In the Render dashboard, open the web service, go to
   **Settings > Custom Domains** and add `arbibondhu.com` and
   `www.arbibondhu.com`.
2. Render will show the exact DNS records to create. Typically:
   - for `www`: a **CNAME** record pointing to the service's
     `*.onrender.com` address shown by Render;
   - for the root domain (`arbibondhu.com`): an **A** record with the IP
     address Render shows (or an ALIAS/ANAME record if offered).
   Always copy the values Render displays for your service; do not guess them.
3. Log in to Spaceship, open the `arbibondhu.com` DNS settings, remove any
   conflicting A/CNAME records for `@` and `www`, and add the records from
   step 2.
4. Wait for Render to show the domain as **Verified**. HTTPS certificates are
   issued automatically. DNS changes can take from a few minutes to a few
   hours.

## How the pieces map to the academy rules

- Login is email + password only. There is no Google login and no mobile OTP
  anywhere in the interface.
- Guardian account IDs and student IDs are generated on the join date in
  Asia/Dhaka: year + month + day + that day's serial (for example
  `2026121001`). The guardian and student sequences are independent. IDs never
  change and are never reused.
- A payment TrxID can be used only once. Admin approval activates (or extends
  by one month) the enrolment, and only then does the dashboard show that
  course's WhatsApp group link (links are editable in Admin > Settings).
- Madhu Points are a ledger: daily maximum 10 (previous day's lesson 5 +
  today's lesson 5), absence 0, monthly test marks added under their own kind.
  Monthly leaderboards (academy-wide and per course) are computed from the
  ledger.
- Announcements have a start date and an optional end date. An empty end date
  means the notice shows on the start day only. Expired notices never appear
  on the homepage.
- The homepage shows today's date, weekday, and whether today is a class day
  (classes Sunday to Thursday; Friday and Saturday are holidays), computed in
  Asia/Dhaka on every load.

## Project layout

- `server.js` : routes and business logic
- `lib/db.js` : database pool, migrations, ID generation, sessions, settings
- `lib/courses.js` : course catalogue, feedback entries, FAQ (static content)
- `lib/views.js` : layout and public pages
- `lib/views-user.js` : dashboard, admission, payment, classroom, leaderboard
- `lib/views-admin.js` : admin panel pages
- `public/` : logo images and static assets
