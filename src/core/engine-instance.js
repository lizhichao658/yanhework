import dictionary from './dictionary.json'
import { createEngine } from './rule-engine.js'

/**
 * 单例：词库随包内联，构建期即完成校验。
 * 若词库非法，这里会直接抛错 —— 这是有意为之（Spec §7：绝不静默放行）。
 */
export const engine = createEngine(dictionary)
export const DICTIONARY_VERSION = dictionary.version
