import type { Payload } from 'payload'

import type { CareerTest } from '@/payload-types'

type SeedQuestion =
  | { kind: 'mcq'; prompt: string; options: string[]; correct: number; points?: number }
  | { kind: 'written'; prompt: string; guidance: string; points: number }

type SeedTest = {
  slug: string
  programme: string
  title: string
  role: string
  summary: string
  durationMinutes: number
  questions: SeedQuestion[]
}

const BANDS: CareerTest['bands'] = [
  { fromPercent: 0, level: 'beginner' },
  { fromPercent: 41, level: 'intermediate' },
  { fromPercent: 71, level: 'advanced' },
]

/** Two sample career tests (M35), self-written; staff replace them with approved ones. */
const TESTS: SeedTest[] = [
  {
    slug: 'ai-ml-readiness',
    programme: 'ai-and-machine-learning',
    title: 'AI & ML readiness check',
    role: 'Junior ML engineer',
    summary:
      'Python, data handling and machine-learning basics, plus one short written answer. About 20 minutes.',
    durationMinutes: 20,
    questions: [
      {
        kind: 'mcq',
        prompt: 'What does `len([3, 1, 4, 1])` return in Python?',
        options: ['3', '4', '5', 'An error'],
        correct: 1,
      },
      {
        kind: 'mcq',
        prompt: 'Which pandas method shows the first five rows of a DataFrame?',
        options: ['df.first()', 'df.top()', 'df.head()', 'df.peek()'],
        correct: 2,
      },
      {
        kind: 'mcq',
        prompt: 'Predicting a house price from its size and location is an example of…',
        options: ['Classification', 'Regression', 'Clustering', 'Dimensionality reduction'],
        correct: 1,
      },
      {
        kind: 'mcq',
        prompt: 'A model scores 99% on training data and 60% on new data. This is most likely…',
        options: ['Underfitting', 'Overfitting', 'A data leak in the test set', 'A perfect model'],
        correct: 1,
      },
      {
        kind: 'mcq',
        prompt: 'Why do we keep a separate test set?',
        options: [
          'To train the model faster',
          'To measure how the model does on data it has not seen',
          'To store the labels',
          'To reduce the number of features',
        ],
        correct: 1,
      },
      {
        kind: 'mcq',
        prompt:
          'In a spam filter, which metric tells you how many of the emails marked spam really were spam?',
        options: ['Recall', 'Precision', 'Accuracy', 'Loss'],
        correct: 1,
      },
      {
        kind: 'mcq',
        prompt: 'In retrieval-augmented generation (RAG), the "retrieval" step…',
        options: [
          'Fine-tunes the model on your documents',
          'Finds relevant passages to give the model as context',
          'Deletes outdated documents',
          'Translates the question',
        ],
        correct: 1,
      },
      {
        kind: 'mcq',
        prompt: 'Which of these is a good first step with a new dataset?',
        options: [
          'Train the largest model available',
          'Look for missing values and check the distributions',
          'Remove every column with text',
          'Publish the results',
        ],
        correct: 1,
      },
      {
        kind: 'written',
        prompt:
          'A shop owner wants to predict next month’s sales. In 5–8 sentences, explain the steps you would take, from the data you would ask for to how you would check the model works.',
        guidance:
          '5 marks: asks for past sales and relevant features (season, promotions); cleans data; splits by time, not at random; picks a simple baseline first; checks error on recent months; mentions explaining results to the owner. Deduct for random splits or no evaluation.',
        points: 5,
      },
    ],
  },
  {
    slug: 'data-science-readiness',
    programme: 'data-science-and-analytics',
    title: 'Data Science readiness check',
    role: 'Junior Data Scientist',
    summary:
      'SQL, statistics, Python for data and machine-learning basics, plus one short written answer. About 20 minutes.',
    durationMinutes: 20,
    questions: [
      {
        kind: 'mcq',
        prompt: 'Which SQL clause filters rows after grouping?',
        options: ['WHERE', 'HAVING', 'ORDER BY', 'LIMIT'],
        correct: 1,
      },
      {
        kind: 'mcq',
        prompt: 'The median of 3, 7, 9, 20 is…',
        options: ['7', '8', '9', '9.75'],
        correct: 1,
      },
      {
        kind: 'mcq',
        prompt: 'In pandas, which method counts the missing values in each column?',
        options: ['df.isna().sum()', 'df.count()', 'df.size', 'df.nunique()'],
        correct: 0,
      },
      {
        kind: 'mcq',
        prompt: 'A p-value of 0.01 means…',
        options: [
          'The result is certainly true',
          'A result this extreme is unlikely if there were no real effect',
          'The effect size is 1%',
          'The sample is too small',
        ],
        correct: 1,
      },
      {
        kind: 'mcq',
        prompt: 'Which chart best shows how a value changes month by month?',
        options: ['Pie chart', 'Line chart', 'Scatter plot', 'Histogram'],
        correct: 1,
      },
      {
        kind: 'mcq',
        prompt: 'Why scale features before training a k-nearest-neighbours model?',
        options: [
          'To make training faster only',
          'So features with large ranges don’t dominate the distance',
          'To remove missing values',
          'It is never needed',
        ],
        correct: 1,
      },
      {
        kind: 'mcq',
        prompt: 'Correlation between two columns of 0.9 tells you…',
        options: [
          'One causes the other',
          'They tend to rise and fall together',
          'They are identical',
          'Nothing at all',
        ],
        correct: 1,
      },
      {
        kind: 'mcq',
        prompt: 'Which split keeps a test fair when predicting next month’s sales?',
        options: [
          'A random split',
          'Train on earlier months, test on later ones',
          'Test on the training data',
          'No split',
        ],
        correct: 1,
      },
      {
        kind: 'written',
        prompt:
          'A shop owner says sales dropped last month. In 5–8 sentences, describe how you would find out why, from the data you’d ask for to how you’d present what you found.',
        guidance:
          '5 marks: asks for sales by product, region and day, plus promotions and stock; compares with the same month last year; checks data quality; looks for the biggest contributors to the drop; presents a short chart-led summary with a recommendation. Deduct for jumping to a model before looking at the data.',
        points: 5,
      },
    ],
  },
  {
    slug: 'devops-readiness',
    programme: 'cloud-and-devops',
    title: 'Multi-Cloud DevOps readiness check',
    role: 'Junior DevOps engineer',
    summary:
      'Linux, networking, containers, CI/CD and cloud basics, plus one short written answer. About 20 minutes.',
    durationMinutes: 20,
    questions: [
      {
        kind: 'mcq',
        prompt: 'Which Linux command lists the files in a directory, including hidden ones?',
        options: ['ls -a', 'cd -a', 'pwd -a', 'cat -a'],
        correct: 0,
      },
      {
        kind: 'mcq',
        prompt: 'Which port does HTTPS use by default?',
        options: ['21', '22', '80', '443'],
        correct: 3,
      },
      {
        kind: 'mcq',
        prompt: 'What is a Docker image?',
        options: [
          'A running container',
          'A read-only template used to create containers',
          'A screenshot of a server',
          'A virtual machine',
        ],
        correct: 1,
      },
      {
        kind: 'mcq',
        prompt: 'In CI/CD, "continuous integration" mainly means…',
        options: [
          'Merging code often and testing every change automatically',
          'Deploying only once a year',
          'Writing documentation',
          'Buying more servers',
        ],
        correct: 0,
      },
      {
        kind: 'mcq',
        prompt: 'Which tool describes cloud infrastructure as code?',
        options: ['Terraform', 'Photoshop', 'Excel', 'Postman'],
        correct: 0,
      },
      {
        kind: 'mcq',
        prompt: 'What does DNS do?',
        options: [
          'Encrypts traffic',
          'Turns domain names into IP addresses',
          'Stores passwords',
          'Balances CPU load',
        ],
        correct: 1,
      },
      {
        kind: 'mcq',
        prompt: 'In Kubernetes, the smallest deployable unit is a…',
        options: ['Node', 'Pod', 'Cluster', 'Namespace'],
        correct: 1,
      },
      {
        kind: 'mcq',
        prompt: 'A website is slow only at 9 am every day. What is a sensible first check?',
        options: [
          'Delete the database',
          'Look at the monitoring graphs for CPU, memory and traffic at that time',
          'Rename the server',
          'Turn off logging',
        ],
        correct: 1,
      },
      {
        kind: 'written',
        prompt:
          'A deploy just broke the login page in production. In 5–8 sentences, describe what you would do in the first 30 minutes.',
        guidance:
          '5 marks: tells the team; checks logs and monitoring; rolls back to the last good version before debugging; confirms the fix with a test; writes a short note on the cause and how to prevent it. Deduct for debugging live while users are blocked.',
        points: 5,
      },
    ],
  },
]

