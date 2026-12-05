/**
 * Sample programmes, mentors, learner stories and articles from the approved
 * design (D60–D61). Everything here is fictional sample content: names,
 * quotes, fees, dates and batch times are replaced with real data before
 * launch. Portraits in ./images are DiceBear "Notionists" avatars (CC0 1.0).
 */
import type { ArticleArt } from '@/modules/content/topics'
import type { BatchType, Level, PhaseKind, ProgrammeArt } from '@/modules/catalog/programmes'
import type { SubjectTone } from '@/modules/catalog/tones'

type Weeks = Partial<Record<Level, number>>

export type SeedPhase = {
  kind: PhaseKind
  title: string
  outcome: string
  skills: string[]
  topics: [title: string, detail: string][]
  project: string
  whyItMatters: string
  weeks: Weeks
}

export type SeedProgramme = {
  slug: string
  /** Created unpublished (not offered right now). */
  draft?: boolean
  /** Prefix of the sample batch codes, e.g. AIML-BEG-WKD. */
  code: string
  title: string
  shortName: string
  fullName: string
  tone: SubjectTone
  art: ProgrammeArt
  /** The programme finder's "I want to…" answer for this programme and its line (D142). */
  finderGoalTitle: string
  finderGoalLine: string
  headline: string
  tagline: string
  overview: string
  /** An existing sample subject (older pages still group courses by subject). */
  subject: string
  mentor: string
  careerPaths: string[]
  labs: { name: string; summary: string; tags: string[] }[]
  phases: SeedPhase[]
}

/**
 * Weeks per phase of a five-phase programme. Intermediate is the first three
 * months (the first three phases, 12 weeks); Advanced is the full six months
 * (all five, 24 weeks). The one-month Internship (stored as the `beginner`
 * level) has its own four one-week phases: see `internship`.
 */
const WEEKS: Weeks[] = [
  { intermediate: 4, advanced: 4 },
  { intermediate: 4, advanced: 5 },
  { intermediate: 4, advanced: 5 },
  { advanced: 5 },
  { advanced: 5 },
]

/** A month of the six-month syllabus: the first three months are also the Intermediate course. */
const FIRST_HALF: Weeks = { intermediate: 4, advanced: 4 }
const SECOND_HALF: Weeks = { advanced: 4 }

/** One week of an internship: what is done, and what is handed in on Friday. */
type InternshipWeek = {
  title: string
  outcome: string
  skills: string[]
  topics: [title: string, detail: string][]
  /** The week's output, reviewed by the mentor. */
  output: string
  whyItMatters: string
}

const INTERNSHIP_KINDS: PhaseKind[] = ['foundation', 'core', 'specialisation', 'capstone']

/**
 * The one-month internship (from the 2026 internship syllabus): one live
 * project in four weekly sprints, each ending in a mentor review. Stored as
 * four phases that run only at the Internship level, one week each.
 */
const internship = (weeks: [InternshipWeek, InternshipWeek, InternshipWeek, InternshipWeek]) =>
  weeks.map(
    (week, i): SeedPhase => ({
      kind: INTERNSHIP_KINDS[i]!,
      title: `Internship week ${i + 1}: ${week.title}`,
      outcome: week.outcome,
      skills: week.skills,
      topics: week.topics,
      project: week.output,
      whyItMatters: week.whyItMatters,
      weeks: { beginner: 1 },
    }),
  )

/** The last internship week is the same on every track, after its first step. */
const presentWeek = (first: [string, string]): InternshipWeek => ({
  title: 'Present',
  outcome: 'Present your project to a review panel and add it to your resume.',
  skills: ['Presentation', 'Documentation'],
  topics: [
    first,
    ['Panel presentation and Q&A', 'Demo your work and answer the panel’s questions'],
    ['Resume and LinkedIn project entry', 'Write the project up for your profile'],
    ['Feedback and grading', 'Written feedback and your internship grade'],
  ],
  output: 'Final demo to the review panel',
  whyItMatters: 'Explaining what you built is what interviews ask for.',
})

/** A phase with its own weeks (programmes that don't follow the five-phase pattern). */
const stage = (
  weeks: Weeks,
  kind: PhaseKind,
  title: string,
  outcome: string,
  skills: string[],
  topics: [string, string][],
  project: string,
  whyItMatters: string,
): SeedPhase => ({ kind, title, outcome, skills, topics, project, whyItMatters, weeks })

const phase = (
  index: number,
  kind: PhaseKind,
  title: string,
  outcome: string,
  skills: string[],
  topics: [string, string][],
  project: string,
  whyItMatters: string,
): SeedPhase => ({
  kind,
  title,
  outcome,
  skills,
  topics,
  project,
  whyItMatters,
  weeks: WEEKS[index]!,
})

