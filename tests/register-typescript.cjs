// Carga los .ts y .tsx de la app en las pruebas (solo transpila, sin revisar
// tipos: eso lo hace tsc). Production uses Next.js; no additional dependency is needed.
//   require('./register-typescript.cjs')         → require('../lib/x.ts') y el alias "@/..."
//   const { loadIsolated } = require('./register-typescript.cjs')
//                                                → un archivo aislado, con sus imports simulados
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const Module = require('node:module')
const ts = require('typescript')

const ROOT = path.join(__dirname, '..')
const COMPILER = { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX }

const transpile = (source, fileName) => ts.transpileModule(source, { compilerOptions: COMPILER, fileName }).outputText

for (const ext of ['.ts', '.tsx']) {
  require.extensions[ext] = (module, filename) => module._compile(transpile(fs.readFileSync(filename, 'utf8'), filename), filename)
}

// Alias "@/..." de tsconfig
if (!Module._resolveFilename.__matices) {
  const resolve = Module._resolveFilename
  Module._resolveFilename = function (request, ...rest) {
    if (request.startsWith('@/')) request = path.join(ROOT, request.slice(2))
    return resolve.call(this, request, ...rest)
  }
  Module._resolveFilename.__matices = true
}

/**
 * Corre un archivo de la app (ruta desde la raíz) en un contexto aparte. Cada
 * import debe estar en `mocks` (o en `real`, que se cargan de verdad): así una
 * prueba nunca crea por accidente un cliente real de la base o de pagos.
 * `globals` es lo único que ve el archivo además de module/exports/require.
 */
function loadIsolated(file, { mocks = {}, real = [], globals = {} } = {}) {
  const filename = path.join(ROOT, file)
  const module = { exports: {} }
  vm.runInNewContext(transpile(fs.readFileSync(filename, 'utf8'), filename), {
    module, exports: module.exports,
    require(id) {
      if (Object.hasOwn(mocks, id)) return mocks[id]
      if (real.includes(id)) return require(id)
      throw new Error(`Unmocked import: ${id}`)
    },
    ...globals,
  }, { filename: file })
  return module.exports
}

module.exports = { loadIsolated, ROOT }
