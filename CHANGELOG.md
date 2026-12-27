# Changelog
All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](http://keepachangelog.com/en/1.0.0/), and this project adheres to
[Semantic Versioning](https://semver.org/). See [RELEASING.md](RELEASING.md) for the release procedure.

Every release section states the backend versions it was tested with, as declared in the `compatibility`
field of `package.json`.

## [Unreleased]

### Fixed

- An address book that the server lists under the id "." or ".." is no longer addressed as a path segment: its contacts were requested from, and could be deleted in, the user's other address books (a card named "contacts" deleted the default book) ([#819](https://github.com/linagora/twake-contacts-frontend/pull/819))

## [1.2.0] - 2026-12-18

### Upgrade instructions

- To open the Twake Mail composer inside Contacts when sending an email, an app of the workplace must declare the intent `CREATE io.cozy.mails` (mailng with its `mailng.embedded-app-url` flag), and the `contacts.embedded-app-url` flag of contactsng must be set to the URL of Contacts. Otherwise "Send email" opens a new tab as before ([#763](https://github.com/linagora/twake-contacts-frontend/pull/763))
- To create Calendar events inside Contacts, configure the workplace to exchange the Contacts OIDC token, register the Calendar event intent, and allow the exact Contacts origin to frame it. Expose `workplaceFqdn` through SSO or set `WORKPLACE_FQDN_FALLBACK`. Set `CALENDAR_SPA_URL` to enable links to the created events in the success toast ([#758](https://github.com/linagora/twake-contacts-frontend/pull/758))

### Added

- Address book page header with its sharing status and the actions of the sidebar
- Private contacts application for authenticated users, with OIDC sign in through `@linagora/twake-oidc`
  and SSO logout
- Address books: listing in a sidebar sorted alphabetically and grouped by category (mine, shared, domain),
  creation, editing, deletion and removal of shared books, with confirmation toasts
- Address book sharing: share dialog with member roles, public discovery switch, discovery and
  subscription of address books shared by other users
- Domain address books
- Contacts: listing loaded page by page with the server cursor, sorting by name or email from the column
  headers, creation, editing and deletion in dedicated pages
- Copy and move of contacts between address books, with a destination picker
- Import of contacts into an address book, export of address books and contacts
- Search across the user's address books
- Contact popover and row actions: send an email, create an event, open a chat, copy details
- Responsive layout for phones, with a navigation drawer
- Twake top bar with the application menu and the account menu
- Real time updates over websocket
- Dark mode toggle
- English, French, Vietnamese, Russian, Spanish, German and Italian translations
- Runtime configuration via static JS files (`.env.js`, `appList.js`), validated at startup: `SSO_BASE_URL`,
  `SSO_CLIENT_ID`, `SSO_SCOPE`, `SSO_REDIRECT_URI` and `SIDE_SERVICE_BASE_URL` are required, and a missing or
  malformed setting shows a page naming it
- Bounded API retry policy: 15 s timeout per attempt, reads retried twice, writes never replayed automatically,
  a `Retry-After` header capped to 3 s
- Warning when a new contact's email already belongs to another contact
- High-contrast mode, switchable from every screen
- Skip link, a single main landmark, an h1 and a page title on every screen, and the interface language on
  the document
- Fallback page asking to refresh when the application bundle fails to load
- Build version in `version.js`, shown on the error page and sent as the Sentry release
- Docker image `linagora/twake-contacts-web`, with security headers and a configurable CSP `frame-ancestors`
- End to end test suite running against esn-sabre and the side service
- An information alert tells who will be able to see the contact when copying or moving it to a shared address book ([#721](https://github.com/linagora/twake-contacts-frontend/pull/721))
- The contact page header has a "More actions" button with the actions of a contact row: send an email, open a chat, create an event, copy, move, export and delete (read-only address books offer all but copy, move and delete); a contact moved from its page is shown in its new address book ([#735](https://github.com/linagora/twake-contacts-frontend/pull/735))
- An error is shown when live updates fail ([#736](https://github.com/linagora/twake-contacts-frontend/pull/736))
- A deployment can replace texts with its own wording: an optional `i18n-overrides.js`, served next to `.env.js`, sets per language the text to show for a key of the locale files (setting `I18N_OVERRIDES`), for instance « Unité » instead of « Équipe » ([#745](https://github.com/linagora/twake-contacts-frontend/pull/745))
- Merge finds duplicate contacts in the collected address book too ([#742](https://github.com/linagora/twake-contacts-frontend/pull/742))
- "Send email" opens the Twake Mail composer in a dialog inside Contacts, when the workplace is set up for it ([#763](https://github.com/linagora/twake-contacts-frontend/pull/763))
- The Twake Mail composer shows a skeleton while Twake Mail loads, and can be closed meanwhile ([#776](https://github.com/linagora/twake-contacts-frontend/pull/776), [#783](https://github.com/linagora/twake-contacts-frontend/pull/783))
- The Twake Mail composer opens docked at the bottom right, and the contacts stay usable beside it ([#801](https://github.com/linagora/twake-contacts-frontend/pull/801))
- "Create an event" opens the Calendar event creation inside Contacts, with a preview of the form while it loads and the prefilled form offered when the dialog fails ([#758](https://github.com/linagora/twake-contacts-frontend/pull/758))

### Changed

- Dependabot only proposes `rstack` updates within >=0.8.5 <0.9.0 to remain compatible with
  `rslint-config-cozy-app@0.2.0`
- Upgrade the jsdom test environment from 26.1.0 to 31.0.0; development and tests now require Node.js
  24.15.0 or later in the 24.x series ([#521](https://github.com/linagora/twake-contacts-frontend/pull/521))
- The application talks to `twake-calendar-side-service` (`SIDE_SERVICE_BASE_URL`) instead of an OpenPaaS
  backend and the DAV server directly
- Emails and phones are listed by preference (`PREF`, or a `pref` token in `TYPE`), so the preferred email is the one used by the list, the mail composer and new events ([#612](https://github.com/linagora/twake-contacts-frontend/pull/612))
- A card with several `FN` variants is shown, sorted and given initials under the preferred one; the other single-value properties (`TITLE`, `NOTE`, `ROLE`, `ORG`, `NICKNAME`, `CATEGORIES`, `BDAY`) follow the same rule ([#632](https://github.com/linagora/twake-contacts-frontend/pull/632))
- Sidebar user interface improvements ([#662](https://github.com/linagora/twake-contacts-frontend/pull/662))
- The sharing indicator of your own address books moves to their entry in the sidebar ([#719](https://github.com/linagora/twake-contacts-frontend/pull/719))
- The theme now follows the theme of your Twake account (light when there is none, "auto" follows the system); the theme and high-contrast toggles only change the open page and are no longer saved ([#718](https://github.com/linagora/twake-contacts-frontend/pull/718))

### Fixed

- Address books whose ids match built-in object properties, such as `__proto__`, are stored and listed
  correctly without mutating previous application state
- Accessibility of the sidebar, the share dialog and the "Add a shared address book" dialog: accessible
  names, focus kept inside dialogs, keyboard submission
- Store kept up to date after creating, editing, moving or deleting a contact
- Listing errors: a failed page stays retryable, the error banner is cleared on navigation
- vCard handling: ADR components in RFC 6350 order, untyped phones and addresses kept untyped, trimmed emails
- Labels of address books without a name and of shared books named after their owner
- Long contact and address book names are ellipsized
- vCard round trips keep the card UID, the BDAY, TEL and ADR value types, the ADR components after the
  seventh and every value of a multi-valued EMAIL or TEL; malformed server answers (hrefs, ACLs, share
  access, invites, N components) no longer break a listing
- Contact ids are the decoded card file names, so cards with reserved characters open and save
- User and address book ids are decoded from DAV hrefs and encoded once in requests, and address book
  ids are encoded in navigation links, so ids containing spaces or reserved URL characters work
  consistently ([#514](https://github.com/linagora/twake-contacts-frontend/pull/514))
- Accessibility: labelled fields and value kinds, decorative icons hidden, hoverable tooltips, keyboard
  operable sidebar sections, focus kept in place after closing a popover, removing a row or saving, share
  and search results announced to screen readers
- Each contact action has one name everywhere, and address books are renamed with "Rename"
- Tablet-sized screens (769 to 1023 px wide) use the mobile layout, so address books stay reachable and the
  create button is no longer cut off
- Copy and move feedback names the contact and its destination
- Backend error messages are no longer shown to users
- Opening the sign-in callback page without a pending sign-in, by a reload, the Back button or a bookmark,
  signs in again instead of leaving a blank page ([#422](https://github.com/linagora/twake-contacts-frontend/pull/422))
- Phone numbers stored as `TEL` URIs are read whatever the case of `tel:`, and RFC 3966 `phone-context` parameters and percent escapes no longer end up in the displayed number ([#498](https://github.com/linagora/twake-contacts-frontend/pull/498))
- A moved contact is no longer listed twice when the destination already held a stale card with the same id ([#601](https://github.com/linagora/twake-contacts-frontend/pull/601))
- The contact count of an address book never goes below zero after a delete or a move ([#604](https://github.com/linagora/twake-contacts-frontend/pull/604))
- The Discovery switch of an address book shared with an Editor shows its real state and can unpublish it ([#605](https://github.com/linagora/twake-contacts-frontend/pull/605))
- Saving a contact keeps the multi-valued `ADR`, `ORG` and `N` components (a street on two lines, alternative organisation names) instead of joining them ([#602](https://github.com/linagora/twake-contacts-frontend/pull/602))
- Saving a contact keeps `ANNIVERSARY`, `IMPP`, `GENDER`, `GEO`, `TZ`, `LANG` and `REV`, which were deleted by any edit ([#609](https://github.com/linagora/twake-contacts-frontend/pull/609))
- Saving a contact keeps the parameters of its properties (`PREF`, `TYPE` list, `itemN` group, `ADR;LABEL`, `SORT-AS`, `LANGUAGE`, `ALTID`, `X-` parameters) for other clients ([#610](https://github.com/linagora/twake-contacts-frontend/pull/610))
- Saving a contact keeps every occurrence of `FN`, `ORG`, `NOTE`, `NICKNAME`, `TITLE`, `ROLE`, `BDAY` and `CATEGORIES`, language variants included ([#607](https://github.com/linagora/twake-contacts-frontend/pull/607))
- Saving a contact keeps the `N` components the form does not edit (additional names, prefix, suffix) ([#608](https://github.com/linagora/twake-contacts-frontend/pull/608))
- Saving a contact whose name is unchanged keeps its display name (`FN`) as written by another client, and `N;SORT-AS` is kept when the name only had surrounding spaces ([#606](https://github.com/linagora/twake-contacts-frontend/pull/606), [#630](https://github.com/linagora/twake-contacts-frontend/pull/630))
- Saving a contact keeps an `X-ABLabel` or `X-ABADR` that was alone in its group ([#631](https://github.com/linagora/twake-contacts-frontend/pull/631))
- Removing or reordering an address row no longer turns the later addresses into a single street line ([#611](https://github.com/linagora/twake-contacts-frontend/pull/611))
- An address known only by its `LABEL` is shown, and an address with neither components nor label is no longer listed as an empty row ([#618](https://github.com/linagora/twake-contacts-frontend/pull/618))
- Phones, emails and addresses are labelled with their first known `TYPE` (`TEL;TYPE=VOICE,CELL`, `INTERNET,HOME`), and unexpected `TYPE` values no longer break the display ([#613](https://github.com/linagora/twake-contacts-frontend/pull/613))
- A malformed card no longer prevents the other contacts of a page or a search from being listed ([#614](https://github.com/linagora/twake-contacts-frontend/pull/614))
- An `EMAIL` written `MAILTO:`, with spaces, `?subject=` or `%40` is read as the address alone ([#616](https://github.com/linagora/twake-contacts-frontend/pull/616))
- A card without a usable `FN` is named from its `N`, organisation, nickname or first email before falling back to its file name ([#617](https://github.com/linagora/twake-contacts-frontend/pull/617))
- Cards whose file name contains `.vcf` inside the name are no longer confused with another card on export, delete, copy or move ([#615](https://github.com/linagora/twake-contacts-frontend/pull/615))
- Cards written by other clients under a file name not ending in `.vcf` (`x.VCF`, `abc`) can be opened, exported, saved, deleted, copied and moved, and a card named `.` or `..` is refused instead of reaching another resource ([#634](https://github.com/linagora/twake-contacts-frontend/pull/634))
- A contact whose file name holds a literal `%2F` opens correctly ([#633](https://github.com/linagora/twake-contacts-frontend/pull/633))
- An external sharee invited by email is no longer looked up as a user nor named "mailto:" in the sharing dialog ([#629](https://github.com/linagora/twake-contacts-frontend/pull/629))
- The phone and tablet navigation drawer closes when tapping "My contacts" ([#653](https://github.com/linagora/twake-contacts-frontend/pull/653))
- A contact opens again after being exported, instead of showing "Contact not found" ([#655](https://github.com/linagora/twake-contacts-frontend/pull/655))
- The contacts count of an added public address book is shown in the removal card and the share dialog ([#656](https://github.com/linagora/twake-contacts-frontend/pull/656))
- A failed contact listing is reported once, inline with its "Try Again" button, instead of also in a page banner ([#657](https://github.com/linagora/twake-contacts-frontend/pull/657))
- Saving a contact no longer overwrites a change made meanwhile by another user or CardDAV client: the edit form is refused when the contact changed, and saves the edited fields over the newer version when it changed none of them, otherwise asks to reload; creating a contact no longer replaces an existing card ([#649](https://github.com/linagora/twake-contacts-frontend/pull/649))
- A failed contact search now says "Search is unavailable, try again" instead of "No contacts found" ([#708](https://github.com/linagora/twake-contacts-frontend/pull/708))
- Merging duplicate contacts no longer copies a private contact into a shared or published address book: the merged card goes into a book whose audience is within that of every other copy's book ([#717](https://github.com/linagora/twake-contacts-frontend/pull/717))
- One address book with an unusual id (a space or a quote, created by another CardDAV client) no longer makes every contact search fail ([#704](https://github.com/linagora/twake-contacts-frontend/pull/704))
- The options to delete are hidden on domain address books, and their empty state is centred on mobile ([#699](https://github.com/linagora/twake-contacts-frontend/issues/699))
- The role selector of the invite field in the share dialog is kept, without extra padding ([#723](https://github.com/linagora/twake-contacts-frontend/pull/723))
- The user picker of the subscribe dialog no longer shows a placeholder such as "-" under users without an email ([#734](https://github.com/linagora/twake-contacts-frontend/pull/734))
- When the address books fail to load, "My contacts" and Merge no longer claim there are no contacts or duplicates and an address book URL no longer reports the book as not found: an offer to load them again is shown ([#732](https://github.com/linagora/twake-contacts-frontend/pull/732))
- Long pages scroll correctly on mobile ([#746](https://github.com/linagora/twake-contacts-frontend/pull/746))
- The domain contacts are listed, and the domain address book shown in the sidebar, even when the `dab` address book is empty or missing ([#749](https://github.com/linagora/twake-contacts-frontend/pull/749))
- A crafted `EMAIL` value no longer freezes the edit form of its contact; addresses longer than 254 characters are rejected ([#754](https://github.com/linagora/twake-contacts-frontend/pull/754))
- The German "Shared with me" tab reads "Mit mir geteilt" again instead of "Mir mitgeteilt" ([#766](https://github.com/linagora/twake-contacts-frontend/pull/766))
- The whole "Add contacts" placeholder of the share dialog is shown on phones: Send goes full width on its own line under the field ([#791](https://github.com/linagora/twake-contacts-frontend/pull/791))
- When the sign-in cannot start at load, the error page with its "Try Again" button is shown instead of a contacts skeleton that stayed on screen for ever ([#789](https://github.com/linagora/twake-contacts-frontend/pull/789))
- A long address book name no longer wraps in the phone top bar and pushes the Theme button off the screen: it is truncated with an ellipsis ([#790](https://github.com/linagora/twake-contacts-frontend/pull/790))
- The high contrast theme chosen in the common settings of Twake is applied instead of falling back to the light theme ([#795](https://github.com/linagora/twake-contacts-frontend/pull/795))
- The full type of a phone or an address ("Home", "Mobile") is shown on phones: the Type selector sits on its own line under the value ([#792](https://github.com/linagora/twake-contacts-frontend/pull/792))

### Security

- Inviting, changing the role of or removing a member in the share dialog no longer gives back their former access to sharees removed or downgraded in the meantime ([#753](https://github.com/linagora/twake-contacts-frontend/pull/753))
- Contact identifiers and import file names are kept out of Sentry reports: page URLs are reduced to their route pattern, DAV paths to `:userId/:bookId/:cardId`, and query strings, email addresses and console arguments are scrubbed from events and breadcrumbs ([#773](https://github.com/linagora/twake-contacts-frontend/pull/773))

## [1.1.1] - 2026-11-30

### Added

- Address book page header with its sharing status and the actions of the sidebar
- Private contacts application for authenticated users, with OIDC sign in through `@linagora/twake-oidc`
  and SSO logout
- Address books: listing in a sidebar sorted alphabetically and grouped by category (mine, shared, domain),
  creation, editing, deletion and removal of shared books, with confirmation toasts
- Address book sharing: share dialog with member roles, public discovery switch, discovery and
  subscription of address books shared by other users
- Domain address books
- Contacts: listing loaded page by page with the server cursor, sorting by name or email from the column
  headers, creation, editing and deletion in dedicated pages
- Copy and move of contacts between address books, with a destination picker
- Import of contacts into an address book, export of address books and contacts
- Search across the user's address books
- Contact popover and row actions: send an email, create an event, open a chat, copy details
- Responsive layout for phones, with a navigation drawer
- Twake top bar with the application menu and the account menu
- Real time updates over websocket
- Dark mode toggle
- English, French, Vietnamese, Russian, Spanish, German and Italian translations
- Runtime configuration via static JS files (`.env.js`, `appList.js`), validated at startup: `SSO_BASE_URL`,
  `SSO_CLIENT_ID`, `SSO_SCOPE`, `SSO_REDIRECT_URI` and `SIDE_SERVICE_BASE_URL` are required, and a missing or
  malformed setting shows a page naming it
- Bounded API retry policy: 15 s timeout per attempt, reads retried twice, writes never replayed automatically,
  a `Retry-After` header capped to 3 s
- Warning when a new contact's email already belongs to another contact
- High-contrast mode, switchable from every screen
- Skip link, a single main landmark, an h1 and a page title on every screen, and the interface language on
  the document
- Fallback page asking to refresh when the application bundle fails to load
- Build version in `version.js`, shown on the error page and sent as the Sentry release
- Docker image `linagora/twake-contacts-web`, with security headers and a configurable CSP `frame-ancestors`
- End to end test suite running against esn-sabre and the side service
- An information alert tells who will be able to see the contact when copying or moving it to a shared address book ([#721](https://github.com/linagora/twake-contacts-frontend/pull/721))

### Changed

- Dependabot only proposes `rstack` updates within >=0.8.5 <0.9.0 to remain compatible with
  `rslint-config-cozy-app@0.2.0`
- Upgrade the jsdom test environment from 26.1.0 to 31.0.0; development and tests now require Node.js
  24.15.0 or later in the 24.x series ([#521](https://github.com/linagora/twake-contacts-frontend/pull/521))
- The application talks to `twake-calendar-side-service` (`SIDE_SERVICE_BASE_URL`) instead of an OpenPaaS
  backend and the DAV server directly
- Emails and phones are listed by preference (`PREF`, or a `pref` token in `TYPE`), so the preferred email is the one used by the list, the mail composer and new events ([#612](https://github.com/linagora/twake-contacts-frontend/pull/612))
- A card with several `FN` variants is shown, sorted and given initials under the preferred one; the other single-value properties (`TITLE`, `NOTE`, `ROLE`, `ORG`, `NICKNAME`, `CATEGORIES`, `BDAY`) follow the same rule ([#632](https://github.com/linagora/twake-contacts-frontend/pull/632))
- Sidebar user interface improvements ([#662](https://github.com/linagora/twake-contacts-frontend/pull/662))
- The sharing indicator of your own address books moves to their entry in the sidebar ([#719](https://github.com/linagora/twake-contacts-frontend/pull/719))
- The theme now follows the theme of your Twake account (light when there is none, "auto" follows the system); the theme and high-contrast toggles only change the open page and are no longer saved ([#718](https://github.com/linagora/twake-contacts-frontend/pull/718))
- The theme is chosen from a theme picker, and high-contrast mode now uses the contrast scheme of the Twake design system ([#726](https://github.com/linagora/twake-contacts-frontend/pull/726))

### Fixed

- Address books whose ids match built-in object properties, such as `__proto__`, are stored and listed
  correctly without mutating previous application state
- Accessibility of the sidebar, the share dialog and the "Add a shared address book" dialog: accessible
  names, focus kept inside dialogs, keyboard submission
- Store kept up to date after creating, editing, moving or deleting a contact
- Listing errors: a failed page stays retryable, the error banner is cleared on navigation
- vCard handling: ADR components in RFC 6350 order, untyped phones and addresses kept untyped, trimmed emails
- Labels of address books without a name and of shared books named after their owner
- Long contact and address book names are ellipsized
- vCard round trips keep the card UID, the BDAY, TEL and ADR value types, the ADR components after the
  seventh and every value of a multi-valued EMAIL or TEL; malformed server answers (hrefs, ACLs, share
  access, invites, N components) no longer break a listing
- Contact ids are the decoded card file names, so cards with reserved characters open and save
- User and address book ids are decoded from DAV hrefs and encoded once in requests, and address book
  ids are encoded in navigation links, so ids containing spaces or reserved URL characters work
  consistently ([#514](https://github.com/linagora/twake-contacts-frontend/pull/514))
- Accessibility: labelled fields and value kinds, decorative icons hidden, hoverable tooltips, keyboard
  operable sidebar sections, focus kept in place after closing a popover, removing a row or saving, share
  and search results announced to screen readers
- Each contact action has one name everywhere, and address books are renamed with "Rename"
- Tablet-sized screens (769 to 1023 px wide) use the mobile layout, so address books stay reachable and the
  create button is no longer cut off
- Copy and move feedback names the contact and its destination
- Backend error messages are no longer shown to users
- Opening the sign-in callback page without a pending sign-in, by a reload, the Back button or a bookmark,
  signs in again instead of leaving a blank page ([#422](https://github.com/linagora/twake-contacts-frontend/pull/422))
- Phone numbers stored as `TEL` URIs are read whatever the case of `tel:`, and RFC 3966 `phone-context` parameters and percent escapes no longer end up in the displayed number ([#498](https://github.com/linagora/twake-contacts-frontend/pull/498))
- A moved contact is no longer listed twice when the destination already held a stale card with the same id ([#601](https://github.com/linagora/twake-contacts-frontend/pull/601))
- The contact count of an address book never goes below zero after a delete or a move ([#604](https://github.com/linagora/twake-contacts-frontend/pull/604))
- The Discovery switch of an address book shared with an Editor shows its real state and can unpublish it ([#605](https://github.com/linagora/twake-contacts-frontend/pull/605))
- Saving a contact keeps the multi-valued `ADR`, `ORG` and `N` components (a street on two lines, alternative organisation names) instead of joining them ([#602](https://github.com/linagora/twake-contacts-frontend/pull/602))
- Saving a contact keeps `ANNIVERSARY`, `IMPP`, `GENDER`, `GEO`, `TZ`, `LANG` and `REV`, which were deleted by any edit ([#609](https://github.com/linagora/twake-contacts-frontend/pull/609))
- Saving a contact keeps the parameters of its properties (`PREF`, `TYPE` list, `itemN` group, `ADR;LABEL`, `SORT-AS`, `LANGUAGE`, `ALTID`, `X-` parameters) for other clients ([#610](https://github.com/linagora/twake-contacts-frontend/pull/610))
- Saving a contact keeps every occurrence of `FN`, `ORG`, `NOTE`, `NICKNAME`, `TITLE`, `ROLE`, `BDAY` and `CATEGORIES`, language variants included ([#607](https://github.com/linagora/twake-contacts-frontend/pull/607))
- Saving a contact keeps the `N` components the form does not edit (additional names, prefix, suffix) ([#608](https://github.com/linagora/twake-contacts-frontend/pull/608))
- Saving a contact whose name is unchanged keeps its display name (`FN`) as written by another client, and `N;SORT-AS` is kept when the name only had surrounding spaces ([#606](https://github.com/linagora/twake-contacts-frontend/pull/606), [#630](https://github.com/linagora/twake-contacts-frontend/pull/630))
- Saving a contact keeps an `X-ABLabel` or `X-ABADR` that was alone in its group ([#631](https://github.com/linagora/twake-contacts-frontend/pull/631))
- Removing or reordering an address row no longer turns the later addresses into a single street line ([#611](https://github.com/linagora/twake-contacts-frontend/pull/611))
- An address known only by its `LABEL` is shown, and an address with neither components nor label is no longer listed as an empty row ([#618](https://github.com/linagora/twake-contacts-frontend/pull/618))
- Phones, emails and addresses are labelled with their first known `TYPE` (`TEL;TYPE=VOICE,CELL`, `INTERNET,HOME`), and unexpected `TYPE` values no longer break the display ([#613](https://github.com/linagora/twake-contacts-frontend/pull/613))
- A malformed card no longer prevents the other contacts of a page or a search from being listed ([#614](https://github.com/linagora/twake-contacts-frontend/pull/614))
- An `EMAIL` written `MAILTO:`, with spaces, `?subject=` or `%40` is read as the address alone ([#616](https://github.com/linagora/twake-contacts-frontend/pull/616))
- A card without a usable `FN` is named from its `N`, organisation, nickname or first email before falling back to its file name ([#617](https://github.com/linagora/twake-contacts-frontend/pull/617))
- Cards whose file name contains `.vcf` inside the name are no longer confused with another card on export, delete, copy or move ([#615](https://github.com/linagora/twake-contacts-frontend/pull/615))
- Cards written by other clients under a file name not ending in `.vcf` (`x.VCF`, `abc`) can be opened, exported, saved, deleted, copied and moved, and a card named `.` or `..` is refused instead of reaching another resource ([#634](https://github.com/linagora/twake-contacts-frontend/pull/634))
- A contact whose file name holds a literal `%2F` opens correctly ([#633](https://github.com/linagora/twake-contacts-frontend/pull/633))
- An external sharee invited by email is no longer looked up as a user nor named "mailto:" in the sharing dialog ([#629](https://github.com/linagora/twake-contacts-frontend/pull/629))
- The phone and tablet navigation drawer closes when tapping "My contacts" ([#653](https://github.com/linagora/twake-contacts-frontend/pull/653))
- A contact opens again after being exported, instead of showing "Contact not found" ([#655](https://github.com/linagora/twake-contacts-frontend/pull/655))
- The contacts count of an added public address book is shown in the removal card and the share dialog ([#656](https://github.com/linagora/twake-contacts-frontend/pull/656))
- A failed contact listing is reported once, inline with its "Try Again" button, instead of also in a page banner ([#657](https://github.com/linagora/twake-contacts-frontend/pull/657))
- Saving a contact no longer overwrites a change made meanwhile by another user or CardDAV client: the edit form is refused when the contact changed, and saves the edited fields over the newer version when it changed none of them, otherwise asks to reload; creating a contact no longer replaces an existing card ([#649](https://github.com/linagora/twake-contacts-frontend/pull/649))
- A failed contact search now says "Search is unavailable, try again" instead of "No contacts found" ([#708](https://github.com/linagora/twake-contacts-frontend/pull/708))
- Merging duplicate contacts no longer copies a private contact into a shared or published address book: the merged card goes into a book whose audience is within that of every other copy's book ([#717](https://github.com/linagora/twake-contacts-frontend/pull/717))
- One address book with an unusual id (a space or a quote, created by another CardDAV client) no longer makes every contact search fail ([#704](https://github.com/linagora/twake-contacts-frontend/pull/704))
- The options to delete are hidden on domain address books, and their empty state is centred on mobile ([#699](https://github.com/linagora/twake-contacts-frontend/issues/699))
- The role selector of the invite field in the share dialog is kept, without extra padding ([#723](https://github.com/linagora/twake-contacts-frontend/pull/723))

## [1.1.0] - 2026-11-25

### Added

- Address book page header with its sharing status and the actions of the sidebar
- Private contacts application for authenticated users, with OIDC sign in through `@linagora/twake-oidc`
  and SSO logout
- Address books: listing in a sidebar sorted alphabetically and grouped by category (mine, shared, domain),
  creation, editing, deletion and removal of shared books, with confirmation toasts
- Address book sharing: share dialog with member roles, public discovery switch, discovery and
  subscription of address books shared by other users
- Domain address books
- Contacts: listing loaded page by page with the server cursor, sorting by name or email from the column
  headers, creation, editing and deletion in dedicated pages
- Copy and move of contacts between address books, with a destination picker
- Import of contacts into an address book, export of address books and contacts
- Search across the user's address books
- Contact popover and row actions: send an email, create an event, open a chat, copy details
- Responsive layout for phones, with a navigation drawer
- Twake top bar with the application menu and the account menu
- Real time updates over websocket
- Dark mode toggle
- English, French, Vietnamese, Russian, Spanish, German and Italian translations
- Runtime configuration via static JS files (`.env.js`, `appList.js`), validated at startup: `SSO_BASE_URL`,
  `SSO_CLIENT_ID`, `SSO_SCOPE`, `SSO_REDIRECT_URI` and `SIDE_SERVICE_BASE_URL` are required, and a missing or
  malformed setting shows a page naming it
- Bounded API retry policy: 15 s timeout per attempt, reads retried twice, writes never replayed automatically,
  a `Retry-After` header capped to 3 s
- Warning when a new contact's email already belongs to another contact
- High-contrast mode, switchable from every screen
- Skip link, a single main landmark, an h1 and a page title on every screen, and the interface language on
  the document
- Fallback page asking to refresh when the application bundle fails to load
- Build version in `version.js`, shown on the error page and sent as the Sentry release
- Docker image `linagora/twake-contacts-web`, with security headers and a configurable CSP `frame-ancestors`
- End to end test suite running against esn-sabre and the side service
- Duplicate contacts can be merged, with the address book of each contact shown, the possibility to dismiss a group of duplicates, and a confirmation before merging all ([#639](https://github.com/linagora/twake-contacts-frontend/pull/639))

### Changed

- Dependabot only proposes `rstack` updates within >=0.8.5 <0.9.0 to remain compatible with
  `rslint-config-cozy-app@0.2.0`
- Upgrade the jsdom test environment from 26.1.0 to 31.0.0; development and tests now require Node.js
  24.15.0 or later in the 24.x series ([#521](https://github.com/linagora/twake-contacts-frontend/pull/521))
- The application talks to `twake-calendar-side-service` (`SIDE_SERVICE_BASE_URL`) instead of an OpenPaaS
  backend and the DAV server directly
- Emails and phones are listed by preference (`PREF`, or a `pref` token in `TYPE`), so the preferred email is the one used by the list, the mail composer and new events ([#612](https://github.com/linagora/twake-contacts-frontend/pull/612))
- A card with several `FN` variants is shown, sorted and given initials under the preferred one; the other single-value properties (`TITLE`, `NOTE`, `ROLE`, `ORG`, `NICKNAME`, `CATEGORIES`, `BDAY`) follow the same rule ([#632](https://github.com/linagora/twake-contacts-frontend/pull/632))
- Sidebar user interface improvements ([#662](https://github.com/linagora/twake-contacts-frontend/pull/662))

### Fixed

- Address books whose ids match built-in object properties, such as `__proto__`, are stored and listed
  correctly without mutating previous application state
- Accessibility of the sidebar, the share dialog and the "Add a shared address book" dialog: accessible
  names, focus kept inside dialogs, keyboard submission
- Store kept up to date after creating, editing, moving or deleting a contact
- Listing errors: a failed page stays retryable, the error banner is cleared on navigation
- vCard handling: ADR components in RFC 6350 order, untyped phones and addresses kept untyped, trimmed emails
- Labels of address books without a name and of shared books named after their owner
- Long contact and address book names are ellipsized
- vCard round trips keep the card UID, the BDAY, TEL and ADR value types, the ADR components after the
  seventh and every value of a multi-valued EMAIL or TEL; malformed server answers (hrefs, ACLs, share
  access, invites, N components) no longer break a listing
- Contact ids are the decoded card file names, so cards with reserved characters open and save
- User and address book ids are decoded from DAV hrefs and encoded once in requests, and address book
  ids are encoded in navigation links, so ids containing spaces or reserved URL characters work
  consistently ([#514](https://github.com/linagora/twake-contacts-frontend/pull/514))
- Accessibility: labelled fields and value kinds, decorative icons hidden, hoverable tooltips, keyboard
  operable sidebar sections, focus kept in place after closing a popover, removing a row or saving, share
  and search results announced to screen readers
- Each contact action has one name everywhere, and address books are renamed with "Rename"
- Tablet-sized screens (769 to 1023 px wide) use the mobile layout, so address books stay reachable and the
  create button is no longer cut off
- Copy and move feedback names the contact and its destination
- Backend error messages are no longer shown to users
- Opening the sign-in callback page without a pending sign-in, by a reload, the Back button or a bookmark,
  signs in again instead of leaving a blank page ([#422](https://github.com/linagora/twake-contacts-frontend/pull/422))
- Phone numbers stored as `TEL` URIs are read whatever the case of `tel:`, and RFC 3966 `phone-context` parameters and percent escapes no longer end up in the displayed number ([#498](https://github.com/linagora/twake-contacts-frontend/pull/498))
- A moved contact is no longer listed twice when the destination already held a stale card with the same id ([#601](https://github.com/linagora/twake-contacts-frontend/pull/601))
- The contact count of an address book never goes below zero after a delete or a move ([#604](https://github.com/linagora/twake-contacts-frontend/pull/604))
- The Discovery switch of an address book shared with an Editor shows its real state and can unpublish it ([#605](https://github.com/linagora/twake-contacts-frontend/pull/605))
- Saving a contact keeps the multi-valued `ADR`, `ORG` and `N` components (a street on two lines, alternative organisation names) instead of joining them ([#602](https://github.com/linagora/twake-contacts-frontend/pull/602))
- Saving a contact keeps `ANNIVERSARY`, `IMPP`, `GENDER`, `GEO`, `TZ`, `LANG` and `REV`, which were deleted by any edit ([#609](https://github.com/linagora/twake-contacts-frontend/pull/609))
- Saving a contact keeps the parameters of its properties (`PREF`, `TYPE` list, `itemN` group, `ADR;LABEL`, `SORT-AS`, `LANGUAGE`, `ALTID`, `X-` parameters) for other clients ([#610](https://github.com/linagora/twake-contacts-frontend/pull/610))
- Saving a contact keeps every occurrence of `FN`, `ORG`, `NOTE`, `NICKNAME`, `TITLE`, `ROLE`, `BDAY` and `CATEGORIES`, language variants included ([#607](https://github.com/linagora/twake-contacts-frontend/pull/607))
- Saving a contact keeps the `N` components the form does not edit (additional names, prefix, suffix) ([#608](https://github.com/linagora/twake-contacts-frontend/pull/608))
- Saving a contact whose name is unchanged keeps its display name (`FN`) as written by another client, and `N;SORT-AS` is kept when the name only had surrounding spaces ([#606](https://github.com/linagora/twake-contacts-frontend/pull/606), [#630](https://github.com/linagora/twake-contacts-frontend/pull/630))
- Saving a contact keeps an `X-ABLabel` or `X-ABADR` that was alone in its group ([#631](https://github.com/linagora/twake-contacts-frontend/pull/631))
- Removing or reordering an address row no longer turns the later addresses into a single street line ([#611](https://github.com/linagora/twake-contacts-frontend/pull/611))
- An address known only by its `LABEL` is shown, and an address with neither components nor label is no longer listed as an empty row ([#618](https://github.com/linagora/twake-contacts-frontend/pull/618))
- Phones, emails and addresses are labelled with their first known `TYPE` (`TEL;TYPE=VOICE,CELL`, `INTERNET,HOME`), and unexpected `TYPE` values no longer break the display ([#613](https://github.com/linagora/twake-contacts-frontend/pull/613))
- A malformed card no longer prevents the other contacts of a page or a search from being listed ([#614](https://github.com/linagora/twake-contacts-frontend/pull/614))
- An `EMAIL` written `MAILTO:`, with spaces, `?subject=` or `%40` is read as the address alone ([#616](https://github.com/linagora/twake-contacts-frontend/pull/616))
- A card without a usable `FN` is named from its `N`, organisation, nickname or first email before falling back to its file name ([#617](https://github.com/linagora/twake-contacts-frontend/pull/617))
- Cards whose file name contains `.vcf` inside the name are no longer confused with another card on export, delete, copy or move ([#615](https://github.com/linagora/twake-contacts-frontend/pull/615))
- Cards written by other clients under a file name not ending in `.vcf` (`x.VCF`, `abc`) can be opened, exported, saved, deleted, copied and moved, and a card named `.` or `..` is refused instead of reaching another resource ([#634](https://github.com/linagora/twake-contacts-frontend/pull/634))
- A contact whose file name holds a literal `%2F` opens correctly ([#633](https://github.com/linagora/twake-contacts-frontend/pull/633))
- An external sharee invited by email is no longer looked up as a user nor named "mailto:" in the sharing dialog ([#629](https://github.com/linagora/twake-contacts-frontend/pull/629))
- The phone and tablet navigation drawer closes when tapping "My contacts" ([#653](https://github.com/linagora/twake-contacts-frontend/pull/653))
- A contact opens again after being exported, instead of showing "Contact not found" ([#655](https://github.com/linagora/twake-contacts-frontend/pull/655))
- The contacts count of an added public address book is shown in the removal card and the share dialog ([#656](https://github.com/linagora/twake-contacts-frontend/pull/656))
- A failed contact listing is reported once, inline with its "Try Again" button, instead of also in a page banner ([#657](https://github.com/linagora/twake-contacts-frontend/pull/657))
- Saving a contact no longer overwrites a change made meanwhile by another user or CardDAV client: the edit form is refused when the contact changed, and saves the edited fields over the newer version when it changed none of them, otherwise asks to reload; creating a contact no longer replaces an existing card ([#649](https://github.com/linagora/twake-contacts-frontend/pull/649))
- A card whose file name holds a `/` (`/.vcf`, `a/.vcf`, `./.vcf`) opens and is deleted as itself, instead of deleting the address book or failing to open ([#683](https://github.com/linagora/twake-contacts-frontend/pull/683))
- Saving a contact keeps a blank grouped `ADR` from Apple or Google and its `X-ABLabel`, which were dropped by any edit ([#682](https://github.com/linagora/twake-contacts-frontend/pull/682))
- A card without `FN` whose `N` holds only a prefix, additional name or suffix is named from those components instead of its file name ([#681](https://github.com/linagora/twake-contacts-frontend/pull/681))
- The buttons of the contact list header are in the right order ([#674](https://github.com/linagora/twake-contacts-frontend/pull/674), [#676](https://github.com/linagora/twake-contacts-frontend/pull/676))
- The chevron of the shared address books section is hidden when there are no shared books ([#696](https://github.com/linagora/twake-contacts-frontend/pull/696))
- The "More actions" tooltip of a contact row no longer covers its Edit button and catches the first click ([#695](https://github.com/linagora/twake-contacts-frontend/pull/695))
- The remove button of each member in the Share dialog is named after the member ("Remove <name>") ([#702](https://github.com/linagora/twake-contacts-frontend/pull/702))
- No websocket ticket is requested, and no retry made every 12-14 s, when `WEBSOCKET_URL` is not configured ([#706](https://github.com/linagora/twake-contacts-frontend/pull/706))

## [1.0.1] - 2026-11-18

### Added

- Address book page header with its sharing status and the actions of the sidebar
- Private contacts application for authenticated users, with OIDC sign in through `@linagora/twake-oidc`
  and SSO logout
- Address books: listing in a sidebar sorted alphabetically and grouped by category (mine, shared, domain),
  creation, editing, deletion and removal of shared books, with confirmation toasts
- Address book sharing: share dialog with member roles, public discovery switch, discovery and
  subscription of address books shared by other users
- Domain address books
- Contacts: listing loaded page by page with the server cursor, sorting by name or email from the column
  headers, creation, editing and deletion in dedicated pages
- Copy and move of contacts between address books, with a destination picker
- Import of contacts into an address book, export of address books and contacts
- Search across the user's address books
- Contact popover and row actions: send an email, create an event, open a chat, copy details
- Responsive layout for phones, with a navigation drawer
- Twake top bar with the application menu and the account menu
- Real time updates over websocket
- Dark mode toggle
- English, French, Vietnamese, Russian, Spanish, German and Italian translations
- Runtime configuration via static JS files (`.env.js`, `appList.js`), validated at startup: `SSO_BASE_URL`,
  `SSO_CLIENT_ID`, `SSO_SCOPE`, `SSO_REDIRECT_URI` and `SIDE_SERVICE_BASE_URL` are required, and a missing or
  malformed setting shows a page naming it
- Bounded API retry policy: 15 s timeout per attempt, reads retried twice, writes never replayed automatically,
  a `Retry-After` header capped to 3 s
- Warning when a new contact's email already belongs to another contact
- High-contrast mode, switchable from every screen
- Skip link, a single main landmark, an h1 and a page title on every screen, and the interface language on
  the document
- Fallback page asking to refresh when the application bundle fails to load
- Build version in `version.js`, shown on the error page and sent as the Sentry release
- Docker image `linagora/twake-contacts-web`, with security headers and a configurable CSP `frame-ancestors`
- End to end test suite running against esn-sabre and the side service

### Changed

- Dependabot only proposes `rstack` updates within >=0.8.5 <0.9.0 to remain compatible with
  `rslint-config-cozy-app@0.2.0`
- Upgrade the jsdom test environment from 26.1.0 to 31.0.0; development and tests now require Node.js
  24.15.0 or later in the 24.x series ([#521](https://github.com/linagora/twake-contacts-frontend/pull/521))
- The application talks to `twake-calendar-side-service` (`SIDE_SERVICE_BASE_URL`) instead of an OpenPaaS
  backend and the DAV server directly
- Emails and phones are listed by preference (`PREF`, or a `pref` token in `TYPE`), so the preferred email is the one used by the list, the mail composer and new events ([#612](https://github.com/linagora/twake-contacts-frontend/pull/612))
- A card with several `FN` variants is shown, sorted and given initials under the preferred one; the other single-value properties (`TITLE`, `NOTE`, `ROLE`, `ORG`, `NICKNAME`, `CATEGORIES`, `BDAY`) follow the same rule ([#632](https://github.com/linagora/twake-contacts-frontend/pull/632))

### Fixed

- Address books whose ids match built-in object properties, such as `__proto__`, are stored and listed
  correctly without mutating previous application state
- Accessibility of the sidebar, the share dialog and the "Add a shared address book" dialog: accessible
  names, focus kept inside dialogs, keyboard submission
- Store kept up to date after creating, editing, moving or deleting a contact
- Listing errors: a failed page stays retryable, the error banner is cleared on navigation
- vCard handling: ADR components in RFC 6350 order, untyped phones and addresses kept untyped, trimmed emails
- Labels of address books without a name and of shared books named after their owner
- Long contact and address book names are ellipsized
- vCard round trips keep the card UID, the BDAY, TEL and ADR value types, the ADR components after the
  seventh and every value of a multi-valued EMAIL or TEL; malformed server answers (hrefs, ACLs, share
  access, invites, N components) no longer break a listing
- Contact ids are the decoded card file names, so cards with reserved characters open and save
- User and address book ids are decoded from DAV hrefs and encoded once in requests, and address book
  ids are encoded in navigation links, so ids containing spaces or reserved URL characters work
  consistently ([#514](https://github.com/linagora/twake-contacts-frontend/pull/514))
- Accessibility: labelled fields and value kinds, decorative icons hidden, hoverable tooltips, keyboard
  operable sidebar sections, focus kept in place after closing a popover, removing a row or saving, share
  and search results announced to screen readers
- Each contact action has one name everywhere, and address books are renamed with "Rename"
- Tablet-sized screens (769 to 1023 px wide) use the mobile layout, so address books stay reachable and the
  create button is no longer cut off
- Copy and move feedback names the contact and its destination
- Backend error messages are no longer shown to users
- Opening the sign-in callback page without a pending sign-in, by a reload, the Back button or a bookmark,
  signs in again instead of leaving a blank page ([#422](https://github.com/linagora/twake-contacts-frontend/pull/422))
- Phone numbers stored as `TEL` URIs are read whatever the case of `tel:`, and RFC 3966 `phone-context` parameters and percent escapes no longer end up in the displayed number ([#498](https://github.com/linagora/twake-contacts-frontend/pull/498))
- A moved contact is no longer listed twice when the destination already held a stale card with the same id ([#601](https://github.com/linagora/twake-contacts-frontend/pull/601))
- The contact count of an address book never goes below zero after a delete or a move ([#604](https://github.com/linagora/twake-contacts-frontend/pull/604))
- The Discovery switch of an address book shared with an Editor shows its real state and can unpublish it ([#605](https://github.com/linagora/twake-contacts-frontend/pull/605))
- Saving a contact keeps the multi-valued `ADR`, `ORG` and `N` components (a street on two lines, alternative organisation names) instead of joining them ([#602](https://github.com/linagora/twake-contacts-frontend/pull/602))
- Saving a contact keeps `ANNIVERSARY`, `IMPP`, `GENDER`, `GEO`, `TZ`, `LANG` and `REV`, which were deleted by any edit ([#609](https://github.com/linagora/twake-contacts-frontend/pull/609))
- Saving a contact keeps the parameters of its properties (`PREF`, `TYPE` list, `itemN` group, `ADR;LABEL`, `SORT-AS`, `LANGUAGE`, `ALTID`, `X-` parameters) for other clients ([#610](https://github.com/linagora/twake-contacts-frontend/pull/610))
- Saving a contact keeps every occurrence of `FN`, `ORG`, `NOTE`, `NICKNAME`, `TITLE`, `ROLE`, `BDAY` and `CATEGORIES`, language variants included ([#607](https://github.com/linagora/twake-contacts-frontend/pull/607))
- Saving a contact keeps the `N` components the form does not edit (additional names, prefix, suffix) ([#608](https://github.com/linagora/twake-contacts-frontend/pull/608))
- Saving a contact whose name is unchanged keeps its display name (`FN`) as written by another client, and `N;SORT-AS` is kept when the name only had surrounding spaces ([#606](https://github.com/linagora/twake-contacts-frontend/pull/606), [#630](https://github.com/linagora/twake-contacts-frontend/pull/630))
- Saving a contact keeps an `X-ABLabel` or `X-ABADR` that was alone in its group ([#631](https://github.com/linagora/twake-contacts-frontend/pull/631))
- Removing or reordering an address row no longer turns the later addresses into a single street line ([#611](https://github.com/linagora/twake-contacts-frontend/pull/611))
- An address known only by its `LABEL` is shown, and an address with neither components nor label is no longer listed as an empty row ([#618](https://github.com/linagora/twake-contacts-frontend/pull/618))
- Phones, emails and addresses are labelled with their first known `TYPE` (`TEL;TYPE=VOICE,CELL`, `INTERNET,HOME`), and unexpected `TYPE` values no longer break the display ([#613](https://github.com/linagora/twake-contacts-frontend/pull/613))
- A malformed card no longer prevents the other contacts of a page or a search from being listed ([#614](https://github.com/linagora/twake-contacts-frontend/pull/614))
- An `EMAIL` written `MAILTO:`, with spaces, `?subject=` or `%40` is read as the address alone ([#616](https://github.com/linagora/twake-contacts-frontend/pull/616))
- A card without a usable `FN` is named from its `N`, organisation, nickname or first email before falling back to its file name ([#617](https://github.com/linagora/twake-contacts-frontend/pull/617))
- Cards whose file name contains `.vcf` inside the name are no longer confused with another card on export, delete, copy or move ([#615](https://github.com/linagora/twake-contacts-frontend/pull/615))
- Cards written by other clients under a file name not ending in `.vcf` (`x.VCF`, `abc`) can be opened, exported, saved, deleted, copied and moved, and a card named `.` or `..` is refused instead of reaching another resource ([#634](https://github.com/linagora/twake-contacts-frontend/pull/634))
- A contact whose file name holds a literal `%2F` opens correctly ([#633](https://github.com/linagora/twake-contacts-frontend/pull/633))
- An external sharee invited by email is no longer looked up as a user nor named "mailto:" in the sharing dialog ([#629](https://github.com/linagora/twake-contacts-frontend/pull/629))
- A card named `.` or `..` is no longer listed among the contacts or the search results, where its actions could only fail ([#640](https://github.com/linagora/twake-contacts-frontend/pull/640))
- The Discovery switch of the Share dialog keeps the focus while it saves, so Escape still closes the dialog, and it ignores changes until the save ends ([#645](https://github.com/linagora/twake-contacts-frontend/pull/645))