export const programmes: SeedProgramme[] = [
  {
    slug: 'ai-and-machine-learning',
    code: 'AIML',
    title: 'AI & Machine Learning',
    shortName: 'AI & ML',
    fullName: 'AI & Machine Learning Career Accelerator',
    tone: 'violet',
    art: 'network',
    finderGoalTitle: 'Work with AI',
    finderGoalLine: 'Build models and LLM-powered tools',
    headline: 'Learn how AI works. Build apps that use it.',
    tagline: 'Build machine learning models and practical AI apps.',
    overview:
      'Start with Python and DSA, then learn machine learning, deep learning and generative AI with LangChain and LangGraph agents. You finish by deploying your own AI application with FastAPI, Docker and Azure.',
    subject: 'data-and-ai',
    mentor: 'sandeep-patnaik',
    careerPaths: [
      'AI / ML Engineer',
      'Generative AI Developer',
      'Python Developer',
      'MLOps / AI Platform Engineer',
    ],
    labs: [
      {
        name: 'AI Model Lab',
        summary:
          'Train a model, break it, fix it — then explain your choices like you would in an interview.',
        tags: ['Model training', 'LLM apps', 'Evaluation'],
      },
    ],
    phases: [
      stage(
        FIRST_HALF,
        'foundation',
        'Python programming & DSA foundations',
        'Write Python from the basics and solve data-structure and algorithm problems.',
        ['Python', 'DSA'],
        [
          [
            'Python fundamentals',
            'Variables, data types, conditionals, loops, strings and collections',
          ],
          ['Functions and OOP', 'Lambda, recursion, comprehensions, classes and inheritance'],
          ['Files, exceptions and modules', 'Exception handling, file handling and packages'],
          [
            'Data structures and algorithms',
            'Arrays, searching, sorting, stack, queue, linked list, trees and graphs',
          ],
          ['Complexity for interviews', 'Time and space complexity'],
        ],
        'Command-line applications and 50+ solved DSA problems on GitHub',
        'Every later module is written in Python, and interviews start with DSA.',
      ),
      stage(
        FIRST_HALF,
        'core',
        'Data, SQL & machine learning foundations',
        'Query and prepare data, then train, tune and evaluate machine learning models.',
        ['SQL', 'NumPy', 'Pandas', 'Scikit-learn'],
        [
          ['SQL', 'SELECT, joins, GROUP BY, subqueries, window functions and CTEs'],
          ['NumPy and Pandas', 'Arrays, vectorisation, cleaning, transformation and EDA'],
          [
            'Visualisation and statistics',
            'Matplotlib, Seaborn, statistics and probability for ML',
          ],
          [
            'Supervised learning',
            'Regression, classification, decision trees, random forest, KNN, SVM and Naive Bayes',
          ],
          ['Unsupervised learning', 'K-Means, hierarchical clustering and PCA'],
          [
            'Evaluation and tuning',
            'Confusion matrix, precision, recall, F1, cross-validation and hyperparameter tuning',
          ],
        ],
        'Predictive ML models on real datasets with a Scikit-learn pipeline',
        'Much of production AI is still classical ML done well.',
      ),
      stage(
        FIRST_HALF,
        'core',
        'Deep learning & neural networks',
        'Build neural networks for images and text with TensorFlow and Keras.',
        ['TensorFlow', 'Keras', 'NLP'],
        [
          [
            'Neural network basics',
            'Perceptrons, activation and loss functions, propagation and gradient descent',
          ],
          ['TensorFlow and Keras', 'Building, training and saving models'],
          [
            'Convolutional networks',
            'CNNs for images and transfer learning with pre-trained models',
          ],
          ['Sequence models and NLP', 'RNNs, LSTM, text preprocessing and word embeddings'],
          ['Optimisation', 'Regularisation, dropout, experiment tracking and reproducibility'],
          ['Responsible AI', 'Bias and fairness'],
        ],
        'Image classifier and text classifier, trained, evaluated and saved for serving',
        'Deep learning is the base that generative AI is built on.',
      ),
      stage(
        SECOND_HALF,
        'specialisation',
        'Generative AI, prompt engineering & LangChain',
        'Build applications on large language models, from prompting to retrieval (RAG).',
        ['Generative AI', 'Prompting', 'LangChain', 'RAG'],
        [
          ['LLM fundamentals', 'Transformers, tokens and context windows'],
          [
            'Prompt engineering',
            'Zero-shot, few-shot, chain-of-thought, system prompts and structured outputs',
          ],
          ['LLM APIs', 'OpenAI-compatible and open-source models'],
          ['LangChain', 'Chains, prompts, memory and tools'],
          [
            'Retrieval-augmented generation',
            'Embeddings, vector databases, document loaders, chunking and retrievers',
          ],
          ['Guardrails', 'Hallucination control, cost management, and fine-tuning versus RAG'],
        ],
        'RAG-powered knowledge assistant over company documents',
        'Teams are adding LLM features to their products — this is that work.',
      ),
      stage(
        SECOND_HALF,
        'specialisation',
        'AI agents with LangGraph & FastAPI',
        'Build multi-step AI agents and serve them through a tested API.',
        ['LangGraph', 'AI agents', 'FastAPI'],
        [
          ['Agent concepts', 'Planning, tools, memory and reflection'],
          ['LangGraph', 'Nodes, edges, state, and multi-step and multi-agent workflows'],
          ['Tool calling', 'Function calling, MCP-style integrations and a human in the loop'],
          ['Agent evaluation', 'Observability and error handling'],
          [
            'FastAPI',
            'Routing, validation, REST and CRUD endpoints, authentication and Swagger docs',
          ],
          ['Serving and testing', 'Models behind an API, async tasks and pytest'],
        ],
        'Agentic AI application served through a FastAPI backend',
        'An agent behind an API is how AI features reach real users.',
      ),
      stage(
        SECOND_HALF,
        'capstone',
        'Deployment, data engineering & capstone',
        'Ship an end-to-end AI application to the cloud and present it like a professional.',
        ['Docker', 'Azure', 'GitHub Actions', 'Snowflake', 'PySpark'],
        [
          ['Git and GitHub', 'Branching, pull requests and code review'],
          ['Docker', 'Images, containers, Dockerfile and Compose'],
          [
            'CI/CD with GitHub Actions',
            'Build, test and deploy, with configuration, secrets and logging',
          ],
          ['Microsoft Azure', 'Deploying APIs, models and agents'],
          [
            'PySpark and Snowflake',
            'Distributed processing, loading, transformation and ETL pipelines',
          ],
          ['MLOps basics', 'Versioning, monitoring and retraining'],
          [
            'Capstone and career preparation',
            'Mentor checkpoints, documentation, resume and mock interviews',
          ],
        ],
        'Capstone: an end-to-end AI/ML solution with FastAPI, Docker and CI/CD, presented to a panel',
        'A deployed project is the strongest proof you can show.',
      ),
      ...internship([
        {
          title: 'Scope & prototype',
          outcome: 'Choose a use case and get a first retrieval (RAG) prototype working.',
          skills: ['LLM APIs', 'LangChain', 'Embeddings'],
          topics: [
            ['Use case', 'A support assistant, document Q&A or an agent'],
            ['Prompt design and LLM API setup', 'Get reliable answers from a model'],
            ['Document ingestion', 'Chunking and embeddings for retrieval'],
            ['First RAG prototype', 'Built in LangChain'],
          ],
          output: 'Working RAG prototype',
          whyItMatters: 'Teams look at what you have shipped, not only at certificates.',
        },
        {
          title: 'Build agent & API',
          outcome: 'Turn the prototype into an agent behind a tested API.',
          skills: ['LangGraph', 'FastAPI', 'Testing'],
          topics: [
            ['LangGraph workflow', 'Tools, memory and a human in the loop'],
            ['FastAPI backend', 'Authentication, tests and Swagger docs'],
            ['Evaluation set and guardrails', 'Check the answers before users do'],
            ['GitHub repository and README', 'Documentation starts here'],
          ],
          output: 'Agent and API, version 1',
          whyItMatters: 'You own the whole stack: model, API, container, pipeline and cloud.',
        },
        {
          title: 'Ship',
          outcome: 'Package the application and run it live on Azure.',
          skills: ['Docker', 'GitHub Actions', 'Azure'],
          topics: [
            ['Dockerfile and image', 'Package the application to run anywhere'],
            ['GitHub Actions CI/CD', 'Test and deploy on every change'],
            ['Deployment on Azure', 'A live address you can share'],
            ['Monitoring, logging and cost control', 'Keep it running within a budget'],
          ],
          output: 'Live deployed application',
          whyItMatters: 'A deployed application shows you can finish what you start.',
        },
        presentWeek([
          'Demo polish and architecture deck',
          'The diagram you will also draw in interviews',
        ]),
      ]),
    ],
  },
  {
    slug: 'data-science-and-analytics',
    code: 'DSAI',
    title: 'Data Science with AI',
    shortName: 'Data Science with AI',
    fullName: 'Data Science with AI Career Accelerator',
    tone: 'teal',
    art: 'chart',
    finderGoalTitle: 'Work with data',
    finderGoalLine: 'Find answers in numbers and dashboards',
    headline: 'Turn data into answers people can use.',
    tagline: 'Use data to build dashboards, forecasts and better decisions.',
    overview:
      'From Python, statistics and SQL to Power BI dashboards, machine learning, deep learning and generative AI. You finish with big-data tools (Snowflake and PySpark) and a capstone deployed with Docker on Azure.',
    subject: 'data-and-ai',
    mentor: 'rashmi-panda',
    careerPaths: [
      'Data Analyst',
      'Business Intelligence Analyst',
      'Junior Data Scientist',
      'Data Engineer',
    ],
    labs: [
      {
        name: 'SQL & Dashboard Lab',
        summary: 'Write queries on real data and turn them into a dashboard people use.',
        tags: ['SQL practice', 'Power BI'],
      },
    ],
    phases: [
      stage(
        FIRST_HALF,
        'foundation',
        'Python programming & advanced Python',
        'Write Python from the basics, through object-oriented code, files and modules.',
        ['Python'],
        [
          ['Python fundamentals', 'Variables, data types, operators, conditionals and loops'],
          ['Strings and collections', 'Lists, tuples, sets and dictionaries'],
          ['Functions', 'Lambda functions, recursion and comprehensions'],
          [
            'Object-oriented programming',
            'Classes, inheritance, polymorphism, encapsulation and abstraction',
          ],
          ['Files, exceptions and modules', 'Exception handling, file handling and packages'],
        ],
        'Python applications and solved programming problems',
        'Python is the language of every later module.',
      ),
      stage(
        FIRST_HALF,
        'core',
        'Statistics, NumPy, Pandas & data analysis',
        'Understand the statistics behind data and analyse real datasets with NumPy and Pandas.',
        ['Statistics', 'NumPy', 'Pandas'],
        [
          [
            'Statistics',
            'Descriptive and inferential statistics, probability distributions and hypothesis testing',
          ],
          ['Correlation', 'Correlation and covariance'],
          ['NumPy', 'Arrays, indexing, slicing and broadcasting'],
          ['Pandas', 'Series, DataFrames, cleaning, missing values, duplicates and transformation'],
          ['Exploratory data analysis', 'Matplotlib and Seaborn visualisation'],
        ],
        'Analysis of real-world datasets with written insights',
        'Good analysis is the base every model stands on.',
      ),
      stage(
        FIRST_HALF,
        'core',
        'SQL, Power BI & business intelligence',
        'Query databases with SQL and turn the results into dashboards people use.',
        ['SQL', 'Power BI', 'DAX'],
        [
          ['SQL', 'SELECT, WHERE, GROUP BY, joins, subqueries, aggregate and window functions'],
          ['Data modelling', 'Tables, relationships and data models'],
          ['Power BI', 'Data connections, Power Query and transformation'],
          ['DAX', 'Calculated columns, measures and time intelligence'],
          ['Dashboards', 'Interactive dashboards, business reporting and storytelling'],
        ],
        'Professional business intelligence dashboards',
        'Dashboards are how your analysis reaches decision-makers.',
      ),
      stage(
        SECOND_HALF,
        'specialisation',
        'Machine learning',
        'Build, evaluate and tune predictive models.',
        ['Machine learning', 'Scikit-learn'],
        [
          [
            'Foundations',
            'AI versus ML versus deep learning, preprocessing, feature engineering and train-test split',
          ],
          [
            'Regression and classification',
            'Linear and logistic regression, decision trees, random forest, KNN, SVM and Naive Bayes',
          ],
          [
            'Unsupervised learning',
            'K-Means, hierarchical clustering and dimensionality reduction',
          ],
          ['Evaluation', 'Confusion matrix, precision, recall, F1 score and cross-validation'],
          [
            'Tuning and deployment basics',
            'Hyperparameter tuning and model deployment fundamentals',
          ],
        ],
        'Predictive machine learning models',
        'Moves you from describing the past to predicting what comes next.',
      ),
      stage(
        SECOND_HALF,
        'specialisation',
        'Deep learning & AI',
        'Build neural networks and language models, and understand generative AI.',
        ['TensorFlow', 'Keras', 'NLP', 'Generative AI'],
        [
          [
            'Neural networks',
            'Perceptrons, activation functions, propagation, gradient descent, loss functions and optimisers',
          ],
          ['TensorFlow and Keras', 'Implementing neural networks'],
          ['CNNs and RNNs', 'Convolutional and recurrent networks, and LSTM fundamentals'],
          ['Natural language processing', 'Text preprocessing and word embeddings'],
          [
            'Generative AI',
            'Large language model fundamentals, AI applications and responsible AI',
          ],
        ],
        'Deep learning and AI-based applications',
        'Deep learning and generative AI are where new data products begin.',
      ),
      stage(
        SECOND_HALF,
        'capstone',
        'Snowflake, PySpark, Docker & Azure deployment',
        'Work with data at company scale and deploy your capstone to the cloud.',
        ['Snowflake', 'PySpark', 'Docker', 'Azure'],
        [
          ['Big data and data engineering', 'Fundamentals of large-scale data'],
          ['Snowflake', 'Architecture, databases, schemas, tables, loading and transformation'],
          [
            'PySpark',
            'Spark architecture, RDDs, DataFrames, transformations, actions and data cleaning',
          ],
          ['Docker', 'Images, containers and Compose'],
          ['Microsoft Azure', 'Deploying models and APIs'],
          [
            'Capstone and career preparation',
            'End-to-end project, Git and GitHub, resume and interview preparation',
          ],
        ],
        'Capstone: PySpark ETL to Snowflake to Power BI to an ML or AI model, in Docker on Azure',
        'Shows you can work with data at company scale.',
      ),
      ...internship([
        {
          title: 'EDA & pipeline',
          outcome:
            'Frame a real problem, explore the data and build the pipeline that feeds a model.',
          skills: ['Pandas', 'PySpark', 'Snowflake'],
          topics: [
            ['Problem framing', 'Churn, demand or pricing'],
            ['Exploratory analysis', 'Pandas and statistics'],
            ['Data pipeline', 'PySpark cleaning and a Snowflake load'],
            ['Baseline model', 'A first result to improve on'],
          ],
          output: 'EDA notebook and data pipeline',
          whyItMatters: 'The pipeline-to-dashboard flow mirrors a real data-science team.',
        },
        {
          title: 'Model',
          outcome: 'Engineer features, then train, tune and evaluate a model.',
          skills: ['Scikit-learn', 'Feature engineering', 'Evaluation'],
          topics: [
            ['Feature engineering', 'Turn raw columns into useful signals'],
            ['Scikit-learn models', 'With cross-validation'],
            ['Hyperparameter tuning', 'Improve on the baseline'],
            ['Evaluation report', 'Precision, recall and business impact'],
          ],
          output: 'Tuned model with metrics',
          whyItMatters: 'You explain precision, recall and business impact, as in an interview.',
        },
        {
          title: 'Deploy & visualise',
          outcome:
            'Serve the model from a container on Azure and show its predictions on a dashboard.',
          skills: ['Docker', 'Azure', 'Power BI'],
          topics: [
            ['Model API in Docker', 'Serve predictions from a container'],
            ['Deployment on Azure', 'Run it live'],
            ['Power BI dashboard', 'Built on the model’s predictions'],
            ['Documentation on GitHub', 'So someone else can run it'],
          ],
          output: 'Deployed model and dashboard',
          whyItMatters: 'A model in a notebook is a course project; a deployed one is a job skill.',
        },
        presentWeek(['Insights and business story', 'What the numbers mean for the business']),
      ]),
    ],
  },
  {
    slug: 'full-stack-with-ai',
    // Not offered for now (owner, 12 Nov 2026): kept as a draft for later.
    draft: true,
    code: 'FSAI',
    title: 'Full Stack Development with AI',
    shortName: 'Full Stack',
    fullName: 'Full Stack Development with AI Career Accelerator',
    tone: 'indigo',
    art: 'code',
    finderGoalTitle: 'Build apps',
    finderGoalLine: 'Websites and apps people use',
    headline: 'Build complete websites and apps, with AI inside.',
    tagline: 'Build full websites and apps, with AI features built in.',
    overview:
      'Learn HTML, CSS, JavaScript and React for the screens people use, and Node.js, Express and databases for the parts behind them. Then add AI features and put your app online.',
    subject: 'web-development',
    mentor: 'arjun-mohanty',
    careerPaths: [
      'Full Stack Developer',
      'Frontend Developer',
      'Backend Developer',
      'AI App Developer',
    ],
    labs: [
      {
        name: 'Build Lab',
        summary: 'Ship a feature end to end, then defend it in a code review.',
        tags: ['React', 'APIs', 'Code review'],
      },
    ],
    phases: [
      phase(
        0,
        'foundation',
        'Web foundations',
        'Build responsive pages and manage code like a professional.',
        ['HTML', 'CSS', 'JavaScript', 'Git'],
        [
          ['HTML & CSS', 'Semantic, responsive layouts'],
          ['JavaScript & Git', 'Core language skills and version control'],
        ],
        'Responsive personal portfolio site',
        'Strong fundamentals make every framework easier.',
      ),
      phase(
        1,
        'core',
        'Front end with React',
        'Build interactive, component-based user interfaces.',
        ['React.js'],
        [
          ['Components & state', 'Building interactive interfaces'],
          ['Working with APIs', 'Fetching data with loading and error states'],
        ],
        'React app on a live public API',
        'React is a common choice for product front ends.',
      ),
      phase(
        2,
        'core',
        'Back end, APIs & databases',
        'Design REST APIs and store data reliably.',
        ['Node.js', 'Express', 'REST', 'SQL'],
        [
          ['Node.js & Express', 'Routing, middleware and REST APIs'],
          ['Databases', 'Modelling, querying and authentication'],
        ],
        'Full-stack app with login and a database',
        'Owning the back end is what makes you full stack.',
      ),
      phase(
        3,
        'specialisation',
        'AI for developers',
        'Integrate AI into applications and use generative AI tools to work faster.',
        ['AI integration', 'GenAI tools'],
        [
          ['AI integration', 'Adding LLM-powered features to apps'],
          ['GenAI tools for developers', 'Using AI assistants to build and test faster'],
        ],
        'AI-powered feature in your app',
        'Product teams increasingly expect AI fluency from developers.',
      ),
      phase(
        4,
        'capstone',
        'Deployment & capstone',
        'Deploy to production and follow the practices real teams use.',
        ['Deployment', 'Production'],
        [
          ['Deployment', 'Hosting, environments and CI basics'],
          ['Production practices', 'Logging, testing and code review'],
        ],
        'Deployed full-stack capstone',
        'Shipping to production is what interviewers want to hear about.',
      ),
    ],
  },
  {
    slug: 'cloud-and-devops',
    code: 'CLDO',
    title: 'Multi-Cloud with DevOps',
    shortName: 'Multi-Cloud DevOps',
    fullName: 'Multi-Cloud with DevOps Career Accelerator',
    tone: 'sky',
    art: 'cloud',
    finderGoalTitle: 'Run cloud systems',
    finderGoalLine: 'Automate and keep systems running',
    headline: 'Learn to run the systems every app depends on.',
    tagline: 'Build CI/CD pipelines, run Kubernetes and use AI tools to keep systems running.',
    overview:
      'Six months in three stages, on real AWS accounts. Continuous Integration (3 months): Linux, Git, AWS, Terraform, Jenkins, SonarQube and Artifactory. Continuous Delivery (2 months): Docker, Trivy, Docker Swarm, Kubernetes and observability. AI Tools (1 month): Datadog, incident agents and your own DevOps agent. Every stage ends in a capstone on your GitHub.',
    subject: 'cloud-and-deployment',
    mentor: 'ananya-mishra',
    careerPaths: [
      'DevOps Engineer',
      'Build & Release Engineer',
      'Cloud Engineer (AWS)',
      'Site Reliability Engineer',
      'Platform Engineer',
      'DevSecOps Engineer',
      'AIOps Engineer',
    ],
    labs: [
      {
        name: 'Cloud & Linux Lab',
        summary: 'Break infrastructure safely. Then solve the incident.',
        tags: ['Linux lab', 'CI/CD', 'Kubernetes', 'AI tools'],
      },
    ],
    phases: [
      stage(
        FIRST_HALF,
        'foundation',
        'Linux, Bash, Git & cloud foundations',
        'Work on Linux servers, automate with Bash, use Git, and set up the basics on AWS.',
        ['Linux', 'Bash', 'Git', 'AWS'],
        [
          ['Linux fundamentals', 'Filesystem, users, permissions and processes'],
          ['Bash scripting', 'Automation scripts, written and debugged with an AI assistant'],
          ['Networking', 'TCP/IP, DNS, HTTP/S and firewalls'],
          ['Git and GitHub', 'Branching, pull requests and code review'],
          ['AWS', 'IAM, EC2, S3, VPC and RDS'],
          [
            'Servers',
            'SSH, package management, server hardening, and Nginx as web server and reverse proxy',
          ],
          [
            'Python and DSA basics',
            'Python for DevOps tooling; arrays, strings, searching and sorting',
          ],
        ],
        'A complete server setup on AWS, automated with Bash and AI-reviewed',
        'Every cloud and DevOps role builds on Linux, Git and one cloud done well.',
      ),
      stage(
        FIRST_HALF,
        'core',
        'Terraform & CI pipelines',
        'Define infrastructure as code and build CI pipelines on three CI tools.',
        ['Terraform', 'Jenkins', 'GitHub Actions', 'Azure DevOps'],
        [
          ['Infrastructure as Code', 'Concepts, and why infrastructure lives in version control'],
          ['Terraform', 'Providers, state, modules and workspaces; AWS resources end to end'],
          ['CI concepts', 'Pipelines, stages, triggers and artifacts'],
          ['Jenkins', 'Pipelines as code, agents and plugins'],
          ['GitHub Actions', 'Workflows, runners and secrets'],
          ['Azure DevOps Pipelines', 'YAML pipelines'],
          ['Build tools', 'Maven and Gradle'],
          [
            'Pipeline security',
            'Secret management, and AI that drafts and explains Jenkinsfiles and YAML',
          ],
        ],
        'Infrastructure provisioned with Terraform and built by a Jenkins and GitHub Actions pipeline',
        'Infrastructure as code and CI are the first things a DevOps interview checks.',
      ),
      stage(
        FIRST_HALF,
        'core',
        'Code quality, artifacts & CI capstone',
        'Add quality gates and artifact management, and finish a fully automated CI pipeline.',
        ['SonarQube', 'JFrog Artifactory', 'Nexus', 'Testing'],
        [
          ['SonarQube', 'Static code analysis and quality gates'],
          [
            'Tests in the pipeline',
            'Unit and integration tests, code coverage and branch policies',
          ],
          ['Artifact management', 'JFrog Artifactory and Nexus'],
          ['Releases', 'Versioning, promotion and release flow'],
          ['Advanced pipelines', 'Multi-branch and matrix pipelines'],
          ['Azure DevOps', 'Boards and Repos'],
          ['AI-assisted diagnosis', 'Finding the cause of a failed pipeline from its logs'],
          ['Career preparation', 'Resume, GitHub portfolio and mock interviews'],
        ],
        'CI capstone: commit to build to test to SonarQube to Artifactory, fully automated',
        'A pipeline that enforces quality on every commit is what teams hire for.',
      ),
      stage(
        SECOND_HALF,
        'core',
        'Docker, Trivy & Docker Swarm',
        'Containerise applications, scan them for vulnerabilities and run them on a cluster.',
        ['Docker', 'Trivy', 'Docker Swarm'],
        [
          ['Docker', 'Images, containers, volumes and networks'],
          ['Dockerfiles', 'Best practice and multi-stage builds, generated and hardened with AI'],
          ['Docker Compose', 'Multi-service applications'],
          ['Trivy', 'Image and filesystem vulnerability scanning'],
          ['Shift-left security', 'Scanning inside the pipeline'],
          ['Docker Swarm', 'Services, stacks and scaling'],
          ['Container registries', 'Docker Hub, ECR and ACR'],
          ['Deployments', 'Containers in the cloud, rolling updates and rollbacks'],
        ],
        'A three-tier app, containerised, scanned and deployed on Docker Swarm',
        'Containers are how modern applications are shipped and run.',
      ),
      stage(
        SECOND_HALF,
        'specialisation',
        'Kubernetes & observability',
        'Run applications on Kubernetes and see what they are doing with metrics, logs and traces.',
        ['Kubernetes', 'Helm', 'Prometheus', 'Grafana', 'ELK', 'Jaeger'],
        [
          ['Kubernetes architecture', 'Pods, deployments, services and ingress'],
          ['Configuration', 'ConfigMaps, Secrets, storage, namespaces and Helm'],
          ['Managed Kubernetes', 'EKS and scaling'],
          ['Prometheus', 'Metrics, exporters and alert rules'],
          ['Grafana', 'Dashboards and SLO panels'],
          ['Elasticsearch', 'Centralised logging with ELK'],
          ['Jaeger', 'Distributed tracing'],
          [
            'Incidents',
            'Alerting, on-call and incident basics; kubectl troubleshooting with an AI assistant',
          ],
        ],
        'CD capstone: an app on Kubernetes with Prometheus, Grafana, Elasticsearch and Jaeger',
        'Reliability is what keeps you trusted in production.',
      ),
      stage(
        SECOND_HALF,
        'capstone',
        'AI tools for DevOps & Datadog',
        'Monitor a platform with Datadog and build an AI agent that investigates incidents.',
        ['Datadog', 'AIOps', 'AI agents', 'MCP', 'LangGraph'],
        [
          ['Datadog', 'Infrastructure, APM, logs and dashboards'],
          ['AIOps', 'Anomaly detection and smart alerts'],
          ['AI assistants', 'For scripts, Dockerfiles, pipelines and infrastructure as code'],
          ['Incident agents', 'AI agents that investigate incidents from logs and metrics'],
          ['MCP', 'Connecting an LLM to your cluster, cloud and CI tools'],
          ['Your own DevOps agent', 'Built with LangGraph'],
          ['LLMs on Kubernetes', 'Serving and scaling; RAG over runbooks and postmortems'],
          ['Guardrails', 'Approvals and audit for agent actions'],
          ['Final capstone', 'Game Day and career preparation'],
        ],
        'Final capstone: your platform monitored in Datadog with an AI agent on call',
        'Teams now expect DevOps engineers to use AI tools safely, not just know they exist.',
      ),
    ],
  },
  {
    slug: 'data-analyst',
    code: 'DA',
    title: 'Data Analyst with AI',
    shortName: 'Data Analyst with AI',
    fullName: 'Data Analyst with AI Professional Program',
    tone: 'coral',
    art: 'chart',
    finderGoalTitle: 'Analyse data',
    finderGoalLine: 'Reports, dashboards and business answers',
    headline: 'Find the answers hiding in data.',
    tagline: 'Analyse data, build dashboards and explain what the numbers mean.',
    overview:
      'A three-month course (144 hours) in the tools analysts use every day: Python with NumPy and Pandas, Excel, Power BI, Tableau, SQL and statistics. Every module ends in a project on real data. You also get an introduction to advanced data and AI skills: machine learning, deep learning, Snowflake and PySpark.',
    subject: 'data-and-ai',
    mentor: 'rashmi-panda',
    careerPaths: ['Data Analyst', 'MIS / Reporting Analyst', 'BI Analyst'],
    labs: [
      {
        name: 'Dashboard Lab',
        summary: 'Take a raw business dataset and turn it into a dashboard a manager can act on.',
        tags: ['Excel', 'Power BI', 'Tableau', 'SQL'],
      },
    ],
    phases: [
      stage(
        { intermediate: 3 },
        'foundation',
        'Python, NumPy & Pandas',
        'Write Python and use NumPy and Pandas to load, clean and analyse data.',
        ['Python', 'NumPy', 'Pandas'],
        [
          ['Python', 'Data types, control flow, functions, data structures, classes and files'],
          ['NumPy', 'Arrays, indexing, reshaping, vectorised and statistical operations'],
          ['Pandas', 'DataFrames, cleaning, group-by, merges and time series'],
        ],
        'Data cleaning and analysis workflow in Python',
        'Python is how analysts handle data too large or too messy for a spreadsheet.',
      ),
      stage(
        { intermediate: 3 },
        'core',
        'Excel & Power BI',
        'Analyse data in Excel and build interactive business dashboards in Power BI.',
        ['Excel', 'Power BI', 'DAX'],
        [
          ['Excel', 'Formulas, lookups, pivot tables, charts, what-if analysis and validation'],
          ['Power BI', 'Power Query, data models and relationships, DAX and report design'],
          ['Publishing', 'Sharing reports and dashboard best practice'],
        ],
        'End-to-end business dashboard in Power BI',
        'Dashboards are how your analysis reaches the people who decide.',
      ),
      stage(
        { intermediate: 3 },
        'core',
        'Tableau & SQL',
        'Tell a story with Tableau and pull the data you need with SQL.',
        ['Tableau', 'SQL'],
        [
          ['Tableau', 'Charts, calculated fields, filters, parameters, dashboards and stories'],
          ['SQL queries', 'SELECT, WHERE, GROUP BY, joins and aggregate functions'],
          ['SQL for analysis', 'Subqueries, CTEs, views and indexes'],
        ],
        'Interactive Tableau story on data extracted with SQL',
        'SQL is the shared language of data teams.',
      ),
      stage(
        { intermediate: 3 },
        'capstone',
        'Statistics, advanced skills & capstone',
        'Use statistics to test what the data says, meet the advanced data and AI skills, and bring every tool together in a capstone.',
        ['Statistics', 'Hypothesis testing', 'Machine learning', 'Snowflake', 'PySpark'],
        [
          ['Descriptive statistics', 'Mean, median, mode, variance and standard deviation'],
          ['Probability and sampling', 'Distributions and the central limit theorem'],
          [
            'Testing and relationships',
            'Z-test, t-test, ANOVA, chi-square, correlation and regression',
          ],
          [
            'Machine learning',
            'Regression, classification, clustering, model evaluation and tuning',
          ],
          [
            'Deep learning and generative AI',
            'Neural networks, CNN, RNN and LSTM, NLP basics, LLMs and their use cases',
          ],
          ['Snowflake and PySpark', 'Loading and transforming data, DataFrames and ETL pipelines'],
          [
            'Communication and aptitude',
            'Spoken and written communication, interview skills, arithmetic and reasoning',
          ],
        ],
        'Capstone: an end-to-end data analytics project, from data processing and analysis to an ML or AI model and a dashboard',
        'Statistics is what separates a finding from a coincidence.',
      ),
      ...internship([
        {
          title: 'Scope & data',
          outcome:
            'Understand the business brief and the data, and agree the KPIs with your mentor.',
          skills: ['Excel', 'Pandas', 'SQL'],
          topics: [
            ['Business brief', 'A sales, HR or finance dataset'],
            ['Data audit', 'In Excel and Pandas'],
            ['SQL extraction and joins', 'Pull the tables you need'],
            ['KPI definitions', 'Agreed with the mentor, as a business team would'],
          ],
          output: 'Data dictionary and KPI sheet',
          whyItMatters: 'You prove you can use the tools on messy, real data.',
        },
        {
          title: 'Clean & model',
          outcome: 'Clean the data, model it and build the first dashboard.',
          skills: ['Data cleaning', 'Power BI', 'DAX'],
          topics: [
            ['Cleaning', 'Missing values and duplicates'],
            ['Data model and relationships', 'How the tables fit together'],
            ['Power BI measures', 'The data model and DAX'],
            ['First dashboard draft', 'Reviewed by the mentor'],
          ],
          output: 'Power BI dashboard, version 1',
          whyItMatters: 'Analyst interviews ask for a dashboard you built; this is that dashboard.',
        },
        {
          title: 'Analyse & visualise',
          outcome: 'Find the trends and turn them into a story and recommendations.',
          skills: ['Statistics', 'Tableau', 'Excel'],
          topics: [
            ['Statistical analysis and trends', 'What changed, and why'],
            ['Tableau story', 'For stakeholders'],
            ['Insights write-up', 'With recommendations'],
            ['Excel summary', 'A working file for business users'],
          ],
          output: 'Tableau story and insights deck',
          whyItMatters: 'You learn to turn numbers into recommendations a manager will act on.',
        },
        presentWeek(['Final dashboards and README', 'Polish and document the work']),
      ]),
    ],
  },
]

