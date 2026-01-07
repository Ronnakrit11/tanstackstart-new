import { prisma } from '@/db'
import { createServerFn } from '@tanstack/react-start'
import { authFnMiddleware } from '@/middlewares/auth'
import z from 'zod'
import { KanbanStatus } from '@/generated/prisma/enums'

export const getIdeasFn = createServerFn({ method: 'GET' })
  .middleware([authFnMiddleware])
  .handler(async ({ context }) => {
    const ideas = await prisma.idea.findMany({
      where: { userId: context.session.user.id },
      orderBy: [{ status: 'asc' }, { order: 'asc' }],
    })

    return ideas
  })

export const createIdeaFn = createServerFn({ method: 'POST' })
  .middleware([authFnMiddleware])
  .inputValidator(
    z.object({
      title: z.string().min(1),
      description: z.string().optional(),
    })
  )
  .handler(async ({ context, data }) => {
    const lastIdea = await prisma.idea.findFirst({
      where: { userId: context.session.user.id, status: 'TODO' },
      orderBy: { order: 'desc' },
    })

    const idea = await prisma.idea.create({
      data: {
        title: data.title,
        description: data.description,
        status: 'TODO',
        order: lastIdea ? lastIdea.order + 1 : 0,
        userId: context.session.user.id,
      },
    })

    return idea
  })

export const updateIdeaFn = createServerFn({ method: 'POST' })
  .middleware([authFnMiddleware])
  .inputValidator(
    z.object({
      id: z.string(),
      title: z.string().optional(),
      description: z.string().optional(),
      status: z.nativeEnum(KanbanStatus).optional(),
      order: z.number().optional(),
    })
  )
  .handler(async ({ context, data }) => {
    const existingIdea = await prisma.idea.findFirst({
      where: { id: data.id, userId: context.session.user.id },
    })

    if (!existingIdea) {
      throw new Error('Idea not found')
    }

    const updatedIdea = await prisma.idea.update({
      where: { id: data.id },
      data: {
        ...(data.title !== undefined && { title: data.title }),
        ...(data.description !== undefined && { description: data.description }),
        ...(data.status !== undefined && { status: data.status }),
        ...(data.order !== undefined && { order: data.order }),
      },
    })

    return updatedIdea
  })

export const deleteIdeaFn = createServerFn({ method: 'POST' })
  .middleware([authFnMiddleware])
  .inputValidator(z.object({ id: z.string() }))
  .handler(async ({ context, data }) => {
    const existingIdea = await prisma.idea.findFirst({
      where: { id: data.id, userId: context.session.user.id },
    })

    if (!existingIdea) {
      throw new Error('Idea not found')
    }

    await prisma.idea.delete({
      where: { id: data.id },
    })

    return { success: true }
  })
