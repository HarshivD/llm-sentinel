import { useEffect, useState } from 'react'
import axios from 'axios'
import api from '../lib/api'

interface Project {
  id: string
  name: string
}

interface Trace {
  id: string
  name: string
}

interface Span {
  id: string
  name: string
  span_type: string
}

interface LLMRequest {
  id: string
  model_name: string
  provider: string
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
  project_name: string
  trace_name: string
  span_name: string
  model_name: string
  provider: string
}

function EvaluationsPage() {
  const [evaluations, setEvaluations] = useState<Evaluation[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const fetchEvaluations = async () => {
      try {
        setLoading(true)
        setError('')

        const projectsResponse = await api.get<Project[]>('/projects')
        const projects = projectsResponse.data

        const evaluationGroups = await Promise.all(
          projects.map(async (project) => {
            const tracesResponse = await api.get<Trace[]>(
              `/projects/${project.id}/traces`,
              { params: { limit: 100, offset: 0 } },
            )

            const traceGroups = await Promise.all(
              tracesResponse.data.map(async (trace) => {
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

                      const llmRequest = requestResponse.data

                      const evaluationsResponse = await api.get<
                        Omit<Evaluation, 'project_name' | 'trace_name' | 'span_name' | 'model_name' | 'provider'>[]
                      >(
                        `/projects/${project.id}/traces/${trace.id}/spans/${span.id}/llm-requests/${llmRequest.id}/evaluations`,
                      )

                      return evaluationsResponse.data.map((evaluation) => ({
                        ...evaluation,
                        project_name: project.name,
                        trace_name: trace.name,
                        span_name: span.name,
                        model_name: llmRequest.model_name,
                        provider: llmRequest.provider,
                      }))
                    } catch (err: unknown) {
                      // An LLM span without a recorded request has no evaluations.
                      if (
                        axios.isAxiosError(err) &&
                        err.response?.status === 404
                      ) {
                        return []
                      }

                      throw err
                    }
                  }),
                )

                return spanGroups.flat()
              }),
            )

            return traceGroups.flat()
          }),
        )

        setEvaluations(evaluationGroups.flat())
      } catch (err: unknown) {
        if (axios.isAxiosError(err)) {
          setError(
            err.response?.data?.detail ||
            'Unable to load evaluations. Please try again.',
          )
        } else {
          setError('An unexpected error occurred.')
        }
      } finally {
        setLoading(false)
      }
    }

    fetchEvaluations()
  }, [])

  const passedCount = evaluations.filter(
    (evaluation) => evaluation.verdict.toLowerCase() === 'pass',
  ).length

  const averageScore = evaluations.filter(
    (evaluation) => evaluation.score !== null,
  )

  const average = averageScore.length
    ? averageScore.reduce((sum, item) => sum + item.score!, 0) /
      averageScore.length
    : null

  return (
    <div className="mx-auto max-w-[1500px] p-9">
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-white">
            Evaluations
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            Monitor the quality of your LLM responses.
          </p>
        </div>

        <button
          onClick={() => window.location.reload()}
          disabled={loading}
          className="rounded-lg border border-white/10 px-4 py-2.5 text-xs text-gray-300 transition hover:bg-white/5 disabled:opacity-50"
        >
          ↻ Refresh
        </button>
      </div>

      {error && (
        <div className="mb-5 rounded-xl border border-red-500/20 bg-red-500/5 p-4">
          <p className="text-sm text-red-400">{error}</p>
        </div>
      )}

      <section className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-white/[0.07] bg-[#10141d] p-5">
          <p className="text-sm text-gray-500">Total Evaluations</p>
          <p className="mt-3 text-3xl font-semibold text-white">
            {loading ? '—' : evaluations.length}
          </p>
        </div>

        <div className="rounded-xl border border-white/[0.07] bg-[#10141d] p-5">
          <p className="text-sm text-gray-500">Passed Evaluations</p>
          <p className="mt-3 text-3xl font-semibold text-emerald-400">
            {loading ? '—' : passedCount}
          </p>
        </div>

        <div className="rounded-xl border border-white/[0.07] bg-[#10141d] p-5">
          <p className="text-sm text-gray-500">Average Score</p>
          <p className="mt-3 text-3xl font-semibold text-indigo-300">
            {loading
              ? '—'
              : average === null
                ? '—'
                : `${(average * 100).toFixed(1)}%`}
          </p>
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-white/[0.07] bg-[#10141d]">
        <div className="border-b border-white/[0.07] px-6 py-5">
          <h3 className="font-semibold text-white">Evaluation Records</h3>
          <p className="mt-1 text-xs text-gray-500">
            Evaluation results across your projects
          </p>
        </div>

        {loading ? (
          <div className="p-10 text-center text-sm text-gray-400">
            Loading evaluations...
          </div>
        ) : !error && evaluations.length === 0 ? (
          <div className="p-10 text-center">
            <p className="font-medium text-white">No evaluations found</p>
            <p className="mt-2 text-sm text-gray-500">
              Evaluation results will appear here once your LLM requests have
              been evaluated.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1000px] text-left">
              <thead>
                <tr className="border-b border-white/[0.06] text-[10px] uppercase tracking-wider text-gray-600">
                  <th className="px-6 py-4 font-medium">Metric</th>
                  <th className="px-6 py-4 font-medium">Project / Trace</th>
                  <th className="px-6 py-4 font-medium">Model</th>
                  <th className="px-6 py-4 font-medium">Score</th>
                  <th className="px-6 py-4 font-medium">Verdict</th>
                  <th className="px-6 py-4 font-medium">Evaluator</th>
                  <th className="px-6 py-4 font-medium">Date</th>
                </tr>
              </thead>

              <tbody>
                {evaluations.map((evaluation) => (
                  <tr
                    key={evaluation.id}
                    className="border-b border-white/[0.04] text-xs transition hover:bg-white/[0.025]"
                  >
                    <td className="px-6 py-4">
                      <p className="font-medium capitalize text-white">
                        {evaluation.metric_name}
                      </p>
                      <p className="mt-1 text-[10px] text-gray-600">
                        {evaluation.evaluation_method}
                      </p>
                    </td>

                    <td className="px-6 py-4">
                      <p className="text-gray-200">
                        {evaluation.project_name}
                      </p>
                      <p className="mt-1 text-gray-500">
                        {evaluation.trace_name}
                      </p>
                      <p className="mt-1 text-[10px] text-gray-600">
                        {evaluation.span_name}
                      </p>
                    </td>

                    <td className="px-6 py-4">
                      <p className="text-gray-300">
                        {evaluation.model_name}
                      </p>
                      <p className="mt-1 text-gray-600">
                        {evaluation.provider}
                      </p>
                    </td>

                    <td className="px-6 py-4 font-medium text-indigo-300">
                      {evaluation.score === null
                        ? '—'
                        : `${(evaluation.score * 100).toFixed(1)}%`}
                    </td>

                    <td className="px-6 py-4">
                      <span
                        className={`rounded-full px-2.5 py-1 text-[10px] ${
                          evaluation.verdict.toLowerCase() === 'pass'
                            ? 'bg-emerald-500/10 text-emerald-400'
                            : 'bg-red-500/10 text-red-400'
                        }`}
                      >
                        {evaluation.verdict}
                      </span>
                    </td>

                    <td className="px-6 py-4 text-gray-400">
                      {evaluation.evaluator_model || '—'}
                    </td>

                    <td className="px-6 py-4 text-gray-500">
                      {new Date(evaluation.created_at).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="border-t border-white/[0.06] px-6 py-4">
              <p className="text-xs text-gray-500">
                Showing {evaluations.length} evaluation records
              </p>
            </div>
          </div>
        )}
      </section>

      {evaluations.some((evaluation) => evaluation.reason) && (
        <section className="mt-6 rounded-xl border border-white/[0.07] bg-[#10141d] p-6">
          <h3 className="mb-4 font-semibold text-white">
            Evaluation Reasoning
          </h3>

          <div className="space-y-4">
            {evaluations
              .filter((evaluation) => evaluation.reason)
              .map((evaluation) => (
                <div key={evaluation.id}>
                  <p className="text-xs font-medium capitalize text-indigo-300">
                    {evaluation.metric_name} · {evaluation.trace_name}
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-gray-400">
                    {evaluation.reason}
                  </p>
                </div>
              ))}
          </div>
        </section>
      )}
    </div>
  )
}

export default EvaluationsPage
