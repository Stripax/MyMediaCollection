import { vi } from 'vitest'

// Advance frames and transition timeouts without waiting for real frame delivery.
// Keep the assertion bounded so a transition that never completes still fails.
export async function waitForTransition(assertion: () => void) {
  let lastError: unknown
  for (let elapsed = 0; elapsed < 2000; elapsed += 16) {
    await vi.advanceTimersByTimeAsync(16)
    try {
      assertion()
      return
    } catch (error) {
      lastError = error
    }
  }
  throw lastError
}
