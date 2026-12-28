# Bodrock Connect

Standalone React, TypeScript, Vite and Tailwind app for Andrew Ayeni of Bodrock Web Design. It uses Framer Motion, locally rendered QR graphics and a Vercel Node.js API with Supabase Auth and Postgres. The public profile and vCard remain available when the private backend is unconfigured.

## Screenshots

The screenshots show the public profile with Andrew’s supplied headshot.

| Desktop | Mobile dark mode |
| --- | --- |
| ![Bodrock Connect desktop profile](docs/screenshots/profile-desktop.webp) | ![Bodrock Connect profile in mobile dark mode](docs/screenshots/profile-mobile-dark.webp) |

## Features and architecture

- **Public profile.** Portfolio links, light and dark mode, downloadable vCard, and QR graphics generated locally. Visitors can save contact details without an account.
- **Networking.** Consent-based public submission with validation, rate limiting and honeypot checks. Andrew can search, filter, export and manage follow-up from the administrator dashboard.
- **Browser.** React and TypeScript with Vite, Tailwind CSS and Framer Motion. Profile and QR pages consume same-origin routes and carry no Supabase credentials.
- **API and data.** A Vercel Node.js function serves profile data and vCards, validates submissions, and authenticates Andrew through Supabase Auth. Only the server uses the Supabase service role. Postgres Row Level Security and grants deny direct access to the private tables. Sessions use short-lived HTTP-only cookies, with the Secure flag in production.
- **Optional notifications.** Resend sends a dashboard link to the configured inbox. Lead details remain in Supabase.

## Run the local demo

Requires Node 24 and npm.

```sh
npm ci
npm run demo
```

Open the local URL printed by Vite. Visit **Admin** and sign in with `demo@example.test` and `Bodrock-Demo-Only`. This explicitly enabled demo accepts synthetic email addresses ending in `.test`, persists example leads and edits in `.demo/state.json`, and keeps sessions in memory. Set `DEMO_DATA_PATH` to isolate a separate demo instance. The Vercel API has no demo mode.

The event QR, Share Profile and Copy Link use `https://bodrock-connect.vercel.app/` by default. Keep that URL stable after publishing. For a private test address, set `PUBLIC_PROFILE_URL` to its exact origin with a trailing slash. Download QR assets again after changing the address.

## Configure Supabase and deploy

1. Create or select a Supabase project. Apply [the migration](supabase/migrations/202612260001_bodrock.sql) once in the Supabase SQL Editor, or run `supabase link --project-ref YOUR_PROJECT_REF` and `supabase db push` from this repo. It creates the profile, lead and rate tables and enforces server-only data access.
2. In **Authentication → Users**, create Andrew’s account with a confirmed email and strong password. Disable public sign-ups in the project’s Auth settings. Copy Andrew’s Auth user UUID.
3. Push this source and its history to the public GitHub repository `andre-009/bodrock-connect`. Import it into Vercel with the Vite preset and Node 24. Set the Vercel **Production Branch** to `main` and keep the Git integration enabled for automatic production deployments. Make production accessible to signed-out visitors and keep the application’s own admin authentication active. The checked-in `vercel.json` sets the build and app routes. Before deployment, add these **server-side** variables under **Project → Settings → Environment Variables** for the appropriate deployment environment.

   | Variable | Value |
   | --- | --- |
   | `SUPABASE_URL` | Supabase project HTTPS URL |
   | `SUPABASE_SERVICE_ROLE_KEY` | Supabase server-side service-role key from project settings |
   | `ADMIN_USER_ID` | Andrew’s confirmed Auth user UUID |
   | `RATE_LIMIT_SECRET` | Independently generated random value of at least 32 characters, e.g. `openssl rand -hex 32` |
   | `PUBLIC_PROFILE_URL` | `https://bodrock-connect.vercel.app/` for the event deployment |
   | `RESEND_API_KEY` | Optional Resend API key for notifications |
   | `NOTIFICATION_FROM` | Optional verified Resend sender address |

   For local integration copy `.env.example` to `.env.local` and use `npm run dev`. Keep all credential variables server-side and never prefix them with `VITE_`. Use a separate Supabase project or environment for integration testing.

4. Deploy to an approved Vercel environment. In `/admin`, sign in and complete the profile with the approved headshot, contact details and public work. Upload PNG, JPEG or WebP under 650 KB, or enter HTTPS image URLs. The default logo and business email came from Bodrock’s public Coming Soon page. The default portfolio lists Andrew’s supplied completed projects and places Celebweave under Project in view.
5. To enable leads, set the approved consent and privacy notice, enable **Let’s Connect**, and save. To enable email, verify the sender in Resend, set the two Vercel mail variables, and set the approved inbox and notification toggle in the dashboard. Notifications contain an admin link. The visitor’s details stay in the dashboard.
6. Verify the Vercel deployment on its assigned HTTPS domain before configuring the custom domain. Follow the [cutover and rollback plan](docs/domain-cutover.md) before changing apex DNS. The current mail exchange depends on the apex address.

## Event QR and contact saving

Open **My QR code**, choose **Square** or **Wallpaper**, then download PNG or SVG. Choose **Offline vCard** for a QR that encodes the same public fields as the vCard download. Regenerate this backup after editing contact details. The square is 1200 × 1200 and the iPhone-friendly wallpaper is 1200 × 2600. **Full screen** works as a dedicated in-app presentation. You can also open the PNG in Photos to display it full-screen. Keep the white margin when printing. **Save Contact** downloads a vCard independently of lead capture. Native profile sharing falls back to copying the URL.

## Operations and verification

- The API uses server-side validation, single-user checks against Supabase Auth on each protected request, short-lived HTTP-only cookies, same-origin checks for mutations, a honeypot and fixed-window rate limiting. Production rate buckets use Vercel’s connecting IP header where valid. A proxy or shared network can share a limit.
- Review, filter, export or delete records in **Connections**. The CSV contains personal data and exports up to 5,000 filtered records. Set a retention schedule and restrict database, backup and CSV access. The app has no bulk retention job.
- `npm test` runs API and local PostgreSQL migration checks. To exercise the production build locally, run `npm run build`, then `npm run preview:demo -- --port 3000 --strictPort`. Run `npx playwright install chromium` followed by `npm run test:browser` against that fresh demo. `TEST_ORIGIN`, `TEST_OUTPUT` and `CHROMIUM_BIN` override the browser test defaults. Set `TEST_WEBKIT=1` for the WebKit layout suite after installing that engine.
- Deploy from source so Vercel builds both the browser bundle and the Node.js API. The companion static build is the browser output only. Real Supabase access, Vercel deployment, notification delivery and custom DNS require the external setup above.


## License

License selection is pending the owner’s approval. No license has been granted in this repository.