/** The sample career tests, published. Never overwrites an existing test. */
export async function seedEvaluations(payload: Payload): Promise<void> {
  for (const test of TESTS) {
    const { totalDocs } = await payload.count({
      collection: 'career-tests',
      where: { slug: { equals: test.slug } },
      overrideAccess: true,
    })
    if (totalDocs) continue
    const { docs } = await payload.find({
      collection: 'courses',
      where: { slug: { equals: test.programme } },
      depth: 0,
      limit: 1,
      overrideAccess: true,
    })
    if (!docs[0]) continue
    await payload.create({
      collection: 'career-tests',
      data: {
        title: test.title,
        slug: test.slug,
        programme: docs[0].id,
        role: test.role,
        summary: test.summary,
        durationMinutes: test.durationMinutes,
        status: 'published',
        bands: BANDS,
        questions: test.questions.map((q) =>
          q.kind === 'mcq'
            ? {
                kind: 'mcq' as const,
                prompt: q.prompt,
                points: q.points ?? 1,
                options: q.options.map((text, i) => ({ text, correct: i === q.correct })),
              }
            : {
                kind: 'written' as const,
                prompt: q.prompt,
                points: q.points,
                guidance: q.guidance,
              },
        ),
      },
      overrideAccess: true,
    })
    payload.logger.info(`Seed: career test "${test.title}".`)
  }
}
