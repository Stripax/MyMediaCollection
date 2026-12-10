export interface SourceRating {
  source: string
  scale: number
  average: number | null
  count: number | null
  criticAverage: number | null
  criticCount: number | null
}