/** The same questions on every programme page (answers never promise jobs). */
export const programmeFaqs: { question: string; answer: string }[] = [
  {
    question: 'Which level should I choose?',
    answer:
      'The Internship is one month on a live project, for people who already know the basic tools. Intermediate is three months and starts from the basics. Advanced is the full six months, from the basics to a deployed final project. An advisor can help you decide.',
  },
  {
    question: 'How much time do I need each week?',
    answer:
      'Weekday batches meet Mon/Wed/Fri 7:00–9:00 pm, Weekend batches Sat/Sun 10:00 am–1:00 pm, and Fast-track Mon–Fri 6:30–9:30 pm (all IST). Plan a few extra hours a week for your projects.',
  },
  {
    question: 'Will I get a job after this programme?',
    answer:
      'We don’t guarantee jobs. We give you the skills, a portfolio, mentorship and interview preparation to pursue your next role, and support you through it.',
  },
  {
    question: 'Are internships included?',
    answer:
      'Where a programme shows an Internship level, that is our own one-month training internship: one live project in weekly sprints, with a mentor review every Friday and a presentation to a review panel. It does not guarantee a job.',
  },
  {
    question: 'What happens after I apply?',
    answer:
      'An advisor calls you to understand your goals. If the programme fits, you register, choose a batch and complete enrolment.',
  },
  {
    question: 'Can I pay in instalments?',
    answer:
      'Yes. Every level can be paid in full or in 3 instalments, by UPI, card or net banking. The amounts are in “Build your plan” on the programme page.',
  },
]

