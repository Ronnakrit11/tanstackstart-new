'use client'

import { useState, use } from 'react'
import {
  DndContext,
  DragOverlay,
  closestCorners,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragStartEvent,
  type DragEndEvent,
  type DragOverEvent,
} from '@dnd-kit/core'
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { KanbanColumn } from './kanban-column'
import { KanbanCard } from './kanban-card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Plus } from 'lucide-react'
import { createIdeaFn, updateIdeaFn, deleteIdeaFn, getIdeasFn } from '@/data/ideas'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'

export type KanbanStatus = 'TODO' | 'PROGRESS' | 'DONE'

export interface IdeaItem {
  id: string
  title: string
  description?: string | null
  status: KanbanStatus
  order: number
}

const columns: { id: KanbanStatus; title: string }[] = [
  { id: 'TODO', title: 'Todo' },
  { id: 'PROGRESS', title: 'In Progress' },
  { id: 'DONE', title: 'Done' },
]

interface KanbanBoardProps {
  ideasPromise: ReturnType<typeof getIdeasFn>
}

export function KanbanBoard({ ideasPromise }: KanbanBoardProps) {
  const initialIdeas = use(ideasPromise)
  const queryClient = useQueryClient()
  const [activeId, setActiveId] = useState<string | null>(null)
  const [originalStatus, setOriginalStatus] = useState<KanbanStatus | null>(null)
  const [newIdeaTitle, setNewIdeaTitle] = useState('')

  // Use TanStack Query with initial data from SSR
  const { data: ideas = [] } = useQuery({
    queryKey: ['ideas'],
    queryFn: () => getIdeasFn(),
    initialData: initialIdeas,
  })

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  )

  // Create mutation with optimistic update
  const createMutation = useMutation({
    mutationFn: (title: string) => createIdeaFn({ data: { title } }),
    onMutate: async (title) => {
      await queryClient.cancelQueries({ queryKey: ['ideas'] })
      const previousIdeas = queryClient.getQueryData<IdeaItem[]>(['ideas'])
      
      // Optimistic update
      const optimisticIdea: IdeaItem = {
        id: `temp-${Date.now()}`,
        title,
        status: 'TODO',
        order: (previousIdeas?.filter(i => i.status === 'TODO').length || 0),
        description: null,
      }
      
      queryClient.setQueryData<IdeaItem[]>(['ideas'], (old) => [...(old || []), optimisticIdea])
      return { previousIdeas }
    },
    onError: (_, __, context) => {
      queryClient.setQueryData(['ideas'], context?.previousIdeas)
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['ideas'] })
    },
  })

  // Update mutation with optimistic update
  const updateMutation = useMutation({
    mutationFn: ({ id, status, order }: { id: string; status: KanbanStatus; order: number }) =>
      updateIdeaFn({ data: { id, status, order } }),
    onMutate: async ({ id, status, order }) => {
      await queryClient.cancelQueries({ queryKey: ['ideas'] })
      const previousIdeas = queryClient.getQueryData<IdeaItem[]>(['ideas'])
      
      queryClient.setQueryData<IdeaItem[]>(['ideas'], (old) =>
        old?.map((idea) => (idea.id === id ? { ...idea, status, order } : idea))
      )
      return { previousIdeas }
    },
    onError: (_, __, context) => {
      queryClient.setQueryData(['ideas'], context?.previousIdeas)
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['ideas'] })
    },
  })

  // Delete mutation with optimistic update
  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteIdeaFn({ data: { id } }),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ['ideas'] })
      const previousIdeas = queryClient.getQueryData<IdeaItem[]>(['ideas'])
      
      queryClient.setQueryData<IdeaItem[]>(['ideas'], (old) =>
        old?.filter((idea) => idea.id !== id)
      )
      return { previousIdeas }
    },
    onError: (_, __, context) => {
      queryClient.setQueryData(['ideas'], context?.previousIdeas)
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['ideas'] })
    },
  })

  function createIdea() {
    if (!newIdeaTitle.trim()) return
    createMutation.mutate(newIdeaTitle)
    setNewIdeaTitle('')
  }

  function getIdeasByStatus(status: KanbanStatus) {
    return ideas
      .filter((idea) => idea.status === status)
      .sort((a, b) => a.order - b.order)
  }

  function handleDragStart(event: DragStartEvent) {
    const id = event.active.id as string
    const idea = ideas.find((i) => i.id === id)
    setActiveId(id)
    setOriginalStatus(idea?.status || null)
  }

  function handleDragOver(event: DragOverEvent) {
    const { active, over } = event
    if (!over) return

    const activeId = active.id as string
    const overId = over.id as string

    const activeIdea = ideas.find((i) => i.id === activeId)
    if (!activeIdea) return

    // Check if dropping over a column
    const overColumn = columns.find((col) => col.id === overId)
    if (overColumn) {
      if (activeIdea.status !== overColumn.id) {
        // Optimistic update during drag
        queryClient.setQueryData<IdeaItem[]>(['ideas'], (old) =>
          old?.map((idea) =>
            idea.id === activeId ? { ...idea, status: overColumn.id } : idea
          )
        )
      }
      return
    }

    // Check if dropping over another card
    const overIdea = ideas.find((i) => i.id === overId)
    if (overIdea && activeIdea.status !== overIdea.status) {
      queryClient.setQueryData<IdeaItem[]>(['ideas'], (old) =>
        old?.map((idea) =>
          idea.id === activeId ? { ...idea, status: overIdea.status } : idea
        )
      )
    }
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    const draggedId = active.id as string
    const startStatus = originalStatus
    
    setActiveId(null)
    setOriginalStatus(null)

    if (!over) return

    const overId = over.id as string

    const activeIdea = ideas.find((i) => i.id === draggedId)
    if (!activeIdea) return

    // Get the target status (current status after dragOver updates)
    const targetStatus = activeIdea.status

    // Reorder within the column
    const columnIdeas = ideas
      .filter((i) => i.status === targetStatus)
      .sort((a, b) => a.order - b.order)

    const oldIndex = columnIdeas.findIndex((i) => i.id === draggedId)
    const newIndex = columnIdeas.findIndex((i) => i.id === overId)

    if (oldIndex !== -1 && newIndex !== -1 && oldIndex !== newIndex) {
      // Reordering within the same column
      const reordered = arrayMove(columnIdeas, oldIndex, newIndex)
      queryClient.setQueryData<IdeaItem[]>(['ideas'], (old) =>
        old?.map((idea) => {
          const reorderedIndex = reordered.findIndex((r) => r.id === idea.id)
          if (reorderedIndex !== -1) {
            return { ...idea, status: targetStatus, order: reorderedIndex }
          }
          return idea
        })
      )
      updateMutation.mutate({ id: draggedId, status: targetStatus, order: newIndex })
    } else if (startStatus !== targetStatus) {
      // Moved to a different column - always update
      const newOrder = columnIdeas.length - 1
      queryClient.setQueryData<IdeaItem[]>(['ideas'], (old) =>
        old?.map((idea) =>
          idea.id === draggedId ? { ...idea, status: targetStatus, order: newOrder } : idea
        )
      )
      updateMutation.mutate({ id: draggedId, status: targetStatus, order: newOrder })
    }
  }

  const activeIdea = activeId ? ideas.find((i) => i.id === activeId) : null

  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-2">
        <Input
          placeholder="Add new idea..."
          value={newIdeaTitle}
          onChange={(e) => setNewIdeaTitle(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && createIdea()}
          className="max-w-sm"
        />
        <Button onClick={createIdea} size="icon">
          <Plus className="h-4 w-4" />
        </Button>
      </div>

      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {columns.map((column) => {
            const columnIdeas = getIdeasByStatus(column.id)
            return (
              <KanbanColumn key={column.id} id={column.id} title={column.title}>
                <SortableContext
                  items={columnIdeas.map((i) => i.id)}
                  strategy={verticalListSortingStrategy}
                >
                  {columnIdeas.map((idea) => (
                    <KanbanCard
                      key={idea.id}
                      idea={idea}
                      onDelete={() => deleteMutation.mutate(idea.id)}
                    />
                  ))}
                </SortableContext>
              </KanbanColumn>
            )
          })}
        </div>

        <DragOverlay>
          {activeIdea ? (
            <KanbanCard idea={activeIdea} onDelete={() => {}} isDragging />
          ) : null}
        </DragOverlay>
      </DndContext>
    </div>
  )
}
