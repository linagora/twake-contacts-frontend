import React, { useState, useMemo, useCallback, useRef, useId } from 'react'
import {
  Stack,
  Typography,
  Button,
  TextField,
  Box,
  InputAdornment,
  Chip,
  Avatar,
  IconButton,
  Tooltip,
  useBreakpoints
} from '@linagora/twake-mui'
import { CrossSmall, Icon } from '@linagora/twake-icons'
import { useI18n } from 'twake-i18n'
import { AddressBookAccessLevel } from '@common/features/Contacts/davTypes'
import { RoleSelector } from './RoleSelector'
import { useUserDirectorySearch } from '@common/features/User/hooks/useUserDirectorySearch'
import { ToUserData } from '@common/features/User/type/OpenPaasUserData'
import { userData } from '@common/features/User/userDataTypes'
import { UserSearch } from '@common/components/Common/UserSearch'
import { getInitials } from '../getInitials'
import { getNonInvitableUserIds } from './sharingHelpers'

interface InviteSectionProps {
  currentUserId?: string
  invitedMembers?: userData[]
  onShare: (users: userData[], role: AddressBookAccessLevel) => void
  loading?: boolean
  searchInputRef?: React.RefObject<HTMLInputElement | null>
}

export const InviteSection: React.FC<InviteSectionProps> = ({
  currentUserId,
  invitedMembers = [],
  onShare,
  loading = false,
  searchInputRef: externalSearchInputRef
}) => {
  const { t } = useI18n()
  const { isMobile } = useBreakpoints()
  const searchUsers = useUserDirectorySearch()
  const invitePeopleLabelId = useId()

  // Selected users to invite (since Autocomplete is multiple)
  const [selectedUsers, setSelectedUsers] = useState<userData[]>([])
  const [selectedRole, setSelectedRole] = useState(
    AddressBookAccessLevel.Viewer
  )
  // Send gets disabled while focused: keep the focus inside the dialog
  const ownSearchInputRef = useRef<HTMLInputElement>(null)
  const searchInputRef = externalSearchInputRef ?? ownSearchInputRef

  const nonInvitableIds = useMemo(
    () => getNonInvitableUserIds(invitedMembers, currentUserId),
    [invitedMembers, currentUserId]
  )

  const fetchOptions = useCallback(
    async (search: string): Promise<userData[]> => {
      // the backend may ignore excludes: filter client-side as well
      const users = await searchUsers(search, [...nonInvitableIds])
      const selectedIds = new Set(
        selectedUsers
          .map(u => u.openpaasId)
          .filter((id): id is string => Boolean(id))
      )
      return users
        .map(u => ToUserData(u))
        .filter(
          (user): user is userData =>
            user != null &&
            Boolean(user.openpaasId) &&
            !nonInvitableIds.has(user.openpaasId as string) &&
            !selectedIds.has(user.openpaasId as string)
        )
    },
    [searchUsers, nonInvitableIds, selectedUsers]
  )

  return (
    <Stack spacing={1} className="u-mt-1">
      <Typography variant="body2" id={invitePeopleLabelId}>
        {t('contacts.share.invitePeople')}
      </Typography>
      {/* phones: Send goes under the field, which keeps the width for its placeholder */}
      <Stack
        direction={isMobile ? 'column' : 'row'}
        spacing={isMobile ? 1 : 0}
        className={isMobile ? undefined : 'u-flex-items-center'}
      >
        <Box className="u-flex-auto">
          <UserSearch
            multiple
            disableClearable
            forcePopupIcon={false}
            fetchOptions={fetchOptions}
            getOptionLabel={option => option.name || option.email || ''}
            value={selectedUsers}
            onChange={(_event, newValue) => {
              setSelectedUsers(newValue)
            }}
            clearOnSelect={true}
            isOptionEqualToValue={(option, value) =>
              option.openpaasId === value.openpaasId
            }
            getOptionName={option => option.name || ''}
            getOptionEmail={option => option.email || ''}
            getOptionKey={option => option.openpaasId ?? ''}
            renderValue={(value: userData[], getItemProps): React.ReactNode =>
              value.map((option, index) => {
                const { key, onDelete, ...tagProps } = getItemProps({ index })
                const removeLabel = t('contacts.share.removeInvitee', {
                  name: option.name || option.email
                })
                return (
                  <Chip
                    key={key}
                    variant="outlined"
                    avatar={
                      <Avatar size="xs">{getInitials(option.name)}</Avatar>
                    }
                    label={option.name}
                    deleteIcon={
                      <Tooltip title={removeLabel}>
                        <IconButton aria-label={removeLabel} size="small">
                          <Icon icon={CrossSmall} aria-hidden />
                        </IconButton>
                      </Tooltip>
                    }
                    {...tagProps}
                    onDelete={
                      onDelete &&
                      ((event: React.SyntheticEvent): void => {
                        onDelete(event)
                        // the removed chip held the focus: hand it back
                        searchInputRef.current?.focus()
                      })
                    }
                  />
                )
              })
            }
            renderInput={params => (
              <TextField
                {...params}
                inputRef={searchInputRef}
                autoFocus
                placeholder={t('contacts.share.addContacts')}
                slotProps={{
                  ...params.slotProps,
                  htmlInput: {
                    ...params.slotProps?.htmlInput,
                    'aria-labelledby': invitePeopleLabelId
                  },
                  input: {
                    ...params.slotProps?.input,
                    endAdornment: (
                      <InputAdornment position="end">
                        <RoleSelector
                          ariaLabel={t('contacts.share.role')}
                          value={selectedRole}
                          onChange={setSelectedRole}
                        />
                      </InputAdornment>
                    )
                  }
                }}
              />
            )}
          />
        </Box>
        <Button
          className={isMobile ? undefined : 'u-ml-1'}
          variant="contained"
          color="primary"
          fullWidth={isMobile}
          disabled={selectedUsers.length === 0 || loading}
          onClick={() => {
            onShare(selectedUsers, selectedRole)
            setSelectedUsers([])
            setSelectedRole(AddressBookAccessLevel.Viewer)
            searchInputRef.current?.focus()
          }}
        >
          {t('contacts.share.send')}
        </Button>
      </Stack>
    </Stack>
  )
}
