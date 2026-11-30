/**
 * Realistic SAMPLE catalog for local development. Every name, fee, schedule
 * and profile here is fictional and must be replaced with approved content
 * before launch (SPEC D12).
 */
import type { Weekday } from '@/lib/time'

type Level = 'beginner' | 'beginner_to_intermediate' | 'intermediate' | 'advanced'
type Audience = 'college_students' | 'career_switchers' | 'working_professionals'
type CategoryKind = 'intensive' | 'short_term' | 'long_term'
type BatchStatus = 'scheduled' | 'open' | 'closed' | 'in_progress' | 'completed' | 'cancelled'

export const categories: {
  kind: CategoryKind
  name: string
  summary: string
  typicalDuration: string
  order: number
}[] = [
  {
    kind: 'intensive',
    name: 'Intensive programs',
    summary:
      'Focused skill-building over about a month: frequent live classes, assignments and a final practical project.',
    typicalDuration: 'About 4 weeks',
    order: 1,
  },
  {
    kind: 'short_term',
    name: 'Short-term courses',
    summary:
      'One subject or tool at a time, with weekend, evening and seasonal batches that fit around college or work.',
    typicalDuration: '4–8 weeks',
    order: 2,
  },
  {
    kind: 'long_term',
    name: 'Long-term programs',
    summary:
      'Multi-month foundations and specialisation with regular live classes, structured practice and several projects.',
    typicalDuration: '4–6 months',
    order: 3,
  },
]

export const subjects: { slug: string; name: string; summary: string; order: number }[] = [
  {
    slug: 'programming-foundations',
    name: 'Programming foundations',
    summary: 'Python, JavaScript and Java from the ground up.',
    order: 1,
  },
  {
    slug: 'web-development',
    name: 'Web development',
    summary: 'HTML/CSS, React, Node.js and full-stack development.',
    order: 2,
  },
  {
    slug: 'data-and-ai',
    name: 'Data and AI',
    summary: 'Python for data, SQL, machine learning and AI.',
    order: 3,
  },
  {
    slug: 'data-engineering',
    name: 'Data engineering',
    summary: 'PySpark, Snowflake and data pipelines.',
    order: 4,
  },
  {
    slug: 'cloud-and-deployment',
    name: 'Cloud and deployment',
    summary: 'Cloud fundamentals, Azure and deploying applications.',
    order: 5,
  },
  {
    slug: 'interview-preparation',
    name: 'Interview preparation',
    summary: 'DSA in Python, coding practice and technical interviews.',
    order: 6,
  },
]

export const instructors: {
  slug: string
  name: string
  headline: string
  bio: string
  experienceYears: number
  subjects: string[]
  userEmail?: string
}[] = [
  {
    slug: 'ananya-rao',
    name: 'Ananya Rao',
    headline: 'Data scientist with 9 years in retail and fintech analytics',
    bio: 'Ananya has built forecasting and customer-analytics models for retail and fintech teams. She teaches by working through real datasets end to end, and spends a lot of time on reading errors and asking good questions of data.',
    experienceYears: 9,
    subjects: ['data-and-ai', 'programming-foundations'],
    userEmail: 'ananya.rao@learnhub.local',
  },
  {
    slug: 'rohan-mehta',
    name: 'Rohan Mehta',
    headline: 'Full-stack engineer working with React and Node.js since 2016',
    bio: 'Rohan has shipped web products for SaaS start-ups and a large e-commerce company. His classes are code-along: every concept ends in something you deploy.',
    experienceYears: 10,
    subjects: ['web-development', 'cloud-and-deployment'],
  },
  {
    slug: 'karthik-iyer',
    name: 'Karthik Iyer',
    headline: 'Data engineer building Spark, Snowflake and Azure pipelines',
    bio: 'Karthik designs batch and streaming pipelines for analytics teams. He focuses on the habits that keep pipelines reliable: testing, monitoring and cost awareness.',
    experienceYears: 8,
    subjects: ['data-engineering', 'cloud-and-deployment'],
  },
  {
    slug: 'neha-kulkarni',
    name: 'Neha Kulkarni',
    headline: 'Software engineer and DSA mentor to 600+ learners',
    bio: 'Neha works on backend systems and has run DSA practice groups for college students for six years. She breaks problems into patterns you can reuse.',
    experienceYears: 7,
    subjects: ['programming-foundations', 'interview-preparation'],
  },
]

export type SeedBatch = {
  code: string
  status: BatchStatus
  /** Days from today (Asia/Kolkata) to the first class. Negative = already started. */
  startOffsetDays: number
  weeks: number
  weekdays: Weekday[]
  startTime: string
  durationMinutes: number
  timezone?: string
  capacity: number
  feeRupees: number
  instructors: string[]
}

export type SeedCourse = {
  slug: string
  title: string
  category: CategoryKind
  subject: string
  level: Level
  audiences: Audience[]
  overview: string
  audienceNote: string
  prerequisites: string[]
  requiredTools: string[]
  outcomes: string[]
  modules: { title: string; topics: string[] }[]
  projects: { title: string; description: string }[]
  teachingHours: number
  durationWeeks: number
  weeklyPracticeHours: number
  support: string
  recordingsDays?: number
  certificate: {
    type: 'institute_completion' | 'external_prep'
    issuer: string
    requirements: string
  }
  faqs: { question: string; answer: string }[]
  instructors: string[]
  inclusions: string[]
  batches: SeedBatch[]
  /** Extra search terms (abbreviations, exam codes, tools). */
  keywords?: string
  draft?: boolean
}

const EVENING_MWF: Weekday[] = ['mon', 'wed', 'fri']
const EVENING_TTH: Weekday[] = ['tue', 'thu']
const WEEKEND: Weekday[] = ['sat', 'sun']
const WEEKDAYS_ALL: Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri']

const standardSupport =
  'Live doubt-clearing in every class, a shared discussion channel answered within one working day, and written feedback on each assignment.'

const completionCert = (requirements: string) => ({
  type: 'institute_completion' as const,
  issuer: 'Aptech Learning (institute completion certificate)',
  requirements,
})

