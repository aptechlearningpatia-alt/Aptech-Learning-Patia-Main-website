import { getTranslations } from 'next-intl/server'

/**
 * The brand's three-line promise ("Pick a skill. Build real stuff. Grow your
 * career."): "skill." on a yellow block, "real stuff." in a yellow gradient,
 * "career." with the red underline. Each line is a block; the caller gives the
 * element and the size (the home page's h1, the account pages' brand panel).
 */
export async function BrandStatement() {
  const t = await getTranslations('home.hero')
  return (
    <>
      <span className="block">
        {t.rich('line1', {
          box: (chunks) => (
            <span className="inline-block rounded-[0.75rem] bg-yellow px-[0.14em] text-black">
              {chunks}
            </span>
          ),
        })}
      </span>
      <span className="block">
        {t.rich('line2', {
          glow: (chunks) => (
            <span className="bg-linear-to-r from-yellow via-yellow-pale to-yellow bg-clip-text text-transparent">
              {chunks}
            </span>
          ),
        })}
      </span>
      <span className="block">
        {t.rich('line3', {
          mark: (chunks) => (
            <span className="underline decoration-red decoration-[0.07em] underline-offset-[0.14em]">
              {chunks}
            </span>
          ),
        })}
      </span>
    </>
  )
}
