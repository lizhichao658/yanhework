import { describe, it, expect, vi, afterEach } from 'vitest'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { createInkMotion, initialInkMotionData, PREFERENCE_KEY } = require('../miniprogram/utils/ink-motion')

function harness(stored) {
  vi.useFakeTimers()
  const storage = new Map()
  if (stored !== undefined) storage.set(PREFERENCE_KEY, stored)
  const wx = {
    getStorageSync: vi.fn(key => storage.get(key)),
    setStorageSync: vi.fn((key, value) => storage.set(key, value))
  }
  vi.stubGlobal('wx', wx)
  const page = { data: initialInkMotionData(), setData: vi.fn(values => Object.assign(page.data, values)) }
  const motion = createInkMotion(page)
  motion.init()
  page.setData.mockClear()
  return { motion, page, storage, wx }
}

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

describe('decorative ink motion without network or review-state effects', () => {
  it('coalesces a burst of scroll events and keeps decorative displacement bounded', () => {
    const { motion, page } = harness()
    page.data.reviewSession = { id: 'synthetic-review', pendingCount: 3 }
    for (let i = 0; i <= 200; i++) motion.onScroll({ scrollTop: i * 20 })
    expect(page.setData).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(1)
    vi.advanceTimersByTime(80)
    expect(page.setData).toHaveBeenCalledTimes(1)
    expect(page.data.backdropShift).toBe(32)
    expect(page.data.heroShift).toBe(18)
    expect(page.data.reviewSession).toEqual({ id: 'synthetic-review', pendingCount: 3 })
  })

  it('does not send unchanged integer offsets over the page bridge', () => {
    const { motion, page } = harness()
    motion.onScroll({ scrollTop: 100 }); vi.advanceTimersByTime(80)
    const first = { backdropShift: page.data.backdropShift, heroShift: page.data.heroShift }
    page.setData.mockClear()
    motion.onScroll({ scrollTop: 101 }); motion.onScroll({ scrollTop: 102 }); vi.advanceTimersByTime(80)
    expect({ backdropShift: page.data.backdropShift, heroShift: page.data.heroShift }).toEqual(first)
    expect(page.setData).not.toHaveBeenCalled()
  })

  it('plays a single short kite interaction despite repeated taps, then returns to idle', () => {
    const { motion, page } = harness()
    expect(motion.tapKite()).toBe(true)
    for (let i = 0; i < 10; i++) expect(motion.tapKite()).toBe(false)
    expect(page.data.kiteActive).toBe(true)
    expect(vi.getTimerCount()).toBe(1)
    vi.advanceTimersByTime(900)
    expect(page.data.kiteActive).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
    expect(motion.tapKite()).toBe(true)
  })

  it('stops both kinds of motion while hidden and never writes after disposal', () => {
    const { motion, page } = harness()
    motion.onScroll({ scrollTop: 600 }); motion.tapKite()
    expect(vi.getTimerCount()).toBe(2)
    motion.onHide()
    expect(vi.getTimerCount()).toBe(0)
    expect(page.data.motionActive).toBe(false)
    expect(page.data.kiteActive).toBe(false)
    page.setData.mockClear()
    motion.onScroll({ scrollTop: 200 }); expect(motion.tapKite()).toBe(false)
    vi.advanceTimersByTime(2000)
    expect(page.setData).not.toHaveBeenCalled()
    motion.onShow(); motion.onScroll({ scrollTop: 400 }); motion.tapKite()
    page.setData.mockClear(); motion.dispose()
    motion.onShow(); motion.onHide(); motion.onScroll({ scrollTop: 800 }); motion.tapKite(); motion.setReducedMotion(true)
    vi.advanceTimersByTime(2000)
    expect(vi.getTimerCount()).toBe(0)
    expect(page.setData).not.toHaveBeenCalled()
  })

  it('honors the saved reduced-motion choice and persists an explicit change', () => {
    const { motion, page, wx } = harness(true)
    motion.onScroll({ scrollTop: 800 }); expect(motion.tapKite()).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
    expect(page.data.reducedMotion).toBe(true)
    expect(page.data.backdropShift).toBe(0)
    expect(motion.setReducedMotion(false)).toEqual({ saved: true, reducedMotion: false })
    expect(wx.setStorageSync).toHaveBeenCalledWith(PREFERENCE_KEY, false)
    motion.onScroll({ scrollTop: 800 }); expect(motion.tapKite()).toBe(true)
    vi.advanceTimersByTime(80)
    expect(page.data.backdropShift).toBeGreaterThan(0)
  })

  it('picks up a choice made on another tab and cancels already scheduled movement', () => {
    const { motion, page, storage } = harness()
    motion.onScroll({ scrollTop: 600 }); vi.advanceTimersByTime(80)
    expect(page.data.backdropShift).toBeGreaterThan(0)
    motion.tapKite(); motion.onScroll({ scrollTop: 900 })
    storage.set(PREFERENCE_KEY, true)
    motion.onShow()
    expect(page.data.reducedMotion).toBe(true)
    expect(page.data.backdropShift).toBe(0)
    expect(page.data.heroShift).toBe(0)
    expect(page.data.kiteActive).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('keeps local preference changes usable when storage fails and ignores malformed values', () => {
    const { motion, page, wx } = harness('true')
    expect(page.data.reducedMotion).toBe(false)
    wx.getStorageSync.mockImplementation(() => { throw new Error('synthetic unavailable storage') })
    wx.setStorageSync.mockImplementation(() => { throw new Error('synthetic full storage') })
    expect(() => motion.onShow()).not.toThrow()
    expect(motion.setReducedMotion(true)).toEqual({ saved: false, reducedMotion: true })
    expect(() => motion.onShow()).not.toThrow()
    expect(page.data.reducedMotion).toBe(true)
    expect(motion.setReducedMotion('false')).toEqual({ saved: false, reducedMotion: true })
    expect(page.data.reducedMotion).toBe(true)
  })

  it('ignores unusable scroll events and handles overscroll without negative transforms', () => {
    const { motion, page } = harness()
    for (const event of [undefined, {}, {scrollTop:NaN}, {scrollTop:Infinity}, {scrollTop:'200'}]) motion.onScroll(event)
    expect(vi.getTimerCount()).toBe(0)
    motion.onScroll({scrollTop:500}); vi.advanceTimersByTime(80)
    motion.onScroll({scrollTop:-100}); vi.advanceTimersByTime(80)
    expect(page.data.backdropShift).toBe(0)
    expect(page.data.heroShift).toBe(0)
  })
})
