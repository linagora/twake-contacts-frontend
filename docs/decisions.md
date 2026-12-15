# Decisions

Decisions taken on twake-contacts-frontend, oldest first, one log for every package of the repository. From 2026-11-23, a new entry names the packages it covers in its Scope line; the entries before that date stay as written. Append only: a decision that changes gets a new entry that replaces the old one and cites it. Entry format: the `twake-decisions` skill of [linagora/twake-guidelines](https://github.com/linagora/twake-guidelines/blob/main/skills/twake-decisions/SKILL.md).

Categories: UX, UI, Product, Architecture, Infra, Tech.

## 2026-11-21, [UX] A card without FN is named from every N component

- Decision: a card with no usable FN is named from its given and family names; when both are blank, from its other N components in reading order (prefix, given, additional, family, suffix, blank ones skipped), before ORG, NICKNAME, email and the file name.
- Decided by: Benoit Tellier, [issue #680](https://github.com/linagora/twake-contacts-frontend/issues/680)
- Why: a card that holds a name must never be shown under its file name or UUID.
- Scope: desktop and mobile, contact listing, contact page and search.

## 2026-11-21, [Architecture] A repeated property the contact does not show is written back as read

- Decision: an EMAIL, TEL, ADR, SOCIALPROFILE or URL that yields nothing to show (blank, or unreadable) is kept in `passthroughProps` and written back as read on save, so its group stays carried and its X-ABLabel / X-ABADR companion is kept.
- Decided by: agent (PR for [#679](https://github.com/linagora/twake-contacts-frontend/issues/679)), to be confirmed by chibenwa
- Why: a save with the form unchanged must not delete what another CardDAV client wrote; a companion is only dropped when the user deleted the property of its group.
- Scope: both, `normalizeContact` / `denormalizeContact` of @contacts/common.

## 2026-11-21, [Architecture] A card id round-trips to the file name the server listed

- Decision: `cardIdOf` strips ".vcf" only when the stem left is not empty and does not end with the verbatim mark "/"; any other file name (`.vcf`, `/.vcf`, `a/.vcf`, `x.VCF`) becomes its id followed by "/". `cardFileName` throws for the empty id, an empty name, "." and "..", so no id ever addresses the book or another card.
- Decided by: agent (session for [#678](https://github.com/linagora/twake-contacts-frontend/issues/678)), to be confirmed by chibenwa
- Why: decoded file names can hold a "/" (href `%2F.vcf`), which collided with the mark, so DELETE reached the address book itself.
- Scope: desktop and mobile, every request that addresses a card (`common/src/api/davPaths.ts`).

## 2026-11-23, [Architecture] One decisions log at the repo root

- Decision: the repository keeps a single `docs/decisions.md` at its root for every package, and an entry names the packages it covers in its Scope line; packages keep no log of their own.
- Decided by: Crash-- (CTO), following [JF-Cozy's review of linagora/twake-ui#262](https://github.com/linagora/twake-ui/pull/262#discussion_r4663460487)
- Why: a decision often spans packages, and the `twake-decisions` skill looks up `docs/decisions.md` at the root.
- Scope: the whole repository, every package.

## 2026-11-24, [Infra] A fork pull request runs no code before a linagora member vouches for its head commit

- Decision: the Jenkinsfile starts with an `Authorize fork` stage: a pull request from a fork runs nothing of its own (build, tests, scripts, post actions) unless the fork owner is a linagora member, or a member approved its head commit, submitted a review "Build this please" on it, or commented "Build this please <sha>" with its full id. No credential is bound at pipeline level; `github` and `dockerHub` are bound only around the steps that use them (`withGithubCredential`, `withDockerHubLogin` with a throwaway Docker config). The block holding these helpers is the same in the Jenkinsfiles of twake-contacts-frontend, twake-calendar-frontend, twake-calendar-side-service, webadmin-proxy, tmail-flutter, esn-sabre, tmail-backend and twake-mail-admin, and is changed in all of them.
- Decided by: Benoit Tellier, after the twake-qa security review of twake-calendar-side-service (SEV-1, 2026-11-23); the pipeline of twake-contacts-frontend is the model.
- Why: the agents are persistent and shared, so code of a pull request that runs before the check can read a credential bound later in the same build, or leave a process behind for a later one. A review is tied to a commit by GitHub, unlike a comment, so a commit pushed after the approval is not built until a member reviews it again.
- Scope: `Jenkinsfile`: the existing check is kept; it now reads the fork owner of a renamed fork (`CHANGE_FORK` as `owner/repository`).

## 2026-11-23, [Architecture] A contact keeps the ETag of its stored vCard

- Decision: the ETag read with a card is stored on the contact without the `-json` suffix esn-sabre adds to its jCard representation, so `If-Match` on save carries the ETag of the stored vCard.
- Decided by: agent (PR [#690](https://github.com/linagora/twake-contacts-frontend/pull/690), esn-sabre 2.5.0.7), to be confirmed by chibenwa
- Why: since esn-sabre 2.5.0.7 (linagora/esn-sabre#854) a jCard GET answers `"<stored>-json"`, while `If-Match` is still evaluated against the stored ETag: every update of a contact read as jCard got HTTP 412.
- Scope: both, `etagOf` of `common/src/features/Contacts/ContactsDao.ts`.

## 2026-11-24, [UI] A hoverable tooltip never sits over another control of its row

- Decision: an interactive (hoverable) tooltip is placed where no other control of its row or of the next row lies; when the control ends the row, the tooltip is anchored beside the whole group of controls (`slotProps.popper.anchorEl`) rather than beside the control. The "More actions" tooltip of a contact row sits left of the row actions, not right of its button. Interactive tooltips are kept: `disableInteractive` is not used.
- Decided by: agent (PR for [#694](https://github.com/linagora/twake-contacts-frontend/issues/694)), to be confirmed by chibenwa
- Why: with no room on its right, Popper flipped the "More actions" tooltip onto the Edit pencil, and a tooltip kept open by the focus returned on Escape caught the pencil's click. Hoverable tooltips are required for accessibility (WCAG 1.4.13).
- Scope: @contacts/private, desktop contact list row actions (`ContactRowActions.tsx`); the sidebar book name tooltip already follows it.

## 2026-11-26, [Product] A merged contact is written into the least shared book of its copies

- Decision: merging duplicates writes the merged card into a book whose audience (its sharees, and everyone when it is published) is within the audience of the book of every other copy; among those books, the most complete copy is kept. A group with no such book (copies in books shared with different users) is not merged, by "Merge" or by "Merge all", and says why. Who can read each book is read from the server (`{DAV:}invite` and ACL) when the merge runs, not taken from the scan.
- Decided by: agent (PR for [#716](https://github.com/linagora/twake-contacts-frontend/issues/716)), to be confirmed by chibenwa
- Why: the most complete copy used to win, so a merge copied the details of a private contact into a book shared or published with others, and a sharee with write rights could plant the richest card to receive them.
- Scope: @contacts/common (`buildMergedContactPlan`, `executeGroupMerge`, `bookAudience.ts`) and the merge page of @contacts/private.
  
## 2026-11-25, [UX] A failed contact search says so, and a new query cancels the previous one

- Decision: when the contact search request fails (network, 5xx, expired session), the search bar shows and announces "Search is unavailable, try again" (`contacts.search.failed`) instead of "No contacts found". Each new query aborts the search request of the previous one, whose answer or failure is then ignored.
- Decided by: agent (PR for [#707](https://github.com/linagora/twake-contacts-frontend/issues/707)), to be confirmed by chibenwa
- Why: a failure shown as an empty result tells the user that contacts they have do not exist, and may lead them to create a duplicate; without cancellation, a late answer to an old query could overwrite the results of the newer one.
- Scope: @contacts/private search bar (`ContactSearchBar.tsx`); @contacts/common `searchContacts` and `useContactSearch` take an optional `AbortSignal`.

## 2026-11-25, [Architecture] The search leaves out the books the search service refuses

- Decision: `searchContacts` sends only the book references whose user and book ids match `[a-zA-Z0-9._~-]+`, the ids the side service accepts; a book with another id (a space, a quote, a nul byte) is not searched, and no request is sent when no book is left. A search that still fails is reported as such (see the decision of #707).
- Decided by: agent (PR for [#703](https://github.com/linagora/twake-contacts-frontend/issues/703)), to be confirmed by chibenwa
- Why: the side service rejects the whole multi-book request for one invalid reference, so one book created by another CardDAV client broke the search of every book, silently.
- Scope: @contacts/common (`ContactsDao.searchContacts`, used by the search bar and the duplicate email warning).

## 2026-11-26, [Product] The domain address book menu offers export

- Decision: the domain address book's actions menu offers Export as its only action.
- Decided by: agent (review of [PR #700](https://github.com/linagora/twake-contacts-frontend/pull/700#discussion_r4692195824)), to be confirmed by chibenwa
- Why: exporting reads the directory and is compatible with its read-only access.
- Scope: desktop and mobile, address book actions in @contacts/private.

## 2026-11-26, [UI] The no-contacts state centers within the page content

- Decision: the no-contacts state centers in the available page space when it fits and scrolls with the page when it overflows.
- Decided by: agent (review of [PR #700](https://github.com/linagora/twake-contacts-frontend/pull/700#discussion_r4692195847)), to be confirmed by chibenwa
- Why: the empty-state action stays reachable on short screens and with enlarged text.
- Scope: desktop and mobile, empty address-book pages in @contacts/private.

## 2026-11-27, [Product] The theme comes from the account, the debug toggles store nothing

- Decision: the theme is the `theme` of the `core` user configuration, the setting Twake Calendar writes (light when there is none, its `auto` following the system); the theme and high-contrast toggles are debug switches that change the open page only and are saved neither to the account nor to the browser.
- Decided by: Camille Moussu, [PR #718](https://github.com/linagora/twake-contacts-frontend/pull/718)
- Why: the toggles are there to debug; the user chooses the theme in the settings of the other Twake apps.
- Scope: both, `ThemeSync`, `ThemeToggle` and `ContrastToggle` of @contacts/common.

## 2026-11-27, [UI] High contrast is the twake-mui `contrast` scheme, with no override of its own

- Decision: replaces, for the high contrast, the decision of 2026-11-27, "The theme comes from the account, the debug toggles store nothing". High contrast is the `contrast` scheme of twake-mui 22 as it ships, applied through `useApplyColorScheme`: the app defines no theme options or style overrides of its own (the high-contrast theme options of #527 are removed). It is picked in the theme picker, which replaces the high-contrast toggle; with no theme picked on the page, the OS "more contrast" or forced-colors setting still opens the page in it.
- Decided by: Camille Moussu, in a Claude Code session on branch `ui-improvements`, 2026-11-27
- Why: the contrast scheme belongs to the design system, so every Twake app shows the same one, and the users who need it keep reaching it.
- Scope: both, `ThemeSync` and `SettingsSlice` of @contacts/common; `highContrastTheme.ts`, `ContrastToggle` and `contrastMode.ts` are deleted.

## 2026-11-27, [UX] The theme picker replaces the theme and high-contrast toggles, and stores nothing

- Decision: a theme picker offering Light, Dark, System and High contrast (the twake-mui schemes `light`, `dark`, `auto`, `contrast`) replaces the debug theme toggle and the high-contrast toggle. It sits where the high-contrast toggle was: next to the search bar on large screens, in the mobile top bar and in the share dialog. It is shown when `THEME_PICKER` (which replaces `CONTRAST_TOGGLE`) or `DEBUG` is `true`. Like the toggles it replaces (decision of 2026-11-27, "The theme comes from the account, the debug toggles store nothing"), it changes the open page only: it never writes the `theme` of the `core` user configuration, nor `localStorage`.
- Decided by: Camille Moussu, in a Claude Code session on branch `ui-improvements`, 2026-11-27
- Why: one control reaches every twake-mui scheme, without removing the high contrast the toggle gave, and without changing the theme the user shares with the other Twake apps.
- Scope: both, `ThemePicker` and `ThemeSync` of @contacts/common, the contacts page, the mobile top bar and the share dialog of @contacts/private; `ThemeToggle` and `ContrastToggle` are deleted.

## 2026-12-01, [UX] The user picker shows only a real email address under a user

- Decision: the user picker of the subscribe dialog (`UserAutocomplete`) shows under a user, and below the field once picked, the first of its emails that passes `isValidEmail`, or nothing; a placeholder the directory gives a user with no email (such as "-") is not shown. `searchUsers` still returns every email the people search gives.
- Decided by: Camille Moussu, in a Claude Code session on branch `fix/hide-non-valid-emails-on-search`, 2026-12-01
- Why: users with no email were listed with "-" under their name; the data stays as the server sent it, only its display changes.
- Scope: both, `UserAutocomplete` of @contacts/private.

## 2026-12-01, [Product] The contact page offers the actions of the contact row

- Decision: the contact page header has a "More actions" button opening the menu of a contact row (send email, open chat, create event, copy, move, export, delete), also on a read-only book, where it offers only the actions that do not change the book (send email, open chat, create event, export). A contact moved from its page is then shown in its new book.
- Decided by: Camille Moussu, in an agent session (PR to come on branch `feat/contact-page-more-actions`), to be confirmed by chibenwa
- Why: the page of a contact offered only Edit and Delete, fewer actions than its row in the list, and none at all on a read-only book.
- Scope: desktop and mobile, contact page of @contacts/private (`ContactActionsMenu.tsx`).

## 2026-12-01, [UX] Address books that failed to load are offered again, never shown as empty

- Decision: when the list of address books fails to load, My contacts (both tabs), a book page and Merge show "Failed to load contacts" with a Try Again that loads the books again, instead of the no-contacts, book-not-found or no-duplicates states; Merge all is disabled. The next navigation under /contacts also loads them again. The failure is shown in place only, not also as the page-wide banner. A 401 is such a failure too: `api` starts a new login only for a request that carried a token to the backend, outside the sign-in callback, unframed, and when the SSO redirect starts; otherwise the page stays, and when it does start the page leaves anyway.
- Decided by: agent (PR for [#731](https://github.com/linagora/twake-contacts-frontend/issues/731)), to be confirmed by chibenwa
- Why: unknown books are not empty books: an empty state or "already up to date" misleads the user, and the page-wide error was cleared on the next navigation, leaving the failure without a trace nor a new attempt until a reload.
- Scope: both, `fetchContacts` (`addressBooksFailed`) of @contacts/common; `ContactsPage`, `AddressBookPage` and `MergeContactsPage` of @contacts/private.

## 2026-12-04, [Architecture] The domain book is read from domain-members only

- Decision: the metadata of the domain book (name, ACL, contacts count) is read by a PROPFIND on `domain-members`, the book its contacts are listed from; the server book `dab` is never requested. The book keeps the id `dab` in the store.
- Decided by: agent (PR for [#748](https://github.com/linagora/twake-contacts-frontend/issues/748)), to be confirmed by chibenwa
- Why: `dab` and `domain-members` are distinct books on esn-sabre: an empty `dab` gave a count of 0 that marked the listing complete before any contact was fetched, and a missing `dab` hid the domain book from the sidebar.
- Scope: desktop and mobile, `fetchDomainAddressBooks` of @contacts/common.

## 2026-12-04, [Architecture] A share change sends the changed sharees only

- Decision: inviting, changing a role or removing a member in the share dialog sends, in its `dav:share-resource`, the sharees of that change only; the cached members and the synthetic owner entry are no longer sent.
- Decided by: agent (PR for [#752](https://github.com/linagora/twake-contacts-frontend/issues/752)), to be confirmed by chibenwa
- Why: esn-sabre applies a `dav:share-resource` as a delta (sharees it does not list are untouched, unknown ones are created as accepted). Resending the cached list restored, with their old role, members revoked or downgraded since the cache was filled: a second action before the refresh, a failed refresh, or another administrator of the book.
- Scope: desktop and mobile, `toShareeUpdates` of @contacts/common, `ShareAddressBookDialog` of @contacts/private.
  
## 2026-12-04, [Tech] An email is valid only with non-empty domain labels and at most 254 characters

- Decision: `isValidEmail` rejects an address longer than 254 characters once trimmed (the RFC 5321 limit) and one whose domain has an empty label (`a@b..c`, `a@.b.c`, `a@b.c.`), which it accepted before; its regex leaves the input a single way to split, so the check runs in linear time.
- Decided by: agent (PR for [#751](https://github.com/linagora/twake-contacts-frontend/issues/751)), to be confirmed by chibenwa
- Why: the previous regex backtracked in quadratic time on a crafted EMAIL value of a card, freezing the edit form of that contact.
- Scope: both, `isValidEmail` of @contacts/common, used by the contact form, the duplicate email warning and `UserAutocomplete` of @contacts/private.

## 2026-12-03, [Product] A deployment can replace texts of the product

- Decision: the app loads an optional `i18n-overrides.js`, served next to `.env.js`, that sets `var I18N_OVERRIDES = { <lang>: { '<dotted key>': '<text>' } }`; `config.ts` reads it as the setting `I18N_OVERRIDES` (an object of objects, else the configuration error page names it; like every setting, a blank value, `null` or `''`, counts as absent: the product texts show) and the app and the configuration error page hand it to the `overrides` option of twake-i18n's `I18n`: each text replaces the text at that key of `common/src/locales/<lang>.json` for that language, a value that is not a string is left out with a console warning. Without the file, the product texts show. nginx serves it uncached, like `.env.js`, and so is its 404. The product keeps one wording (« Équipe »); a customer's own wording (« Unité ») is a file of its deployment, not a key of the product.
- Decided by: Benoit Tellier, 2026-12-03, as in Twake Calendar, for a customer that names its teams after its units.
- Why: a customer wording changes no behaviour, and a file of the deployment needs no build, no fork of the locales and no new setting per text. The merge lives in twake-i18n so that every Twake SPA offers the same file.
- Scope: both, `config.ts` of @contacts/common; `App.tsx`, `ConfigErrorPage.tsx` and `bootstrap.tsx` of @contacts/private; `public/index.html`, `nginx.conf`, the Dockerfile, `public/i18n-overrides.example.js`, README; twake-i18n (linagora/cozy-libs).

## 2026-12-03, [Product] Merge pairs a collected contact with a personal contact sharing an email

- Decision: duplicate detection scans the `collected` book alongside `default` and `personal` books, pairing a collected contact only with a personal contact (never another collected contact) and only when they share an email address. Merging such a group always keeps a personal contact (never the collected copy) and deletes the collected copy; audience checks for choosing the target book apply only among the personal copies.
- Decided by: agent (session for [#742](https://github.com/linagora/twake-contacts-frontend/issues/742)), following the proposal by Min Nguyen
- Why: Twake Mail writes recipients into the `collected` book, which could leave a saved contact and its collected copy listed side by side under "My contacts", while the Merge page previously dropped `collected` before scanning.
- Scope: @contacts/common (`mergeContactsUtils.ts`, `useDuplicateContacts.ts`, `duplicateMergeRunner.ts`) and @contacts/private (`MergeContactsPage`).

## 2026-12-07, [Product] Collected contacts in merge cards display as My contacts and redirect there when chosen as target

- Decision: Replaces the target-selection and audience rules of the decision of 2026-12-03, "Merge pairs a collected contact with a personal contact sharing an email". In the merge group card, contacts from the `collected` address book display their book as "My contacts", and audience checks treat `collected` as belonging to `My contacts` (`contacts`). When a `collected` contact meets the narrowest-audience and completeness conditions to be the merge target (breaking exact completeness ties in favour of non-collected copies), the merged contact is created in `My contacts` (`contacts`) instead of `collected`, and all source copies including the `collected` copy are deleted.
- Decided by: user request (session for [#742](https://github.com/linagora/twake-contacts-frontend/issues/742))
- Why: users see `collected` contacts under "My contacts" and should not see an internal `collected` book label or have merged contacts written back into `collected`.
- Scope: @contacts/common (`mergeContactsUtils.ts`, `duplicateMergeRunner.ts`) and @contacts/private (`DuplicateGroupCard.tsx`).
## 2026-12-09, [UX] Create event opens Calendar inside Contacts

- Decision: the contact detail actions, row menu and contact-name popover open the workplace Calendar intent `CREATE io.cozy.calendar.events` in a dialog, prefill the contact’s first email address, and close the dialog when Calendar saves or cancels. When Calendar finishes with a created event or an error, Contacts shows a result toast; on success, if `CALENDAR_SPA_URL` and an event id are available, the toast includes an "Open" button linking to `<CALENDAR_SPA_URL>/event/:eventId`.
- Decided by: requester, Codex conversation, 2026-12-09 (updated 2026-12-10 for the result toast and event deep link).
- Why: users can create an event and return to the same contact or list without changing tabs, and the result toast lets them jump straight to the created event.
- Scope: desktop and mobile in @contacts/private, with the workplace SDK in @contacts/common and the Calendar intent service. The workplace discovers Calendar, while `CALENDAR_SPA_URL` is reused as the host template for `/event/:eventId` deep links.

## 2026-12-09, [Architecture] Calendar intents use the registered Contacts origin

- Decision: Contacts resolves the workplace from the SSO profile or `WORKPLACE_FQDN_FALLBACK` and reports a configuration mismatch before framing Calendar when the workplace names a different intent client origin.
- Decided by: agent (Codex follow-up, 2026-12-09), to be confirmed by the Contacts maintainers.
- Why: Calendar sends its handshake only to the origin the workplace names, and an unregistered local or external origin otherwise ends in a timeout.
- Scope: @contacts/private Calendar intent and the workplace token-exchange and client-origin configuration.

## 2026-12-09, [UI] The Calendar intent keeps enough height for its form

- Decision: the Contacts dialog gives the Calendar iframe a starting height of 640 px, honors larger height requests, and limits the frame to the available viewport.
- Decided by: agent (Codex follow-up, 2026-12-09), to be confirmed by the Contacts maintainers.
- Why: a frame measured before its fields lay out can report only the height of the header and actions, which leaves no room for the fields.
- Scope: desktop and mobile Calendar event dialog in @contacts/private.

## 2026-12-09, [UI] The Calendar form fills the Contacts dialog

- Decision: the Contacts dialog puts the Calendar frame directly at its edges, follows Calendar's resize requests within the viewport, and lets the Calendar page supply the visible surface once it takes over the close control.
- Decided by: requester, Codex conversation, 2026-12-09, with Twake Chat as the visual reference.
- Why: the Contacts backdrop and the Calendar form appear as one modal.
- Scope: desktop and mobile Calendar event dialog in @contacts/private.

## 2026-12-09, [UI] The Calendar loading dialog shows a loading circle

- Decision: while the Calendar intent connects and loads its iframe (`onReady`), the Contacts dialog displays a centered `CircularProgress` indicator inside a taller dialog body without a visible title, keeping its accessible name and close control, then reveals the iframe so Calendar can display its own loading screen and form.
- Decided by: requester, 2026-12-09.
- Why: Calendar supplies the form heading when the intent opens, and a taller loading modal avoids an abrupt height jump before the form renders.
- Scope: desktop and mobile Calendar event dialog in @contacts/private.

## 2026-12-10, [Architecture] Calendar event links use the plural route

- Decision: Replaces the decision of 2026-12-09, "Create event opens Calendar inside Contacts", for its deep-link path only. The success toast links to `<CALENDAR_SPA_URL>/events/:eventId` using Calendar's returned `uid`.
- Decided by: agent (PR [#768](https://github.com/linagora/twake-contacts-frontend/pull/768#discussion_r4867266480)), to be confirmed by the Contacts maintainers.
- Why: Calendar uses the plural route for existing events.
- Scope: both, the result toast in @contacts/private, the deep-link helper in @contacts/common, and the Calendar intent response.

## 2026-12-10, [Tech] Calendar intent diagnostics omit event payloads

- Decision: Contacts logs status information for Calendar intent results and omits the event payload from diagnostics.
- Decided by: agent (PR [#768](https://github.com/linagora/twake-contacts-frontend/pull/768#discussion_r4867266489)), to be confirmed by the Contacts maintainers.
- Why: Calendar results can contain event titles, attendee details and video-conference links.
- Scope: both, the Calendar event intent hook in @contacts/private.

## 2026-12-10, [Architecture] A Sentry report says what failed, never whom it concerned

- Decision: every Sentry event and breadcrumb goes through `sentryScrub` before it is sent: page URLs become their route pattern, the user, book and card segments of DAV paths become `:userId`, `:bookId` and `:cardId`, the user of `api/entity` paths becomes `:userId`, query strings are dropped, email addresses become `[email]`, console breadcrumbs keep their first argument only (so console messages never interpolate an identifier: it goes in a further argument) and click breadcrumbs lose their attribute values, or their whole selector when a value cannot be told apart. An imported file is uploaded as `import.vcf`, never under the user's file name.
- Decided by: agent (session for [#771](https://github.com/linagora/twake-contacts-frontend/issues/771)), following the GDPR audit of twake-qa, to be confirmed by chibenwa
- Why: the error-monitoring service is often a separate SaaS; it must not receive identifiers, email addresses or names of third parties beyond what debugging needs (GDPR Art. 5(1)(c), 25, 28).
- Scope: @contacts/common (`app/sentry.ts`, `app/sentryScrub.ts`, `uploadImportFile` of `ContactsDao.ts`), README.

## 2026-12-11, [UX] A skeleton of the composer shows while Twake Mail loads

- Decision: the dialog of the intent `CREATE io.cozy.mails` shows `MailComposerSkeleton` of `@linagora/twake-app-skeleton/mail` until Twake Mail is ready, instead of opening blank: the composer with every control greyed, and a grey text saying that Twake Mail is opening.
- Decided by: [#762](https://github.com/linagora/twake-contacts-frontend/issues/762)
- Why: Twake Mail takes seconds to load in its frame, and an empty dialog does not say so. The skeleton lives in twake-libs so that Calendar shows the same one.
- Scope: both, `MailComposerDialog.tsx` of @contacts/common.

## 2026-12-15, [UI] On phones, Send goes under the invite field of the share dialog

- Decision: at phone widths (`useBreakpoints().isMobile`), the invite row of the share dialog is stacked: the "Add contacts" field, with its role selector, takes the whole line and the "Send" button, full width, goes on the line below. Larger screens keep the field and "Send" on one line.
- Decided by: agent (PR for [#786](https://github.com/linagora/twake-contacts-frontend/issues/786)), to be confirmed by chibenwa
- Why: on a 360 px screen, the role selector and "Send" left the input 90 px, so its "Add contacts" placeholder was cut, without ellipsis since the field is focused.
- Scope: mobile, `InviteSection.tsx` of @contacts/private.

## 2026-12-15, [UI] The Calendar loading dialog previews the event form

- Decision: Replaces the decision of 2026-12-09, "The Calendar loading dialog shows a loading circle". Contacts displays the shared `CalendarEventSkeleton` until the Calendar iframe signals `onReady`.
- Decided by: requester, Codex conversation, 2026-12-15.
- Why: the loading dialog previews the form that Calendar is about to display.
- Scope: desktop and mobile Calendar event dialog in @contacts/private and its translations in @contacts/common.
