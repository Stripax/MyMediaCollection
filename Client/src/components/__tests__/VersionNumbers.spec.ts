import { expect, it } from 'vitest'
import {
  compareVersionNumbers,
  validVersionNumber,
  suggestNextVersion,
} from '../../models/versionNumbers'

it.each([
  ['0.6.2', '0.5.2', 1],
  ['0.6.2', '0.6.1', 1],
  ['0.6.11', '0.6.2', 1],
  ['0.6.2.1', '0.6.2', 1],
  ['0.6.2.0', '0.6.2', 0],
  ['0.06.02', '0.6.2', 0],
  ['1', '0.99.99', 1],
  ['1.9007199254740993', '1.9007199254740992', 1],
] as const)('compares %s with %s numerically', (first, second, expected) => {
  expect(Math.sign(compareVersionNumbers(first, second))).toBe(expected)
  expect(Math.sign(compareVersionNumbers(second, first)) || 0).toBe(-expected || 0)
})
it.each(['0.6.2', '0.6.11', '0.6.2.1', ' 1.0 ', '1.999999999999999999999999999999'])(
  'accepts numeric version %s',
  (value) => {
    expect(validVersionNumber(value)).toBe(true)
  },
)
it.each(['', ' ', 'v0.6.2', '0.6.x', '0..6', '0.6.-1', '0.6.2-beta', '1'.repeat(65)])(
  'rejects invalid version %s',
  (value) => {
    expect(validVersionNumber(value)).toBe(false)
  },
)

it.each([
  [['0.6.2'], '0.6.3'],
  [['0.6.9'], '0.6.10'],
  [['0.6.2.1'], '0.6.2.2'],
  [['0.6.99'], '0.6.100'],
  [['0.5.0', '0.6.11', '0.6.2', 'legacy'], '0.6.12'],
  [[' 0.06.02 '], '0.6.3'],
  [['1.9007199254740993'], '1.9007199254740994'],
  [[], ''],
  [['legacy'], ''],
  [['9'.repeat(64)], ''],
] as const)('suggests the next revision for %j', (versions, expected) => {
  expect(suggestNextVersion(versions)).toBe(expected)
})
