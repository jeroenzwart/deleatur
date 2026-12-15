import { t } from './i18n'

type Task = { id: string; label: string; status: 'todo' | 'doing' | 'done' }
type Props = { name: string; tasks: Task[]; theme: 'light' | 'dark' }

export function Dashboard({ name, tasks, theme }: Props) {
  return (
    <main>
      <h1>{t.homepage.title({ name })}</h1>
      <p>{t('tasks.count', { count: tasks.length })}</p>
      <ul>
        {tasks.map(task => (
          <li key={task.id}>
            {task.label}: {t.tasks.status[task.status]}
          </li>
        ))}
      </ul>
      {tasks.length === 0 && <p>{t.tasks.empty}</p>}
      <p>{t.onboarding.steps[0]}</p>
      <footer>
        {t('settings.title')}: {t(`settings.theme.${theme}`)}
      </footer>
    </main>
  )
}
