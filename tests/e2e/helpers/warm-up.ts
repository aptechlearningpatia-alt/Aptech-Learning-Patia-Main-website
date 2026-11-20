import { readdirSync } from 'node:fs'
import path from 'node:path'

import type { FullConfig } from '@playwright/test'

/** How many routes the dev server compiles at once. */
const PARALLEL = 6

/** A page or route handler file → its URL, with `x` for each dynamic segment (`[[...optional]]` dropped). */
function routeOf(file: string): string {
  const segments = path
    .dirname(file)
    .split(path.sep)
    .filter((segment) => segment !== '.' && !/^\(.+\)$/.test(segment) && !segment.startsWith('[['))
    .map((segment) => (segment.startsWith('[') ? 'x' : segment))
  return `/${segments.join('/')}`
}

/**
 * Playwright global setup, after the database reset: asks the dev server for
 * every page and route handler once, so each is compiled before the tests
 * start. Otherwise the first visit to a route compiles it on the spot, which on
 * a cold dev server can outlast an assertion's five-second wait. Routes come
 * from the files in src/app, so new ones are warmed up without a list to keep;
 * a 404 or a sign-in redirect still compiles the route.
 */
export default async function warmUp(config: FullConfig): Promise<void> {
  const baseURL = config.projects[0]?.use.baseURL
  if (!baseURL) return
  const files = readdirSync(path.resolve('src/app'), { recursive: true, encoding: 'utf8' })
  const queue = [
    ...new Set(
      files
        .filter((file) => ['page.tsx', 'route.ts', 'route.tsx'].includes(path.basename(file)))
        .map(routeOf),
    ),
  ]
  await Promise.all(
    Array.from({ length: PARALLEL }, async () => {
      for (let route = queue.shift(); route !== undefined; route = queue.shift()) {
        await fetch(new URL(route, baseURL), { redirect: 'manual' })
          .then((response) => response.arrayBuffer())
          .catch(() => undefined)
      }
    }),
  )
}
