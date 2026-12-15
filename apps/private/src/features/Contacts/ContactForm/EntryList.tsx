import { Cross, Icon } from '@linagora/twake-icons'
import {
  Grid,
  IconButton,
  InputAdornment,
  MenuItem,
  Select,
  Stack,
  TextField,
  Tooltip,
  useBreakpoints
} from '@linagora/twake-mui'
import { useEffect, useRef } from 'react'
import { useI18n } from 'twake-i18n'
import { translateContactType } from '@common/locales/dynamicKeys'
import { FormRow } from './FormRow'
import { ContactFormEntry } from './types'

export interface EntryListProps {
  icon: React.ComponentType
  entries: ContactFormEntry[]
  types: string[]
  label: string
  typeLabel?: string
  removeLabel: string
  onChange: (index: number, patch: Partial<ContactFormEntry>) => void
  onRemove: (index: number) => void
  onBlur?: (index: number) => void
  showTypeSelector?: boolean
  validate?: (value: string) => boolean
  validationMessage?: string
  touched?: boolean[]
  renderEntryFooter?: (
    entry: ContactFormEntry,
    index: number
  ) => React.ReactNode
}

export const EntryList: React.FC<EntryListProps> = ({
  icon,
  entries,
  types,
  label,
  typeLabel,
  removeLabel,
  onChange,
  onRemove,
  onBlur,
  showTypeSelector = true,
  validate,
  validationMessage,
  touched = [],
  renderEntryFooter
}) => {
  const { t } = useI18n()
  const { isMobile } = useBreakpoints()
  const inputRefs = useRef<(HTMLInputElement | null)[]>([])
  const removedIndex = useRef<number | null>(null)

  // Once a row is removed, the focus goes to the value of the row taking its
  // place, or of the row before it when the last one was removed: the X it
  // was on is gone, and the focus would otherwise fall to the page body.
  useEffect(() => {
    if (removedIndex.current === null) return
    const nextIndex = Math.min(removedIndex.current, entries.length - 1)
    removedIndex.current = null
    inputRefs.current[nextIndex]?.focus()
  }, [entries.length])

  const handleRemove = (index: number): void => {
    removedIndex.current = index
    onRemove(index)
  }

  if (entries.length === 0) return null

  const getError = (value: string, index: number): boolean => {
    if (!validate || !value || !touched[index]) return false
    return !validate(value)
  }

  // On phones, the type selector goes on its own line under the value: a
  // third of the row leaves too little room for "Home" or "Mobile" next to
  // the arrow of the Select, let alone their translations.
  const hasMultiple = entries.length > 1
  const mobileLineSize = hasMultiple ? 10 : 12
  const textFieldSize = isMobile ? mobileLineSize : showTypeSelector ? 5 : 8
  const typeSelectorSize = isMobile ? mobileLineSize : 3
  const shouldRenderRemoveGrid = !isMobile || hasMultiple

  const renderTypeSelector = (
    entry: ContactFormEntry,
    index: number
  ): React.ReactNode =>
    showTypeSelector && (
      <Grid size={typeSelectorSize}>
        <Select
          fullWidth
          size="small"
          variant="outlined"
          value={entry.type || ''}
          onChange={e => onChange(index, { type: e.target.value })}
          aria-label={typeLabel ?? t('contacts.form.type')}
          displayEmpty
        >
          <MenuItem value="">{t('contacts.form.typeLabel')}</MenuItem>
          {types.map(type => (
            <MenuItem key={type} value={type}>
              {translateContactType(type, t)}
            </MenuItem>
          ))}
        </Select>
      </Grid>
    )

  const renderRemoveGrid = (index: number): React.ReactNode =>
    shouldRenderRemoveGrid && (
      <Grid size={isMobile ? 2 : 1}>
        {index > 0 && (
          <Tooltip title={removeLabel}>
            <IconButton
              onClick={() => handleRemove(index)}
              aria-label={removeLabel}
            >
              <Icon icon={Cross} aria-hidden />
            </IconButton>
          </Tooltip>
        )}
      </Grid>
    )

  return (
    <Stack spacing={3}>
      {entries.map((entry, index) => (
        <Stack key={index} spacing={1}>
          <FormRow>
            <Grid size={textFieldSize}>
              <TextField
                fullWidth
                size="small"
                variant="outlined"
                label={label}
                value={entry.value}
                onChange={e => onChange(index, { value: e.target.value })}
                onBlur={() => onBlur?.(index)}
                error={getError(entry.value, index)}
                helperText={
                  getError(entry.value, index) ? validationMessage : ''
                }
                inputRef={(element: HTMLInputElement | null) => {
                  inputRefs.current[index] = element
                }}
                slotProps={{
                  htmlInput: { 'aria-label': label },
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <Icon icon={icon} aria-hidden />
                      </InputAdornment>
                    )
                  }
                }}
              />
            </Grid>
            {!isMobile && renderTypeSelector(entry, index)}
            {renderRemoveGrid(index)}
            {isMobile && renderTypeSelector(entry, index)}
          </FormRow>
          {renderEntryFooter?.(entry, index)}
        </Stack>
      ))}
    </Stack>
  )
}
