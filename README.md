# Twake Contacts Frontend

![LOGO](public/contacts.svg)

## Goals

This project aims at serving a Single Page Application allowing a user to interact with its contacts.

This frontend application is built in a monorepo structure with Rsbuild, React, and TypeScript. It shares its
technical stack with [twake-calendar-frontend](https://github.com/linagora/twake-calendar-frontend), and interacts with:

- [twake-calendar-side-service](https://github.com/linagora/twake-calendar-side-service), the backend the app
  calls: user profile and configuration, people search, contact search, vCard import, and the websocket pushing
  the changes of the address books.
- [esn-sabre](https://github.com/linagora/esn-sabre/) CalDAV + CardDAV server, tailor made for LINAGORA needs,
  reached through the side service for the address books and their contacts.

Read [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) before changing the store, the listings or the data access.
The end-to-end tests are described in [`e2e/README.md`](e2e/README.md).

---

## Compatibility

This frontend relies on bespoke extensions of esn-sabre and on the side service APIs. It requires:

| Backend | Minimum version |
|---------|-----------------|
| [esn-sabre](https://github.com/linagora/esn-sabre/) | 2.4.7.9 |
| [twake-calendar-side-service](https://github.com/linagora/twake-calendar-side-service) | 2.4.7.7 |

These minimums are declared in the `compatibility` field of the root `package.json`; a unit test checks that the
versions the e2e suite runs against (`e2e/docker/Dockerfile.sabre`, `e2e/docker/Dockerfile.side-service`)
satisfy them. Each release section of the [changelog](CHANGELOG.md) repeats them.

---

## Versions and releases

Releases are semver tags `vX.Y.Z`, published as the `linagora/twake-contacts-web:X.Y.Z` image; every `main`
build is published as `linagora/twake-contacts-web:sha-<8>`. The deployed version is exposed in
`window.APP_VERSION` and on the error page. See [RELEASING.md](RELEASING.md).

---

## Project Structure

The repository is organized as a monorepo workspace:

- **[`apps/private`](apps/private)**: The main private contacts application. Accessible by authenticated users.
- **[`apps/intents`](apps/intents)**: The page of the cozy-stack intents Twake Contacts serves to the other apps of the Workplace, served under `/intents`, see [`docs/intents.md`](docs/intents.md).
- **[`common`](common)**: Shared components, hooks, store, data access, translation locales, and utility functions.
- **[`e2e`](e2e)**: Playwright end-to-end tests against a real backend, see [`e2e/README.md`](e2e/README.md).
- **[`docs`](docs)**: [architecture](docs/ARCHITECTURE.md) and [decision records](docs/adr).

---

## Frontend Routes

### Private App (`apps/private`)

| Route | Description |
|-------|-------------|
| `/` | Login handler |
| `/contacts` | My contacts: the contacts of every address book |
| `/contacts/new` | New contact, in the default address book |
| `/contacts/:addressBookId` | The contacts of an address book |
| `/contacts/:addressBookId/new` | New contact, in that address book |
| `/contacts/:addressBookId/:contactId` | A contact |
| `/contacts/:addressBookId/:contactId/edit` | Edit a contact |
| `/callback` | OIDC callback |
| `/error` | Error page |

Every `/contacts` route is nested in the contacts layout (sidebar and top bar), see
[`AppRoutes.tsx`](apps/private/src/AppRoutes.tsx).

### Intents page (`apps/intents`)

| Route | Description |
|-------|-------------|
| `/intents?intent=<id>` | The service of a cozy-stack intent, framed by another app: `CREATE io.cozy.contacts` |
| `/intents/callback` | OIDC callback of the intents page |

See [`docs/intents.md`](docs/intents.md).

---

## Contributing

### Formatting

We use `rs fmt` of [Rstack](https://rstack.rs), which runs [Prettier](https://prettier.io/), to keep code style consistent.
The formatting rules are set in `rstack.config.mjs`.

Before committing, format your files:

```bash
npm run fmt
```

---

## Running it

Requirement: **Node 24+**

First, install the dependencies from the root directory:

```bash
npm install
```

### Development Mode

To start the application in development mode:

```bash
npm run start:private
```

Runs the private app on [http://localhost:5000](http://localhost:5000).

The intents page runs on its own dev server, which the private one proxies under `/intents`:

```bash
npm run start:intents
```

### Production Build

To build the application for production, run:

```bash
npm run build
```

The production bundles are compiled to `apps/private/dist` and `apps/intents/dist`; the image copies the second under `/intents`.

### Serving Locally

You can serve the built production assets locally using:

```bash
npm run serve:private
```

Serves on [http://localhost:5000](http://localhost:5000).

### Running Tests

Runs the Vitest unit tests (Node.js 24):

```bash
npm test
npm run test:watch
npm run test:coverage
```

### Linting

To run the [Rslint](https://rslint.rs) checks and the format check:

```bash
npm run lint
npm run lint:fmt
```

To automatically fix formatting and lint errors:

```bash
npm run lint:fix
```

### Dependencies

Each workspace declares what it imports: `apps/private` declares the app
dependencies, `common` declares what `common/src` imports (the libraries shared
with the app, such as React, Redux and the Twake UI kit, as
`peerDependencies`), and the root `package.json` holds only the shared dev
tooling. To check that a dependency has the same range in every workspace:

```bash
npm run lint:deps
```

Lint fails on any warning. A rule may only be disabled for one line, with a reason:
`// eslint-disable-next-line <rule> -- <reason>`.

### Type checking

Rsbuild transpiles without type checking. To run the TypeScript compiler on the app and `common`:

```bash
npm run typecheck
```

The `e2e/` package has its own `npm run typecheck`. CI runs both.

---

## Running with Docker

First, build the application:

```bash
npm run build
```

Then build the Docker image:

```bash
docker build -f apps/private/Dockerfile -t linagora/twake-contacts-private .
```

To run the container, mount the `.env.js` configuration file from the root `public/` directory:

```bash
docker run -d \
  -v $PWD/public/.env.js:/usr/share/nginx/html/.env.js \
  -v $PWD/public/appList.js:/usr/share/nginx/html/appList.js \
  -p 5000:80 \
  linagora/twake-contacts-private
```

The pages are served with a `Content-Security-Policy` whose `frame-ancestors` defaults to `'self'`. When the app is embedded by the workplace on another origin, list the allowed parents in the `FRAME_ANCESTORS` environment variable of the container, for instance `-e FRAME_ANCESTORS="'self' https://*.twake.example.com"`.

The intents page (`/intents` and every path under it) is framed by the apps that start an intent: its `frame-ancestors` comes from `INTENT_FRAME_ANCESTORS`, `*` by default, see [`docs/intents.md`](docs/intents.md).

---

## Configuring the Application

The application loads configuration dynamically at runtime from static JavaScript files in the `public` directory.

### Environment variables (`.env.js`)

1. Copy `public/.env.example.js` to `public/.env.js`
2. Customize the variables in `public/.env.js` to match your environment.

The settings are validated at startup by `common/src/config.ts`: when a
**required** setting is missing, or any setting is malformed, the app shows a
page naming it instead of starting. The table below is generated from that schema: update it
with `npm run config:doc` (a test fails when it drifts).

<!-- config:start -->
| Variable | Default | Description |
|----------|---------|-------------|
| `SSO_BASE_URL` | **required** | Absolute URL of the OIDC provider |
| `SSO_CLIENT_ID` | **required** | OIDC client id of the app |
| `SSO_SCOPE` | **required** | OIDC scopes, space separated. Add `workplaceFqdn` to let the Twake Bar find the workplace |
| `SSO_REDIRECT_URI` | **required** | Absolute URL the OIDC provider redirects to after login (`<app>/callback`) |
| `SSO_RESPONSE_TYPE` | `"code"` | OIDC response type |
| `SSO_CODE_CHALLENGE_METHOD` | `"S256"` | OIDC PKCE code challenge method |
| `SSO_POST_LOGOUT_REDIRECT` | optional | Absolute URL the OIDC provider redirects to after logout |
| `SIDE_SERVICE_BASE_URL` | **required** | Absolute URL of the contacts backend (side service), prefix of every API call |
| `DAV_BASE_URL` | optional | Base URL displayed to users in the address book details |
| `WEBSOCKET_URL` | optional | Base URL of the side service websocket (`wss://...`, or `https://...` converted to `wss://`). Live updates are disabled when omitted |
| `CONTACTS_NS` | `"http://open-paas.org/contacts"` | XML namespace of the contacts properties on the DAV server |
| `MAIL_SPA_URL` | optional | Mail app URL template (`{localpart}`, `{workplaceFqdn}`), target of the "Send email" actions. Hidden when omitted |
| `CHAT_SPA_URL` | optional | Chat app URL template (`{localpart}`, `{workplaceFqdn}`, `{workplaceFqdn.localpart}`, `{workplaceFqdn.domain}`, `{target}`), target of the "Open chat" actions. Hidden when omitted |
| `CALENDAR_SPA_URL` | optional | Calendar app URL template (`{localpart}`, `{workplaceFqdn}`, `{workplaceFqdn.localpart}`, `{workplaceFqdn.domain}`), used for the new-tab fallback and links to created events |
| `WORKPLACE_FQDN_FALLBACK` | optional | Workplace FQDN template (`{localpart}`) used when the OIDC provider does not expose `workplaceFqdn` |
| `SUPPORT_URL` | optional | Help link of the Twake Bar when the workplace session is unavailable |
| `appList` | `[]` | Fallback applications of the Twake Bar (`{ name, link, icon }[]`), defined in `appList.js` |
| `I18N_OVERRIDES` | optional | Texts of the deployment in place of the product ones (`{ <lang>: { <dotted key>: <text> } }`), defined in `i18n-overrides.js` |
| `SENTRY_DSN` | optional | Sentry DSN. Sentry is disabled when omitted. See [Error reports (Sentry)](#error-reports-sentry) for what the events contain |
| `SENTRY_ENVIRONMENT` | optional | Sentry environment of the reported events (e.g. `production`, `staging`) |
| `APP_VERSION` | optional | Version of the app, sent to Sentry as the release |
| `DEBUG` | `false` | Shows the theme picker and disables the Nginx browser cache when `true` |
| `THEME_PICKER` | `false` | Shows the theme picker (light, dark, system, high contrast) on every screen when `true` |
| `LANG` | `"en"` | Default language, overridden by the user configuration |
<!-- config:end -->

The **Create event** contact action discovers Calendar through the signed-in
workplace. Request the `workplaceFqdn` scope in `SSO_SCOPE` if the provider
supports it, or set `WORKPLACE_FQDN_FALLBACK` to the user's workplace host
template. Set `CALENDAR_SPA_URL` to offer a new-tab link if the embedded form
cannot open and an **Open** link when Calendar returns a saved event ID.

The workplace must map the Contacts OIDC client to its Contacts app for token
exchange and return the exact Contacts origin (scheme, host and port) as the
intent client. For externally hosted Contacts, set the workplace flag referenced
by the Contacts app manifest's `client_url_flag` to that origin. A localhost
instance needs a workplace configured for its local origin. The workplace must
also register Calendar's `CREATE io.cozy.calendar.events` service and allow
that origin to frame it.

For the form to fill the Contacts dialog, the Calendar service URL must point
to a build that includes [Calendar #2218](https://github.com/linagora/twake-calendar-frontend/pull/2218).
Earlier Calendar builds open a second dialog inside the iframe. The service
must also send `readyToUse` when its form is usable. Check
`data.attributes.services[].href` in the intent creation response to find the
Calendar deployment that needs the update.

**Note**: `.env.js` is gitignored, so each environment can have its own configuration.

### Error reports (Sentry)

When `SENTRY_DSN` is set, the app sends to Sentry its uncaught errors and its
`console.error` calls. List Sentry in your record of processing: an event holds

- the error message, its stack trace and the release (`APP_VERSION`), environment and browser (user agent);
- the page as its route pattern (`/contacts/:addressBookId/:contactId`), not its URL;
- breadcrumbs of the API calls (method, status, URL), of the navigation (route patterns), of the clicks (element selector without attribute values) and of the console calls (their first argument only).

Before an event or a breadcrumb leaves the browser (`common/src/app/sentryScrub.ts`),
the user, book and card of DAV paths become `:userId`, `:bookId` and `:cardId`,
the user of `api/entity` paths becomes `:userId`, query strings are dropped, and email addresses become `[email]`. No IP address
nor cookie is sent (`sendDefaultPii` is off), and an imported file is uploaded
as `import.vcf`, never under its own name.

### Application list (`appList.js`)

Copy `public/appList.example.js` to `public/appList.js` and configure each
application's `name`, `link`, and `icon`. This file is loaded separately from
`.env.js` and supplies the Twake Bar's fallback application menu when the
workplace session is unavailable. `appList.js` is gitignored so each environment
can provide its own list.

### Custom wording (`i18n-overrides.js`)

A deployment can replace texts of the product with its own wording, without a
build: for example « Unité » in place of « Équipe ».

1. Copy `public/i18n-overrides.example.js` to `public/i18n-overrides.js` (in the image: `/usr/share/nginx/html/i18n-overrides.js`, mounted like `.env.js`)
2. Per language, give the dotted path of each text in `common/src/locales/<lang>.json` and the text to show instead. Keep the `%{placeholders}` of the text you replace.

```js
var I18N_OVERRIDES = {
  fr: {
    'contacts.team': 'Unité',
    'contacts.domainAddressBook': "Annuaire de l'organisation"
  }
}
```

The file is optional: without it, the product texts show. A language without
overrides, or a text not overridden, keeps the product text; a key the product
does not have changes nothing, and a value that is not a text is left out with
a warning in the browser console. When `I18N_OVERRIDES` is not an object of
objects, the app shows the configuration error page naming it. The app hands it
to the `overrides` option of
[twake-i18n](https://github.com/linagora/cozy-libs/tree/master/packages/twake-i18n);
nginx serves it uncached, so a change shows on the next reload.

---

## Credits

Developed with <3 at [LINAGORA](https://linagora.com) !
