import { config } from '@common/config'
import { createAppSlice } from '@common/app/createAppSlice'
import { PayloadAction } from '@reduxjs/toolkit'
import { prefersMoreContrast } from './systemContrast'

export type ThemeMode = 'light' | 'dark'

export const THEME_CHOICES = ['light', 'dark', 'auto', 'contrast'] as const

export type ThemeChoice = (typeof THEME_CHOICES)[number]

export const isThemeChoice = (value: unknown): value is ThemeChoice =>
  THEME_CHOICES.some(choice => choice === value)

export interface SettingsState {
  language: string
  /** Set by the theme picker, for this page only: never stored */
  themeOverride: ThemeChoice | null
  /** The theme of the page that frames this one: never stored */
  hostTheme?: ThemeChoice
}

const savedLang = localStorage.getItem('lang')
const defaultLang = savedLang ?? config.LANG

const initialState: SettingsState = {
  language: defaultLang,
  // The OS asking for more contrast opens the page in the contrast scheme
  themeOverride: prefersMoreContrast() ? 'contrast' : null
}

const SettingsSlice = createAppSlice({
  name: 'settings',
  initialState,
  reducers: create => ({
    setLanguage: create.reducer((state, action: PayloadAction<string>) => {
      state.language = action.payload
      localStorage.setItem('lang', action.payload)
    }),
    setThemeOverride: create.reducer(
      (state, action: PayloadAction<ThemeChoice | null>) => {
        state.themeOverride = action.payload
      }
    ),
    setHostTheme: create.reducer(
      (state, action: PayloadAction<ThemeChoice>) => {
        state.hostTheme = action.payload
      }
    )
  })
})

export const { setLanguage, setThemeOverride, setHostTheme } =
  SettingsSlice.actions
export default SettingsSlice.reducer