const commonFaqs = [
  {
    question: 'What if I miss a class?',
    answer:
      'Recordings are available for the period shown on this page, and you can bring questions to the next live class or the discussion channel.',
  },
  {
    question: 'Is this certificate an industry certification?',
    answer:
      'No. It is an Aptech Learning completion certificate issued when you meet the stated requirements. External certifications are taken separately with the exam provider.',
  },
]

export const courses: SeedCourse[] = [
  {
    slug: 'python-programming-foundations',
    keywords: 'programming basics, coding for beginners',
    title: 'Python Programming Foundations',
    category: 'short_term',
    subject: 'programming-foundations',
    level: 'beginner',
    audiences: ['college_students', 'career_switchers'],
    overview:
      'Start programming with Python: variables to functions to small programs that solve real problems. Built for complete beginners.',
    audienceNote:
      'For anyone who has never programmed, including learners from non-technical backgrounds. If you already write Python comfortably, consider Python with Machine Learning instead.',
    prerequisites: ['Comfortable using a computer and installing software', 'Class 10 level maths'],
    requiredTools: [
      'Laptop with 8 GB RAM (Windows, macOS or Linux)',
      'Python 3.12 and VS Code (we help you install them)',
    ],
    outcomes: [
      'Write, run and debug Python programs on your own computer',
      'Use lists, dictionaries, loops and functions to structure a solution',
      'Read and write files and work with simple CSV data',
      'Break a problem into steps before writing code',
    ],
    modules: [
      {
        title: 'Getting started',
        topics: ['Installing Python and VS Code', 'Your first program', 'Reading error messages'],
      },
      { title: 'Core building blocks', topics: ['Variables and types', 'Conditions', 'Loops'] },
      { title: 'Organising code', topics: ['Functions', 'Modules', 'Writing readable code'] },
      {
        title: 'Working with data',
        topics: ['Lists and dictionaries', 'Files and CSV', 'Basic error handling'],
      },
      {
        title: 'Mini project',
        topics: ['Planning a program', 'Building it step by step', 'Presenting your work'],
      },
    ],
    projects: [
      {
        title: 'Expense tracker',
        description:
          'A command-line app that records expenses to a CSV file and prints monthly summaries.',
      },
    ],
    teachingHours: 30,
    durationWeeks: 6,
    weeklyPracticeHours: 4,
    support: standardSupport,
    recordingsDays: 90,
    certificate: completionCert('Attend at least 75% of classes and complete the mini project.'),
    faqs: commonFaqs,
    instructors: ['neha-kulkarni'],
    inclusions: [
      '30 hours of live classes',
      'Recordings for 90 days',
      'Assignment feedback',
      'Completion certificate',
    ],
    batches: [
      {
        code: 'PYF-EVE-A',
        status: 'open',
        startOffsetDays: 10,
        weeks: 6,
        weekdays: EVENING_MWF,
        startTime: '19:30',
        durationMinutes: 90,
        capacity: 30,
        feeRupees: 8999,
        instructors: ['neha-kulkarni'],
      },
      {
        code: 'PYF-WKD-A',
        status: 'open',
        startOffsetDays: 19,
        weeks: 8,
        weekdays: WEEKEND,
        startTime: '10:00',
        durationMinutes: 120,
        capacity: 25,
        feeRupees: 8999,
        instructors: ['neha-kulkarni'],
      },
      {
        code: 'PYF-EVE-0',
        status: 'completed',
        startOffsetDays: -70,
        weeks: 6,
        weekdays: EVENING_MWF,
        startTime: '19:30',
        durationMinutes: 90,
        capacity: 30,
        feeRupees: 7999,
        instructors: ['neha-kulkarni'],
      },
    ],
  },
  {
    slug: 'javascript-essentials',
    keywords: 'JS, frontend, web',
    title: 'JavaScript Essentials',
    category: 'short_term',
    subject: 'programming-foundations',
    level: 'beginner',
    audiences: ['college_students', 'career_switchers'],
    overview:
      'Learn the language of the web: core JavaScript, the browser, and how to make pages interactive.',
    audienceNote:
      'For beginners heading towards web development. Some HTML/CSS exposure helps but is not required.',
    prerequisites: ['Basic computer skills', 'Curiosity about how websites work'],
    requiredTools: ['Laptop with a modern browser', 'VS Code'],
    outcomes: [
      'Write modern JavaScript (ES2023) with confidence',
      'Manipulate the page with the DOM and handle events',
      'Fetch data from an API and display it',
    ],
    modules: [
      {
        title: 'Language basics',
        topics: ['Values and variables', 'Functions', 'Arrays and objects'],
      },
      { title: 'The browser', topics: ['The DOM', 'Events', 'Forms'] },
      { title: 'Asynchronous JavaScript', topics: ['Promises', 'async/await', 'fetch'] },
      { title: 'Project week', topics: ['Planning', 'Building', 'Review'] },
    ],
    projects: [
      {
        title: 'Weather dashboard',
        description: 'A small web page that shows a forecast from a public API.',
      },
    ],
    teachingHours: 24,
    durationWeeks: 4,
    weeklyPracticeHours: 4,
    support: standardSupport,
    recordingsDays: 90,
    certificate: completionCert('Attend at least 75% of classes and submit the project.'),
    faqs: commonFaqs,
    instructors: ['rohan-mehta'],
    inclusions: [
      '24 hours of live classes',
      'Recordings for 90 days',
      'Project review',
      'Completion certificate',
    ],
    batches: [
      {
        code: 'JSE-EVE-A',
        status: 'open',
        startOffsetDays: 14,
        weeks: 4,
        weekdays: EVENING_MWF,
        startTime: '20:00',
        durationMinutes: 120,
        capacity: 30,
        feeRupees: 7999,
        instructors: ['rohan-mehta'],
      },
      {
        code: 'JSE-WKD-A',
        status: 'scheduled',
        startOffsetDays: 45,
        weeks: 6,
        weekdays: WEEKEND,
        startTime: '11:00',
        durationMinutes: 120,
        capacity: 30,
        feeRupees: 7999,
        instructors: ['rohan-mehta'],
      },
    ],
  },
  {
    slug: 'java-programming',
    keywords: 'OOP, core Java, JUnit',
    title: 'Java Programming',
    category: 'long_term',
    subject: 'programming-foundations',
    level: 'beginner_to_intermediate',
    audiences: ['college_students'],
    overview:
      'A structured path through Java and object-oriented programming, from syntax to collections, testing and a multi-class project.',
    audienceNote: 'Ideal for B.Tech students who want strong OOP fundamentals alongside college.',
    prerequisites: ['Any prior programming exposure is helpful but not required'],
    requiredTools: ['Laptop with 8 GB RAM', 'JDK 21 and IntelliJ IDEA Community'],
    outcomes: [
      'Design programs with classes, interfaces and inheritance',
      'Use the Java collections framework effectively',
      'Write unit tests with JUnit',
      'Build and present a multi-class console application',
    ],
    modules: [
      { title: 'Java basics', topics: ['Syntax and types', 'Control flow', 'Methods'] },
      {
        title: 'Object-oriented programming',
        topics: ['Classes and objects', 'Inheritance and interfaces', 'Encapsulation'],
      },
      { title: 'Collections and generics', topics: ['Lists, sets, maps', 'Generics', 'Streams'] },
      { title: 'Robust code', topics: ['Exceptions', 'File I/O', 'Unit testing with JUnit'] },
      { title: 'Capstone', topics: ['Design', 'Implementation', 'Code review'] },
    ],
    projects: [
      {
        title: 'Library management system',
        description: 'A console application modelling books, members and loans with tests.',
      },
      {
        title: 'Bank account simulator',
        description: 'Practise OOP design with accounts, transactions and statements.',
      },
    ],
    teachingHours: 72,
    durationWeeks: 16,
    weeklyPracticeHours: 5,
    support: standardSupport,
    recordingsDays: 180,
    certificate: completionCert(
      'Attend at least 75% of classes, submit all assignments and the capstone.',
    ),
    faqs: commonFaqs,
    instructors: ['neha-kulkarni'],
    inclusions: [
      '72 hours of live classes',
      'Recordings for 6 months',
      'Two reviewed projects',
      'Completion certificate',
    ],
    batches: [
      {
        code: 'JAVA-EVE-A',
        status: 'open',
        startOffsetDays: 21,
        weeks: 16,
        weekdays: EVENING_TTH,
        startTime: '19:00',
        durationMinutes: 90,
        capacity: 35,
        feeRupees: 24999,
        instructors: ['neha-kulkarni'],
      },
      {
        code: 'JAVA-WKD-A',
        status: 'open',
        startOffsetDays: 26,
        weeks: 18,
        weekdays: WEEKEND,
        startTime: '15:00',
        durationMinutes: 120,
        capacity: 35,
        feeRupees: 23999,
        instructors: ['neha-kulkarni'],
      },
    ],
  },
  {
    slug: 'full-stack-web-development',
    keywords: 'MERN, JS, frontend, backend, web developer',
    title: 'Full-Stack Web Development (React + Node.js)',
    category: 'long_term',
    subject: 'web-development',
    level: 'beginner_to_intermediate',
    audiences: ['college_students', 'career_switchers'],
    overview:
      'Go from HTML to a deployed full-stack app: React on the front end, Node.js and PostgreSQL on the back end, with four portfolio projects.',
    audienceNote:
      'For learners ready to commit 6–8 hours a week for six months. Absolute beginners should start with JavaScript Essentials or join the first-month foundations track.',
    prerequisites: ['Basic programming in any language', 'Comfort with the command line is a plus'],
    requiredTools: ['Laptop with 8 GB RAM', 'Node.js 22, VS Code, Git'],
    outcomes: [
      'Build responsive interfaces with HTML, CSS and React',
      'Design REST APIs with Node.js and PostgreSQL',
      'Handle authentication, validation and errors properly',
      'Deploy and present a full-stack application',
    ],
    modules: [
      {
        title: 'Web foundations',
        topics: ['HTML and accessibility', 'Modern CSS and layout', 'Git and GitHub'],
      },
      { title: 'JavaScript in depth', topics: ['ES modules', 'Async patterns', 'Testing basics'] },
      { title: 'React', topics: ['Components and state', 'Routing', 'Data fetching'] },
      {
        title: 'Back end with Node.js',
        topics: ['HTTP and REST', 'PostgreSQL and SQL', 'Authentication'],
      },
      { title: 'Shipping', topics: ['Deployment', 'Monitoring basics', 'Portfolio presentation'] },
    ],
    projects: [
      { title: 'Portfolio site', description: 'An accessible, responsive personal site.' },
      { title: 'Task manager', description: 'A React app with routing and local persistence.' },
      { title: 'REST API', description: 'A Node.js + PostgreSQL API with authentication.' },
      {
        title: 'Capstone',
        description:
          'A deployed full-stack application of your choice, reviewed by the instructor.',
      },
    ],
    teachingHours: 120,
    durationWeeks: 24,
    weeklyPracticeHours: 7,
    support: standardSupport,
    recordingsDays: 365,
    certificate: completionCert('Attend at least 75% of classes and complete all four projects.'),
    faqs: [
      ...commonFaqs,
      {
        question: 'Will this get me a job?',
        answer:
          'We teach job-relevant skills and help you build a portfolio, but we do not guarantee placement or salary. Outcomes depend on your practice and the job market.',
      },
    ],
    instructors: ['rohan-mehta'],
    inclusions: [
      '120 hours of live classes',
      'Recordings for 12 months',
      'Four reviewed projects',
      'Mock technical interview',
      'Completion certificate',
    ],
    batches: [
      {
        code: 'FSWD-EVE-A',
        status: 'open',
        startOffsetDays: 12,
        weeks: 24,
        weekdays: EVENING_MWF,
        startTime: '20:00',
        durationMinutes: 90,
        capacity: 40,
        feeRupees: 54999,
        instructors: ['rohan-mehta'],
      },
      {
        code: 'FSWD-WKD-A',
        status: 'open',
        startOffsetDays: 33,
        weeks: 26,
        weekdays: WEEKEND,
        startTime: '10:00',
        durationMinutes: 150,
        capacity: 40,
        feeRupees: 52999,
        instructors: ['rohan-mehta'],
      },
      {
        code: 'FSWD-EVE-0',
        status: 'in_progress',
        startOffsetDays: -42,
        weeks: 24,
        weekdays: EVENING_MWF,
        startTime: '20:00',
        durationMinutes: 90,
        capacity: 40,
        feeRupees: 49999,
        instructors: ['rohan-mehta'],
      },
    ],
  },
  {
    slug: 'react-front-end-bootcamp',
    keywords: 'JS, frontend, hooks',
    title: 'React Front-End Bootcamp',
    category: 'intensive',
    subject: 'web-development',
    level: 'intermediate',
    audiences: ['working_professionals', 'college_students'],
    overview:
      'Four focused weeks of modern React: components, state, data fetching, testing and performance, ending with a reviewed project.',
    audienceNote: 'For learners who already write JavaScript. Not suitable for complete beginners.',
    prerequisites: ['Solid JavaScript (functions, arrays, promises)', 'Basic HTML and CSS'],
    requiredTools: ['Laptop with Node.js 22', 'VS Code', 'Git'],
    outcomes: [
      'Structure a React app with reusable components',
      'Manage state and server data cleanly',
      'Test components with React Testing Library',
      'Find and fix common performance problems',
    ],
    modules: [
      { title: 'Thinking in React', topics: ['Components', 'Props and state', 'Composition'] },
      { title: 'Data and effects', topics: ['Fetching and caching', 'Forms', 'Error states'] },
      { title: 'Quality', topics: ['Testing', 'Accessibility', 'Performance'] },
      { title: 'Project week', topics: ['Build', 'Review', 'Demo'] },
    ],
    projects: [
      {
        title: 'Job board front end',
        description: 'A searchable, accessible listing app consuming a mock API.',
      },
    ],
    teachingHours: 40,
    durationWeeks: 4,
    weeklyPracticeHours: 8,
    support: standardSupport,
    recordingsDays: 90,
    certificate: completionCert('Attend at least 80% of classes and pass the project review.'),
    faqs: commonFaqs,
    instructors: ['rohan-mehta'],
    inclusions: [
      '40 hours of live classes',
      'Daily practice tasks',
      'Project review',
      'Completion certificate',
    ],
    batches: [
      {
        code: 'REACT-INT-A',
        status: 'open',
        startOffsetDays: 17,
        weeks: 4,
        weekdays: WEEKDAYS_ALL,
        startTime: '19:00',
        durationMinutes: 120,
        capacity: 25,
        feeRupees: 14999,
        instructors: ['rohan-mehta'],
      },
      {
        code: 'REACT-INT-X',
        status: 'cancelled',
        startOffsetDays: 3,
        weeks: 4,
        weekdays: WEEKDAYS_ALL,
        startTime: '07:00',
        durationMinutes: 120,
        capacity: 25,
        feeRupees: 14999,
        instructors: ['rohan-mehta'],
      },
    ],
  },
  {
    slug: 'sql-for-data-analysis',
    keywords: 'database, queries, analytics, data analyst',
    title: 'SQL for Data Analysis',
    category: 'short_term',
    subject: 'data-and-ai',
    level: 'beginner',
    audiences: ['career_switchers', 'working_professionals'],
    overview:
      'Answer business questions with SQL: filtering, joins, aggregations and window functions on realistic datasets.',
    audienceNote:
      'For analysts, business professionals and career switchers moving into data roles.',
    prerequisites: ['Comfort with spreadsheets'],
    requiredTools: ['Laptop with a modern browser (we use a hosted PostgreSQL sandbox)'],
    outcomes: [
      'Write SELECT queries with filters, sorting and joins',
      'Summarise data with GROUP BY and window functions',
      'Turn a vague business question into a precise query',
    ],
    modules: [
      { title: 'Querying basics', topics: ['SELECT and WHERE', 'Sorting and limiting', 'NULLs'] },
      { title: 'Combining tables', topics: ['Joins', 'Subqueries', 'CTEs'] },
      { title: 'Analysis', topics: ['Aggregation', 'Window functions', 'Dates and time'] },
      {
        title: 'Case study',
        topics: ['Defining metrics', 'Building the analysis', 'Presenting findings'],
      },
    ],
    projects: [
      {
        title: 'E-commerce sales analysis',
        description: 'Analyse a year of orders and present five insights.',
      },
    ],
    teachingHours: 20,
    durationWeeks: 5,
    weeklyPracticeHours: 3,
    support: standardSupport,
    recordingsDays: 90,
    certificate: completionCert('Attend at least 75% of classes and submit the case study.'),
    faqs: commonFaqs,
    instructors: ['ananya-rao'],
    inclusions: [
      '20 hours of live classes',
      'Hosted SQL sandbox',
      'Case-study review',
      'Completion certificate',
    ],
    batches: [
      {
        code: 'SQL-WKD-A',
        status: 'open',
        startOffsetDays: 8,
        weeks: 5,
        weekdays: WEEKEND,
        startTime: '09:30',
        durationMinutes: 120,
        capacity: 30,
        feeRupees: 6999,
        instructors: ['ananya-rao'],
      },
      {
        code: 'SQL-EVE-A',
        status: 'open',
        startOffsetDays: 22,
        weeks: 5,
        weekdays: EVENING_TTH,
        startTime: '20:30',
        durationMinutes: 120,
        capacity: 30,
        feeRupees: 6999,
        instructors: ['ananya-rao'],
      },
    ],
  },
  {
    slug: 'python-with-machine-learning',
    keywords: 'ML, AI, data science, scikit-learn',
    title: 'Python with Machine Learning',
    category: 'long_term',
    subject: 'data-and-ai',
    level: 'beginner_to_intermediate',
    audiences: ['career_switchers', 'college_students', 'working_professionals'],
    overview:
      'From Python and data handling to supervised and unsupervised learning, with portfolio projects on real datasets.',
    audienceNote:
      'For learners aiming at data roles. If you have never programmed, take Python Programming Foundations first or expect extra practice in month one.',
    prerequisites: [
      'Basic Python or completion of Python Programming Foundations',
      'Class 12 level maths',
    ],
    requiredTools: ['Laptop with 8 GB RAM', 'Anaconda or Python 3.12 with Jupyter'],
    outcomes: [
      'Clean, explore and visualise data with pandas and matplotlib',
      'Train, evaluate and tune regression and classification models',
      'Explain model results and their limits to non-technical people',
      'Present three end-to-end projects in a portfolio',
    ],
    modules: [
      { title: 'Python for data', topics: ['NumPy', 'pandas', 'Visualisation'] },
      {
        title: 'Statistics essentials',
        topics: ['Distributions', 'Sampling', 'Hypothesis testing'],
      },
      {
        title: 'Supervised learning',
        topics: ['Regression', 'Classification', 'Model evaluation'],
      },
      { title: 'Unsupervised learning', topics: ['Clustering', 'Dimensionality reduction'] },
      {
        title: 'Applied ML',
        topics: ['Feature engineering', 'Pipelines', 'Communicating results'],
      },
    ],
    projects: [
      {
        title: 'House price prediction',
        description: 'A regression model with a clear evaluation write-up.',
      },
      {
        title: 'Customer churn',
        description: 'Classification with an explanation of the business trade-offs.',
      },
      {
        title: 'Customer segmentation',
        description: 'Clustering retail customers and presenting the segments.',
      },
    ],
    teachingHours: 100,
    durationWeeks: 20,
    weeklyPracticeHours: 6,
    support: standardSupport,
    recordingsDays: 365,
    certificate: completionCert('Attend at least 75% of classes and complete all three projects.'),
    faqs: commonFaqs,
    instructors: ['ananya-rao'],
    inclusions: [
      '100 hours of live classes',
      'Recordings for 12 months',
      'Three reviewed projects',
      'Completion certificate',
    ],
    batches: [
      {
        code: 'PYML-EVE-A',
        status: 'open',
        startOffsetDays: 15,
        weeks: 20,
        weekdays: EVENING_MWF,
        startTime: '19:30',
        durationMinutes: 90,
        capacity: 35,
        feeRupees: 49999,
        instructors: ['ananya-rao'],
      },
      {
        code: 'PYML-WKD-A',
        status: 'open',
        startOffsetDays: 20,
        weeks: 22,
        weekdays: WEEKEND,
        startTime: '10:00',
        durationMinutes: 150,
        capacity: 35,
        feeRupees: 47999,
        instructors: ['ananya-rao'],
      },
      {
        code: 'PYML-US-A',
        status: 'scheduled',
        startOffsetDays: 40,
        weeks: 20,
        weekdays: EVENING_TTH,
        startTime: '19:00',
        durationMinutes: 120,
        timezone: 'America/New_York',
        capacity: 20,
        feeRupees: 59999,
        instructors: ['ananya-rao'],
      },
    ],
  },
  {
    slug: 'data-engineering-with-pyspark',
    keywords: 'Spark, big data, ETL',
    title: 'Data Engineering with PySpark',
    category: 'intensive',
    subject: 'data-engineering',
    level: 'intermediate',
    audiences: ['working_professionals'],
    overview:
      'Four intensive weeks building batch pipelines with PySpark: DataFrames, partitioning, performance tuning and testing.',
    audienceNote: 'For developers and analysts comfortable with Python and SQL.',
    prerequisites: ['Working Python', 'Working SQL'],
    requiredTools: ['Laptop with 16 GB RAM recommended', 'Docker Desktop'],
    outcomes: [
      'Build and test PySpark pipelines',
      'Choose partitioning and file formats sensibly',
      'Diagnose slow jobs using the Spark UI',
    ],
    modules: [
      { title: 'Spark fundamentals', topics: ['Architecture', 'DataFrames', 'Spark SQL'] },
      { title: 'Pipelines', topics: ['Ingestion', 'Transformations', 'Parquet and Delta'] },
      { title: 'Performance', topics: ['Partitioning', 'Joins and shuffles', 'Caching'] },
      { title: 'Project week', topics: ['Design', 'Build', 'Review'] },
    ],
    projects: [
      {
        title: 'Clickstream pipeline',
        description: 'Ingest raw event logs and produce daily aggregates with tests.',
      },
    ],
    teachingHours: 36,
    durationWeeks: 4,
    weeklyPracticeHours: 8,
    support: standardSupport,
    recordingsDays: 90,
    certificate: completionCert('Attend at least 80% of classes and pass the project review.'),
    faqs: commonFaqs,
    instructors: ['karthik-iyer'],
    inclusions: [
      '36 hours of live classes',
      'Hands-on labs',
      'Project review',
      'Completion certificate',
    ],
    batches: [
      {
        code: 'SPARK-INT-A',
        status: 'open',
        startOffsetDays: 24,
        weeks: 4,
        weekdays: ['mon', 'tue', 'wed', 'thu'],
        startTime: '20:00',
        durationMinutes: 135,
        capacity: 25,
        feeRupees: 16999,
        instructors: ['karthik-iyer'],
      },
      {
        code: 'SPARK-INT-0',
        status: 'closed',
        startOffsetDays: 2,
        weeks: 4,
        weekdays: ['mon', 'tue', 'wed', 'thu'],
        startTime: '20:00',
        durationMinutes: 135,
        capacity: 25,
        feeRupees: 16999,
        instructors: ['karthik-iyer'],
      },
    ],
  },
  {
    slug: 'snowflake-data-warehousing',
    keywords: 'SnowPro, data warehouse',
    title: 'Snowflake Data Warehousing',
    category: 'short_term',
    subject: 'data-engineering',
    level: 'intermediate',
    audiences: ['working_professionals'],
    overview:
      'Model, load and query data in Snowflake, with attention to cost, security and performance.',
    audienceNote: 'For data professionals who know SQL and want hands-on Snowflake experience.',
    prerequisites: ['Confident SQL'],
    requiredTools: ['Laptop with a modern browser', 'Snowflake trial account (we guide you)'],
    outcomes: [
      'Load data with stages and COPY',
      'Design schemas for analytics',
      'Control cost with warehouses and resource monitors',
    ],
    modules: [
      {
        title: 'Snowflake basics',
        topics: ['Architecture', 'Warehouses', 'Databases and schemas'],
      },
      { title: 'Loading data', topics: ['Stages', 'COPY INTO', 'Snowpipe'] },
      {
        title: 'Modelling and performance',
        topics: ['Star schemas', 'Clustering', 'Query profile'],
      },
      { title: 'Governance', topics: ['Roles and access', 'Cost controls'] },
    ],
    projects: [
      {
        title: 'Sales warehouse',
        description: 'Load raw files and build a reporting schema with documented cost controls.',
      },
    ],
    teachingHours: 24,
    durationWeeks: 6,
    weeklyPracticeHours: 4,
    support: standardSupport,
    recordingsDays: 90,
    certificate: {
      type: 'external_prep',
      issuer:
        'Aptech Learning completion certificate. SnowPro Core is a separate exam taken with Snowflake.',
      requirements: 'Attend at least 75% of classes and complete the project.',
    },
    faqs: commonFaqs,
    instructors: ['karthik-iyer'],
    inclusions: [
      '24 hours of live classes',
      'Recordings for 90 days',
      'Exam-prep practice questions',
      'Completion certificate',
    ],
    batches: [
      {
        code: 'SNOW-WKD-A',
        status: 'open',
        startOffsetDays: 13,
        weeks: 6,
        weekdays: WEEKEND,
        startTime: '17:00',
        durationMinutes: 120,
        capacity: 25,
        feeRupees: 12999,
        instructors: ['karthik-iyer'],
      },
    ],
  },
  {
    slug: 'azure-cloud-fundamentals',
    keywords: 'AZ-900, Microsoft cloud',
    title: 'Azure Cloud Fundamentals',
    category: 'short_term',
    subject: 'cloud-and-deployment',
    level: 'beginner',
    audiences: ['college_students', 'working_professionals'],
    overview:
      'Understand cloud concepts and core Azure services, and deploy a simple web app with sensible security defaults.',
    audienceNote:
      'No cloud experience needed. Useful preparation for the AZ-900 exam, which is taken separately.',
    prerequisites: ['Basic computer and networking awareness'],
    requiredTools: ['Laptop with a modern browser', 'Azure free account (we guide you)'],
    outcomes: [
      'Explain core cloud concepts and pricing models',
      'Use compute, storage and networking services in Azure',
      'Deploy and monitor a simple web application',
    ],
    modules: [
      {
        title: 'Cloud concepts',
        topics: ['IaaS, PaaS, SaaS', 'Regions and availability', 'Pricing'],
      },
      {
        title: 'Core services',
        topics: ['Virtual machines and App Service', 'Storage', 'Networking'],
      },
      { title: 'Security and governance', topics: ['Identity', 'Policies', 'Cost management'] },
      { title: 'Deploy', topics: ['Deploying a web app', 'Monitoring', 'Clean-up'] },
    ],
    projects: [
      {
        title: 'Deploy a web app',
        description: 'Deploy a sample app to Azure App Service with monitoring enabled.',
      },
    ],
    teachingHours: 20,
    durationWeeks: 5,
    weeklyPracticeHours: 3,
    support: standardSupport,
    recordingsDays: 90,
    certificate: {
      type: 'external_prep',
      issuer: 'Aptech Learning completion certificate. AZ-900 is a separate Microsoft exam.',
      requirements: 'Attend at least 75% of classes and complete the deployment project.',
    },
    faqs: commonFaqs,
    instructors: ['karthik-iyer'],
    inclusions: ['20 hours of live classes', 'Practice questions', 'Completion certificate'],
    batches: [
      {
        code: 'AZ-WKD-A',
        status: 'open',
        startOffsetDays: 11,
        weeks: 5,
        weekdays: WEEKEND,
        startTime: '14:00',
        durationMinutes: 120,
        capacity: 30,
        feeRupees: 9999,
        instructors: ['karthik-iyer'],
      },
      {
        code: 'AZ-EVE-A',
        status: 'scheduled',
        startOffsetDays: 38,
        weeks: 5,
        weekdays: EVENING_TTH,
        startTime: '19:00',
        durationMinutes: 120,
        capacity: 30,
        feeRupees: 9999,
        instructors: ['karthik-iyer'],
      },
    ],
  },
  {
    slug: 'python-dsa-interview-prep',
    keywords: 'DSA, LeetCode, coding interview, placements',
    title: 'Python DSA & Interview Preparation',
    category: 'intensive',
    subject: 'interview-preparation',
    level: 'intermediate',
    audiences: ['college_students', 'working_professionals'],
    overview:
      'Pattern-based data structures and algorithms in Python, timed practice and mock interviews over one intensive month.',
    audienceNote:
      'For learners who can already write Python functions and want structured interview practice.',
    prerequisites: ['Comfortable writing Python functions and loops'],
    requiredTools: ['Laptop with Python 3.12', 'A LeetCode or similar free account'],
    outcomes: [
      'Recognise common problem patterns (two pointers, sliding window, BFS/DFS, DP)',
      'Analyse time and space complexity',
      'Explain your approach clearly under time pressure',
    ],
    modules: [
      { title: 'Complexity and arrays', topics: ['Big-O', 'Two pointers', 'Sliding window'] },
      { title: 'Data structures', topics: ['Stacks and queues', 'Hash maps', 'Heaps'] },
      { title: 'Trees and graphs', topics: ['Traversals', 'BFS/DFS', 'Shortest paths'] },
      { title: 'Dynamic programming', topics: ['Memoisation', 'Tabulation', 'Classic problems'] },
      { title: 'Interview practice', topics: ['Mock interviews', 'Communication', 'Feedback'] },
    ],
    projects: [
      {
        title: 'Problem log',
        description: 'A curated log of 80 solved problems with notes on each pattern.',
      },
    ],
    teachingHours: 40,
    durationWeeks: 4,
    weeklyPracticeHours: 10,
    support: standardSupport,
    recordingsDays: 60,
    certificate: completionCert('Attend at least 80% of classes and complete two mock interviews.'),
    faqs: commonFaqs,
    instructors: ['neha-kulkarni'],
    inclusions: [
      '40 hours of live classes',
      'Two mock interviews',
      'Recordings for 60 days',
      'Completion certificate',
    ],
    batches: [
      {
        code: 'DSA-INT-A',
        status: 'open',
        startOffsetDays: 9,
        weeks: 4,
        weekdays: WEEKDAYS_ALL,
        startTime: '20:00',
        durationMinutes: 120,
        capacity: 30,
        feeRupees: 11999,
        instructors: ['neha-kulkarni'],
      },
    ],
  },
  {
    slug: 'generative-ai-for-developers',
    title: 'Generative AI for Developers',
    category: 'short_term',
    subject: 'data-and-ai',
    level: 'intermediate',
    audiences: ['working_professionals'],
    overview: 'Draft course — not yet published. Used to check that drafts stay hidden.',
    audienceNote: 'Draft.',
    prerequisites: ['Python'],
    requiredTools: ['Laptop'],
    outcomes: ['To be finalised'],
    modules: [{ title: 'To be finalised', topics: ['TBD'] }],
    projects: [],
    teachingHours: 20,
    durationWeeks: 4,
    weeklyPracticeHours: 4,
    support: standardSupport,
    certificate: completionCert('To be finalised.'),
    faqs: [],
    instructors: ['ananya-rao'],
    inclusions: [],
    batches: [],
    draft: true,
  },
]

