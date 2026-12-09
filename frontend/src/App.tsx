import { useCallback, useEffect, useMemo, useState } from 'react'
import axios from 'axios'
import api from './lib/api'
import ProjectsPage from './components/ProjectsPage'
import TracesPage from './components/TracesPage'
import EvaluationsPage from './components/EvaluationsPage'

const navigation = [
  { name: 'Overview', icon: '▦' },
  { name: 'Projects', icon: '▣' },
  { name: 'Traces', icon: '⌘' },
  { name: 'Evaluations', icon: '◎' },
]

interface Project {
  id: string
  name: string
}

interface Trace {
  id: string
  project_id: string
  trace_id: string
  name: string
  status: string
  started_at: string
  ended_at: string | null
  duration_ms: number | null
  created_at: string
  project_name: string
}

interface Span {
  id: string
  name: string
  span_type: string
  duration_ms: number | null
}

interface LLMRequest {
  id: string
  span_record_id: string
  provider: string
  model_name: string
  input_tokens: number | null
  output_tokens: number | null
  total_tokens: number | null
  total_cost: number | null
  currency: string
  created_at: string
}

interface Evaluation {
  id: string
  llm_request_id: string
  metric_name: string
  score: number | null
  verdict: string
  created_at: string
}

interface DashboardRequest {
  request: LLMRequest
  trace: Trace
  span: Span
}

interface DashboardData {
  traces: Trace[]
  requests: DashboardRequest[]
  evaluations: Evaluation[]
}

type DateRange = '1' | '7' | '30'

function getErrorMessage(error: unknown) {
  if (axios.isAxiosError(error)) {
    return error.response?.data?.detail || 'Unable to load dashboard data.'
  }

  return 'An unexpected error occurred.'
}

function formatDuration(duration: number | null) {
  if (duration === null) return '—'
  if (duration < 1000) return `${duration} ms`
  return `${(duration / 1000).toFixed(2)} s`
}

function formatNumber(value: number) {
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 0,
  }).format(value)
}

function formatCost(requests: DashboardRequest[]) {
  const totals = new Map<string, number>()

  requests.forEach(({ request }) => {
    if (request.total_cost === null) return

    const currency = request.currency || 'USD'
    totals.set(
      currency,
      (totals.get(currency) || 0) + Number(request.total_cost),
    )
  })

  if (totals.size === 0) return '—'

  return Array.from(totals.entries())
    .map(([currency, amount]) => {
      try {
        return new Intl.NumberFormat('en-US', {
          style: 'currency',
          currency,
          maximumFractionDigits: 4,
        }).format(amount)
      } catch {
        return `${amount.toFixed(4)} ${currency}`
      }
    })
    .join(' / ')
}

