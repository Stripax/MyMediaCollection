// Explicit local database export. Never runs as part of build or deployment.
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const root = fileURLToPath(new URL('../../', import.meta.url))
const source = resolve(
  process.argv[2] ?? `${root}/Backend/MyMediaCollection.API/Data/MyMediaCollection.db`,
)
const result = spawnSync(
  'dotnet',
  [
    'run',
    '--project',
    `${root}/scripts/DemoExport/DemoExport.csproj`,
    '--configuration',
    'Release',
    '--',
    source,
    `${root}/Client/src/demo`,
  ],
  {
    cwd: root,
    windowsHide: true,
    stdio: 'inherit',
  },
)
if (result.error) throw result.error
process.exitCode = result.status ?? 1