export const learningPaths: {
  slug: string
  title: string
  audience: 'new_to_programming' | 'college_students' | 'career_switchers' | 'working_professionals'
  summary: string
  careerNote: string
  order: number
  stages: {
    title: string
    description: string
    courses: string[]
    effort: string
    skills: string[]
  }[]
}[] = [
  {
    slug: 'new-to-programming',
    title: 'New to programming',
    audience: 'new_to_programming',
    summary:
      'Never written code? Start with Python, build small projects, then choose a direction.',
    careerNote:
      'A foundation for any technical path. It does not by itself qualify you for a developer job.',
    order: 1,
    stages: [
      {
        title: 'Python foundations',
        description: 'Learn to think in steps and write working programs.',
        courses: ['python-programming-foundations'],
        effort: '6 weeks, ~4 hrs/week practice',
        skills: ['Python basics', 'Problem solving'],
      },
      {
        title: 'Guided projects',
        description: 'Build confidence with web basics.',
        courses: ['javascript-essentials'],
        effort: '4 weeks',
        skills: ['JavaScript', 'Working with APIs'],
      },
      {
        title: 'Choose a specialisation',
        description: 'Pick web development or data.',
        courses: ['full-stack-web-development', 'python-with-machine-learning'],
        effort: '5–6 months',
        skills: ['Portfolio projects'],
      },
    ],
  },
  {
    slug: 'btech-student',
    title: 'B.Tech student',
    audience: 'college_students',
    summary: 'Programming, DSA, real projects and interview preparation, scheduled around college.',
    careerNote:
      'Builds the skills and portfolio campus interviews look for. Placement depends on many factors and is not guaranteed.',
    order: 2,
    stages: [
      {
        title: 'Programming',
        description: 'Strong OOP fundamentals.',
        courses: ['java-programming'],
        effort: '4 months',
        skills: ['Java', 'OOP'],
      },
      {
        title: 'DSA',
        description: 'Patterns and practice.',
        courses: ['python-dsa-interview-prep'],
        effort: '1 month intensive',
        skills: ['Algorithms', 'Complexity'],
      },
      {
        title: 'Development projects',
        description: 'Build and deploy real applications.',
        courses: ['full-stack-web-development'],
        effort: '6 months',
        skills: ['React', 'Node.js', 'SQL'],
      },
    ],
  },
  {
    slug: 'career-switch-into-data',
    title: 'Career switcher into data',
    audience: 'career_switchers',
    summary: 'Python, SQL, analysis and machine learning, ending in portfolio projects.',
    careerNote:
      'Prepares you for entry-level data analysis work. Most switchers need several months of consistent practice; we do not promise a job.',
    order: 3,
    stages: [
      {
        title: 'Python',
        description: 'Programming basics.',
        courses: ['python-programming-foundations'],
        effort: '6 weeks',
        skills: ['Python'],
      },
      {
        title: 'SQL',
        description: 'Query data like an analyst.',
        courses: ['sql-for-data-analysis'],
        effort: '5 weeks',
        skills: ['SQL', 'Analysis'],
      },
      {
        title: 'Machine learning',
        description: 'Models and portfolio projects.',
        courses: ['python-with-machine-learning'],
        effort: '5 months',
        skills: ['pandas', 'scikit-learn', 'Communicating results'],
      },
    ],
  },
  {
    slug: 'working-developer',
    title: 'Working developer',
    audience: 'working_professionals',
    summary:
      'Assess where you are, then take focused advanced courses and apply them in a project.',
    careerNote: 'Focused upskilling for people already working in tech.',
    order: 4,
    stages: [
      {
        title: 'Front-end depth',
        description: 'Modern React in four weeks.',
        courses: ['react-front-end-bootcamp'],
        effort: '4 weeks intensive',
        skills: ['React', 'Testing'],
      },
      {
        title: 'Data engineering',
        description: 'Pipelines and warehousing.',
        courses: ['data-engineering-with-pyspark', 'snowflake-data-warehousing'],
        effort: '4–6 weeks each',
        skills: ['PySpark', 'Snowflake'],
      },
      {
        title: 'Cloud',
        description: 'Deploy what you build.',
        courses: ['azure-cloud-fundamentals'],
        effort: '5 weeks',
        skills: ['Azure'],
      },
    ],
  },
]

