import { prisma } from '@/lib/db'
import { EXAMPLE_SCENARIOS } from './examples'
import { draftFromScenario, parseScenario, scenarioFromDraft, scenarioProgress, type ScenarioDraft } from './scenario'

export async function listPracticeScenarios(practiceId: string) {
  const rows = await prisma.roleplayScenario.findMany({
    where: { practiceId },
    orderBy: { updatedAt: 'desc' },
    select: {
      id: true,
      name: true,
      status: true,
      testedAt: true,
      draft: true,
      currentVersionId: true,
    },
  })
  return rows.map((row) => {
    const draft = row.draft as { objective?: string } | null
    return {
      id: row.id,
      title: row.name,
      objective: draft?.objective || '',
      status: row.status === 'published' ? 'Published' : row.testedAt ? 'Tried' : 'Draft',
      note: row.testedAt ? 'A test round is saved.' : 'Try it once before assigning.',
      progress: scenarioProgress(row.status, row.testedAt),
    }
  })
}

export async function createScenarioFromExample(practiceId: string, exampleId: string) {
  const example = EXAMPLE_SCENARIOS.find((item) => item.id === exampleId) ?? EXAMPLE_SCENARIOS[0]
  const prepared = draftFromScenario(example.scenario, example.scenario.sourcePrompt)
  return prisma.roleplayScenario.create({
    data: {
      practiceId,
      name: example.scenario.title,
      status: 'draft',
      sourcePrompt: example.scenario.sourcePrompt,
      draft: { ...prepared.draft, scoringFacts: [] },
    },
    select: { id: true },
  })
}

export async function saveScenarioDraft(practiceId: string, scenarioId: string, draft: ScenarioDraft, sourcePrompt: string) {
  const existing = await prisma.roleplayScenario.findFirst({
    where: { id: scenarioId, practiceId },
  })
  if (!existing) return null
  if (existing.status === 'published') {
    return prisma.roleplayScenario.create({
      data: {
        practiceId,
        name: draft.title,
        status: 'draft',
        sourcePrompt,
        draft,
      },
    })
  }
  return prisma.roleplayScenario.update({
    where: { id: existing.id },
    data: { name: draft.title, sourcePrompt, draft, testedAt: null, status: 'draft' },
  })
}

export async function publishScenario(practiceId: string, scenarioId: string) {
  const scenario = await prisma.roleplayScenario.findFirst({
    where: { id: scenarioId, practiceId },
    include: { versions: { orderBy: { version: 'desc' }, take: 1 } },
  })
  if (!scenario?.draft) return { error: 'Save a draft before publishing', status: 400 as const }
  if (!scenario.testedAt) return { error: 'Try the scenario once before assigning it', status: 400 as const }
  const definition = scenarioFromDraft(scenario.draft as ScenarioDraft, scenario.sourcePrompt)
  parseScenario(definition)
  const version = (scenario.versions[0]?.version ?? 0) + 1
  const created = await prisma.roleplayScenarioVersion.create({
    data: {
      practiceId,
      scenarioId: scenario.id,
      version,
      definition,
      publishedAt: new Date(),
    },
  })
  await prisma.roleplayScenario.updateMany({
    where: { id: scenario.id, practiceId },
    data: { status: 'published', currentVersionId: created.id, name: definition.title },
  })
  return { versionId: created.id, status: 200 as const }
}