/** Sample fee per level, in rupees: the one-month internship, the three-month and the six-month course. */
export const LEVEL_FEES: Record<Level, number> = {
  beginner: 4999,
  intermediate: 34999,
  advanced: 64999,
}

/**
 * How each batch type meets. `startOffset` is days after the first Monday at
 * least three weeks away, so sample batches always start in the future.
 */
export const BATCH_PATTERNS: Record<
  BatchType,
  {
    code: string
    weekdays: ('mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun')[]
    startTime: string
    durationMinutes: number
    startOffset: number
  }
> = {
  weekday: {
    code: 'WKD',
    weekdays: ['mon', 'wed', 'fri'],
    startTime: '19:00',
    durationMinutes: 120,
    startOffset: 0,
  },
  weekend: {
    code: 'WKE',
    weekdays: ['sat', 'sun'],
    startTime: '10:00',
    durationMinutes: 180,
    startOffset: 5,
  },
  fast_track: {
    code: 'FST',
    weekdays: ['mon', 'tue', 'wed', 'thu', 'fri'],
    startTime: '18:30',
    durationMinutes: 180,
    startOffset: 14,
  },
}

/** What every plan includes (shown in "Build your plan"). */
export const PLAN_INCLUSIONS = [
  'All phases for your level',
  'Live sessions + recordings',
  '1:1 mentor reviews',
  'Mock interviews',
  'Resume & LinkedIn support',
  'Community access',
]

