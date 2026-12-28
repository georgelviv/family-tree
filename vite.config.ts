import { createHash, randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { readFile, rename, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

const FILE = fileURLToPath(new URL('./data/family.json', import.meta.url))
const EXAMPLE = fileURLToPath(new URL('./data/family.example.json', import.meta.url))
const MAX_BYTES = 10_000_000

const read = () => readFile(existsSync(FILE) ? FILE : EXAMPLE, 'utf8')
const revision = (text: string) => createHash('sha1').update(text).digest('hex')

/** One person per line, so the file stays easy to read and edit by hand. */
function format({ start, people, couples }: { start?: string; people: object[]; couples: unknown[] }) {
  const list = (items: unknown[]) => (items.length ? `[\n${items.map((i) => `    ${JSON.stringify(i)}`).join(',\n')}\n  ]` : '[]')
  const head = start ? `  "start": ${JSON.stringify(start)},\n` : ''
  return `{\n${head}  "people": ${list(people)},\n  "couples": ${list(couples)}\n}\n`
}

/** While developing, the site reads and writes data/family.json through /api/family. */
function familyFile(): Plugin {
  let queue: Promise<unknown> = Promise.resolve()
  return {
    name: 'family-file',
    configureServer(server) {
      server.middlewares.use('/api/family', async (req, res) => {
        const reply = (status: number, body = '', rev = '') => {
          res.statusCode = status
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.setHeader('Cache-Control', 'no-store')
          if (rev) res.setHeader('X-Revision', rev)
          res.end(body)
        }
        try {
          if (req.method === 'GET') {
            const text = await read()
            return reply(200, text, revision(text))
          }
          if (req.method !== 'PUT') return reply(405)
          // Other websites open in the browser must not be able to change the file.
          const { origin, host } = req.headers
          if (!origin || new URL(origin).host !== host) return reply(403)

          const chunks: Buffer[] = []
          let size = 0
          for await (const chunk of req) {
            size += chunk.length
            if (size > MAX_BYTES) return reply(413)
            chunks.push(chunk)
          }
          const data = JSON.parse(Buffer.concat(chunks).toString('utf8'))
          if (!Array.isArray(data?.people) || !Array.isArray(data?.couples)) return reply(400)

          const write = queue.then(async () => {
            // Refuse to overwrite changes made since the page was loaded.
            if (req.headers['x-revision'] !== revision(await read())) return reply(409)
            const text = format(data)
            const temporary = `${FILE}.${randomUUID()}.tmp`
            await writeFile(temporary, text)
            await rename(temporary, FILE)
            reply(200, '', revision(text))
          })
          queue = write.catch(() => {})
          await write
        } catch (e) {
          server.config.logger.error(`family-file: ${e}`)
          if (!res.writableEnded) reply(e instanceof SyntaxError ? 400 : 500)
        }
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), familyFile()],
  server: { watch: { ignored: ['**/data/**'] } },
})
