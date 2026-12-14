// Recreate the original optional download; keep binary slices out of public/.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'

const checksum = '1efdb218949d434b811ec997d7d3e44675519f78636e3686564423c5cf083d8b'
const output = new URL('../public/DOP-Mart.zip', import.meta.url)
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
if (!existsSync(output) || hash(readFileSync(output)) !== checksum) {
  const bytes = Buffer.concat(['01','02','03'].map(part =>
    readFileSync(new URL('./design-kit.zip.part-' + part, import.meta.url))))
  if (hash(bytes) !== checksum) throw new Error('Invalid reference pack. Check the three files under reference/.')
  writeFileSync(output, bytes)
}
