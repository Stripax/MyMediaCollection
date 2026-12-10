import type { SourceRating } from './ratings'
export interface BookMetadata {
  seriesNumber?: number | null
  googlebooksId: string | null
  title: string
  subtitle: string
  authors: string[]
  publisher: string
  publishedDate: string
  overview: string
  isbn: string[]
  pageCount: number | null
  language: string
  genres: string[]
  imageUrl?: string | null
  ratings?: SourceRating | null
  fetchedAt?: string | null
}
export function emptyBook(): BookMetadata {
  return {
    googlebooksId: null,
    title: '',
    subtitle: '',
    authors: [],
    publisher: '',
    publishedDate: '',
    overview: '',
    isbn: [],
    pageCount: null,
    language: '',
    genres: [],
  }
}
export function bookUrl(book?: BookMetadata | null) {
  return book?.googlebooksId && /^[A-Za-z0-9_-]{1,100}$/.test(book.googlebooksId)
    ? `https://books.google.com/books?id=${encodeURIComponent(book.googlebooksId)}`
    : undefined
}
export function bookImage(value?: string | null): string | null {
  try {
    const url = new URL(value ?? '')
    return url.protocol === 'https:' &&
      ['books.google.com', 'books.googleusercontent.com'].includes(url.hostname) &&
      !url.username &&
      !url.password &&
      !url.port
      ? url.href
      : null
  } catch {
    return null
  }
}
