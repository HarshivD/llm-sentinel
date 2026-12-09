import { useEffect, useState } from 'react'
import axios from 'axios'
import api from '../lib/api'

interface Project {
  id: string
  user_id: string
  name: string
  description: string | null
  created_at: string
}

function ProjectsPage() {
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const fetchProjects = async () => {
    try {
      setLoading(true)
      setError('')

      const response = await api.get<Project[]>('/projects')
      setProjects(response.data)
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) {
        setError(
          err.response?.data?.detail ||
          'Unable to load projects. Please try again.'
        )
      } else {
        setError('An unexpected error occurred.')
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchProjects()
  }, [])

  return (
    <div className="mx-auto max-w-[1500px] p-9">
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-white">
            Projects
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            Manage and monitor your LLM applications.
          </p>
        </div>

        <button
          onClick={fetchProjects}
          disabled={loading}
          className="rounded-lg border border-white/10 px-4 py-2.5 text-xs text-gray-300 transition hover:bg-white/5 disabled:opacity-50"
        >
          ↻ Refresh
        </button>
      </div>

      {loading && (
        <div className="rounded-xl border border-white/[0.07] bg-[#10141d] p-8 text-center text-sm text-gray-400">
          Loading projects...
        </div>
      )}

      {!loading && error && (
        <div className="rounded-xl border border-red-500/20 bg-red-500/5 p-6">
          <p className="text-sm text-red-400">{error}</p>
          <button
            onClick={fetchProjects}
            className="mt-3 text-xs text-gray-300 underline"
          >
            Try again
          </button>
        </div>
      )}

      {!loading && !error && projects.length === 0 && (
        <div className="rounded-xl border border-white/[0.07] bg-[#10141d] p-10 text-center">
          <p className="text-white font-medium">No projects found</p>
          <p className="mt-2 text-sm text-gray-500">
            Create a project through the API to see it here.
          </p>
        </div>
      )}

      {!loading && !error && projects.length > 0 && (
        <>
          <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <div className="rounded-xl border border-white/[0.07] bg-[#10141d] p-5">
              <p className="text-sm text-gray-500">Total Projects</p>
              <p className="mt-3 text-3xl font-semibold text-white">
                {projects.length}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {projects.map((project) => (
              <div
                key={project.id}
                className="rounded-xl border border-white/[0.07] bg-[#10141d] p-6 transition hover:border-indigo-500/40"
              >
                <div className="flex items-start justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/15 text-lg text-indigo-300">
                    ▣
                  </div>
                  <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-[10px] text-emerald-400">
                    Active
                  </span>
                </div>

                <h3 className="mt-5 text-lg font-semibold text-white">
                  {project.name}
                </h3>

                <p className="mt-2 min-h-10 text-sm text-gray-500">
                  {project.description || 'No description provided.'}
                </p>

                <div className="mt-5 border-t border-white/[0.07] pt-4">
                  <p className="text-[10px] uppercase tracking-wider text-gray-600">
                    Created
                  </p>
                  <p className="mt-1 text-xs text-gray-400">
                    {new Date(project.created_at).toLocaleDateString()}
                  </p>
                </div>

                <p className="mt-3 break-all font-mono text-[10px] text-gray-600">
                  ID: {project.id}
                </p>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

export default ProjectsPage
