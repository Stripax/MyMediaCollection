import { ref } from 'vue'

type Transport = (url: string, options?: RequestInit) => Promise<Response>
const enabled = ref(false)
export const demoEnabled = enabled
let transport: Transport = (url, options) => globalThis.fetch(url, options)

export function enableDemo(api: Transport) {
  transport = api
  enabled.value = true
}

export function apiRequest(url: string, options?: RequestInit) {
  return transport(url, options)
}
