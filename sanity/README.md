# Sanity Setup

Add the schema types in `sanity/schemaTypes` to your Sanity Studio project.

The website is oriented around cancer survivorship after active treatment and
expects these document types:

- `post`: blog articles with Portable Text rich text, uploaded images, and downloadable files.
- `author`: optional author records for blog posts.
- `scheduleSlot`: Sanity-managed calendar openings with optional booking URLs.

Required Vercel environment variables:

- `SANITY_PROJECT_ID`
- `SANITY_DATASET`

Optional Vercel environment variables:

- `SANITY_READ_TOKEN` or `SANITY_API_READ_TOKEN` if the dataset is private or if draft/preview access is needed.
- `HUBSPOT_PRIVATE_APP_TOKEN` for contact form submission (a HubSpot service
  key or private app token for Dani's HubSpot, Hub ID 248311576, with
  read-write access to contacts and contact properties).
- `HUBSPOT_TASK_OWNER_ID` (optional) to assign follow-up tasks to a different
  HubSpot user; defaults to Danielle Clay (owner 88599841).

Email alert for each intake (sent through a Google Workspace account):

- `ALERT_GMAIL_USER`: the Google Workspace address that sends the alert.
- `ALERT_GMAIL_APP_PASSWORD`: a Google app password for that account (needs
  2-Step Verification turned on).
- `ALERT_EMAIL_TO` (optional): where alerts go; defaults to `ALERT_GMAIL_USER`.

HubSpot and the email alert run independently: if one fails, the other still
captures the inquiry. The visitor only sees an error if both fail.

Each intake or meetup submission creates or updates a HubSpot contact
(matched by email), attaches a note with every form answer, the consent text,
source page, and timestamp, sets the `email_opt_in` / `text_opt_in` checkboxes
(only ever to "yes"), adds the form to the `form_source` property (values
`website_intake`, `meetup_registration`), and creates a follow-up task due the
next day.

## Blog Studio

Blog posts and schedule slots are edited in the hosted Sanity Studio at
https://cancercoachusa.sanity.studio/. Each editor signs in with their own
Google account; there is no shared password. Add or remove editors in the
Sanity project's member settings. The site footer's "Admin" link opens it.

To schedule a post, click "Approve & schedule" and pick the date. The button
then reads "Scheduled: Fri, Jul 2, 9:00 AM ET"; click it again to change the
date. "Publish now" is in the menu beside it (`actions/postActions.jsx`).
The date is saved in the "Published at" field. The public
blog API only returns posts where `publishedAt <= now()`, so scheduled posts
stay hidden until that time.

### Studio code and deploys

The Studio is defined in this folder (`sanity.config.js`, `sanity.cli.js`,
`schemaTypes/`). Sign-in is limited to Google (`auth.providers` in
`sanity.config.js`); access is still controlled by project membership.

Any change under `sanity/` merged to `main` redeploys the Studio through the
GitHub Action `.github/workflows/deploy-studio.yml`. It needs the repository
secret `SANITY_AUTH_TOKEN`: a Sanity API token with the "Deploy Studio"
permission for project `s3bcwpk0`. To deploy by hand instead, run
`npm install` and `npx sanity deploy` in this folder.

Run `npm run dev` in this folder to try the Studio locally.
