import { Hono } from 'hono'
import { cors } from 'hono/cors'

type Bindings = {
  DB: D1Database
  GROQ_API_KEY: string
  GEMINI_API_KEY: string
}

type AnalysisResult = {
  jobTitle: string
  matchScore: number
  matchedKeywords: string[]
  missingKeywords: string[]
  missingDetails: string[]
  rewrittenBullets: { original: string; improved: string }[]
}

const app = new Hono<{ Bindings: Bindings }>()

app.use('/api/*', cors({ origin: '*', allowHeaders: ['Content-Type', 'X-Session-Id'] }))

const ensureTable = async (db: D1Database) => {
  await db.prepare(
    `CREATE TABLE IF NOT EXISTS analyses (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL DEFAULT '',
      filename TEXT NOT NULL,
      job_title TEXT,
      match_score INTEGER NOT NULL,
      matched_keywords TEXT NOT NULL,
      missing_keywords TEXT NOT NULL,
      suggestions TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`
  ).run()
}

const buildPrompt = (resumeText: string, jobDescription: string) => `
Analyze the following resume against the job description and return ONLY valid JSON matching this exact schema:
{
  "jobTitle": "string",
  "matchScore": number (0 to 100),
  "matchedKeywords": ["string"],
  "missingKeywords": ["string"],
  "missingDetails": ["string"],
  "rewrittenBullets": [{ "original": "string", "improved": "string" }]
}

Provide 2 to 3 rewrittenBullets that strengthen weak resume points with quantifiable impact and strong action verbs.

JOB DESCRIPTION:
${jobDescription}

RESUME:
${resumeText}
`

const parseJsonResponse = (raw: string): AnalysisResult => {
  let cleaned = raw.trim()
  if (cleaned.startsWith('```')) {
    const firstNewline = cleaned.indexOf('\n')
    cleaned = firstNewline !== -1 ? cleaned.slice(firstNewline + 1) : cleaned.slice(3)
  }
  if (cleaned.endsWith('```')) {
    cleaned = cleaned.slice(0, -3)
  }
  return JSON.parse(cleaned.trim()) as AnalysisResult
}

async function analyzeWithGroq(prompt: string, apiKey: string): Promise<AnalysisResult> {
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'openai/gpt-oss-120b',
      response_format: { type: 'json_object' },
      temperature: 0.2,
      messages: [
        { role: 'system', content: 'You are an expert ATS resume analyzer. Output strict JSON only.' },
        { role: 'user', content: prompt },
      ],
    }),
  })

  if (!res.ok) {
    throw new Error(`Groq failed: ${res.status}`)
  }

  const data = (await res.json()) as {
    choices: { message: { content: string } }[]
  }
  return parseJsonResponse(data.choices[0].message.content)
}

async function analyzeWithGemini(prompt: string, apiKey: string): Promise<AnalysisResult> {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.2,
        },
      }),
    }
  )

  if (!res.ok) {
    throw new Error(`Gemini failed: ${res.status}`)
  }

  const data = (await res.json()) as {
    candidates: { content: { parts: { text: string }[] } }[]
  }
  return parseJsonResponse(data.candidates[0].content.parts[0].text)
}

app.post('/api/analyze', async (c) => {
  const sessionId = c.req.header('X-Session-Id')?.trim()
  if (!sessionId) {
    return c.json({ error: 'Missing session ID' }, 400)
  }

  const { resumeText, jobDescription, filename } = await c.req.json<{
    resumeText?: string
    jobDescription?: string
    filename?: string
  }>()

  if (!resumeText || !jobDescription) {
    return c.json({ error: 'resumeText and jobDescription are required' }, 400)
  }

  await ensureTable(c.env.DB)

  const prompt = buildPrompt(resumeText.slice(0, 15000), jobDescription.slice(0, 8000))
  let result: AnalysisResult
  let provider = 'groq'

  try {
    result = await analyzeWithGroq(prompt, c.env.GROQ_API_KEY)
  } catch (groqErr) {
    provider = 'gemini'
    try {
      result = await analyzeWithGemini(prompt, c.env.GEMINI_API_KEY)
    } catch (geminiErr) {
      const groqMsg = groqErr instanceof Error ? groqErr.message : String(groqErr)
      const geminiMsg = geminiErr instanceof Error ? geminiErr.message : String(geminiErr)
      return c.json({ error: `Groq: ${groqMsg} | Gemini: ${geminiMsg}` }, 502)
    }
  }

  const id = crypto.randomUUID()
  const safeFilename = filename || 'resume.pdf'
  const suggestionsPayload = JSON.stringify({
    missingDetails: result.missingDetails ?? [],
    rewrittenBullets: result.rewrittenBullets ?? [],
  })

  await c.env.DB.prepare(
    `INSERT INTO analyses (id, session_id, filename, job_title, match_score, matched_keywords, missing_keywords, suggestions)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      id,
      sessionId,
      safeFilename,
      result.jobTitle || 'Target Role',
      Math.min(100, Math.max(0, Math.round(result.matchScore || 0))),
      JSON.stringify(result.matchedKeywords ?? []),
      JSON.stringify(result.missingKeywords ?? []),
      suggestionsPayload
    )
    .run()

  return c.json({ id, filename: safeFilename, provider, ...result })
})

app.get('/api/history', async (c) => {
  const sessionId = c.req.header('X-Session-Id')?.trim()
  if (!sessionId) {
    return c.json([])
  }

  await ensureTable(c.env.DB)

  const { results } = await c.env.DB.prepare(
    `SELECT id, filename, job_title, match_score, matched_keywords, missing_keywords, suggestions, created_at
     FROM analyses
     WHERE session_id = ?
     ORDER BY created_at DESC
     LIMIT 10`
  )
    .bind(sessionId)
    .all()

  const formatted = results.map((row) => ({
    id: row.id,
    filename: row.filename,
    jobTitle: row.job_title,
    matchScore: row.match_score,
    matchedKeywords: JSON.parse(row.matched_keywords as string),
    missingKeywords: JSON.parse(row.missing_keywords as string),
    ...JSON.parse(row.suggestions as string),
    createdAt: row.created_at,
  }))

  return c.json(formatted)
})

export default app