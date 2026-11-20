import { Inter, JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google'

/**
 * Headings: Plus Jakarta Sans, semibold, sentence case (D100). Text and small
 * labels: Inter. Code, IDs and other fixed-width data: JetBrains Mono.
 * next/font downloads the files at build time and serves them from this app.
 */
export const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-jakarta',
  display: 'swap',
})

export const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
})

export const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains',
  display: 'swap',
})

/** The class names that make the three font variables available on <html>. */
export const fontVariables = `${jakarta.variable} ${inter.variable} ${jetbrainsMono.variable}`
