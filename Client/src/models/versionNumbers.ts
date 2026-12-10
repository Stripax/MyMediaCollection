export function validVersionNumber(value: string) {
  const number = value.trim()
  return number.length <= 64 && /^[0-9]+(?:\.[0-9]+)*$/.test(number)
}

// Match the backend's integer-part comparison without precision limits.
export function compareVersionNumbers(first: string, second: string) {
  const left = first.trim().split('.')
  const right = second.trim().split('.')
  for (let index = 0; index < Math.max(left.length, right.length); index++) {
    const a = (left[index] ?? '').replace(/^0+/, '')
    const b = (right[index] ?? '').replace(/^0+/, '')
    if (a.length !== b.length) return a.length > b.length ? 1 : -1
    if (a !== b) return a > b ? 1 : -1
  }
  return 0
}

export function suggestNextVersion(versions: readonly string[]) {
  const latest = versions
    .filter(validVersionNumber)
    .reduce<string | null>(
      (current, version) =>
        current === null || compareVersionNumbers(version, current) > 0 ? version : current,
      null,
    )
  if (latest === null) return ''
  const parts = latest
    .trim()
    .split('.')
    .map((part) => part.replace(/^0+(?=[0-9])/, ''))
  const digits = parts.pop()!.split('')
  let carry = 1
  for (let index = digits.length - 1; index >= 0 && carry; index--) {
    const digit = Number(digits[index]) + carry
    digits[index] = String(digit % 10)
    carry = digit === 10 ? 1 : 0
  }
  if (carry) digits.unshift('1')
  const suggestion = [...parts, digits.join('')].join('.')
  return validVersionNumber(suggestion) ? suggestion : ''
}