export const mentors: {
  slug: string
  name: string
  headline: string
  experienceYears: number
  bio: string
  quote: string
  image: string
}[] = [
  {
    slug: 'sandeep-patnaik',
    name: 'Sandeep Patnaik',
    headline: 'ML engineer',
    experienceYears: 6,
    bio: 'Builds and evaluates machine learning models for production systems, and reviews AI & ML projects at every phase.',
    quote:
      'I care less about your accuracy score than whether you can explain why the model fails. In every review we go through the wrong predictions together.',
    image: 'sandeep-patnaik.png',
  },
  {
    slug: 'rashmi-panda',
    name: 'Rashmi Panda',
    headline: 'Data scientist',
    experienceYears: 7,
    bio: 'Works on forecasting and reporting for business teams, and mentors the Data Science & Analytics programme.',
    quote:
      'A good analysis starts with the question, not the tool. I ask learners to write the one-line answer before they open Power BI.',
    image: 'rashmi-panda.png',
  },
  {
    slug: 'arjun-mohanty',
    name: 'Arjun Mohanty',
    headline: 'Full stack lead',
    experienceYears: 8,
    bio: 'Leads a product engineering team building web apps, and reviews Full Stack projects line by line.',
    quote:
      'Every project gets a real code review — naming, structure, tests. It is the same feedback I give my own team.',
    image: 'arjun-mohanty.png',
  },
  {
    slug: 'ananya-mishra',
    name: 'Ananya Mishra',
    headline: 'DevOps engineer',
    experienceYears: 9,
    bio: 'Runs cloud infrastructure and delivery pipelines, and mentors the Cloud & DevOps programme.',
    quote:
      'We break things on purpose in the lab. Once you have rescued a failed deployment there, a real one feels a lot less scary.',
    image: 'ananya-mishra.png',
  },
]

