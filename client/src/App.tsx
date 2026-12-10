import { useEffect, useRef, useState } from 'react'
import {
  Upload,
  History,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Loader2,
  ArrowRight,
  Copy,
  Check,
  RefreshCw,
  Sparkles,
  Menu,
  X,
} from 'lucide-react'
import { extractTextFromPdf } from './utils/pdf'

type Analysis = {
  id: string
  filename: string
  jobTitle: string
  matchScore: number
  matchedKeywords: string[]
  missingKeywords: string[]
  missingDetails: string[]
  rewrittenBullets: { original: string; improved: string }[]
  createdAt?: string
  provider?: string
}

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5173'
const SESSION_KEY = 'ai_resume_session_id'

const getSessionId = () => {
  let id = localStorage.getItem(SESSION_KEY)
  if (!id) {
    id = crypto.randomUUID()
    localStorage.setItem(SESSION_KEY, id)
  }
  return id
}

export default function App() {
  const [resumeText, setResumeText] = useState('')
  const [filename, setFilename] = useState('')
  const [jobDescription, setJobDescription] = useState('')
  const [loading, setLoading] = useState(false)
  const [parsing, setParsing] = useState(false)
  const [isDragging, setIsDragging] = useState(false)
  const [error, setError] = useState('')
  const [current, setCurrent] = useState<Analysis | null>(null)
  const [history, setHistory] = useState<Analysis[]>([])
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null)
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const fetchHistory = async () => {
    try {
      const res = await fetch(`${API_URL}/api/history`, {
        headers: { 'X-Session-Id': getSessionId() },
      })
      if (res.ok) {
        const data = (await res.json()) as Analysis[]
        setHistory(data)
      }
    } catch {
      setError('Could not connect to backend API.')
    }
  }

  useEffect(() => {
    fetchHistory()
  }, [])

  const processFile = async (file: File) => {
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setError('Please upload a PDF file.')
      return
    }

    setError('')
    setParsing(true)
    setFilename(file.name)
    try {
      const text = await extractTextFromPdf(file)
      if (!text) {
        setError('Could not extract text. Make sure the PDF is not a scanned image.')
        setResumeText('')
        setFilename('')
      } else {
        setResumeText(text)
      }
    } catch {
      setError('Failed to parse PDF file.')
      setResumeText('')
      setFilename('')
    } finally {
      setParsing(false)
    }
  }

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    await processFile(file)
    e.target.value = ''
  }

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    if (!isDragging) setIsDragging(true)
  }

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)
  }

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)
    const file = e.dataTransfer.files?.[0]
    if (file) {
      await processFile(file)
    }
  }

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!resumeText || !jobDescription.trim()) {
      setError('Upload a resume PDF and paste a job description first.')
      return
    }

    setError('')
    setLoading(true)
    try {
      const res = await fetch(`${API_URL}/api/analyze`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Session-Id': getSessionId(),
        },
        body: JSON.stringify({ resumeText, jobDescription, filename }),
      })
      if (!res.ok) {
        let message = `Analysis request failed (HTTP ${res.status}).`
        try {
          const errData = (await res.json()) as { error?: string }
          if (errData?.error) message = errData.error
        } catch {
          // keep fallback message
        }
        throw new Error(message)
      }
      const data = (await res.json()) as Analysis
      setCurrent(data)
      fetchHistory()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Analysis failed. Check your backend server and API keys.')
    } finally {
      setLoading(false)
    }
  }

  const handleCopyBullet = async (text: string, index: number) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedIndex(index)
      setTimeout(() => {
        setCopiedIndex((prev) => (prev === index ? null : prev))
      }, 1800)
    } catch {
      setError('Failed to copy to clipboard.')
    }
  }

  const score = current?.matchScore ?? 0
  const circumference = 2 * Math.PI * 44
  const dashOffset = circumference - (score / 100) * circumference

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 flex flex-col md:flex-row overflow-x-hidden">
      <header className="md:hidden sticky top-0 z-20 bg-white border-b border-zinc-200 px-4 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 font-semibold text-base tracking-tight min-w-0">
          <img src="/logo.svg" alt="AI Resume Analyzer" className="w-7 h-7 rounded-md shrink-0" />
          <span className="truncate">AI Resume Analyzer</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setCurrent(null)
              setError('')
              setMobileHistoryOpen(false)
            }}
            className="px-3 py-1.5 rounded-lg bg-zinc-900 text-white text-xs font-medium hover:bg-zinc-800 transition cursor-pointer"
          >
            + New
          </button>
          <button
            type="button"
            onClick={() => setMobileHistoryOpen((prev) => !prev)}
            aria-label="Toggle scan history"
            className="p-2 rounded-lg border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 transition cursor-pointer"
          >
            {mobileHistoryOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {mobileHistoryOpen && (
        <div className="md:hidden bg-white border-b border-zinc-200 px-4 py-3 space-y-2 max-h-72 overflow-y-auto">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">
            <History className="w-3.5 h-3.5" />
            <span>Recent Scans</span>
          </div>
          {history.length === 0 ? (
            <p className="text-xs text-zinc-400">No scans yet.</p>
          ) : (
            history.map((item) => (
              <button
                key={item.id}
                onClick={() => {
                  setCurrent(item)
                  setError('')
                  setMobileHistoryOpen(false)
                }}
                className={`w-full text-left p-3 rounded-lg border transition cursor-pointer ${
                  current?.id === item.id
                    ? 'border-zinc-900 bg-zinc-100'
                    : 'border-zinc-200 hover:bg-zinc-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium truncate">{item.jobTitle}</span>
                  <span
                    className={`text-xs font-semibold px-2 py-0.5 rounded shrink-0 ${
                      item.matchScore >= 75
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : item.matchScore >= 50
                          ? 'bg-amber-50 text-amber-700 border border-amber-200'
                          : 'bg-red-50 text-red-700 border border-red-200'
                    }`}
                  >
                    {item.matchScore}%
                  </span>
                </div>
                <p className="text-xs text-zinc-500 truncate mt-1">{item.filename}</p>
              </button>
            ))
          )}
        </div>
      )}

      <aside className="hidden md:flex md:w-72 bg-white border-r border-zinc-200 p-5 flex-col shrink-0">
        <div className="flex items-center gap-2.5 font-semibold text-base tracking-tight pb-4 border-b border-zinc-200">
          <img src="/logo.svg" alt="AI Resume Analyzer" className="w-7 h-7 rounded-md shrink-0" />
          <span>AI Resume Analyzer</span>
        </div>

        <button
          onClick={() => {
            setCurrent(null)
            setError('')
          }}
          className="mt-4 w-full py-2.5 px-3 rounded-lg bg-zinc-900 text-white text-sm font-medium hover:bg-zinc-800 transition cursor-pointer"
        >
          + New Scan
        </button>

        <div className="mt-6 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">
          <History className="w-3.5 h-3.5" />
          <span>Recent Scans</span>
        </div>

        <div className="mt-3 space-y-2 overflow-y-auto flex-1">
          {history.length === 0 ? (
            <p className="text-xs text-zinc-400">No scans yet.</p>
          ) : (
            history.map((item) => (
              <button
                key={item.id}
                onClick={() => {
                  setCurrent(item)
                  setError('')
                }}
                className={`w-full text-left p-3 rounded-lg border transition cursor-pointer ${
                  current?.id === item.id
                    ? 'border-zinc-900 bg-zinc-100'
                    : 'border-zinc-200 hover:bg-zinc-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium truncate">{item.jobTitle}</span>
                  <span
                    className={`text-xs font-semibold px-2 py-0.5 rounded ${
                      item.matchScore >= 75
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : item.matchScore >= 50
                          ? 'bg-amber-50 text-amber-700 border border-amber-200'
                          : 'bg-red-50 text-red-700 border border-red-200'
                    }`}
                  >
                    {item.matchScore}%
                  </span>
                </div>
                <p className="text-xs text-zinc-500 truncate mt-1">{item.filename}</p>
              </button>
            ))
          )}
        </div>
      </aside>

      <main className="flex-1 p-4 sm:p-6 md:p-10 max-w-5xl mx-auto w-full min-w-0">
        {error && (
          <div className="mb-6 p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="break-words">{error}</span>
          </div>
        )}

        {!current ? (
          <form onSubmit={handleAnalyze} className="space-y-6">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Analyze Your Resume</h1>
              <p className="text-sm text-zinc-500 mt-1">
                Upload your PDF resume and paste the target job description for an instant ATS breakdown.
              </p>
            </div>

            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => !resumeText && fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-xl p-6 sm:p-8 text-center bg-white transition ${
                isDragging
                  ? 'border-zinc-900 bg-zinc-100/70'
                  : resumeText
                    ? 'border-emerald-300 bg-emerald-50/20'
                    : 'border-zinc-300 hover:border-zinc-900 cursor-pointer'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf"
                onChange={handleFileChange}
                className="hidden"
              />
              <Upload className={`w-8 h-8 mx-auto ${isDragging ? 'text-zinc-900' : 'text-zinc-400'}`} />

              {parsing ? (
                <p className="mt-3 text-sm font-medium text-zinc-700">Extracting PDF text...</p>
              ) : resumeText ? (
                <div className="mt-3 space-y-2">
                  <p className="text-sm font-semibold text-zinc-900">{filename}</p>
                  <p className="text-xs text-emerald-700 font-medium">
                    Extracted {resumeText.length.toLocaleString()} characters
                  </p>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      fileInputRef.current?.click()
                    }}
                    className="inline-flex items-center gap-1.5 mt-1 px-3 py-1.5 rounded-lg border border-zinc-300 bg-white text-xs font-medium text-zinc-700 hover:bg-zinc-50 transition cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Replace PDF
                  </button>
                </div>
              ) : (
                <div className="mt-3 space-y-1">
                  <p className="text-sm font-medium text-zinc-800">
                    Drag & drop your PDF resume here, or click to browse
                  </p>
                  <p className="text-xs text-zinc-400">Parsed locally in your browser</p>
                </div>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium mb-2">Target Job Description</label>
              <textarea
                rows={8}
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                placeholder="Paste the full job description here..."
                className="w-full rounded-xl border border-zinc-300 bg-white p-4 text-sm focus:outline-none focus:border-zinc-900"
              />
            </div>

            <button
              type="submit"
              disabled={loading || parsing}
              className="w-full sm:w-auto justify-center px-6 py-3 rounded-xl bg-zinc-900 text-white text-sm font-medium hover:bg-zinc-800 disabled:opacity-50 flex items-center gap-2 cursor-pointer"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{loading ? 'Analyzing Resume...' : 'Analyze Resume'}</span>
            </button>
          </form>
        ) : (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5 bg-white p-5 sm:p-6 rounded-xl border border-zinc-200">
              <div className="space-y-2 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs uppercase tracking-wider text-zinc-500 font-semibold">ATS Report</span>
                  {current.provider && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-zinc-100 text-zinc-700 border border-zinc-200">
                      <Sparkles className="w-3 h-3" />
                      {current.provider}
                    </span>
                  )}
                </div>
                <h1 className="text-2xl font-bold tracking-tight">{current.jobTitle}</h1>
                <p className="text-sm text-zinc-500">{current.filename}</p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    {current.matchedKeywords.length} Matched
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-red-50 text-red-800 border border-red-200">
                    <XCircle className="w-3.5 h-3.5 text-red-600" />
                    {current.missingKeywords.length} Missing
                  </span>
                </div>
              </div>

              <div className="relative w-28 h-28 flex items-center justify-center shrink-0">
                <svg className="w-28 h-28 -rotate-90" viewBox="0 0 100 100">
                  <circle cx="50" cy="50" r="44" stroke="#e4e4e7" strokeWidth="8" fill="none" />
                  <circle
                    cx="50"
                    cy="50"
                    r="44"
                    stroke={score >= 75 ? '#059669' : score >= 50 ? '#d97706' : '#dc2626'}
                    strokeWidth="8"
                    fill="none"
                    strokeDasharray={circumference}
                    strokeDashoffset={dashOffset}
                    strokeLinecap="round"
                  />
                </svg>
                <span className="absolute text-xl font-bold">{score}%</span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-white p-6 rounded-xl border border-zinc-200">
                <div className="flex items-center gap-2 font-semibold text-sm mb-4">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Matched Keywords ({current.matchedKeywords.length})</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {current.matchedKeywords.map((kw, i) => (
                    <span
                      key={i}
                      className="px-2.5 py-1 rounded-md text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200"
                    >
                      {kw}
                    </span>
                  ))}
                </div>
              </div>

              <div className="bg-white p-6 rounded-xl border border-zinc-200">
                <div className="flex items-center gap-2 font-semibold text-sm mb-4">
                  <XCircle className="w-4 h-4 text-red-600" />
                  <span>Missing Keywords ({current.missingKeywords.length})</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {current.missingKeywords.map((kw, i) => (
                    <span
                      key={i}
                      className="px-2.5 py-1 rounded-md text-xs font-medium bg-red-50 text-red-800 border border-red-200"
                    >
                      {kw}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="bg-white p-6 rounded-xl border border-zinc-200">
              <h2 className="font-semibold text-sm mb-3">Section Audit & Missing Essentials</h2>
              <ul className="list-disc pl-5 space-y-1.5 text-sm text-zinc-700">
                {current.missingDetails.map((detail, i) => (
                  <li key={i}>{detail}</li>
                ))}
              </ul>
            </div>

            <div className="bg-white p-6 rounded-xl border border-zinc-200">
              <h2 className="font-semibold text-sm mb-4">Rewritten Bullet Points</h2>
              <div className="space-y-4">
                {current.rewrittenBullets.map((item, i) => (
                  <div key={i} className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 rounded-lg bg-zinc-50 border border-zinc-200">
                    <div>
                      <p className="text-xs font-semibold uppercase text-zinc-500 mb-1">Original</p>
                      <p className="text-sm text-zinc-600">{item.original}</p>
                    </div>
                    <div className="flex flex-col justify-between gap-3">
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <p className="text-xs font-semibold uppercase text-emerald-700 flex items-center gap-1">
                            <ArrowRight className="w-3.5 h-3.5" /> Improved
                          </p>
                          <button
                            type="button"
                            onClick={() => handleCopyBullet(item.improved, i)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 transition cursor-pointer"
                          >
                            {copiedIndex === i ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-600" />
                                <span className="text-emerald-700">Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                        <p className="text-sm text-zinc-900 font-medium">{item.improved}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
