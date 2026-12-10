import { apiRequest } from '../demo/transport'
import { resolveItemDescriptionLanguage } from '../composables/useItemDescriptionLanguage'
import type { TmdbResult } from './tmdb'

interface Description {
  overview: string
  localizedOverviews?: Partial<Record<'fi' | 'en', string>> | null
}
export function displayItemDescription(metadata: Description, locale: string) {
  if (!metadata.localizedOverviews) return metadata.overview
  const language = resolveItemDescriptionLanguage(locale)
  return (
    metadata.localizedOverviews[language]?.trim() || metadata.localizedOverviews.en?.trim() || ''
  )
}

// Fetch only the missing description language, preserving the selected title and other metadata.
export async function loadTmdbDescription(
  result: TmdbResult,
  locale: string,
  signal: AbortSignal,
  mediaType = result.mediaType,
) {
  const sourceLanguage = (result.language ?? locale).startsWith('fi') ? 'fi' : 'en'
  const descriptions = { [sourceLanguage]: result.overview, ...result.localizedOverviews }
  const preferred = resolveItemDescriptionLanguage(locale)
  for (const language of [...new Set([preferred, 'en'] as const)]) {
    if (language === 'en' && descriptions[preferred]?.trim()) break
    if (descriptions[language] !== undefined) continue
    try {
      const parameters = new URLSearchParams({
        tmdbId: String(result.tmdbId),
        mediaType: String(mediaType ?? 1),
        language: language === 'fi' ? 'fi-FI' : 'en-US',
      })
      const response = await apiRequest(`/api/tmdb/details?${parameters}`, { signal })
      if (!response.ok) continue
      const details: TmdbResult = await response.json()
      if (details.tmdbId === result.tmdbId) descriptions[language] = details.overview?.trim() ?? ''
    } catch {
      /* Missing secondary-language data must not prevent previewing or adding an item. */
    }
    if (signal.aborted) break
  }
  const updated = { ...result, localizedOverviews: descriptions }
  return { ...updated, overview: displayItemDescription(updated, locale) }
}
