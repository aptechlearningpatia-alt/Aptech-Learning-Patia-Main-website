/**
 * Understanding a typed question for the Programme Assistant (D101): which
 * topic it is about (keyword rules, no AI) and, on a programme page, whether
 * one of the programme's own FAQs answers it. Pure functions.
 */

/** Everything a typed question can be about. Pages answer some from their data and the rest from shared copy. */
export const TOPICS = [
  'greeting',
  'whichProgramme',
  'aiOrData',
  'beginners',
  'levels',
  'learn',
  'skills',
  'build',
  'duration',
  'schedule',
  'fees',
  'payment',
  'mentorship',
  'career',
  'jobGuarantee',
  'internships',
  'enrol',
  'demo',
  'community',
  'contact',
  'advisor',
] as const
export type Topic = (typeof TOPICS)[number]

/**
 * Keyword rules, most specific first: a question that matches several topics
 * gets the one with most matching rules, and on a tie the earlier topic.
 * Patterns run on lowercased text with single spaces.
 */
const RULES: [Topic, RegExp[]][] = [
  ['jobGuarantee', [/guarant/, /placement/, /\b(100|sure|assured)\b.*\bjob/, /\bpromise/]],
  [
    'internships',
    [
      /intern(ship)?s?\b/,
      /job (openings?|listings?|opportunit)/,
      /\bopenings?\b/,
      /hiring partners?/,
      /\bvacanc/,
    ],
  ],
  [
    'aiOrData',
    [
      /\bai\b.*\bdata\b|\bdata\b.*\bai\b/,
      /machine learning.*data science|data science.*machine learning/,
    ],
  ],
  [
    'whichProgramme',
    [
      /which (programme|program|course|path|one)/,
      /(right|best|suit\w*) (programme|program|course|path) for me/,
      /what should i (choose|pick|study|learn)/,
      /\bconfused\b/,
      /\bchoose\b/,
      /\brecommend/,
    ],
  ],
  [
    'beginners',
    [
      /beginner/,
      /no (prior )?(experience|background|coding)/,
      /from scratch/,
      /non[- ]?(tech|it|cs)/,
      /where (do|should) i start/,
      /\bfresher/,
      /never coded/,
    ],
  ],
  ['levels', [/\blevels?\b/, /intermediate/, /advanced/, /difference between/]],
  [
    'skills',
    [
      /technolog/,
      /\btools?\b/,
      /\bstack\b/,
      /\bskills?\b/,
      /languages?/,
      /python|sql|react|aws|docker|kubernetes|excel|power bi|tableau|javascript/,
    ],
  ],
  [
    'learn',
    [
      /what (will|do|can) i learn/,
      /curriculum/,
      /syllabus/,
      /\btopics?\b/,
      /\bmodules?\b/,
      /\bcover/,
    ],
  ],
  ['build', [/projects?\b/, /\bbuild\b/, /portfolio/, /capstone/, /hands[- ]on/]],
  [
    'schedule',
    [
      /timing/,
      /\bschedule/,
      /weekend/,
      /weekday/,
      /evening/,
      /working full[- ]time|while working|part[- ]time/,
      /fast[- ]track/,
      /\bbatch(es)?\b/,
      /class times?/,
    ],
  ],
  ['duration', [/how long/, /duration/, /\bweeks?\b/, /\bmonths?\b/]],
  [
    'fees',
    [
      /\bfees?\b/,
      /\bcost/,
      /\bprice/,
      /how much/,
      /\bpay\b.*\bhow much|\bexpensive|\bafford/,
      /₹|\brs\.?\b|\binr\b/,
    ],
  ],
  ['payment', [/instal+ments?/, /\bemi\b/, /payment/, /\bupi\b/, /\bcard\b/, /\brefund/]],
  [
    'mentorship',
    [/mentor/, /\bteachers?\b/, /instructor/, /\bdoubts?\b/, /1:1|one[- ]on[- ]one/, /who teaches/],
  ],
  [
    'career',
    [
      /\bjobs?\b/,
      /career/,
      /resume|cv\b/,
      /linkedin/,
      /interview/,
      /\bhired?\b/,
      /employ/,
      /placement support/,
    ],
  ],
  [
    'enrol',
    [
      /enrol+(ment)?/,
      /\bapply\b/,
      /\bjoin (the|a) (programme|program|course|batch)/,
      /sign ?up/,
      /register/,
      /admission/,
      /how (do|can) i (start|join)/,
    ],
  ],
  ['demo', [/\bdemo\b/, /free class/, /trial/, /\bsample class/, /try (a|it)/]],
  ['community', [/communit/, /whatsapp group/, /\bgroup\b/, /\bevents?\b/, /hackathon/]],
  [
    'advisor',
    [
      /advis/,
      /counsel/,
      /talk to (a |an |someone|somebody|person|human|team)/,
      /call ?back/,
      /speak (to|with)/,
      /\bhuman\b/,
      /real person/,
    ],
  ],
  [
    'contact',
    [
      /contact/,
      /\bphone\b|\bnumber\b/,
      /\bemail\b/,
      /address/,
      /\bcall\b/,
      /reach (you|out)/,
      /whatsapp/,
    ],
  ],
  ['greeting', [/^(hi|hello|hey|namaste|good (morning|afternoon|evening))\b/]],
]

const normalise = (text: string) => text.toLowerCase().replace(/\s+/g, ' ').trim()

/** The topic a typed question is about, or null when no rule matches. */
export function matchTopic(text: string): Topic | null {
  const typed = normalise(text)
  if (!typed) return null
  let best: Topic | null = null
  let bestScore = 0
  for (const [topic, patterns] of RULES) {
    const score = patterns.filter((pattern) => pattern.test(typed)).length
    if (score > bestScore) {
      best = topic
      bestScore = score
    }
  }
  return best
}

/** Words that say little about what a question is about. */
const STOP = new Set(
  'a an and are as at be but by can do does for from have how i if in is it me my of on or so that the this to was we what when where which who why will with you your'.split(
    ' ',
  ),
)

const words = (text: string) =>
  new Set(
    normalise(text)
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(' ')
      .filter((word) => word.length > 1 && !STOP.has(word)),
  )

/**
 * The FAQ that a typed question most likely asks: the one sharing the largest
 * part of its meaningful words with the question, if at least half of the
 * question's words (and two or more) appear in it. Null otherwise.
 */
export function matchFaq<F extends { question: string }>(
  text: string,
  faqs: readonly F[],
): F | null {
  const asked = words(text)
  if (asked.size < 2) return null
  let best: F | null = null
  let bestShare = 0
  for (const faq of faqs) {
    const known = words(faq.question)
    const shared = [...asked].filter((word) => known.has(word)).length
    const share = shared / asked.size
    if (shared >= 2 && share >= 0.5 && share > bestShare) {
      best = faq
      bestShare = share
    }
  }
  return best
}