export const learnerStories: {
  learnerName: string
  programme: string
  level: Level
  batchType: BatchType
  headline: string
  startingPoint: string
  outcome: string
  quote: string
  story: string
  project: string
  image: string
}[] = [
  {
    learnerName: 'Sonali Das',
    programme: 'data-science-and-analytics',
    level: 'beginner',
    batchType: 'weekend',
    headline: 'From copying numbers every Monday to building the dashboard.',
    startingPoint: 'Prepared weekly operations reports by hand in Excel',
    outcome:
      'Builds her team’s operations dashboard in Power BI and answers ad-hoc questions with SQL',
    quote:
      'The SQL lab was the first time data felt like something I could use at work, not just study.',
    story:
      'I used to spend every Monday copying numbers between spreadsheets. The SQL lab showed me how to pull it all with one query. Rashmi kept asking what decision a chart would help someone make — that question changed how I build reports.',
    project: 'Delivery-delay dashboard · SQL + Power BI',
    image: 'sonali-das.png',
  },
  {
    learnerName: 'Aman Behera',
    programme: 'cloud-and-devops',
    level: 'intermediate',
    batchType: 'weekday',
    headline: 'From fixing desktops to automating deployments.',
    startingPoint: 'IT support engineer who knew Linux but had never automated anything',
    outcome: 'Works as a cloud support engineer and owns his team’s deployment pipeline',
    quote:
      'Breaking a Kubernetes cluster on purpose, then fixing it, taught me more than any video course.',
    story:
      'I knew Linux from support work but had never automated anything. Breaking things in the lab and fixing them with a mentor is what made it click.',
    project: 'Automated build-test-deploy pipeline · GitHub Actions + Kubernetes',
    image: 'aman-behera.png',
  },
  {
    learnerName: 'Ritika Nayak',
    programme: 'full-stack-with-ai',
    level: 'beginner',
    batchType: 'weekday',
    headline: 'From half-finished tutorials to apps she can explain line by line.',
    startingPoint: 'Commerce graduate who had taught herself a little HTML',
    outcome: 'Builds websites for small local businesses while she applies for developer roles',
    quote: 'The first time my React app talked to my own API, I finally believed I could do this.',
    story:
      'I had started and stopped a dozen video courses. Here I had to ship something every phase, and Arjun reviewed my code line by line. The first time my React app talked to my own API, I finally believed I could do this.',
    project: 'Class-booking app · React + Node.js',
    image: 'ritika-nayak.png',
  },
]

/** The sample blog topics (D143), in filter order; `slug` is the filter's address value. */
export const articleTopics: { slug: string; name: string; art: ArticleArt }[] = [
  { slug: 'ai', name: 'AI', art: 'network' },
  { slug: 'data', name: 'Data', art: 'bars' },
  { slug: 'full-stack', name: 'Full stack', art: 'code' },
  { slug: 'cloud-devops', name: 'Cloud & DevOps', art: 'cloud' },
  { slug: 'careers', name: 'Career guide', art: 'path' },
  { slug: 'interview-prep', name: 'Interview prep', art: 'chat' },
]

export const careerArticles: {
  slug: string
  title: string
  excerpt: string
  /** A sample topic's slug. */
  topic: string
  art: ArticleArt
  author: string
  /** Days before the seed runs, for publish dates. */
  daysAgo: number
  /** Shown first on the blog (M32). */
  featured?: boolean
  markdown: string
}[] = [
  {
    slug: 'which-tech-career-fits-you',
    title: 'Which tech career fits you? A 5-minute guide',
    excerpt:
      'AI, data, full stack or cloud: what the work looks like day to day, what you need to start, and how to test your interest before you commit.',
    topic: 'careers',
    art: 'path',
    author: 'ananya-mishra',
    daysAgo: 6,
    featured: true,
    markdown: `Choosing a tech career is easier when you look at the work, not the job titles. Here is what each of our four programmes leads into, day to day.

## AI & machine learning

You spend your time with data and models: cleaning a dataset, training a model, checking where it goes wrong, and turning it into something a product can use. You will enjoy it if you like experiments and can live with "it depends" answers.

**Try it first:** take a public dataset and predict one column from the others in a notebook. Notice whether the investigating part excites you.

## Data science & analytics

You answer questions for people who make decisions: which region is slipping, why customers leave, what next month might look like. Much of the job is SQL, spreadsheets and clear charts — and explaining them.

**Try it first:** take a spreadsheet you already know and build one chart that answers one question.

## Full stack development

You build the product people click: pages, forms, the API behind them and the database underneath. You will enjoy it if you like seeing something you made work end to end.

**Try it first:** build a one-page site with a form that saves something, even if it is only to the browser.

## Cloud & DevOps

You keep systems running and make releasing them boring: servers, containers, pipelines and alerts. You will enjoy it if you like fixing things and automating anything you do twice.

**Try it first:** install Linux in a virtual machine and get a small web app running on it.

## How to decide

Pick the "try it first" task that sounds most fun and spend a weekend on it. If you are still unsure, book a free call — an advisor will look at your background and suggest where to start.`,
  },
  {
    slug: 'mock-interview-checklist-cloud-devops',
    title: 'Mock interview checklist for cloud and DevOps roles',
    excerpt: 'What interviewers check in a cloud round, and a 20-point list to practise against.',
    topic: 'interview-prep',
    art: 'chat',
    author: 'ananya-mishra',
    daysAgo: 4,
    markdown: `Cloud interviews test two things: whether you understand the building blocks, and whether you stay calm when something breaks. Practise both.

## The building blocks

1. Explain what happens when you type a URL into a browser.
2. The difference between a process and a container.
3. What a load balancer does, and when you need one.
4. How DNS resolves a name.
5. Public versus private subnets.
6. What IAM roles are for, and why you avoid long-lived keys.
7. When you would choose a managed database.
8. What a Kubernetes Deployment and Service each do.
9. How you would roll back a bad release.
10. What Infrastructure as Code gives you over clicking in a console.

## The incident round

11. A site is slow: what do you check first?
12. A pod keeps restarting: where do you look?
13. Disk is full on a server: how do you find what filled it?
14. A deployment worked in staging but fails in production: what differs?
15. How you would know about a problem before users report it.

## How you talk about it

16. Describe one thing you automated and why.
17. Describe a mistake you made and what you changed after it.
18. Walk through your capstone project's architecture.
19. Say "I don't know, but here is how I would find out" — and mean it.
20. Ask the interviewer one real question about their on-call setup.

Practise out loud. Our mock interviews follow this structure and give written feedback after each round.`,
  },
  {
    slug: 'what-does-a-data-analyst-do',
    title: 'What does a data analyst actually do all day?',
    excerpt:
      'Fewer fancy models, more careful questions. A realistic look at the work, hour by hour.',
    topic: 'data',
    art: 'bars',
    author: 'rashmi-panda',
    daysAgo: 9,
    markdown: `People imagine data analysts building clever models all day. Most days look more like this.

## Morning: questions

Someone asks why deliveries were late last week. Before touching any data, a good analyst asks what decision the answer will support. "Late compared to what?" saves hours.

## Late morning: getting the data

Most of the work is SQL: joining orders to deliveries, filtering out test records, checking that numbers match what finance reports. Expect to find at least one surprise in the data every week.

## Afternoon: making it readable

A table of 40 columns answers nothing. You choose one chart that shows the problem, add a sentence explaining it, and remove everything else.

## Late afternoon: explaining

You walk someone through what you found, including what you are not sure about. Being clear about uncertainty is a skill people notice.

## What this means for learning

Get comfortable with SQL first, then charts, then the statistics behind them. Machine learning comes later — and it is far more useful once you can ask good questions.`,
  },
  {
    slug: 'from-developer-to-ai-engineer',
    title: 'From developer to AI engineer: what actually changes',
    excerpt:
      'The code is the easy part. What changes is how you test, measure and explain what a model does.',
    topic: 'ai',
    art: 'network',
    author: 'sandeep-patnaik',
    daysAgo: 11,
    markdown: `If you already write software, you have most of what an AI engineer needs. What changes is how you decide that something works.

## Tests become evaluations

A function either returns the right value or it does not. A model is right some of the time. You build evaluation sets, track metrics over time and decide what "good enough" means with the people who will use it.

## Bugs become patterns

When a model fails, you rarely find one wrong line. You look at a hundred wrong predictions and find what they have in common: a missing kind of example, a misleading label, a shortcut the model learned.

## Features become trade-offs

A larger model may be more accurate and too slow or costly. A smaller one may be fast and wrong in ways users notice. Your job is to measure both and explain the choice.

## Explaining becomes part of the work

Product managers and users need to know when to trust the output. Writing down what the model does, where it fails and how you checked is as important as the code.

## Where to start

Learn the statistics behind evaluation, train a few classical models, then build one LLM-powered feature with an evaluation set you wrote yourself.`,
  },
  {
    slug: 'first-full-stack-project-four-weekends',
    title: 'Your first full-stack project, planned over four weekends',
    excerpt:
      'A small app with login, a database and one AI feature — broken into weekend-sized steps.',
    topic: 'full-stack',
    art: 'code',
    author: 'arjun-mohanty',
    daysAgo: 14,
    markdown: `A first project should be small enough to finish and real enough to talk about. Here is one plan: a class-booking app.

## Weekend 1: the page

Build the booking page in React with hard-coded classes. Get the layout right on a phone first. Commit to Git at the end of each session.

## Weekend 2: the API

Write a small Node.js and Express API with two routes: list classes and book a seat. Store data in a real database. Handle the error when a class is full.

## Weekend 3: login

Add sign-up and sign-in. Make sure one user cannot see or cancel another user's booking — this is the part interviewers ask about.

## Weekend 4: one AI feature and deployment

Add one feature that uses an AI model, such as suggesting a class from a short description of what someone wants to learn. Then deploy the whole app and write a short README explaining your choices.

## What to bring to an interview

The live link, the repository, and one story about something that broke and how you fixed it.`,
  },
  {
    slug: 'explain-your-project-in-an-interview',
    title: 'How to explain your project in a technical interview',
    excerpt:
      'A simple structure: the problem, your choices, what broke, and what you would do next.',
    topic: 'interview-prep',
    art: 'chat',
    author: 'arjun-mohanty',
    daysAgo: 16,
    markdown: `Interviewers ask about your projects to see how you think. A clear structure helps you show it.

## 1. The problem, in one sentence

"Small coaching classes take bookings over the phone, so seats get double-booked." Skip the history.

## 2. Your choices, and why

Name two or three decisions: the database you chose, how you handled login, why you kept something simple. Each with one reason.

## 3. What broke

Pick one real problem — a bug, a slow query, a deployment that failed — and explain how you found and fixed it. This is usually the most interesting part for the interviewer.

## 4. What you would do next

Show you know the limits of what you built: tests you would add, what would break with more users, what you would change.

## Practise it

Time yourself: two minutes for the overview, then let the interviewer ask questions. Mentor reviews in every phase give you practice explaining your work.`,
  },
  {
    slug: 'linux-commands-every-day',
    title: 'The Linux commands you’ll use every single day',
    excerpt: 'Twenty commands, what they are for, and the mistakes everyone makes with them once.',
    topic: 'cloud-devops',
    art: 'cloud',
    author: 'ananya-mishra',
    daysAgo: 18,
    markdown: `You do not need to memorise hundreds of commands. These cover most days on a server.

## Finding your way

- \`pwd\`, \`ls -la\`, \`cd\` — where am I, what is here, go there.
- \`find . -name "*.log"\` — find files by name.
- \`grep -r "error" /var/log\` — find text inside files.

## Reading files

- \`less\` — read a long file page by page.
- \`tail -f app.log\` — watch a log as it grows.
- \`head\`, \`wc -l\` — the first lines, and how many lines.

## Processes and services

- \`ps aux\`, \`top\` — what is running and what is busy.
- \`systemctl status nginx\` — is a service up, and why not.
- \`journalctl -u nginx\` — a service's logs.
- \`kill\` — stop a process (try a normal stop before \`-9\`).

## Disk and network

- \`df -h\`, \`du -sh *\` — which disk is full, and what filled it.
- \`curl -I https://example.com\` — does a site answer, and how.
- \`ss -tlnp\` — which ports are open, and by what.

## Permissions

- \`chmod\`, \`chown\` — who can read or run a file.
- \`sudo\` — run as administrator, carefully.

## The mistake everyone makes once

Running \`rm -rf\` in the wrong folder. Always check \`pwd\` first.`,
  },
]

