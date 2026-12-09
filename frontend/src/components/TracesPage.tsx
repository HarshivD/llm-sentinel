import { Fragment, useEffect, useState } from 'react'
import axios from 'axios'
import api from '../lib/api'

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
}

interface Span {
  id: string
  trace_record_id: string
  span_id: string
  parent_span_id: string | null
  name: string
  span_type: string
  status: string
  started_at: string
  ended_at: string | null
  duration_ms: number | null
  created_at: string
}

interface LLMRequest {
  id: string
  span_record_id: string
  provider: string
  model_name: string
  input_tokens: number | null
  output_tokens: number | null
  total_tokens: number | null
  input_cost: number | null
  output_cost: number | null
  total_cost: number | null
  currency: string
  created_at: string
}

interface Evaluation {
  id: string
  llm_request_id: string
  evaluation_method: string
  metric_name: string
  score: number | null
  verdict: string
  reason: string | null
  evaluator_model: string | null
  created_at: string
}

interface SpanDetails {
  span: Span
  llmRequest: LLMRequest | null
  evaluations: Evaluation[]
}

function TracesPage() {
  const [projects, setProjects] = useState<Project[]>([])
  const [selectedProjectId, setSelectedProjectId] = useState('')
  const [traces, setTraces] = useState<Trace[]>([])

  const [loadingProjects, setLoadingProjects] = useState(true)
  const [loadingTraces, setLoadingTraces] = useState(false)
  const [error, setError] = useState('')

  const [selectedTraceId, setSelectedTraceId] = useState<string | null>(null)
  const [spanDetails, setSpanDetails] = useState<SpanDetails[]>([])
  const [loadingDetails, setLoadingDetails] = useState(false)
  const [detailError, setDetailError] = useState('')
  const [expandedSpanIds, setExpandedSpanIds] = useState<Set<string>>(new Set())

  useEffect(() => {
    const fetchProjects = async () => {
      try {
        const response = await api.get<Project[]>('/projects')
        setProjects(response.data)

        if (response.data.length > 0) {
          setSelectedProjectId(response.data[0].id)
        }
      } catch (err: unknown) {
        if (axios.isAxiosError(err)) {
          setError(err.response?.data?.detail || 'Unable to load projects.')
        } else {
          setError('An unexpected error occurred.')
        }
      } finally {
        setLoadingProjects(false)
      }
    }

    fetchProjects()
  }, [])

  const fetchTraces = async () => {
    if (!selectedProjectId) return

    try {
      setLoadingTraces(true)
      setError('')
      setSelectedTraceId(null)
      setSpanDetails([])

      const response = await api.get<Trace[]>(
        `/projects/${selectedProjectId}/traces`,
        {
          params: {
            limit: 20,
            offset: 0,
          },
        },
      )

      setTraces(response.data)
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) {
        setError(err.response?.data?.detail || 'Unable to load traces.')
      } else {
        setError('An unexpected error occurred.')
      }
    } finally {
      setLoadingTraces(false)
    }
  }

  useEffect(() => {
    fetchTraces()
  }, [selectedProjectId])

  const fetchTraceDetails = async (trace: Trace) => {
    try {
      setLoadingDetails(true)
      setDetailError('')
      setSpanDetails([])
      setExpandedSpanIds(new Set())

      const spansResponse = await api.get<Span[]>(
        `/projects/${trace.project_id}/traces/${trace.id}/spans`,
        {
          params: {
            limit: 100,
            offset: 0,
          },
        },
      )

      const details = await Promise.all(
        spansResponse.data.map(async (span): Promise<SpanDetails> => {
          if (span.span_type !== 'llm') {
            return {
              span,
              llmRequest: null,
              evaluations: [],
            }
          }

          try {
            const requestResponse = await api.get<LLMRequest>(
              `/projects/${trace.project_id}/traces/${trace.id}/spans/${span.id}/llm-request`,
            )

            const llmRequest = requestResponse.data

            let evaluations: Evaluation[] = []

            try {
              const evaluationResponse = await api.get<Evaluation[]>(
                `/projects/${trace.project_id}/traces/${trace.id}/spans/${span.id}/llm-requests/${llmRequest.id}/evaluations`,
              )

              evaluations = evaluationResponse.data
            } catch (err: unknown) {
              if (!axios.isAxiosError(err) || err.response?.status !== 404) {
                throw err
              }
            }

            return {
              span,
              llmRequest,
              evaluations,
            }
          } catch (err: unknown) {
            if (axios.isAxiosError(err) && err.response?.status === 404) {
              return {
                span,
                llmRequest: null,
                evaluations: [],
              }
            }

            throw err
          }
        }),
      )

      setSpanDetails(details)
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) {
        setDetailError(
          err.response?.data?.detail || 'Unable to load trace details.',
        )
      } else {
        setDetailError('An unexpected error occurred while loading details.')
      }
    } finally {
      setLoadingDetails(false)
    }
  }

  const handleTraceClick = async (trace: Trace) => {
    if (selectedTraceId === trace.id) {
      setSelectedTraceId(null)
      setSpanDetails([])
      setDetailError('')
      return
    }

    setSelectedTraceId(trace.id)
    await fetchTraceDetails(trace)
  }

  const formatDuration = (duration: number | null) => {
    if (duration === null) return '—'
    if (duration < 1000) return `${duration.toFixed(2)} ms`
    return `${(duration / 1000).toFixed(2)} s`
  }

  const formatValue = (value: number | null) => {
    return value === null ? '—' : value.toLocaleString()
  }

  const formatCost = (value: number | string | null, currency: string) => {
    if (value === null || value === '') return '—'

    const numericValue = Number(value)

    if (!Number.isFinite(numericValue)) return '—'

    return `${currency} ${numericValue.toFixed(6)}`
  }

  const statusStyle = (status: string) => {
    if (status === 'completed' || status === 'passed') {
      return 'bg-emerald-500/10 text-emerald-400'
    }

    if (status === 'pending') {
      return 'bg-amber-500/10 text-amber-400'
    }

    if (status === 'failed') {
      return 'bg-red-500/10 text-red-400'
    }

    return 'bg-gray-500/10 text-gray-400'
  }

  return (
    <div className="mx-auto max-w-[1500px] p-9">
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-white">
            Traces
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            Inspect individual LLM application executions.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <select
            value={selectedProjectId}
            onChange={(event) => setSelectedProjectId(event.target.value)}
            disabled={loadingProjects || projects.length === 0}
            className="rounded-lg border border-white/10 bg-[#11151e] px-4 py-2.5 text-xs text-gray-300 outline-none"
          >
            {loadingProjects && <option>Loading projects...</option>}

            {!loadingProjects && projects.length === 0 && (
              <option value="">No projects available</option>
            )}

            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>

          <button
            onClick={fetchTraces}
            disabled={loadingTraces || !selectedProjectId}
            className="rounded-lg border border-white/10 px-4 py-2.5 text-xs text-gray-300 transition hover:bg-white/5 disabled:opacity-50"
          >
            ↻ Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-5 rounded-xl border border-red-500/20 bg-red-500/5 p-4">
          <p className="text-sm text-red-400">{error}</p>
        </div>
      )}

      <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-white/[0.07] bg-[#10141d] p-5">
          <p className="text-sm text-gray-500">Loaded Traces</p>
          <p className="mt-3 text-3xl font-semibold text-white">
            {traces.length}
          </p>
        </div>

        <div className="rounded-xl border border-white/[0.07] bg-[#10141d] p-5">
          <p className="text-sm text-gray-500">Completed Traces</p>
          <p className="mt-3 text-3xl font-semibold text-emerald-400">
            {traces.filter((trace) => trace.status === 'completed').length}
          </p>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-white/[0.07] bg-[#10141d]">
        <div className="border-b border-white/[0.07] px-6 py-5">
          <h3 className="font-semibold text-white">Trace Records</h3>
          <p className="mt-1 text-xs text-gray-500">
            Latest 20 traces for the selected project. Select a trace to inspect
            its spans and LLM activity.
          </p>
        </div>

        {loadingTraces ? (
          <div className="p-10 text-center text-sm text-gray-400">
            Loading traces...
          </div>
        ) : !error && traces.length === 0 ? (
          <div className="p-10 text-center">
            <p className="font-medium text-white">No traces found</p>
            <p className="mt-2 text-sm text-gray-500">
              Traces ingested for this project will appear here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[750px] text-left">
              <thead>
                <tr className="border-b border-white/[0.06] text-[10px] uppercase tracking-wider text-gray-600">
                  <th className="px-6 py-4 font-medium">Trace ID</th>
                  <th className="px-6 py-4 font-medium">Name</th>
                  <th className="px-6 py-4 font-medium">Started At</th>
                  <th className="px-6 py-4 font-medium">Duration</th>
                  <th className="px-6 py-4 font-medium">Status</th>
                  <th className="px-6 py-4 font-medium">Details</th>
                </tr>
              </thead>

              <tbody>
                {traces.map((trace) => {
                  const isSelected = selectedTraceId === trace.id

                  return (
                    <Fragment key={trace.id}>
                      <tr
                        key={trace.id}
                        onClick={() => handleTraceClick(trace)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault()
                            handleTraceClick(trace)
                          }
                        }}
                        className={`cursor-pointer border-b border-white/[0.04] text-xs transition hover:bg-indigo-500/[0.06] ${
                          isSelected ? 'bg-indigo-500/[0.06]' : ''
                        }`}
                      >
                        <td className="px-6 py-4 font-mono text-indigo-300">
                          {trace.trace_id}
                        </td>

                        <td className="px-6 py-4 text-gray-200">
                          {trace.name}
                        </td>

                        <td className="px-6 py-4 text-gray-400">
                          {new Date(trace.started_at).toLocaleString()}
                        </td>

                        <td className="px-6 py-4 text-gray-400">
                          {formatDuration(trace.duration_ms)}
                        </td>

                        <td className="px-6 py-4">
                          <span
                            className={`rounded-full px-2.5 py-1 text-[10px] ${statusStyle(trace.status)}`}
                          >
                            {trace.status}
                          </span>
                        </td>

                        <td className="px-6 py-4 text-indigo-300">
                          {isSelected ? '− Hide' : '+ Inspect'}
                        </td>
                      </tr>

                      {isSelected && (
                        <tr key={`${trace.id}-details`}>
                          <td colSpan={6} className="bg-[#0b0f17] p-6">
                            <div className="fixed inset-0 z-50 overflow-y-auto bg-black/80 p-4 backdrop-blur-sm md:p-8">
                              <div className="mx-auto max-w-5xl rounded-2xl border border-white/10 bg-[#0b0f17] p-6 shadow-2xl md:p-8">
                              <div className="mb-6 flex items-start justify-between gap-4">
                                <div>
                                  <h3 className="text-xl font-semibold text-white">
                                    Trace Details
                                  </h3>
                                  <p className="mt-1 text-xs text-gray-500">
                                  Detailed execution records for{' '}
                                  <span className="font-mono text-indigo-300">
                                    {trace.trace_id}
                                  </span>
                                </p>
                                </div>

                                <button
                                  onClick={() => {
                                    setSelectedTraceId(null)
                                    setSpanDetails([])
                                  }}
                                  className="rounded-lg border border-white/10 px-4 py-2 text-xs text-gray-300 transition hover:bg-white/10"
                                >
                                  ✕ Close
                                </button>
                              </div>

                              <div className="space-y-6">
                              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                                <div className="rounded-lg border border-white/[0.07] bg-[#10141d] p-4">
                                  <p className="text-[11px] text-gray-500">
                                    Trace Name
                                  </p>
                                  <p className="mt-2 text-sm text-white">
                                    {trace.name}
                                  </p>
                                </div>

                                <div className="rounded-lg border border-white/[0.07] bg-[#10141d] p-4">
                                  <p className="text-[11px] text-gray-500">
                                    Started At
                                  </p>
                                  <p className="mt-2 text-sm text-white">
                                    {new Date(trace.started_at).toLocaleString()}
                                  </p>
                                </div>

                                <div className="rounded-lg border border-white/[0.07] bg-[#10141d] p-4">
                                  <p className="text-[11px] text-gray-500">
                                    Ended At
                                  </p>
                                  <p className="mt-2 text-sm text-white">
                                    {trace.ended_at
                                      ? new Date(trace.ended_at).toLocaleString()
                                      : 'Not finished'}
                                  </p>
                                </div>

                                <div className="rounded-lg border border-white/[0.07] bg-[#10141d] p-4">
                                  <p className="text-[11px] text-gray-500">
                                    Duration
                                  </p>
                                  <p className="mt-2 text-sm text-white">
                                    {formatDuration(trace.duration_ms)}
                                  </p>
                                </div>
                              </div>

                              {loadingDetails ? (
                                <div className="rounded-lg border border-white/[0.07] p-8 text-center text-sm text-gray-400">
                                  Loading spans and LLM activity...
                                </div>
                              ) : detailError ? (
                                <div className="rounded-lg border border-red-500/20 bg-red-500/5 p-4">
                                  <p className="text-sm text-red-400">
                                    {detailError}
                                  </p>
                                </div>
                              ) : spanDetails.length === 0 ? (
                                <div className="rounded-lg border border-white/[0.07] p-8 text-center">
                                  <p className="text-sm font-medium text-white">
                                    No spans found
                                  </p>
                                  <p className="mt-2 text-xs text-gray-500">
                                    This trace does not have any recorded spans
                                    yet.
                                  </p>
                                </div>
                              ) : (
                                <div>
                                  <div className="mb-4 flex items-center justify-between">
                                    <h4 className="font-semibold text-white">
                                      Span Records
                                    </h4>
                                    <span className="text-xs text-gray-500">
                                      {spanDetails.length} spans
                                    </span>
                                  </div>

                                  <div className="space-y-4">
                                    {spanDetails.map(
                                      ({ span, llmRequest, evaluations }, index) => (
                                        <div
                                          key={span.id}
                                          className="rounded-xl border border-white/[0.08] bg-[#10141d] p-5"
                                        >
                                          <div className="flex flex-wrap items-start justify-between gap-3">
                                            <div>
                                              <p className="text-[10px] uppercase tracking-wider text-gray-500">
                                                Span {index + 1} · {span.span_type}
                                              </p>
                                              <h5 className="mt-1 font-medium text-white">
                                                {span.name}
                                              </h5>
                                              <p className="mt-1 break-all font-mono text-[10px] text-gray-600">
                                                ID: {span.span_id}
                                              </p>
                                            </div>

                                            <span
                                              className={`rounded-full px-2.5 py-1 text-[10px] ${statusStyle(span.status)}`}
                                            >
                                              {span.status}
                                            </span>
                                          </div>

                                          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                                            <div>
                                              <p className="text-[10px] text-gray-500">
                                                Duration
                                              </p>
                                              <p className="mt-1 text-xs text-gray-200">
                                                {formatDuration(span.duration_ms)}
                                              </p>
                                            </div>

                                            <div>
                                              <p className="text-[10px] text-gray-500">
                                                Started At
                                              </p>
                                              <p className="mt-1 text-xs text-gray-200">
                                                {new Date(span.started_at).toLocaleString()}
                                              </p>
                                            </div>

                                            <div>
                                              <p className="text-[10px] text-gray-500">
                                                Parent Span
                                              </p>
                                              <p className="mt-1 break-all text-xs text-gray-400">
                                                {span.parent_span_id || 'Root span'}
                                              </p>
                                            </div>

                                            <div>
                                              <p className="text-[10px] text-gray-500">
                                                Ended At
                                              </p>
                                              <p className="mt-1 text-xs text-gray-200">
                                                {span.ended_at
                                                  ? new Date(span.ended_at).toLocaleString()
                                                  : 'Not finished'}
                                              </p>
                                            </div>
                                          </div>

                                          {llmRequest && (
                                            <>
                                              <button
                                                onClick={() => {
                                                  setExpandedSpanIds((current) => {
                                                    const next = new Set(current)
                                                    if (next.has(span.id)) {
                                                      next.delete(span.id)
                                                    } else {
                                                      next.add(span.id)
                                                    }
                                                    return next
                                                  })
                                                }}
                                                className="mt-5 flex w-full items-center justify-between rounded-lg border border-indigo-500/20 bg-indigo-500/[0.05] px-4 py-3 text-left transition hover:bg-indigo-500/10"
                                              >
                                                <span>
                                                  <span className="block text-sm font-medium text-indigo-300">
                                                    LLM Request · {llmRequest.model_name}
                                                  </span>
                                                  <span className="mt-1 block text-[10px] text-gray-500">
                                                    {llmRequest.provider} · {formatValue(llmRequest.total_tokens)} tokens
                                                  </span>
                                                </span>
                                                <span className="text-gray-400">
                                                  {expandedSpanIds.has(span.id) ? '− Collapse' : '+ Expand'}
                                                </span>
                                              </button>

                                              {expandedSpanIds.has(span.id) && (
                                            <div className="mt-4 border-t border-white/[0.07] pt-5">
                                              <h6 className="text-sm font-semibold text-indigo-300">
                                                LLM Request
                                              </h6>

                                              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                                                <div>
                                                  <p className="text-[10px] text-gray-500">
                                                    Provider
                                                  </p>
                                                  <p className="mt-1 text-xs text-white">
                                                    {llmRequest.provider}
                                                  </p>
                                                </div>

                                                <div>
                                                  <p className="text-[10px] text-gray-500">
                                                    Model
                                                  </p>
                                                  <p className="mt-1 text-xs text-white">
                                                    {llmRequest.model_name}
                                                  </p>
                                                </div>

                                                <div>
                                                  <p className="text-[10px] text-gray-500">
                                                    Input Tokens
                                                  </p>
                                                  <p className="mt-1 text-xs text-white">
                                                    {formatValue(llmRequest.input_tokens)}
                                                  </p>
                                                </div>

                                                <div>
                                                  <p className="text-[10px] text-gray-500">
                                                    Output Tokens
                                                  </p>
                                                  <p className="mt-1 text-xs text-white">
                                                    {formatValue(llmRequest.output_tokens)}
                                                  </p>
                                                </div>

                                                <div>
                                                  <p className="text-[10px] text-gray-500">
                                                    Total Tokens
                                                  </p>
                                                  <p className="mt-1 text-xs text-white">
                                                    {formatValue(llmRequest.total_tokens)}
                                                  </p>
                                                </div>

                                                <div>
                                                  <p className="text-[10px] text-gray-500">
                                                    Input Cost
                                                  </p>
                                                  <p className="mt-1 text-xs text-white">
                                                    {formatCost(llmRequest.input_cost, llmRequest.currency)}
                                                  </p>
                                                </div>

                                                <div>
                                                  <p className="text-[10px] text-gray-500">
                                                    Output Cost
                                                  </p>
                                                  <p className="mt-1 text-xs text-white">
                                                    {formatCost(llmRequest.output_cost, llmRequest.currency)}
                                                  </p>
                                                </div>

                                                <div>
                                                  <p className="text-[10px] text-gray-500">
                                                    Total Cost
                                                  </p>
                                                  <p className="mt-1 text-xs text-emerald-400">
                                                    {formatCost(llmRequest.total_cost, llmRequest.currency)}
                                                  </p>
                                                </div>
                                              </div>

                                              <div className="mt-5">
                                                <h6 className="text-sm font-semibold text-indigo-300">
                                                  Evaluations
                                                </h6>

                                                {evaluations.length === 0 ? (
                                                  <p className="mt-3 text-xs text-gray-500">
                                                    No evaluations recorded for this LLM request.
                                                  </p>
                                                ) : (
                                                  <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                                                    {evaluations.map((evaluation) => (
                                                      <div
                                                        key={evaluation.id}
                                                        className="rounded-lg border border-white/[0.07] bg-[#0b0f17] p-4"
                                                      >
                                                        <div className="flex items-center justify-between gap-2">
                                                          <p className="text-sm font-medium capitalize text-white">
                                                            {evaluation.metric_name}
                                                          </p>
                                                          <span
                                                            className={`rounded-full px-2 py-1 text-[10px] ${statusStyle(evaluation.verdict)}`}
                                                          >
                                                            {evaluation.verdict}
                                                          </span>
                                                        </div>

                                                        <p className="mt-3 text-2xl font-semibold text-indigo-300">
                                                          {evaluation.score === null
                                                            ? '—'
                                                            : `${(evaluation.score * 100).toFixed(1)}%`}
                                                        </p>

                                                        {evaluation.reason && (
                                                          <p className="mt-3 text-xs leading-5 text-gray-400">
                                                            {evaluation.reason}
                                                          </p>
                                                        )}

                                                        <p className="mt-3 text-[10px] text-gray-600">
                                                          Evaluator:{' '}
                                                          {evaluation.evaluator_model || 'Not specified'}
                                                        </p>
                                                      </div>
                                                    ))}
                                                  </div>
                                                )}
                                              </div>
                                            </div>
                                              )}
                                            </>
                                          )}

                                          {span.span_type === 'llm' && !llmRequest && (
                                            <p className="mt-4 border-t border-white/[0.07] pt-4 text-xs text-gray-500">
                                              No LLM request record is associated with this span.
                                            </p>
                                          )}
                                        </div>
                                      ),
                                    )}
                                  </div>
                                </div>
                              )}
                              </div>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="mt-4 text-[11px] text-gray-600">
        Showing up to 20 traces. Click any trace row to inspect its spans, LLM
        requests, token usage, costs, and evaluations.
      </p>
    </div>
  )
}

export default TracesPage
