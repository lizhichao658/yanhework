// Decorative motion is deliberately independent of review state and networking.
const PREFERENCE_KEY = 'yanhe.ink.reduced-motion.v1'
const SCROLL_INTERVAL_MS = 80
const KITE_FLIGHT_MS = 900

function initialInkMotionData() {
  return { backdropShift: 0, heroShift: 0, kiteActive: false, reducedMotion: false, motionActive: true }
}

function createInkMotion(page) {
  if (!page || typeof page.setData !== 'function') throw new Error('Ink motion requires a page with setData')
  let initialized = false
  let active = false
  let disposed = false
  let reducedMotion = false
  let scrollTimer = null
  let kiteTimer = null
  let pendingScrollTop = 0

  function update(values) {
    if (disposed) return
    const changed = {}
    Object.keys(values).forEach(key => { if (!page.data || page.data[key] !== values[key]) changed[key] = values[key] })
    if (Object.keys(changed).length) page.setData(changed)
  }

  function readPreference() {
    try {
      if (typeof wx === 'undefined' || typeof wx.getStorageSync !== 'function') return null
      const stored = wx.getStorageSync(PREFERENCE_KEY)
      return typeof stored === 'boolean' ? stored : null
    } catch (_) { return null }
  }

  function cancelTimers() {
    if (scrollTimer !== null) { clearTimeout(scrollTimer); scrollTimer = null }
    if (kiteTimer !== null) { clearTimeout(kiteTimer); kiteTimer = null }
  }

  function applyPreference(value) {
    reducedMotion = value
    if (value) {
      cancelTimers()
      update({ reducedMotion: true, backdropShift: 0, heroShift: 0, kiteActive: false })
    } else update({ reducedMotion: false })
  }

  function init() {
    if (disposed || initialized) return
    initialized = true
    active = true
    const stored = readPreference()
    reducedMotion = stored === true
    update(Object.assign(initialInkMotionData(), { reducedMotion }))
  }

  function onShow() {
    if (disposed) return
    if (!initialized) init()
    active = true
    const stored = readPreference()
    if (stored !== null) applyPreference(stored)
    update({ motionActive: true })
  }

  function onScroll(event) {
    if (disposed || !active || reducedMotion) return
    const scrollTop = event && event.scrollTop
    if (typeof scrollTop !== 'number' || !isFinite(scrollTop)) return
    pendingScrollTop = Math.max(0, scrollTop)
    if (scrollTimer !== null) return
    scrollTimer = setTimeout(() => {
      scrollTimer = null
      if (disposed || !active || reducedMotion) return
      update({
        backdropShift: Math.min(32, Math.round(pendingScrollTop * 0.035)),
        heroShift: Math.min(18, Math.round(pendingScrollTop * 0.018))
      })
    }, SCROLL_INTERVAL_MS)
  }

  function tapKite() {
    if (disposed || !active || reducedMotion || kiteTimer !== null) return false
    update({ kiteActive: true })
    kiteTimer = setTimeout(() => {
      kiteTimer = null
      if (!disposed && active) update({ kiteActive: false })
    }, KITE_FLIGHT_MS)
    return true
  }

  function setReducedMotion(value) {
    if (disposed || typeof value !== 'boolean') return { saved: false, reducedMotion }
    applyPreference(value)
    let saved = false
    try {
      if (typeof wx !== 'undefined' && typeof wx.setStorageSync === 'function') {
        wx.setStorageSync(PREFERENCE_KEY, value)
        saved = true
      }
    } catch (_) { /* Keep the current-page choice even when local storage fails. */ }
    return { saved, reducedMotion }
  }

  function onHide() {
    if (disposed) return
    active = false
    cancelTimers()
    update({ motionActive: false, kiteActive: false })
  }

  function dispose() {
    if (disposed) return
    active = false
    cancelTimers()
    disposed = true
    // Do not call setData after the owning page has unloaded.
  }

  return { init, onShow, onScroll, tapKite, setReducedMotion, onHide, dispose }
}

module.exports = { createInkMotion, initialInkMotionData, PREFERENCE_KEY, SCROLL_INTERVAL_MS, KITE_FLIGHT_MS }
