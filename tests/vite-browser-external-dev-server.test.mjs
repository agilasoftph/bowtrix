/**
 * Spec for the Vite dev-server virtual-module injection in the locked vite
 * 5.4.8 (CVE-2026-140097). These tests fail while that server turns a
 * request suffix into executable JavaScript, and pass once the suffix is
 * escaped so it cannot add files to the fs allow list or be evaluated.
 *
 * Untested: import.meta.glob and new Worker evaluation through
 * __vite-optional-peer-dep. That loader splits the id on ":" before
 * interpolating it, so an options object (which needs ":") never reaches
 * eval. The import() file-read path is the sink that split still allows.
 */
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { after, before, describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const secretDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bowtrix-vite-'))
const attackerOrigin = 'https://evil.example'

let server
let listenAddress

function request(urlPath) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: listenAddress.address,
        family: listenAddress.family === 'IPv6' ? 6 : 4,
        port: listenAddress.port,
        method: 'GET',
        path: urlPath,
        headers: {
          // localhost is the name the dev server publishes. A page the
          // developer visits sends this host; an allowedHosts check that
          // only rejects other names must not hide the injection.
          Host: `localhost:${listenAddress.port}`,
          Origin: attackerOrigin,
        },
      },
      (res) => {
        const chunks = []
        res.on('data', (chunk) => chunks.push(chunk))
        res.on('end', () => {
          resolve({
            status: res.statusCode,
            text: Buffer.concat(chunks).toString('utf8'),
          })
        })
      },
    )
    req.on('error', reject)
    req.end()
  })
}

function virtualUrl(id, payload) {
  return `/@id/${id}:${encodeURI(payload)}?import`
}

function writeSecret(name) {
  const file = path.join(secretDir, name)
  const sentinel = `outside-root-sentinel-${name}-${process.pid}`
  fs.writeFileSync(file, sentinel)
  return { file, sentinel }
}

before(async () => {
  server = await createServer({
    configFile: path.join(projectRoot, 'vite.config.ts'),
    root: projectRoot,
    server: { port: 0 },
    logLevel: 'silent',
  })
  await server.listen()
  listenAddress = server.httpServer.address()
  assert.equal(
    listenAddress.address === '127.0.0.1' || listenAddress.address === '::1',
    true,
  )
})

after(async () => {
  await server?.close()
  fs.rmSync(secretDir, { recursive: true, force: true })
})

describe('dev server virtual module suffixes', { concurrency: 1 }, () => {
  test('__vite-browser-external suffix cannot add an outside file to the fs allow list', async () => {
    const { file, sentinel } = writeSecret('browser-external')
    const payload = `x\`+import(${JSON.stringify(file)})+\``
    const injected = await request(virtualUrl('__vite-browser-external', payload))
    const fetched = await request(`/@fs${file}`)

    assert.equal(injected.text.includes(sentinel), false)
    assert.equal(fetched.status, 403)
    assert.equal(fetched.text.includes(sentinel), false)
  })

  test('__vite-optional-peer-dep suffix cannot add an outside file to the fs allow list', async () => {
    const { file, sentinel } = writeSecret('optional-peer-dep')
    const payload = `x\`+import(${JSON.stringify(file)})+\``
    const injected = await request(virtualUrl('__vite-optional-peer-dep', `${payload}:parent`))
    const fetched = await request(`/@fs${file}`)

    assert.equal(injected.text.includes(sentinel), false)
    assert.equal(fetched.status, 403)
    assert.equal(fetched.text.includes(sentinel), false)
  })

  test('__vite-browser-external suffix is not evaluated as import.meta.glob options', async () => {
    const marker = `bowtrixGlob${process.pid}`
    delete globalThis[marker]
    const payload =
      'x`+import.meta.glob("./x.js",{eager:true,import:globalThis[' +
      JSON.stringify(marker) +
      ']="executed"})+`'
    await request(virtualUrl('__vite-browser-external', payload))
    assert.equal(globalThis[marker], undefined)
  })

  test('__vite-browser-external suffix is not evaluated as new Worker options', async () => {
    const marker = `bowtrixWorker${process.pid}`
    delete globalThis[marker]
    const payload =
      'x`+new Worker(new URL("./w.js", import.meta.url), {type:globalThis[' +
      JSON.stringify(marker) +
      ']="executed"})+`'
    await request(virtualUrl('__vite-browser-external', payload))
    assert.equal(globalThis[marker], undefined)
  })
})
