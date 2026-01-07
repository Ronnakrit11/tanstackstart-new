import { createFileRoute } from '@tanstack/react-router'
import { KanbanBoard } from '@/components/web/kanban-board'
import { getIdeasFn } from '@/data/ideas'
import { Suspense } from 'react'
import { Skeleton } from '@/components/ui/skeleton'

export const Route = createFileRoute('/dashboard/idea/')({
  component: IdeaPage,
  loader: () => ({ ideasPromise: getIdeasFn() }),
  head: () => ({
    meta: [
      { title: 'IDEA Board' },
      { name: 'description', content: 'Manage your ideas with Kanban board' },
    ],
  }),
})

function KanbanSkeleton() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {[1, 2, 3].map((col) => (
        <div key={col} className="flex flex-col gap-2 rounded-lg border bg-muted/50 p-4 min-h-[400px]">
          <Skeleton className="h-5 w-24 mb-2" />
          {[1, 2].map((card) => (
            <Skeleton key={card} className="h-16 w-full rounded-lg" />
          ))}
        </div>
      ))}
    </div>
  )
}

function IdeaPage() {
  const { ideasPromise } = Route.useLoaderData()

  return (
    <div className="flex flex-1 flex-col gap-4 p-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">IDEA Board</h1>
      </div>
      <Suspense fallback={<KanbanSkeleton />}>
        <KanbanBoard ideasPromise={ideasPromise} />
      </Suspense>
    </div>
  )
}
