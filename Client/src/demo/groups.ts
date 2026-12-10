import { itemCatalogGroups, catalogGroupKey, type CatalogGroup } from '../models/catalogGroups'
import type { CollectionItem } from '../models/collection'

export interface DemoGroup extends CatalogGroup {
  mediaType: number
}
export interface GroupState {
  collection: CollectionItem[]
  groups: DemoGroup[]
}
export class DemoValidationError extends Error {}
const normalize = (name: string) => name.normalize('NFKC').trim().replace(/\s+/g, ' ')

export function availableGroups(state: GroupState, mediaType: number): CatalogGroup[] {
  return [
    ...new Map(
      [
        ...state.groups.filter((group) => group.mediaType === mediaType),
        ...state.collection
          .filter((item) => item.mediaType === mediaType)
          .flatMap(itemCatalogGroups),
      ].map(({ source, id, name }) => [
        catalogGroupKey({ source, id, name }),
        { source, id, name },
      ]),
    ).values(),
  ].sort((a, b) => a.name.localeCompare(b.name))
}

export function selectGroup(
  state: GroupState,
  type: number,
  selection: Record<string, unknown>,
): CatalogGroup {
  const choices = availableGroups(state, type)
  const id = selection.id ?? selection.Id
  const source = type === 2 ? 'TV' : (selection.source ?? selection.Source)
  if (id !== undefined) {
    const group = choices.find((group) => group.id === id && group.source === source)
    if (!group) throw new DemoValidationError('Unknown group')
    return group
  }
  const name = normalize(String(selection.name ?? selection.Name ?? ''))
  if (!name || name.length > 200 || ![1, 2, 3, 6].includes(type))
    throw new DemoValidationError('Invalid group')
  const found = choices.find((group) => normalize(group.name).toUpperCase() === name.toUpperCase())
  if (found) return found
  const group: CatalogGroup = {
    source: type === 2 ? 'TV' : 'LOCAL',
    id:
      Math.max(
        0,
        ...state.groups.map((group) => group.id),
        ...state.collection.flatMap(itemCatalogGroups).map((group) => group.id),
      ) + 1,
    name,
  }
  state.groups.push({ ...group, mediaType: type })
  return group
}

export function applyGroups(
  state: GroupState,
  item: CollectionItem,
  input: Record<string, unknown>,
) {
  if (item.mediaType !== 2) item.tvFranchise = null
  else if (input.tvFranchise !== undefined) {
    const selection = input.tvFranchise as Record<string, unknown> | null
    item.tvFranchise =
      selection && Object.keys(selection).length ? selectGroup(state, 2, selection) : null
  }
  if (![1, 3, 6].includes(item.mediaType)) item.manualGroups = []
  else if (input.manualGroups !== undefined) {
    if (!Array.isArray(input.manualGroups) || input.manualGroups.length > 20)
      throw new DemoValidationError('Invalid groups')
    item.manualGroups = [
      ...new Map(
        input.manualGroups.map((selection) => {
          const group = selectGroup(state, item.mediaType, selection)
          return [catalogGroupKey(group), group] as const
        }),
      ).values(),
    ]
  }
}
