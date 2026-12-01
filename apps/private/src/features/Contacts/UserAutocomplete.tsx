import { useState } from 'react'
import {
  Autocomplete,
  InputAdornment,
  ListItem,
  ListItemAvatar,
  ListItemText,
  TextField
} from '@linagora/twake-mui'
import { Icon, People } from '@linagora/twake-icons'
import { useI18n } from 'twake-i18n'
import { UserResult } from '@common/features/Contacts/contactsTypes'
import { ContactAvatar } from './ContactAvatar'
import { usePeopleSearch } from '@common/features/User/hooks/usePeopleSearch'
import { isValidEmail } from '@common/utils/validation'

// the directory gives a placeholder such as "-" to a user with no email
const primaryEmail = (user: UserResult): string =>
  user.emails.find(email => isValidEmail(email.value))?.value ?? ''

const userLabel = (user: UserResult): string =>
  user.displayName || primaryEmail(user)

export const UserAutocomplete: React.FC<{
  onSelect: (user: UserResult) => void
  onType: () => void
  labelledBy?: string
}> = ({ onSelect, onType, labelledBy }) => {
  const { t } = useI18n()
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<UserResult | null>(null)
  // the picked user stays in the field: no need to search for its label
  const { users, loading } = usePeopleSearch(selected ? '' : query)
  const [open, setOpen] = useState(false)

  return (
    <Autocomplete
      fullWidth
      options={selected ? [selected] : users}
      open={open && !selected && query.trim().length > 0}
      onOpen={() => setOpen(true)}
      onClose={() => setOpen(false)}
      loading={loading}
      loadingText={t('contacts.search.loading')}
      openText={t('contacts.form.open')}
      closeText={t('contacts.form.close')}
      clearText={t('contacts.form.clear')}
      value={selected}
      inputValue={query}
      onInputChange={(_, value, reason) => {
        if (reason === 'reset') return
        setQuery(value)
        setSelected(null)
        onType()
      }}
      onChange={(_, user) => {
        if (!user) return
        setSelected(user)
        setQuery(userLabel(user))
        onSelect(user)
      }}
      filterOptions={x => x}
      forcePopupIcon={false}
      getOptionLabel={userLabel}
      isOptionEqualToValue={(option, v) => option.id === v.id}
      noOptionsText={query.trim() ? t('contacts.addressBook.noUserFound') : ''}
      renderOption={(props, option) => (
        <ListItem {...props} key={option.id}>
          <ListItemAvatar>
            <ContactAvatar size="s" displayName={option.displayName} />
          </ListItemAvatar>
          <ListItemText
            primary={option.displayName}
            secondary={primaryEmail(option)}
          />
        </ListItem>
      )}
      renderInput={params => (
        <TextField
          {...params}
          autoFocus
          placeholder={t('contacts.addressBook.userPlaceholder')}
          helperText={selected ? primaryEmail(selected) : undefined}
          slotProps={{
            ...params.slotProps,
            htmlInput: {
              ...params.slotProps?.htmlInput,
              'aria-labelledby': labelledBy
            },
            input: {
              ...params.slotProps?.input,
              startAdornment: (
                <InputAdornment position="start">
                  <Icon icon={People} />
                </InputAdornment>
              )
            }
          }}
        />
      )}
    />
  )
}
