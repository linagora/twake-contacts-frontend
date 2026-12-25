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

## 2026-12-15, [UI] The phone top bar cuts a long address book name with an ellipsis

- Decision: in the phone top bar, the address book name stays on one line, cut with an ellipsis and given in full by its `title`; the actions on the right (Import, More actions, Theme) keep their width and the name takes what is left.
- Decided by: agent (session for [#787](https://github.com/linagora/twake-contacts-frontend/issues/787)), to be confirmed by chibenwa
- Why: a long name wrapped one word per line, grew the bar by about 50 px and pushed the Theme button past the screen edge.
- Scope: mobile, `MobileTopBar.tsx` of @contacts/private.

## 2026-12-15, [UI] On phones, the type of a phone or an address goes on its own line

- Decision: below the mobile breakpoint, the Type selector of a phone number or an address of the contact form sits on its own line, under the value and as wide as it; the remove button stays to the right of the value. Larger screens keep the value, the type and the remove button on one line.
- Decided by: agent (PR for [#785](https://github.com/linagora/twake-contacts-frontend/issues/785)), to be confirmed by chibenwa
- Why: a third of a 360 px row leaves 44 px for the value next to the arrow of the Select, so "Home" and "Mobile" were cut, and their translations ("Domicile", "Sonstige", "Etiqueta") are longer still. A wider column would squeeze the value instead.
- Scope: mobile, `EntryList` of the contact form of @contacts/private.

## 2026-12-16, [UX] Create event opens Calendar inside Contacts

- Decision: the detail actions, row menu and contact-name popover open the workplace Calendar intent `CREATE io.cozy.calendar.events` in a dialog, prefilled with the contact’s first email. The dialog closes on save or cancel. A successful save shows a toast that links to `<CALENDAR_SPA_URL>/events/:eventId` when the app URL and returned event UID are available. If startup fails and the configured app URL resolves, the dialog offers to open the prefilled form in a new tab.
- Decided by: requester in the December 9–10 implementation and review of [#768](https://github.com/linagora/twake-contacts-frontend/pull/768).
- Why: the embedded form keeps users in Contacts, and deployments can provide a recovery link and a public URL for the saved event.
- Scope: desktop and mobile Calendar actions in @contacts/private and Calendar URL templates in @contacts/common.

## 2026-12-16, [UI] The Calendar skeleton stays until the form is ready

- Decision: the dialog displays the shared `CalendarEventSkeleton` until Calendar signals `readyToUse`. The form fills the dialog, starts at a height of 640 px, and follows Calendar’s resize requests within the viewport. Contacts keeps its close button while loading and follows Calendar’s close-control messages once the form is ready.
- Decided by: requester in the December 9 and 15 implementation and review of #768.
- Why: the form can request a smaller height before its fields lay out, and iframe load can precede the form being usable.
- Scope: desktop and mobile Calendar dialog in @contacts/private.

## 2026-12-16, [Architecture] Calendar intent startup is bounded

- Decision: Contacts resolves the workplace from SSO or `WORKPLACE_FQDN_FALLBACK` and reports a missing service or client-origin mismatch before framing Calendar. Intent creation requests a session code for stack-hosted services. Each open uses an isolated SDK client and allows up to 30 seconds for sign-in, intent creation and its refresh/retry combined, then up to 30 seconds for Calendar to signal readiness. Intent creation checks cancellation before validating the returned service and origin. Diagnostics omit event payloads.
- Decided by: review of #768, building on the December 9–10 origin validation and diagnostics decisions.
- Why: the handshake requires the exact registered client origin, and SDK 1.3.4 does not pass the intent’s abort signal into token exchange or refresh. A fresh client lets a retry recover from a stalled request. Event payloads can contain attendee details and conference links.
- Scope: @contacts/private Calendar intent and the workplace token-exchange and client-origin configuration.

## 2026-12-15, [UX] A sign-in that cannot start at load shows the error page

- Decision: when the sign-in started at page load (`startLogin` of `useInitializeApp`) fails, the app stops its loader and shows the error page with "We could not sign you in. Check your connection and try again." and its Try Again, instead of the contacts skeleton for ever. The sign-in is not retried by itself, and the contacts routes still render before there is a user.
- Decided by: agent (session for [#788](https://github.com/linagora/twake-contacts-frontend/issues/788), its recommended option 1), to be confirmed by chibenwa
- Why: the failure was invisible (an unhandled rejection) and the skeleton told the user to wait for a page that never came; the error page, like the one of the sign-in callback, says what happened and offers the reload that fixes it.
- Scope: desktop and mobile, `useInitializeApp.ts` and the locales of @contacts/common.

## 2026-12-15, [Product] The shared `contrast` theme opens the page in high contrast

- Decision: refines the decision of 2026-11-27, "The theme comes from the account, the debug toggles store nothing". The `theme` of the `core` user configuration takes the values the Twake common settings write, `light`, `dark`, `auto` and `contrast`; `contrast` is applied as the twake-mui `contrast` scheme. Any other value still gives the light theme.
- Decided by: Camille Moussu, in a Claude Code session on branch `fix/shared-contrast-theme`, 2026-12-15
- Why: a user who picks the high contrast theme in the common settings must see it in Contacts too, as in the other Twake apps.
- Scope: both, `SettingsSlice` and `themeSelectors` of @contacts/common.

## 2026-12-16, [UI] The Mail composer moves by an invisible handle over Mail's header

- Decision: the dialog of the Twake Mail composer is `draggable` (twake-mui). On desktop, while Mail loads or shows, a `DialogDragHandle` lies over the title of Mail's own header, inside the iframe's area: transparent, nothing shows but the move cursor. It is placed with twake-css utility classes only, `u-pos-absolute u-top-0 u-left-0 u-right-xxl u-pt-3`: the last 48px (`u-right-xxl`, 3rem) stay free for Mail's close button, and its 48px height is a padding (`u-pt-3`) on the empty handle, since twake-css has no 3rem height (`u-h-2-half` is 40px, `u-h-3` 64px would cover the first field of the composer). While Mail loads, the same handle lies over the header of the composer skeleton, whose close button (32px, 8px from the right edge) stays free too. No handle on mobile (full screen) nor in the failed state, where the visible title moves the dialog.
- Decided by: the designer (no visible bar, no implicit top edge, which could cover Mail's close button), handle placement by agent (session for linagora/twake-ui#298), to be confirmed by Camille Moussu
- Why: the page never gets the pointer events of an iframe, and the visually hidden title of the dialog cannot be grabbed. Mail's header (`ComposeIntentPage` of twake-mail-frontend) is 8px of padding around a 40px close button, so 48px from the right edge and 48px high cover its title and leave the button clickable. The repo forbids `sx` and custom styles.
- Scope: @contacts/common (`MailComposerDialog.tsx`).

## 2026-12-16, [Tech] Twake Mail loads at the size of the dialog, under the skeleton

- Decision: while Twake Mail loads, its frame is not hidden with `display: none` (`u-hide`) but laid out over the whole dialog (`u-pos-absolute u-top-0 u-left-0 u-w-100 u-h-100`), under the skeleton, which is positioned after it (`u-pos-relative`) and covers it, and `inert`, so that the keyboard cannot reach it. Once ready, it takes its place in the dialog; after a failure it is hidden.
- Decided by: agent (session for linagora/twake-ui#298, live check of PR [#796](https://github.com/linagora/twake-contacts-frontend/pull/796)), to be confirmed by Camille Moussu
- Why: Mail lays itself out for the width of its frame when it starts and keeps that layout. In a frame hidden with `display: none`, 0px wide, it drew its phone layout, without its header and its close button, under the skeleton that shows them; the drag handle then covered its recipients. twake-css has no `visibility: hidden` class.
- Scope: both, `MailComposerDialog.tsx` of @contacts/common.

## 2026-12-17, [UX] The Mail composer stays open beside the contacts

- Decision: the composer of Twake Mail opens in the `DockedDialog` of twake-mui, at the bottom right of the window, and the contacts stay usable beside it: no backdrop, no focus trap, and neither Escape nor a click beside it closes it, only its own close buttons (Mail's, which saves the draft, the skeleton's while Mail loads, the failure's). It sits under the modals of the app. A second email asked for while one is open asks "Close the email you are writing?": keep writing, or close it and write the new one, at the risk of losing the changes Mail has not yet saved as a draft. The drag handle over Mail's header and the frame laid out under the skeleton stay as they were.
- Decided by: Camille Moussu (front-end developer), 2026-12-17, as in Twake Calendar
- Why: an email to a contact is written while looking at the contacts; the modal hid them. The same composer behaves the same way in Calendar and in Contacts.
- Scope: desktop and mobile, `MailComposerDialog.tsx`, `MailComposerProvider.tsx` and `ReplaceMailDialog.tsx` of @contacts/common, the 7 locales. Twake Calendar has the same decision.

## 2026-12-23, [Architecture] Twake Phone shows the contacts it can call in a frame of Contacts

- Decision: `/embed/phone`, when framed, lists only the contacts with an extension or a phone number, without the Twake bar. A click on call posts `twake-embed:call` (`@linagora/twake-embed`) to the host with the name and every number, the extension first; the host picks the number and calls. The page signs in by itself, in a hidden frame, and through a popup when the SSO needs the user.
- Decided by: Khaled Ferjani, 2026-12
- Why: the contacts stay in one app, and Phone needs neither their data nor an access to the address books. The message carries every number because only Phone knows whether the user can call an extension.
- Scope: @contacts/private (`features/PhoneEmbed`), the 7 locales.

## 2026-12-23, [Tech] The extension of a contact is read from the domain book only

- Decision: `X-TWAKE-PHONE-EXTENSION` is read from the cards of the domain book (`dab`) and ignored on any other card. It stays in `passthroughProps`: the contact page and the form do not show it.
- Decided by: agent (session for the Twake Phone embed), to be confirmed by Khaled Ferjani
- Why: a card copied to a personal book keeps its extension, which may since belong to someone else in the organization.
- Scope: @contacts/private (`features/PhoneEmbed/callNumbers.ts`).

## 2026-12-24, [Architecture] Contacts names the number of a call for Twake Phone

- Decision: `/embed/phone` answers `twake-embed:lookup` with the name of the contact who has the number, and with nothing when contacts of different names share it. It answers the origin set in `PHONE_ORIGIN` only; without that setting it gives no name. The names are read from every address book listed in the app, at the first question, and stay in the memory of the page.
- Decided by: default choice made while implementing, not yet confirmed by Khaled Ferjani
- Why: Phone shows who calls without storing the contacts of anyone. A wrong name is worse than none, and the names of a user's contacts go only to a page the deployment lists.
- Known limits: a number written without a country is read as a French one. A contact added or changed after the first question is taken into account when the page is loaded again.
- Scope: @contacts/private (`features/PhoneEmbed/namesByNumber.ts`), @contacts/common (`PHONE_ORIGIN`, `useContactPageReader.ts`).

## 2026-12-24, [UI] The page shown in Twake Phone has no background of its own

- Decision: `/embed/phone`, when framed, is transparent in the light and contrast themes. The dark theme keeps its background.
- Decided by: default choice made while implementing, not yet confirmed by Khaled Ferjani
- Why: the grey of Contacts made a box inside the white panel of Phone. Phone is light only, and the light text of the dark theme cannot be read on it.
- Scope: @contacts/private (`features/PhoneEmbed/PhoneEmbedBackground.tsx`).

## 2026-12-24, [UI] The contacts shown in Twake Phone have the picture of the member

- Decision: a row of `/embed/phone` shows the `PHOTO` of the card when the card is in the domain book (`dab`) and the value is an `https` address. In every other case, and when the picture cannot be loaded, it shows the initials.
- Decided by: default choice made while implementing, not yet confirmed by Khaled Ferjani
- Why: the server writes the cards of the domain book. On another card anyone can write an address, which would then learn who looks at the contact.
- Scope: @contacts/private (`features/PhoneEmbed/pictureUrl.ts`). The other lists of the app keep the initials.

## 2026-12-24, [Product] The page framed in Twake Phone takes the theme of Phone when no theme is shared

- Decision: `/embed/phone?theme=` gives the theme of Phone. The page uses it when the `core` user configuration holds no theme, and stores nothing. The shared theme and the contrast asked by the system come first. Refines "The theme comes from the account, the debug toggles store nothing" (2026-11-27).
- Decided by: agent (session for the Twake Phone embed), to be confirmed by Khaled Ferjani
- Why: a platform without a shared theme lets the person choose one in Phone, and the contacts are a part of the same screen.
- Scope: @contacts/private (`features/PhoneEmbed`), `features/Settings` of @contacts/common.

## 2026-12-25, [UI] The page shown in Twake Phone is transparent in the dark theme too

- Decision: `/embed/phone`, when framed, has no background in any theme, and sets `color-scheme` to the one it shows. Replaces "The page shown in Twake Phone has no background of its own" (2026-12-24).
- Decided by: default choice made while implementing, not yet confirmed by Khaled Ferjani
- Why: Phone has a dark theme now, and its panel is a different dark. A browser paints a background behind a frame whose `color-scheme` differs from the one of the page around it, so the text can be read even if the two themes differ.
- Scope: @contacts/private (`features/PhoneEmbed/PhoneEmbedBackground.tsx`).
