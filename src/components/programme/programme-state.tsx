'use client'

import { createContext, type ReactNode, useContext, useMemo, useState } from 'react'

import type { Level } from '@/modules/catalog/programmes'

type ProgrammeState = {
  /** The level the whole page shows (level cards, curriculum, build log). Null only when none is offered. */
  level: Level | null
  setLevel: (level: Level) => void
  /** Whether the visitor has changed the level since the page loaded (new cards rise in only then). */
  levelChanged: boolean
}

const ProgrammeContext = createContext<ProgrammeState | null>(null)

/**
 * State the programme page's sections share (D68): the one level the whole
 * page shows — the level cards, the curriculum and the build log all follow
 * it. Questions go to the site's assistant in the help menu (D132).
 */
export function ProgrammeProvider({
  initialLevel,
  children,
}: {
  /** The level shown first: the one asked for in the address, else the default. */
  initialLevel: Level | null
  children: ReactNode
}) {
  const [level, setLevelState] = useState(initialLevel)
  const [levelChanged, setLevelChanged] = useState(false)

  const state = useMemo<ProgrammeState>(
    () => ({
      level,
      setLevel: (next) => {
        setLevelState(next)
        setLevelChanged(true)
      },
      levelChanged,
    }),
    [level, levelChanged],
  )

  return <ProgrammeContext.Provider value={state}>{children}</ProgrammeContext.Provider>
}

/** The programme page's shared state. Only inside `ProgrammeProvider`. */
export function useProgramme(): ProgrammeState {
  const state = useContext(ProgrammeContext)
  if (!state) throw new Error('useProgramme() must be used inside <ProgrammeProvider>')
  return state
}
