import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { Resvg } from '@resvg/resvg-js'

const source = new URL('../public/favicon.svg', import.meta.url)
const destination = new URL(
  '../../Backend/MyMediaCollection.API/LocalWindows/MyMediaCollection.ico',
  import.meta.url,
)
const preview = new URL('../../artifacts/windows-icon/favicon-256.png', import.meta.url)
const svg = await readFile(source)
const sizes = [16, 24, 32, 48, 64, 128, 256]
const frames = sizes.map((size) =>
  new Resvg(svg, {
    fitTo: { mode: 'width', value: size },
  })
    .render()
    .asPng(),
)

// ICO stores multiple PNG frames. Windows picks the right one for Explorer,
// shortcuts and high-DPI displays without upscaling a tiny favicon bitmap.
const directory = Buffer.alloc(6 + sizes.length * 16)
directory.writeUInt16LE(1, 2)
directory.writeUInt16LE(sizes.length, 4)
let offset = directory.length
sizes.forEach((size, index) => {
  const entry = 6 + index * 16
  directory[entry] = size === 256 ? 0 : size
  directory[entry + 1] = size === 256 ? 0 : size
  directory.writeUInt16LE(1, entry + 4)
  directory.writeUInt16LE(32, entry + 6)
  directory.writeUInt32LE(frames[index].length, entry + 8)
  directory.writeUInt32LE(offset, entry + 12)
  offset += frames[index].length
})
const icon = Buffer.concat([directory, ...frames])
if (process.argv.includes('--check')) {
  if (!(await readFile(destination)).equals(icon))
    throw new Error('Windows icon differs from favicon.svg. Run npm run build:windows-icon.')
  console.log('Windows icon matches favicon.svg at all seven sizes.')
} else {
  await writeFile(destination, icon)
  await mkdir(new URL('./', preview), { recursive: true })
  await writeFile(preview, frames.at(-1))
  console.log(
    `Windows icon generated from favicon.svg (${sizes.join(', ')} px; source SHA-256 ${createHash('sha256').update(svg).digest('hex')}).`,
  )
}