/** Sample class units (notes + practice), written once per course (SPEC D56). */
export const classUnits: {
  course: string
  classNumber: number
  title: string
  notes: string
  answerFormat: 'text' | 'link' | 'text_and_link'
  questions: { prompt: string; example?: string }[]
  required?: boolean
  completion?: 'submission' | 'acceptance'
}[] = [
  {
    course: 'full-stack-web-development',
    classNumber: 1,
    title: 'How the web works',
    notes:
      'A browser asks a server for a page over **HTTP**; the server answers with HTML, CSS and JavaScript.\n\n- A URL names the server and the resource.\n- Status codes tell you what happened: 200 ok, 404 not found, 500 server error.',
    answerFormat: 'text',
    questions: [
      { prompt: 'In your own words, what happens between typing a URL and seeing the page?' },
      {
        prompt:
          'Open any site with the browser dev tools (Network tab). Which status codes do you see, and what do they mean?',
        example: '200 for the page, 304 for a cached image, 404 for a missing favicon.',
      },
    ],
  },
  {
    course: 'full-stack-web-development',
    classNumber: 2,
    title: 'Semantic HTML',
    notes:
      'Use elements for what they **mean**: `header`, `nav`, `main`, `article`, `footer`. Screen readers and search engines rely on it.',
    answerFormat: 'text',
    questions: [
      {
        prompt:
          'Rewrite this as semantic HTML: a div with a list of three links at the top of a page.',
      },
    ],
  },
  {
    course: 'full-stack-web-development',
    classNumber: 3,
    title: 'Layout with Flexbox and Grid',
    notes:
      'Flexbox lays things out in one direction; Grid in two. Start with Flexbox for rows of items.',
    answerFormat: 'link',
    questions: [],
  },
  {
    course: 'full-stack-web-development',
    classNumber: 4,
    title: 'JavaScript in the browser',
    notes:
      'Select elements with `document.querySelector`, react to events with `addEventListener`.',
    answerFormat: 'text_and_link',
    questions: [
      {
        prompt:
          'Build a counter button that shows how many times it was clicked. Explain how it works.',
      },
    ],
    completion: 'acceptance',
  },
  {
    course: 'full-stack-web-development',
    classNumber: 4,
    title: 'Extra practice: string methods',
    notes: 'Optional: a few small puzzles for a day without class.',
    answerFormat: 'text',
    questions: [{ prompt: 'Write a function that turns "learn hub" into "Learn Hub".' }],
    required: false,
  },
  {
    course: 'full-stack-web-development',
    classNumber: 5,
    title: 'Fetching data',
    notes:
      '`fetch()` returns a promise; use `await` inside an `async` function and check `response.ok`.',
    answerFormat: 'text',
    questions: [
      {
        prompt: 'Fetch a list of posts from a public API and print their titles. Paste your code.',
      },
    ],
  },
  {
    course: 'sql-for-data-analysis',
    classNumber: 1,
    title: 'Your first SELECT',
    notes:
      'Every query starts with `SELECT columns FROM table`. Add `WHERE` to filter and `ORDER BY` to sort.',
    answerFormat: 'text',
    questions: [
      {
        prompt: 'From an orders table, list the 10 most recent orders over ₹1,000.',
        example: 'SELECT id, total, ordered_at FROM orders WHERE …',
      },
    ],
  },
  {
    course: 'sql-for-data-analysis',
    classNumber: 2,
    title: 'Joins',
    notes:
      'An inner join keeps only matching rows; a left join keeps every row from the left table.',
    answerFormat: 'text',
    questions: [
      { prompt: 'List each customer with their number of orders, including customers with none.' },
    ],
  },
  {
    course: 'python-programming-foundations',
    classNumber: 1,
    title: 'Variables and types',
    notes: 'Python works out a value’s type for you: `int`, `float`, `str`, `bool`.',
    answerFormat: 'text',
    questions: [
      {
        prompt: 'Write a program that asks for your name and age and prints the year you turn 100.',
      },
    ],
  },
  {
    course: 'python-programming-foundations',
    classNumber: 2,
    title: 'Conditions and loops',
    notes:
      'Use `if`/`elif`/`else` to choose, `for` to repeat over a list, `while` to repeat until something changes.',
    answerFormat: 'text',
    questions: [
      {
        prompt:
          'Print the numbers 1 to 30, but "Fizz" for multiples of 3 and "Buzz" for multiples of 5.',
      },
    ],
  },
]

