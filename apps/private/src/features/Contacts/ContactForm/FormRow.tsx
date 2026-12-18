import { Grid } from '@linagora/twake-mui'
import { createContext, useContext } from 'react'

/**
 * The columns of a row of the form. On a page, its fields fill 9 of 12 on
 * desktop, the rest left to the page; in a dialog (FILLED_FORM_COLUMNS) they
 * fill the row, the dialog being as wide as the form
 */
export const FormColumnsContext = createContext(12)

/** The widest row of the form on desktop: an entry, its type and remove */
export const FILLED_FORM_COLUMNS = 9

interface FormRowProps {
  children: React.ReactNode
}

export const FormRow: React.FC<FormRowProps> = ({ children }) => (
  <Grid container spacing={2} columns={useContext(FormColumnsContext)}>
    {children}
  </Grid>
)