function App() {
  const [activePage, setActivePage] = useState('Overview')
  const [projects, setProjects] = useState<Project[]>([])
  const [selectedProjectId, setSelectedProjectId] = useState('')
  const [dateRange, setDateRange] = useState<DateRange>('7')

  const [dashboard, setDashboard] = useState<DashboardData>({
    traces: [],
    requests: [],
    evaluations: [],
  })

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)

  const fetchDashboard = useCallback(async () => {
    try {
      setLoading(true)
      setError('')

      const projectsResponse = await api.get<Project[]>('/projects')
      const projectList = projectsResponse.data

      setProjects(projectList)

      const projectGroups = await Promise.all(
        projectList.map(async (project) => {
          const tracesResponse = await api.get<Omit<Trace, 'project_name'>[]>(
            `/projects/${project.id}/traces`,
            { params: { limit: 100, offset: 0 } },
          )

          const traces: Trace[] = tracesResponse.data.map((trace) => ({
            ...trace,
            project_name: project.name,
          }))

          const traceGroups = await Promise.all(
            traces.map(async (trace) => {
              const spansResponse = await api.get<Span[]>(
                `/projects/${project.id}/traces/${trace.id}/spans`,
                { params: { limit: 100, offset: 0 } },
              )

              const llmSpans = spansResponse.data.filter(
                (span) => span.span_type === 'llm',
              )

              const spanGroups = await Promise.all(
                llmSpans.map(async (span) => {
                  try {
                    const requestResponse = await api.get<LLMRequest>(
                      `/projects/${project.id}/traces/${trace.id}/spans/${span.id}/llm-request`,
                    )

                    const request = requestResponse.data

                    let evaluations: Evaluation[] = []

                    try {
                      const evaluationResponse = await api.get<Evaluation[]>(
                        `/projects/${project.id}/traces/${trace.id}/spans/${span.id}/llm-requests/${request.id}/evaluations`,
                      )

                      evaluations = evaluationResponse.data
                    } catch (evaluationError: unknown) {
                      if (
                        !axios.isAxiosError(evaluationError) ||
                        evaluationError.response?.status !== 404
                      ) {
                        throw evaluationError
                      }
                    }

                    return {
                      dashboardRequest: {
                        request,
                        trace,
                        span,
                      } as DashboardRequest,
                      evaluations,
                    }
                  } catch (requestError: unknown) {
                    // A span without an LLM request is not counted as a request.
                    if (
                      axios.isAxiosError(requestError) &&
                      requestError.response?.status === 404
                    ) {
                      return {
                        dashboardRequest: null,
                        evaluations: [],
                      }
                    }

                    throw requestError
                  }
                }),
              )

              return {
                trace,
                spanGroups,
              }
            }),
          )

          return traceGroups
        }),
      )

      const allTraces: Trace[] = []
      const allRequests: DashboardRequest[] = []
      const allEvaluations: Evaluation[] = []

      projectGroups.forEach((traceGroups) => {
        traceGroups.forEach(({ trace, spanGroups }) => {
          allTraces.push(trace)

          spanGroups.forEach(({ dashboardRequest, evaluations }) => {
            if (dashboardRequest) {
              allRequests.push(dashboardRequest)
            }

            allEvaluations.push(...evaluations)
          })
        })
      })

      setDashboard({
        traces: allTraces,
        requests: allRequests,
        evaluations: allEvaluations,
      })

      setLastUpdated(new Date())
    } catch (err: unknown) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchDashboard()
  }, [fetchDashboard])

  const filteredDashboard = useMemo(() => {
    const cutoff = new Date()
    cutoff.setDate(cutoff.getDate() - Number(dateRange))

    const projectTraces = dashboard.traces.filter(
      (trace) =>
        !selectedProjectId || trace.project_id === selectedProjectId,
    )

    const filteredTraces = projectTraces.filter(
      (trace) => new Date(trace.started_at) >= cutoff,
    )

    const traceIds = new Set(filteredTraces.map((trace) => trace.id))

    const filteredRequests = dashboard.requests.filter(({ trace }) =>
      traceIds.has(trace.id),
    )

    const requestIds = new Set(
      filteredRequests.map(({ request }) => request.id),
    )

    const filteredEvaluations = dashboard.evaluations.filter(
      (evaluation) =>
        requestIds.has(evaluation.llm_request_id) &&
        new Date(evaluation.created_at) >= cutoff,
    )

    return {
      traces: filteredTraces,
      requests: filteredRequests,
      evaluations: filteredEvaluations,
    }
  }, [dashboard, selectedProjectId, dateRange])

  const metrics = useMemo(() => {
    const requests = filteredDashboard.requests
    const evaluations = filteredDashboard.evaluations

    const durations = requests
      .map(({ span }) => span.duration_ms)
      .filter((value): value is number => value !== null)

    const averageLatency = durations.length
      ? durations.reduce((sum, value) => sum + value, 0) / durations.length
      : null

    const totalTokens = requests.reduce(
      (sum, { request }) => sum + (request.total_tokens ?? 0),
      0,
    )

    const passed = evaluations.filter(
      (evaluation) => evaluation.verdict.toLowerCase() === 'pass',
    ).length

    const passRate = evaluations.length
      ? (passed / evaluations.length) * 100
      : null

    const metricNames = ['relevance', 'faithfulness', 'correctness']

    const quality = metricNames.map((name) => {
      const matching = evaluations.filter(
        (evaluation) =>
          evaluation.metric_name.toLowerCase() === name &&
          evaluation.score !== null,
      )

      const average = matching.length
        ? matching.reduce((sum, item) => sum + (item.score ?? 0), 0) /
          matching.length
        : null

      return {
        label: name,
        value: average,
      }
    })

    return {
      totalRequests: requests.length,
      averageLatency,
      totalTokens,
      totalCost: formatCost(requests),
      passRate,
      quality,
    }
  }, [filteredDashboard])

  const chartData = useMemo(() => {
    const bucketCount = 12
    const now = Date.now()
    const rangeMs = Number(dateRange) * 24 * 60 * 60 * 1000
    const bucketSize = rangeMs / bucketCount

    const buckets = Array.from({ length: bucketCount }, (_, index) => ({
      label: index,
      count: 0,
    }))

    filteredDashboard.requests.forEach(({ request }) => {
      const timestamp = new Date(request.created_at).getTime()
      const age = now - timestamp

      if (age < 0 || age > rangeMs) return

      const index = Math.min(
        bucketCount - 1,
        Math.floor((rangeMs - age) / bucketSize),
      )

      buckets[index].count += 1
    })

    const maxCount = Math.max(...buckets.map((bucket) => bucket.count), 1)

    return buckets.map((bucket) => ({
      ...bucket,
      height: Math.max((bucket.count / maxCount) * 100, bucket.count ? 5 : 0),
    }))
  }, [filteredDashboard, dateRange])

  const recentTraces = useMemo(() => {
    return [...filteredDashboard.traces]
      .sort(
        (a, b) =>
          new Date(b.started_at).getTime() -
          new Date(a.started_at).getTime(),
      )
      .slice(0, 5)
      .map((trace) => {
        const traceRequests = filteredDashboard.requests.filter(
          ({ trace: requestTrace }) => requestTrace.id === trace.id,
        )

        const models = Array.from(
          new Set(traceRequests.map(({ request }) => request.model_name)),
        )

        const tokens = traceRequests.reduce(
          (sum, { request }) => sum + (request.total_tokens ?? 0),
          0,
        )

        return {
          ...trace,
          model: models.length ? models.join(', ') : '—',
          tokens,
        }
      })
  }, [filteredDashboard])

  const selectedProjectName = selectedProjectId
    ? projects.find((project) => project.id === selectedProjectId)?.name
    : 'All Projects'

  return (
    <div className="min-h-screen bg-[#090b10] text-gray-200">
      <aside className="fixed inset-y-0 left-0 z-10 flex w-64 flex-col border-r border-white/[0.07] bg-[#0d1017]">
        <div className="flex h-20 items-center gap-3 border-b border-white/[0.07] px-6">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500 text-lg font-bold text-white">
            L
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-white">
              LLM Sentinel
            </h1>
            <p className="text-[11px] text-gray-500">
              Observability Platform
            </p>
          </div>
        </div>

        <div className="px-4 pt-7">
          <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-gray-600">
            Workspace
          </p>

          <div className="mb-7 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-3">
            <p className="text-xs text-gray-500">Current project</p>
            <select
              value={selectedProjectId}
              onChange={(event) => setSelectedProjectId(event.target.value)}
              className="mt-2 w-full cursor-pointer bg-transparent text-sm font-medium text-white outline-none"
            >
              <option value="" className="bg-[#11151e]">
                All Projects
              </option>
              {projects.map((project) => (
                <option
                  key={project.id}
                  value={project.id}
                  className="bg-[#11151e]"
                >
                  {project.name}
                </option>
              ))}
            </select>
          </div>

          <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-gray-600">
            Monitoring
          </p>

          <nav className="space-y-1">
            {navigation.map((item) => (
              <button
                key={item.name}
                onClick={() => setActivePage(item.name)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition ${
                  activePage === item.name
                    ? 'bg-indigo-500/15 font-medium text-indigo-300'
                    : 'text-gray-400 hover:bg-white/[0.05] hover:text-white'
                }`}
              >
                <span className="w-5 text-center text-base">
                  {item.icon}
                </span>
                {item.name}
                {item.name === 'Traces' && (
                  <span className="ml-auto rounded-md bg-white/[0.07] px-2 py-0.5 text-[10px] text-gray-400">
                    {dashboard.traces.length}
                  </span>
                )}
              </button>
            ))}
          </nav>
        </div>

        <div className="mt-auto border-t border-white/[0.07] p-4">
          <div className="flex items-center gap-3 rounded-lg px-2 py-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-500/20 text-sm font-semibold text-indigo-300">
              H
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-white">
                Workspace Admin
              </p>
              <p className="text-xs text-gray-500">
                Personal workspace
              </p>
            </div>
          </div>
        </div>
      </aside>

      <main className="ml-64 min-h-screen">
        <header className="flex h-20 items-center justify-between border-b border-white/[0.07] px-9">
          <div>
            <p className="text-xs text-gray-500">
              Workspace / {activePage}
            </p>
            <h2 className="mt-1 text-lg font-semibold text-white">
              {activePage}
            </h2>
          </div>

          <div className="flex items-center gap-4">
            {activePage === 'Overview' && (
              <>
                <span className="hidden text-xs text-gray-500 sm:block">
                  {lastUpdated
                    ? `Updated ${lastUpdated.toLocaleTimeString()}`
                    : 'Not updated yet'}
                </span>
                <button
                  onClick={fetchDashboard}
                  disabled={loading}
                  className="rounded-lg border border-white/10 px-3 py-2 text-xs text-gray-300 transition hover:bg-white/5 disabled:opacity-50"
                >
                  {loading ? 'Loading...' : '↻ Refresh'}
                </button>
              </>
            )}

            <div className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-sm">
              H
            </div>
          </div>
        </header>

        {activePage === 'Projects' ? (
          <ProjectsPage />
        ) : activePage === 'Traces' ? (
          <TracesPage />
        ) : activePage === 'Evaluations' ? (
          <EvaluationsPage />
        ) : (
          <div className="mx-auto max-w-[1500px] p-9">
            <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="text-2xl font-semibold tracking-tight text-white">
                  Application Overview
                </h2>
                <p className="mt-1 text-sm text-gray-500">
                  Monitor your LLM application performance and usage.
                </p>
                <p className="mt-1 text-xs text-indigo-300">
                  {selectedProjectName}
                </p>
              </div>

              <select
                value={dateRange}
                onChange={(event) =>
                  setDateRange(event.target.value as DateRange)
                }
                className="rounded-lg border border-white/10 bg-[#11151e] px-4 py-2.5 text-xs text-gray-300 outline-none"
              >
                <option value="1">Last 24 hours</option>
                <option value="7">Last 7 days</option>
                <option value="30">Last 30 days</option>
              </select>
            </div>

            {error && (
              <div className="mb-6 rounded-xl border border-red-500/20 bg-red-500/5 p-5">
                <p className="text-sm text-red-400">{error}</p>
                <button
                  onClick={fetchDashboard}
                  className="mt-3 text-xs text-gray-300 underline"
                >
                  Try again
                </button>
              </div>
            )}

            {loading && (
              <div className="mb-6 rounded-xl border border-white/[0.07] bg-[#10141d] p-4 text-sm text-gray-400">
                Loading dashboard data...
              </div>
            )}

            <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {[
                {
                  label: 'Total Requests',
                  value: loading ? '—' : formatNumber(metrics.totalRequests),
                  icon: '↗',
                },
                {
                  label: 'Average Latency',
                  value: loading
                    ? '—'
                    : formatDuration(
                        metrics.averageLatency === null
                          ? null
                          : Math.round(metrics.averageLatency),
                      ),
                  icon: '◷',
                },
                {
                  label: 'Total Tokens',
                  value: loading ? '—' : formatNumber(metrics.totalTokens),
                  icon: '◈',
                },
                {
                  label: 'Total Cost',
                  value: loading ? '—' : metrics.totalCost,
                  icon: '$',
                },
              ].map((metric) => (
                <div
                  key={metric.label}
                  className="rounded-xl border border-white/[0.07] bg-[#10141d] p-5"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-sm text-gray-500">{metric.label}</p>
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/10 text-sm text-indigo-300">
                      {metric.icon}
                    </span>
                  </div>
                  <p className="mt-4 break-words text-2xl font-semibold tracking-tight text-white">
                    {metric.value}
                  </p>
                  <p className="mt-2 text-[11px] text-gray-600">
                    Based on recorded data
                  </p>
                </div>
              ))}
            </section>

            <section className="mt-6 grid grid-cols-1 gap-5 xl:grid-cols-3">
              <div className="rounded-xl border border-white/[0.07] bg-[#10141d] p-6 xl:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-white">
                      Request Volume
                    </h3>
                    <p className="mt-1 text-xs text-gray-500">
                      Recorded LLM requests over the selected period
                    </p>
                  </div>
                  <span className="rounded-md bg-indigo-500/10 px-2.5 py-1 text-xs text-indigo-300">
                    {metrics.totalRequests} requests
                  </span>
                </div>

                <div className="mt-8 flex h-48 items-end gap-2 border-b border-white/[0.08] px-1">
                  {chartData.map((bar, index) => (
                    <div
                      key={index}
                      title={`${bar.count} requests`}
                      className="group flex h-full flex-1 items-end"
                    >
                      <div
                        style={{ height: `${bar.height}%` }}
                        className="w-full rounded-t-sm bg-indigo-500/70 transition-colors group-hover:bg-indigo-400"
                      />
                    </div>
                  ))}
                </div>

                <div className="mt-3 flex justify-between text-[10px] text-gray-600">
                  <span>Start</span>
                  <span>Middle</span>
                  <span>Now</span>
                </div>
              </div>

              <div className="rounded-xl border border-white/[0.07] bg-[#10141d] p-6">
                <h3 className="font-semibold text-white">
                  Evaluation Quality
                </h3>
                <p className="mt-1 text-xs text-gray-500">
                  Actual evaluation results
                </p>

                <div className="my-8 flex justify-center">
                  <div className="flex h-36 w-36 items-center justify-center rounded-full border-[12px] border-emerald-400/80 shadow-[0_0_35px_rgba(52,211,153,0.08)]">
                    <div className="text-center">
                      <p className="text-3xl font-semibold text-white">
                        {metrics.passRate === null
                          ? '—'
                          : `${metrics.passRate.toFixed(1)}%`}
                      </p>
                      <p className="text-[10px] text-gray-500">
                        Pass rate
                      </p>
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  {metrics.quality.map((item) => (
                    <div key={item.label}>
                      <div className="mb-1.5 flex justify-between text-xs">
                        <span className="capitalize text-gray-400">
                          {item.label}
                        </span>
                        <span className="text-gray-300">
                          {item.value === null
                            ? '—'
                            : `${(item.value * 100).toFixed(1)}%`}
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
                        <div
                          style={{
                            width: `${(item.value ?? 0) * 100}%`,
                          }}
                          className="h-full rounded-full bg-emerald-400"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            <section className="mt-6 overflow-hidden rounded-xl border border-white/[0.07] bg-[#10141d]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] px-6 py-5">
                <div>
                  <h3 className="font-semibold text-white">
                    Recent Traces
                  </h3>
                  <p className="mt-1 text-xs text-gray-500">
                    Latest trace executions for the selected project and period
                  </p>
                </div>
                <button
                  onClick={() => setActivePage('Traces')}
                  className="rounded-lg border border-white/10 px-3 py-2 text-xs text-gray-300 transition hover:bg-white/5"
                >
                  View all traces →
                </button>
              </div>

              {recentTraces.length === 0 && !loading ? (
                <div className="p-10 text-center">
                  <p className="font-medium text-white">No traces found</p>
                  <p className="mt-2 text-sm text-gray-500">
                    Traces recorded during this period will appear here.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[700px] text-left">
                    <thead>
                      <tr className="border-b border-white/[0.06] text-[10px] uppercase tracking-wider text-gray-600">
                        <th className="px-6 py-4 font-medium">Trace ID</th>
                        <th className="px-6 py-4 font-medium">Name</th>
                        <th className="px-6 py-4 font-medium">Model</th>
                        <th className="px-6 py-4 font-medium">Duration</th>
                        <th className="px-6 py-4 font-medium">Tokens</th>
                        <th className="px-6 py-4 font-medium">Status</th>
                      </tr>
                    </thead>

                    <tbody>
                      {recentTraces.map((trace) => (
                        <tr
                          key={trace.id}
                          className="border-b border-white/[0.04] text-xs transition hover:bg-white/[0.025]"
                        >
                          <td className="px-6 py-4 font-mono text-indigo-300">
                            {trace.trace_id}
                          </td>
                          <td className="px-6 py-4 text-gray-200">
                            {trace.name}
                          </td>
                          <td className="max-w-[180px] truncate px-6 py-4 text-gray-400">
                            {trace.model}
                          </td>
                          <td className="px-6 py-4 text-gray-400">
                            {formatDuration(trace.duration_ms)}
                          </td>
                          <td className="px-6 py-4 text-gray-400">
                            {formatNumber(trace.tokens)}
                          </td>
                          <td className="px-6 py-4">
                            <span
                              className={`rounded-full px-2.5 py-1 text-[10px] ${
                                trace.status === 'completed'
                                  ? 'bg-emerald-500/10 text-emerald-400'
                                  : trace.status === 'pending'
                                    ? 'bg-amber-500/10 text-amber-400'
                                    : 'bg-red-500/10 text-red-400'
                              }`}
                            >
                              {trace.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <footer className="mt-8 flex flex-wrap justify-between gap-2 text-[11px] text-gray-600">
              <span>LLM Sentinel · LLM Observability Platform</span>
              <span>
                Latest 100 traces per project · {selectedProjectName}
              </span>
            </footer>
          </div>
        )}
      </main>
    </div>
  )
}

export default App
