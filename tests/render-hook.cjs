// Corre un gancho de la app (useCachedQuery, usePagedList…) sin navegador, con lo
// justo de React. Va antes de cargar cualquier archivo que importe 'react':
//   const { renderHook } = require('./render-hook.cjs')
//   const view = renderHook(() => usePagedList(...)); await settle(); view.result.rows
// Las pantallas completas se prueban en el navegador; aquí, las reglas del gancho.
let current = null

const same = (a, b) => !!a && !!b && a.length === b.length && a.every((v, i) => Object.is(v, b[i]))
const slot = init => current.slots[current.at] ?? (current.slots[current.at] = init()), next = value => { current.at++; return value }

const react = {
  useState(init) {
    const host = current
    const s = slot(() => {
      const own = { value: typeof init === 'function' ? init() : init }
      own.set = change => {
        const value = typeof change === 'function' ? change(own.value) : change
        if (Object.is(value, own.value)) return
        own.value = value
        host.changed()
      }
      return own
    })
    return next([s.value, s.set])
  },
  useRef: value => next(slot(() => ({ current: value }))),
  useMemo(make, deps) {
    const s = slot(() => ({}))
    if (!same(s.deps, deps)) Object.assign(s, { value: make(), deps })
    return next(s.value)
  },
  useCallback: (fn, deps) => react.useMemo(() => fn, deps),
  useEffect(run, deps) { current.effects.push({ s: slot(() => ({})), run, deps }); next() },
}
require.cache[require.resolve('react')] = { id: 'react', filename: 'react', loaded: true, exports: react }

function renderHook(use) {
  const view = { result: undefined, seen: [], rerender, unmount }
  let alive = true, rendering = false, again = false, waiting = false
  const host = {
    slots: [], at: 0, effects: [],
    changed() {
      if (rendering) { again = true; return }
      if (waiting) return
      waiting = true
      queueMicrotask(() => { waiting = false; if (alive) rerender() })
    },
  }
  function rerender() {
    rendering = true
    for (let i = 0; i === 0 || again; i++) {
      if (i > 25) throw new Error('El gancho se vuelve a dibujar sin parar')
      again = false
      Object.assign(host, { at: 0, effects: [] })
      current = host
      try { view.result = use() } finally { current = null }
    }
    rendering = false
    view.seen.push(view.result)   // todo lo que se llegó a ver, para comprobar que nada parpadeó
    for (const { s, run, deps } of host.effects) if (!same(s.deps, deps)) {
      s.stop?.()
      Object.assign(s, { deps, stop: run() })
    }
  }
  function unmount() { alive = false; for (const s of host.slots) s.stop?.() }
  rerender()
  return view
}

module.exports = { renderHook }
