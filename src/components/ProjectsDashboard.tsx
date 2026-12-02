import { CheckCircle2, Circle, Clock, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { Project, ProjectStatus, ProjectTask, TaskPriority, TaskStatus } from '../types';
import { formatCurrencyINR } from '../utils/commerce';
import { BLUEPRINT_LIMITS, sanitizeText } from '../utils/validation';

interface ProjectsDashboardProps {
  projects: Project[];
  tasks: ProjectTask[];
  onCreateProject: (input: {
    title: string;
    client: string;
    budget: number;
    dueDate: string;
  }) => void;
  onUpdateProjectStatus: (projectId: string, status: ProjectStatus) => void;
  onCreateTask: (input: {
    projectId: string;
    title: string;
    assignee: string;
    priority: TaskPriority;
  }) => void;
  onToggleTaskStatus: (taskId: string) => void;
  onDeleteTask: (taskId: string) => void;
}

const NEXT_STATUS: Record<TaskStatus, TaskStatus> = {
  Todo: 'In Progress',
  'In Progress': 'Done',
  Done: 'Todo',
};

export function ProjectsDashboard({
  projects,
  tasks,
  onCreateProject,
  onUpdateProjectStatus,
  onCreateTask,
  onToggleTaskStatus,
  onDeleteTask,
}: ProjectsDashboardProps) {
  const [selectedProjectId, setSelectedProjectId] = useState<string>(projects[0]?.id || '');
  const [showNewProject, setShowNewProject] = useState(false);
  const [newProjTitle, setNewProjTitle] = useState('');
  const [newProjClient, setNewProjClient] = useState('');
  const [newProjBudget, setNewProjBudget] = useState('150000');
  const [newProjDue, setNewProjDue] = useState('2026-12-30');
  const [projectError, setProjectError] = useState('');

  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskAssignee, setNewTaskAssignee] = useState('');
  const [newTaskPriority, setNewTaskPriority] = useState<TaskPriority>('Medium');
  const [taskError, setTaskError] = useState('');

  const activeProject = projects.find((p) => p.id === selectedProjectId) || projects[0] || null;
  const projectTasks = activeProject
    ? tasks.filter((t) => t.projectId === activeProject.id)
    : [];

  const totalBudget = projects.reduce((sum, p) => sum + p.budget, 0);
  const totalSpent = projects.reduce((sum, p) => sum + p.spent, 0);
  const completedTasksCount = tasks.filter((t) => t.status === 'Done').length;

  const handleProjectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const title = sanitizeText(newProjTitle, BLUEPRINT_LIMITS.projectTitleMax);
    const client = sanitizeText(newProjClient, BLUEPRINT_LIMITS.projectClientMax);
    const budget = Number(newProjBudget);
    if (title.length < 2 || client.length < 2 || !Number.isFinite(budget) || budget <= 0) {
      setProjectError('Enter a valid project title, client name, and positive budget.');
      return;
    }
    setProjectError('');
    onCreateProject({ title, client, budget, dueDate: newProjDue || '2026-12-30' });
    setNewProjTitle('');
    setNewProjClient('');
    setShowNewProject(false);
  };

  const handleTaskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject) return;
    const title = sanitizeText(newTaskTitle, BLUEPRINT_LIMITS.taskTitleMax);
    const assignee = sanitizeText(newTaskAssignee, 80);
    if (title.length < 2 || assignee.length < 1) {
      setTaskError('Enter both a task title and assignee.');
      return;
    }
    setTaskError('');
    onCreateTask({
      projectId: activeProject.id,
      title,
      assignee,
      priority: newTaskPriority,
    });
    setNewTaskTitle('');
  };

  return (
    <section aria-labelledby="projects-heading" className="space-y-8">
      {/* Header Row */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-6 dark:border-slate-800">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Real-Time Project Management
          </p>
          <h1
            id="projects-heading"
            className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white text-balance"
          >
            Operations &amp; Delivery Dashboard
          </h1>
        </div>
        <button
          type="button"
          onClick={() => setShowNewProject((prev) => !prev)}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          New Project
        </button>
      </div>

      {/* KPI Strip (Full-Width 4-Column Row) */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">Active Workstreams</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-white">
            {projects.length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">Tasks Completed</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-white">
            {completedTasksCount} / {tasks.length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">Allocated Budget</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-white">
            {formatCurrencyINR(totalBudget)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">Budget Utilized</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-white">
            {formatCurrencyINR(totalSpent)}
          </p>
        </div>
      </div>

      {/* New Project Form */}
      {showNewProject && (
        <form
          onSubmit={handleProjectSubmit}
          className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
        >
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Create Workspace Project
          </h2>
          {projectError && (
            <p className="mt-2 text-xs font-medium text-red-600 dark:text-red-400">{projectError}</p>
          )}
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="proj-title" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Project Title
              </label>
              <input
                id="proj-title"
                type="text"
                value={newProjTitle}
                onChange={(e) => setNewProjTitle(e.target.value)}
                placeholder="e.g. Warehouse Scanner Rollout"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                required
              />
            </div>
            <div>
              <label htmlFor="proj-client" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Team / Client
              </label>
              <input
                id="proj-client"
                type="text"
                value={newProjClient}
                onChange={(e) => setNewProjClient(e.target.value)}
                placeholder="e.g. Logistics Team"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                required
              />
            </div>
            <div>
              <label htmlFor="proj-budget" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Budget (INR)
              </label>
              <input
                id="proj-budget"
                type="number"
                min={1000}
                value={newProjBudget}
                onChange={(e) => setNewProjBudget(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                required
              />
            </div>
            <div>
              <label htmlFor="proj-due" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Target Due Date
              </label>
              <input
                id="proj-due"
                type="date"
                value={newProjDue}
                onChange={(e) => setNewProjDue(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                required
              />
            </div>
          </div>
          <div className="mt-4 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowNewProject(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
            >
              Create Project
            </button>
          </div>
        </form>
      )}

      {/* Split Workspace: Project Directory Left, Task Board Right */}
      <div className="grid gap-8 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Active Projects
          </h2>
          {projects.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              No projects created yet. Create your first project above.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
              {projects.map((proj) => {
                const isSelected = activeProject?.id === proj.id;
                return (
                  <div
                    key={proj.id}
                    className={`p-5 transition-colors ${
                      isSelected ? 'bg-slate-50 dark:bg-slate-800/60' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => setSelectedProjectId(proj.id)}
                        className="text-left focus-visible:outline-2 focus-visible:outline-blue-600"
                      >
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {proj.title}
                        </p>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          {proj.client} · Due <span className="font-mono">{proj.dueDate}</span>
                        </p>
                      </button>

                      <select
                        aria-label={`Status for ${proj.title}`}
                        value={proj.status}
                        onChange={(e) =>
                          onUpdateProjectStatus(proj.id, e.target.value as ProjectStatus)
                        }
                        className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                      >
                        <option value="Planning">Planning</option>
                        <option value="Active">Active</option>
                        <option value="Review">Review</option>
                        <option value="Completed">Completed</option>
                      </select>
                    </div>

                    <div className="mt-4">
                      <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                        <span>Completion</span>
                        <span className="font-mono tabular-nums">{proj.progress}%</span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                        <div
                          className="h-full bg-blue-700 transition-all dark:bg-blue-500"
                          style={{ width: `${proj.progress}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="space-y-4 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {activeProject ? `Tasks · ${activeProject.title}` : 'Project Tasks'}
            </h2>
            <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
              {projectTasks.length} items
            </span>
          </div>

          {activeProject && (
            <form
              onSubmit={handleTaskSubmit}
              className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-900"
            >
              <input
                type="text"
                aria-label="New task title"
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                placeholder="Add deliverable task..."
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              <input
                type="text"
                aria-label="Task assignee"
                value={newTaskAssignee}
                onChange={(e) => setNewTaskAssignee(e.target.value)}
                placeholder="Assignee"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none sm:w-36 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              <select
                aria-label="Task priority"
                value={newTaskPriority}
                onChange={(e) => setNewTaskPriority(e.target.value as TaskPriority)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
              </select>
              <button
                type="submit"
                className="min-h-[40px] rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-blue-700 dark:hover:bg-blue-600 whitespace-nowrap shrink-0"
              >
                Add Task
              </button>
            </form>
          )}

          {taskError && (
            <p className="text-xs font-medium text-red-600 dark:text-red-400">{taskError}</p>
          )}

          <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
            {projectTasks.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No tasks in this workstream yet. Add your first deliverable above.
              </div>
            ) : (
              projectTasks.map((task) => (
                <div
                  key={task.id}
                  className="flex items-center justify-between gap-4 px-5 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                >
                  <button
                    type="button"
                    onClick={() => onToggleTaskStatus(task.id)}
                    aria-label={`Cycle status for ${task.title} (currently ${task.status}, next ${NEXT_STATUS[task.status]})`}
                    className="flex min-h-[40px] flex-1 items-center gap-3 text-left"
                  >
                    {task.status === 'Done' ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                    ) : task.status === 'In Progress' ? (
                      <Clock className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                    ) : (
                      <Circle className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                    )}
                    <div>
                      <p
                        className={`text-sm font-medium ${
                          task.status === 'Done'
                            ? 'line-through text-slate-400 dark:text-slate-500'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {task.title}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {task.assignee} · {task.priority} priority · {task.status}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteTask(task.id)}
                    aria-label={`Delete task ${task.title}`}
                    className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