/** A sample unit for the sample learner's batch, with what the learner has done so far. */
export type SampleUnit = {
  classNumber: number
  title: string
  notes: string
  answerFormat: 'text' | 'link' | 'text_and_link'
  questions?: string[]
  completion: 'submission' | 'acceptance'
  dueDays?: number
  /** Submitted (and accepted with feedback) after its class, or a draft saved now; none = not started. */
  progress?: { answers: string[]; link?: string; feedback?: string; draft?: boolean }
}

/**
 * The sample learner's board (M27): an AI & ML Intermediate weekend batch that
 * started about nine weeks before seeding, with two units per phase. Sample
 * content, replaced before launch.
 */
export const SAMPLE_BOARD = {
  programme: 'ai-and-machine-learning',
  batchCode: 'AIML-ADV-WKE-0',
  level: 'advanced',
  batchType: 'weekend',
  /** The batch starts on the Saturday on or before this many days ago. */
  startedDaysAgo: 63,
  mentors: ['sandeep-patnaik', 'ananya-rao'],
  units: [
    {
      classNumber: 3,
      title: 'Model evaluation worksheet',
      notes:
        'How to judge a model beyond its accuracy: precision, recall and the confusion matrix.',
      answerFormat: 'text',
      completion: 'submission',
      questions: [
        'Which metric would you use to judge a fraud detector where 1 in 500 payments is fraud, and why?',
        'What does a confusion matrix show that accuracy hides?',
      ],
      progress: {
        answers: [
          'Recall on the fraud class, read together with precision: a model that never flags anything is still 99.8% accurate.',
          'How the mistakes split into false alarms and missed cases, which cost very different amounts.',
        ],
        feedback: 'Good reasoning. Next time, put a cost on a false alarm.',
      },
    },
    {
      classNumber: 8,
      title: 'Predictive model with a written evaluation',
      notes:
        'Your phase 1 project: a model that predicts a number, and an honest write-up of where it fails.',
      answerFormat: 'text_and_link',
      completion: 'acceptance',
      questions: ['Summarise your model and its results in three sentences.'],
      progress: {
        answers: [
          'A gradient-boosted model predicts sale prices with a mean error of about 9%. It is weakest on large rural plots, which are rare in the data. Location and floor area matter most.',
        ],
        link: 'https://github.com/sample-learner/house-prices',
        feedback: 'Clear write-up and an honest look at where it fails. Accepted.',
      },
    },
    {
      classNumber: 12,
      title: 'Embeddings in practice',
      notes: 'What embeddings are, and how to check that similar texts end up close together.',
      answerFormat: 'text',
      completion: 'submission',
      questions: [
        'Why do similar sentences end up close together as embeddings?',
        'Name one way to check that your embeddings make sense.',
      ],
      progress: {
        answers: [
          'The model learns to place texts used in similar contexts near each other.',
          'Look up the nearest neighbours of a few sentences and read them.',
        ],
        feedback: 'Nice, practical check.',
      },
    },
    {
      classNumber: 16,
      title: 'Text classifier',
      notes:
        'Your phase 2 project: a classifier that sorts support tickets, and a look at what it gets wrong.',
      answerFormat: 'text_and_link',
      completion: 'acceptance',
      questions: ['Which support tickets does your classifier get wrong, and why?'],
      progress: {
        answers: [
          'Very short tickets without a product name: the model falls back to the most common class. Adding the product field fixed half of them.',
        ],
        link: 'https://github.com/sample-learner/ticket-classifier',
        feedback: 'Clear write-up. Next time, show the confusion matrix.',
      },
    },
    {
      classNumber: 17,
      title: 'Prompt evaluation worksheet',
      notes: 'Write three prompts for the same task and score them on a small test set.',
      answerFormat: 'text',
      completion: 'submission',
      dueDays: 21,
      questions: [
        'Which of your three prompts worked best on your test set, and how did you score it?',
        'Where did all three prompts fail?',
      ],
    },
    {
      classNumber: 18,
      title: 'Document Q&A assistant',
      notes:
        'Your phase 3 project: an assistant that answers questions about a PDF and shows where each answer came from.',
      answerFormat: 'text_and_link',
      completion: 'acceptance',
      dueDays: 14,
      questions: ['How does your assistant find the passages it answers from?'],
      progress: {
        answers: [
          'It splits the PDF into passages, embeds them and retrieves the four closest to the question',
        ],
        draft: true,
      },
    },
    {
      classNumber: 26,
      title: 'Serve a model behind an API',
      notes: 'Put a trained model behind a small web API and call it from another program.',
      answerFormat: 'link',
      completion: 'acceptance',
    },
    {
      classNumber: 32,
      title: 'Deployed end-to-end AI application',
      notes: 'Your capstone: an AI application deployed for real users, with monitoring.',
      answerFormat: 'text_and_link',
      completion: 'acceptance',
      dueDays: 14,
      questions: ['What does your application do, and who is it for?'],
    },
  ] satisfies SampleUnit[],
  announcements: [
    {
      /** Published a day before class 17, the first class of phase 3. */
      after: { classNumber: 17, hours: -24 },
      title: 'Phase 3 starts: Generative AI & LLMs',
      body: 'From this weekend we build with large language models. Keep a PDF you would like to ask questions about handy: we use it in the document Q&A lab.',
    },
    {
      /** Published two days after class 16, when the phase 2 projects were reviewed. */
      after: { classNumber: 16, hours: 48 },
      title: 'Text classifier reviews are done',
      body: 'Your mentors have reviewed every text classifier project. Read your feedback before Saturday’s class.',
    },
  ],
  /** Each class's topic, by class number (8 classes per phase at the Intermediate weekend pace). */
  topics: [
    'Supervised learning: regression',
    'Classification models',
    'Evaluating models: precision and recall',
    'Decision trees and ensembles',
    'Clustering and unsupervised learning',
    'Feature engineering',
    'Validation and avoiding overfitting',
    'Project reviews: predictive models',
    'How neural networks learn',
    'Training deep networks',
    'Working with text data',
    'Embeddings in practice',
    'Sequence models',
    'Transformers and attention',
    'Text classification',
    'Project reviews: text classifiers',
    'How large language models work',
    'Prompt design and evaluation',
    'Embeddings and vector search',
    'Splitting documents for retrieval',
    'Retrieval-augmented generation',
    'Lab: build a document Q&A assistant',
    'Tool use and structured output',
    'Project reviews: document Q&A assistants',
    'Packaging a model',
    'Serving a model behind an API',
    'Containers for AI applications',
    'Deploying to the cloud',
    'Monitoring models in production',
    'Capstone planning',
    'Capstone build lab',
    'Capstone demos',
  ],
  /** Created in this order, so the newest (shown first) is the current phase's. */
  materials: [
    { title: 'Python documentation', url: 'https://docs.python.org/3/', module: null },
    {
      title: 'scikit-learn user guide',
      url: 'https://scikit-learn.org/stable/user_guide.html',
      module: 'Machine Learning',
    },
    {
      title: 'Hugging Face LLM course',
      url: 'https://huggingface.co/learn/llm-course',
      module: 'Generative AI & LLMs',
    },
  ],
} as const

