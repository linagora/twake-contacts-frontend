// Texts of this deployment, in place of the ones of Twake Contacts.
// Copy this file to i18n-overrides.js, next to .env.js. Without it, the
// product texts show.
//
// Per language code (en, fr, es, de, it, ru, vi): the dotted path of a text
// in common/src/locales/<lang>.json, and the text to show instead. A text
// keeps the %{placeholders} of the one it replaces. A key the product does
// not have changes nothing.
// Here, teams are named units and the domain address book is the directory of
// the organization.
var I18N_OVERRIDES = {
  fr: {
    'contacts.team': 'Unité',
    'contacts.domainAddressBook': "Annuaire de l'organisation"
  },
  en: {
    'contacts.team': 'Unit',
    'contacts.domainAddressBook': 'Organization directory'
  }
}