/**
 * Sample hackathons (SPEC 5.15), timed from the day of seeding: one open now and
 * one coming up. Open to every registered student.
 */
export const hackathons: {
  title: string
  topic: string
  difficulty: 'beginner' | 'intermediate' | 'advanced'
  summary: string
  /** Days from seeding. */
  opensInDays: number
  closesInDays: number
  task: string
  allowedTools: string
  assistancePolicy: string
  answerFormat: 'text' | 'link' | 'text_and_link'
  allowResubmission: boolean
  tieBreak: string
  recognition: string
  questions: { prompt: string; example?: string; deliverable?: string }[]
}[] = [
  {
    title: 'Clean the sales data',
    topic: 'Data cleaning with Python',
    difficulty: 'beginner',
    summary:
      'A small shop’s sales sheet has duplicates, blank cells and mixed date formats. Clean it and explain each decision.',
    opensInDays: -2,
    closesInDays: 12,
    task: 'Download the sample sheet linked in question 1, clean it with Python (pandas is fine) and answer the questions.\n\n- Keep a copy of the original.\n- Explain **why** you dropped or changed each row, not only what you did.',
    allowedTools: 'Python 3, pandas, Jupyter or any editor.',
    assistancePolicy:
      'Documentation, search and AI assistants are allowed. Your explanations must be your own words; say where you used an AI tool.',
    answerFormat: 'text_and_link',
    allowResubmission: true,
    tieBreak: 'The higher Explanation score wins; then the earlier submission.',
    recognition: 'The top three entries are featured in the results with their summary.',
    questions: [
      {
        prompt: 'Which problems did you find in the sheet, and how many rows did each affect?',
        example: 'Duplicates: 14 rows. Blank customer names: 3 rows.',
      },
      {
        prompt:
          'Two rows have the same order number but different amounts. What did you do, and why?',
      },
      {
        prompt: 'Share your notebook or script.',
        deliverable: 'A link to a public repository or notebook.',
      },
    ],
  },
  {
    title: 'Build a quiz page',
    topic: 'HTML, CSS and JavaScript',
    difficulty: 'intermediate',
    summary:
      'Build a five-question quiz page that works with a keyboard and shows the score at the end.',
    opensInDays: 20,
    closesInDays: 23,
    task: 'Build a single page with five multiple-choice questions. It must work without a mouse, show the score at the end, and look right on a phone.',
    allowedTools: 'Plain HTML, CSS and JavaScript. No frameworks.',
    assistancePolicy:
      'Documentation and search are allowed. AI assistants may explain concepts but must not write your code.',
    answerFormat: 'link',
    allowResubmission: false,
    tieBreak: 'The earlier submission wins a tie.',
    recognition: 'The winner’s page is featured in the results.',
    questions: [{ prompt: 'Link to your page and its source code.' }],
  },
]
