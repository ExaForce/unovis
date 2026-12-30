import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import type { Plugin } from 'vite'

// Serves `virtual:elk-worker-source`: the elkjs worker script exported as a string. `getElkWorkerBlobEngine`
//   (`src/elk-engine-worker-blob.ts`) starts the worker from a Blob URL of it, so no worker file has to be emitted by the consumer's bundler
export const ELK_WORKER_SOURCE_ID = 'virtual:elk-worker-source'
// Where the module lands in `dist` (instead of rollup's `_virtual/` folder); the dev gallery aliases the virtual id to it
export const ELK_WORKER_SOURCE_DIST_PATH = 'elk-worker-source.js'
const resolvedId = `\0${ELK_WORKER_SOURCE_ID}`
const require = createRequire(import.meta.url)

async function readElkWorker (): Promise<string> {
  const code = await readFile(require.resolve('elkjs/lib/elk-worker.min.js'), 'utf8')
  if (!/self\.onmessage\s*=/.test(code)) throw new Error('elkjs worker script is missing its `self.onmessage` handler')
  // The elkjs worker script has no license header. The notice is a part of the script text, so it stays after the consumer's minification
  const { version, license } = require('elkjs/package.json')
  if (license !== 'EPL-2.0') throw new Error(`elkjs license has changed to ${license}, update the notice of the worker script`)
  const notice = [
    '/*!',
    ` * elkjs ${version} (lib/elk-worker.min.js, unmodified)`,
    ' * Copyright (c) 2017 Kiel University and others.',
    ' * SPDX-License-Identifier: EPL-2.0, https://www.eclipse.org/legal/epl-2.0/',
    ' * Source code: https://github.com/kieler/elkjs',
    ' */',
  ].join('\n')
  return `${notice}\n${code}`
}

export function elkWorkerSource (): Plugin {
  return {
    name: 'unovis:elk-worker-source',
    resolveId (id) {
      if (id === ELK_WORKER_SOURCE_ID) return resolvedId
    },
    async load (id) {
      if (id !== resolvedId) return
      return `export default ${JSON.stringify(await readElkWorker())}`
    },
    outputOptions (options) {
      const { entryFileNames = '[name].js' } = options
      return {
        ...options,
        entryFileNames: chunk => chunk.facadeModuleId === resolvedId
          ? ELK_WORKER_SOURCE_DIST_PATH
          : (typeof entryFileNames === 'string' ? entryFileNames : entryFileNames(chunk)),
      }
    },
  }
}
