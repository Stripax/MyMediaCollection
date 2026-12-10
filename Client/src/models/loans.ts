import { itemVersions, type CollectionItem, type CollectionVersion } from './collection'

export interface LoanEntry {
  id: number
  collectionItemId: number
  versionId: number
  borrower: string
  createdAt: string
}

export function physicalVersions(item: CollectionItem): CollectionVersion[] {
  return itemVersions(item).filter((version) => {
    switch (item.mediaType) {
      case 1:
      case 2:
        return [1, 2, 3, 6, 99].includes(version.mediaFormat ?? 0)
      case 3:
        return version.isPhysical === true
      case 4:
        return true
      case 5:
        return [7, 8, 9].includes(version.mediaFormat ?? 0)
      case 6:
        return [11, 12].includes(version.mediaFormat ?? 0)
      default:
        return false
    }
  })
}
