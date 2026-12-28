'use client'

import { createContext, useContext, type ReactNode } from 'react'

type AppUserContextValue = {
  practiceName: string | null
  ariaScribeEnabled: boolean
  immigrationRehearsalEnabled: boolean
}

const AppUserContext = createContext<AppUserContextValue>({
  practiceName: null,
  ariaScribeEnabled: false,
  immigrationRehearsalEnabled: false,
})

export function AppUserProvider({
  practiceName,
  ariaScribeEnabled = false,
  immigrationRehearsalEnabled = false,
  children,
}: {
  practiceName: string | null
  ariaScribeEnabled?: boolean
  immigrationRehearsalEnabled?: boolean
  children: ReactNode
}) {
  return (
    <AppUserContext.Provider
      value={{ practiceName, ariaScribeEnabled, immigrationRehearsalEnabled }}
    >
      {children}
    </AppUserContext.Provider>
  )
}

export function useAppUser() {
  return useContext(AppUserContext)
}
