import { bindings, defineConfig } from 'cf/config'
import * as entrypoint from './src/index.ts' with { type: 'cf-worker' }

export default defineConfig({
  worker: {
    name: 'ai-resume-analyzer-api',
    compatibilityDate: '2026-12-08',
    entrypoint,
    env: {
      DB: bindings.d1({
        id: '65919eef-f358-4f7c-a7e5-02328426e524',
        name: 'resume-db',
      }),
      GROQ_API_KEY: bindings.secret(),
      GEMINI_API_KEY: bindings.secret(),
    },
  },
})
