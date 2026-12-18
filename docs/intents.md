# Intents served by Twake Contacts

Twake Contacts is a [cozy-stack intent](https://github.com/linagora/cozy-stack/blob/master/docs/intents.md)
service: another app of the Workplace (Twake Mail, Twake Calendar) asks it
for a new contact with `cozy-interapp`, in a frame it shows in its own
dialog. Contacts serves the intent itself, on its `/intents` page
([`apps/intents`](../apps/intents)), outside any cozy-stack subdomain
(`service_url_flag`).

## Contract

| Action | Type | Data | Result |
| --- | --- | --- | --- |
| `CREATE` | `io.cozy.contacts` | `{ email, name? }` | `{ id, addressBookId, displayName, emails, url }`, or `null` |

- Data: `email` is the e-mail address of the new contact, required;
  `name` is the name the client knows the address by (the display name of a
  mail recipient, the `CN` of an attendee), optional. A name equal to the
  address is ignored. Data of another shape, or an `email` that is no e-mail
  address, fails the intent (`throw`).
- The page shows the form of a new contact of Contacts, opened with the
  address and the name: the first word of `name` as given name, the rest as
  family name, in the default address book. The form does not say whether
  a contact of the user has the address already.
- Result: saved, the client gets the contact: `id` and `addressBookId`
  identify it, `displayName` and `emails` as saved (the user may have edited
  the form), `url` its page in Contacts, `duplicateEmails` its addresses that
  another contact of the user had already. Cancelled, the client gets
  `null`.
- A save that fails may have stored the contact all the same (its answer
  lost): the form stays open, its address book locked from the first save
  on, and a new save never creates a second card: when the first one stored
  it, the client gets that card as the server holds it, not written over
  with the form (another editor may have changed it since). Closed after such a save, the client gets
  the contact when the card exists, `null` when not, and the intent fails
  (`throw`) when Contacts cannot tell.
- `duplicateEmails` is a help, not a check: it lists the matches the search
  of Contacts found before the save, which a failed or partial search may
  miss. An empty list means none was found, not that none exists; the save
  does not depend on it.
- With `duplicateEmails`, the client warns in a snackbar once the contact is
  created, with a link to `url`, the new contact (the user merges them in
  Contacts).
- The page is laid out as a dialog of twake-mui (its title, its close
  button, Save in its actions at the bottom): the page asks the client to
  hide its own close button (`hideCross`) and draws only the paper around
  the frame.

```js
// cozy-interapp calls fetch(method, path, body) on the stack of the user:
// an app not served by the stack signs it with @linagora/twake-sdk
const intents = new Intents({
  fetch: (method, path, body) =>
    sdk.fetchJSON(path, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body)
    })
})
const contact = await intents
  .create('CREATE', 'io.cozy.contacts', {
    email: 'bob@example.com',
    name: 'Bob Martin'
  })
  .start(containerElement)
```

To offer the action, a client reads the installed apps (`GET /apps/`) and
looks for a manifest that declares `CREATE` on `io.cozy.contacts`. The page
asks for the size of the form, 720 px wide, as high as its content
(`resizeClient`): the client sizes the frame to it, with no padding of its
own.

## The page

`/intents?intent=<id>` (`apps/intents/src`):

1. Signs in silently (`prompt=none`, the `framed` option of twake-oidc): a
   frame never shows the login form of the SSO. The SSO comes back to
   `/intents/callback`, the redirect URI of the intents page, which ends the
   login, loads the user and their address books, and goes back to
   `/intents?intent=<id>`. When the SSO needs the user, the page says the
   session expired.
2. Trades the ID token for a token of the cozy-stack of the user
   (`@linagora/twake-sdk`), on the Workplace of the user (the `workplaceFqdn`
   claim, else `WORKPLACE_FQDN_FALLBACK`).
3. Reads the intent and waits for the data of the client (`cozy-interapp`
   `createService` with `requireFrameAncestors`), then shows the form.

Before the service exists nothing can be told to the client: the page shows
why (not in a frame, token refused, `403` of the stack, a page above the
frame the intent does not allow, no answer of the client within 30 s).

## Platform configuration

- **Manifest** of the Contacts app of the registry declares the intent, with
  the feature flag holding the origin of Contacts:

  ```json
  "client_url_flag": "contacts.embedded-app-url",
  "service_url_flag": "contacts.embedded-app-url",
  "intents": [
    { "action": "CREATE", "type": ["io.cozy.contacts"], "href": "/intents" }
  ]
  ```

  The flag name is the one the manifest picks; it holds the bare origin of
  Contacts (e.g. `https://contacts.example.com`). Another installed app that
  declares `CREATE io.cozy.contacts` competes: cozy-interapp takes the first
  app the stack lists.
- **OIDC client** of Contacts: add the redirect URI
  `https://<Contacts>/intents/callback`. The SSO must answer a `prompt=none`
  request in the frame with a redirect only.
- **Token exchange**: `oidc.app_token_exchange` of the stack maps the OIDC
  client of Contacts to the Contacts app of the registry, so that the stack
  lets it read the intent.
- **Image of Contacts**: `/intents` is framed by the pages listed in
  `INTENT_FRAME_ANCESTORS` (default `*`); the rest of the app keeps
  `FRAME_ANCESTORS`.
- **Client app**: its `frame-src` allows the origin of Contacts, and its own
  manifest sets `client_url_flag`.
- **cozy-stack** with `frameAncestors` in the intent (linagora/cozy-stack#4978),
  required: the page creates its service with `requireFrameAncestors`, and
  cozy-interapp refuses every intent that comes without this field, whatever
  the browser. The page then says it cannot be trusted.

## Security model

The stack does not set the `frame-ancestors` of a page it does not serve, so
`/intents` accepts any parent by default and is guarded by:

- **The handshake (always).** The page reads the intent from the stack with
  its own token: the stack gives the origin of the client app. cozy-interapp
  sends `ready` to that origin only and ignores data from any other.
- **The ancestors.** The intent must carry `frameAncestors`, the origins
  that may frame a service of it: without it the page refuses the intent.
  Where the browser has `location.ancestorOrigins` (not Firefox before 148),
  every page above the frame must also be one of them, or the page refuses
  the intent; elsewhere only the handshake and `INTENT_FRAME_ANCESTORS` guard
  the frame.
