import dotenv from 'dotenv'

// Base config from .env, then test overrides (separate DB + bucket) from .env.test.
dotenv.config({ path: '.env' })
dotenv.config({ path: '.env.test', override: true })