/**
 * Sample recorded lessons (M29): three lessons of the AI & ML programme's
 * "Generative AI & LLMs" phase, all playing one tiny self-made clip
 * (src/seed/videos, 24 s, three 8-second chapters; no third-party footage).
 * Sample content, replaced before launch.
 */
export const SAMPLE_LESSONS = {
  programme: 'ai-and-machine-learning',
  /** Phase number in the programme (1 = first). */
  phase: 4,
  video: 'sample-lesson.webm',
  durationSeconds: 24,
  /** How many of the first lessons the sample student has marked as complete (local databases only). */
  doneBySample: 1,
  lessons: [
    {
      title: 'Embeddings explained',
      summary:
        'An embedding turns a piece of text into a list of numbers, so texts with similar meanings end up close together. This lesson shows how embeddings are made and how to compare them, ready for retrieval in the next lesson.',
      outcomes: [
        'Explain what an embedding represents',
        'Create embeddings for short texts',
        'Compare two texts by the distance between their embeddings',
      ],
      chapters: ['From words to numbers', 'Similar meanings, nearby points', 'Measuring distance'],
    },
    {
      title: 'Retrieval-augmented generation (RAG) basics',
      summary:
        'A language model only knows what it saw in training. Retrieval-augmented generation gives it the right pages at question time, so answers come from your documents and can point to their source. This lesson builds the idea step by step, ready for the Document Q&A assistant you start next.',
      outcomes: [
        'Explain when RAG beats retraining a model',
        'Split documents into useful chunks',
        'Search a vector index for the closest chunks',
        'Write a prompt that answers only from context',
      ],
      chapters: [
        'What problem RAG solves',
        'Chunking and vector search',
        'Retrieve, prompt, answer',
      ],
    },
    {
      title: 'Building a document Q&A assistant',
      summary:
        'Retrieval and prompting come together in a small assistant that answers questions from a set of documents and names the document each answer came from. This is where the phase project starts.',
      outcomes: [
        'Index a folder of documents for search',
        'Answer a question only from the passages found',
        'Show the source of every answer',
      ],
      chapters: ['Planning the assistant', 'Indexing the documents', 'Answering with sources'],
    },
  ],
} as const

/**
 * The sample lessons' other tabs (M30): the "RAG basics" notes as six
 * self-made page images (src/seed/notes; rendered from the board's page
 * content, no third-party material), its files and links, and the practice
 * unit (from SAMPLE_BOARD) each lesson's Assignment tab opens. Sample content,
 * replaced before launch.
 */
export const SAMPLE_LESSON_MATERIALS = {
  notes: {
    lesson: 'Retrieval-augmented generation (RAG) basics',
    pages: [
      {
        file: 'rag-basics-1.webp',
        text: 'What RAG is. Retrieval-augmented generation (RAG) lets a language model answer from your documents instead of only from what it learned in training. At question time we find the most relevant passages and place them in the prompt. The model answers from those passages and can say where each fact came from. No retraining when your documents change. Answers can point to their sources. Works with any capable language model. Remember: use RAG when answers must come from a specific, changing set of documents — policies, manuals, course notes.',
      },
      {
        file: 'rag-basics-2.webp',
        text: 'The RAG pipeline. Every RAG system has two halves. Indexing happens once for each document: 1, split into chunks; 2, turn chunks into embeddings; 3, store in a vector index. Answering happens for every question: 4, find chunks near the question; 5, answer from those chunks; 6, cite the sources. Most problems start in indexing, not in the model. Test each half on its own before joining them.',
      },
      {
        file: 'rag-basics-3.webp',
        text: 'Chunking your documents. A chunk is the unit you retrieve. Too small and it loses context; too large and the useful sentence is buried in noise. Start with 500–800 tokens per chunk. Overlap chunks by 10–15% so ideas are not cut in half. Keep each heading with the text below it. Code: chunks = split(text, size=600, overlap=80).',
      },
      {
        file: 'rag-basics-4.webp',
        text: 'Embeddings and vector search. An embedding is a list of numbers that captures meaning. Passages with similar meaning have embeddings that sit close together. Vector search compares the question’s embedding with every chunk and returns the closest few — usually three to five. Code: hits = index.search(embed(question), k=4), then print each hit’s score and source.',
      },
      {
        file: 'rag-basics-5.webp',
        text: 'Writing the prompt. Tell the model to answer only from the context you give it, and to say so when the answer is not there. Ask it to name the source of each fact. Example prompt: Answer using only the context below. If the answer is not in the context, say: I could not find this. Name the source document for each fact. Remember: a clear “I could not find this” is better than a confident wrong answer.',
      },
      {
        file: 'rag-basics-6.webp',
        text: 'Checklist and common mistakes. Before you blame the model, check what it was given. Test retrieval on its own before judging answers. Check that every answer cites a real chunk. Watch for chunks that cut a table or list in half. Re-index when documents change. Remember: bring one answer that went wrong to your next live class — we will debug it together.',
      },
    ],
  },
  resources: {
    lesson: 'Retrieval-augmented generation (RAG) basics',
    items: [
      {
        title: 'Sample company policy documents',
        format: 'dataset',
        summary: 'CSV · 10 short policies · used in the assignment',
        file: 'sample-policies.csv',
      },
      {
        title: 'Sentence Transformers documentation',
        format: 'reading',
        summary: 'Docs · making embeddings for search',
        url: 'https://www.sbert.net/',
      },
      {
        title: 'Faiss wiki',
        format: 'reading',
        summary: 'Docs · a library for vector search',
        url: 'https://github.com/facebookresearch/faiss/wiki',
      },
    ],
  },
  /** Lesson title → the practice unit its Assignment tab opens. */
  units: {
    'Embeddings explained': 'Embeddings in practice',
    'Retrieval-augmented generation (RAG) basics': 'Document Q&A assistant',
    'Building a document Q&A assistant': 'Document Q&A assistant',
  },
} as const

/**
 * Sample doubts on the second sample lesson (M30, D96; local databases only —
 * they belong to the sample student): one answered by the batch mentor and
 * shared with the programme, one still waiting. Self-written; `atSeconds`
 * falls inside the 24-second sample clip.
 */
export const SAMPLE_LESSON_DOUBTS = {
  lesson: 'Retrieval-augmented generation (RAG) basics',
  mentorEmail: 'ananya.rao@learnhub.local',
  doubts: [
    {
      question: 'How big should each chunk be? My answers lose context when the chunks are small.',
      atSeconds: 8,
      answer:
        'Start around 500–800 tokens with a small overlap, then test with your five questions. If answers still miss context, increase the overlap before the size.',
      public: true,
    },
    {
      question: 'Do I need a hosted vector database for the assignment, or is a local index fine?',
      atSeconds: 16,
      answer: null,
      public: false,
    },
  ],
} as const
