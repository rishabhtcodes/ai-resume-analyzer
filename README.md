# AI Resume Analyzer (ATS Checker)

A full-stack, serverless ATS resume analyzer that parses PDF resumes client-side, evaluates them against a target job description using an LLM pipeline with automatic provider fallback, and stores scan history in Cloudflare D1.

## Live Links
- **Frontend:** https://ai-resume-analyzer.rishabhtcodes.workers.dev
- **Backend API:** https://ai-resume-analyzer-api.rishabhtcodes.workers.dev

## Architecture & Tech Stack
- **Frontend (`/client`):** React, TypeScript, Vite, Tailwind CSS, Lucide Icons, `pdfjs-dist` (client-side PDF text extraction)
- **Backend (`/server`):** Cloudflare Workers, Hono, TypeScript
- **Database:** Cloudflare D1 (SQLite at the edge)
- **AI Pipeline:** Groq (`llama-3.3-70b-versatile`) primary with automatic fallback to Google Gemini (`gemini-2.5-flash`)

## Key Features
- **Client-Side PDF Parsing:** Extracts resume text directly in the browser using PDF.js with zero file-upload overhead.
- **ATS Match Scoring:** Calculates a 0–100 match score with a visual progress ring.
- **Keyword Gap Analysis:** Separates matched and missing technical/domain keywords.
- **Section Audit & Bullet Rewrites:** Identifies missing resume essentials and rewrites weak bullet points with stronger action verbs and measurable impact.
- **Persistent Scan History:** Saves recent analyses in Cloudflare D1 and loads them in the sidebar.

## Local Development

### Prerequisites
- Node.js 18+
- Free API keys from [Groq](https://console.groq.com/keys) and [Google AI Studio](https://aistudio.google.com/apikey)

### 1. Start the Backend
```bash
cd server
npm install
```
