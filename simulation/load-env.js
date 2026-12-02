import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const envPath = resolve(dirname(fileURLToPath(import.meta.url)), '.env')
let contents

try {
  contents = readFileSync(envPath, 'utf8')
} catch (error) {
  if (error.code === 'ENOENT') contents = ''
  else throw error
}

for (const [index, rawLine] of contents.split(/\r?\n/).entries()) {
  const line = rawLine.trim()
  if (!line || line.startsWith('#')) continue

  const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line)
  if (!match) throw new Error(`Invalid environment declaration in simulation/.env at line ${index + 1}`)

  const [, name, rawValue] = match
  let value = rawValue.trim()
  if (value.startsWith('"')) {
    try {
      value = JSON.parse(value)
    } catch {
      throw new Error(`Invalid quoted environment value in simulation/.env at line ${index + 1}`)
    }
  } else if (value.startsWith("'")) {
    if (!value.endsWith("'")) {
      throw new Error(`Invalid quoted environment value in simulation/.env at line ${index + 1}`)
    }
    value = value.slice(1, -1)
  } else {
    value = value.replace(/\s+#.*$/, '').trim()
  }

  if (process.env[name] === undefined) process.env[name] = value
}
