import type { ProgrammeArt } from '@/modules/catalog/programmes'

/** Line drawings (24px) for a programme's art and for the three services. */
export const ART_ICONS: Record<ProgrammeArt, string> = {
  network:
    'M12 2v4M12 18v4M4.9 4.9l2.8 2.8M16.3 16.3l2.8 2.8M2 12h4M18 12h4M4.9 19.1l2.8-2.8M16.3 7.7l2.8-2.8M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  chart: 'M3 3v18h18M7 15v2M11 11v6M15 7v10M19 12v5',
  code: 'M8 8l-4 4 4 4M16 8l4 4-4 4',
  cloud: 'M17.5 19H8a5 5 0 1 1 .9-9.9A6 6 0 0 1 20 11.5a3.5 3.5 0 0 1-2.5 7.5z',
}
export const SERVICE_ICONS = {
  resume: 'M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6M8 13h8M8 17h5',
  mock: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2zM8 9h8M8 13h5',
  counselling:
    'M12 21s-7-4.5-7-11a7 7 0 0 1 14 0c0 6.5-7 11-7 11zM12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
} as const
