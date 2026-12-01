# 言合 · 实施计划（Implementation Plan）

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 交付一个可交互的微信小程序 + H5「文案检查与多平台改写助手」，在 4 周内跑通 ≥3 个真实运行案例并产齐决赛材料。

**Architecture:** uni-app (Vue3) 一套代码出小程序与 H5；**违规判定由前端本地规则引擎完成**（确定性、零成本、离线可用），**LLM 只负责改写**并藏在二级入口；LLM 调用走腾讯云 CloudBase 云函数代理（绕开小程序 ICP 备案死结），Key 只存在于云函数环境变量；每次运行自动落一条结构化案例记录，决赛材料由产品自动产出。

**Tech Stack:** uni-app 3 (Vue3) + Vite、Vitest、纯净 JSON 词库、腾讯云 CloudBase 云函数 (Node.js 18)、DeepSeek `deepseek-chat` API。

**Spec:** `work/yanhe/docs/specs/2026-10-16-yanhe-design.md`

## Global Constraints

以下为全项目级硬约束，**每个任务都隐含包含本节**，不得违反：

1. **工作目录**：全部代码位于 `C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe\`，不得写到别处。
2. **平台**：uni-app Vue3 + Vite。`H5` 是开发主战场与保底交付，`mp-weixin` 是加分项。任何改动必须**先保证 H5 可运行**，再考虑小程序。
3. **违规判定绝不交给大模型**。大模型只接收已判定好的 `violations` 做改写。违反这条 = 推倒重来。
4. **密钥纪律**：
   - DeepSeek Key **只**存放于 `.env.local`（本地）与 CloudBase 云函数环境变量，**绝不写入任何提交到 git 的文件**。
   - `.gitignore` 必须先于 `git init` 后的第一次提交生效；每次提交前用 `git status --porcelain` 确认没有 `.env.local`。
   - 前端任何代码都**不得**出现 Key。
5. **文案禁用词**（因小程序为个人主体，见 Spec §9.2）：产品内不得出现「合规保证」「诊断」「鉴定」「法律意见」「合规意见」。统一使用「检查 / 提示 / 参考」。代码提交前搜索确认。
6. **词条准入**：词库只收录 `lawRef`（法条或平台规范出处）**非空**的词条。`lawRef` 为空者不进 v1。
7. **词库规模**：v1 目标 **300 条**；分 6 批录入（40 → 90 → 140 → 190 → 240 → 300），每批必须全测试通过。
8. **LLM 参数**：模型固定 `deepseek-chat`，超时 **15s**，**重试 1 次**，失败不得静默放行。
9. **三级风险**：`high` / `medium` / `low`。`medium` 词条一律 `needManualCheck: true`。
10. **异常原则**：LLM 不可用时，**检测功能必须仍然完全可用**。
11. **npm registry**：若默认 registry 不可达，改用 `npm config set registry https://registry.npmmirror.com`。
12. **Node 版本**：≥ 18（本机为 `D:\学习\node.exe`）。
13. **提交频率**：每个任务结束时至少一次 commit，commit message 用 `feat:` / `test:` / `fix:` / `docs:` 前缀。
14. **提示词留痕**：每次修改 `prompts/rewrite-*.md` 必须单独一次 commit，message 写清「vN：改了什么、为什么改」。这是赛事要求的《提示词版本迭代记录》的唯一来源。
15. **测试工具**：Vitest。测试文件放 `tests/`，命名 `*.test.js`。

## 环境前提（开工前需满足）

| 项 | 需求 | 状态 |
|---|---|---|
| Node.js | ≥ 18 | 已装（`D:\学习\node.exe`，需确认版本） |
| npm registry | 可达 | 待验证（Task 0） |
| 微信开发者工具 | 已装 | 已满足 |
| 腾讯云账号 | 实名，用于 CloudBase | 待注册（Task 8） |
| DeepSeek Key + 余额 | ≥ 10 元 | 需用户自行申请（Task 0） |
| git | 已装 | 已满足 |

---

## Task 0: 环境核查与工程初始化

**为什么第一个做这个**：`.gitignore` 必须在**任何**含密钥的文件出现之前建好，顺序反了密钥就会进 git 历史。

**Files:**
- Create: `work/yanhe/.gitignore`
- Create: `work/yanhe/.env.local.example`
- Create: `work/yanhe/docs/env-report.md`

**Interfaces:**
- Consumes: 无
- Produces: 一个已 `git init` 且 `.env.local` 已被忽略的仓库；后续所有任务在此目录内进行。

- [ ] **Step 1: 确认 Node / npm 版本**

Run:
```powershell
node -v
npm -v
```
Expected: `v18.x` 或更高；npm 有版本号输出。
若 `node` 不是命令，改用完整路径 `& 'D:\学习\node.exe' -v`，并把该路径加入 PATH 或后续命令统一用完整路径。

- [ ] **Step 2: 测试 npm registry 连通性**

Run:
```powershell
npm ping
```
Expected: `Ping success`。
失败则执行：
```powershell
npm config set registry https://registry.npmmirror.com
npm ping
```
`npmmirror` 也失败 → **停下**，先解决网络，否则 Task 1 必定卡死。

- [ ] **Step 3: git init**

Run:
```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
git init
git branch -M main
```
Expected: `Initialized empty Git repository`。

- [ ] **Step 4: 写 `.gitignore`（必须包含密钥与环境）**

写入 `work/yanhe/.gitignore`：
```gitignore
# ---- 密钥与环境（最高优先级，禁止移动位置） ----
.env
.env.local
.env.*.local
*.key
secrets/**

# ---- 依赖与构建产物 ----
node_modules/
dist/
unpackage/
.hbuilderx/

# ---- 云函数依赖 ----
cloudfunctions/**/node_modules/

# ---- 运行产物 ----
outputs/*.mp4
outputs/*.zip
*.log
.DS_Store
```

- [ ] **Step 5: 确认 `.env.local` 已被忽略**

Run:
```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
'DEEPSEEK_API_KEY=test' | Out-File -FilePath .env.local -Encoding utf8 -NoNewline
git check-ignore -v .env.local
git status --porcelain
```
Expected: `git check-ignore` 输出 `.gitignore:3:.env.local ...`；`git status --porcelain` 输出中**没有** `.env.local`。
若 `.env.local` 出现在 status 里 → 停止，先修 `.gitignore`。

- [ ] **Step 6: 写 `.env.local.example`（可提交，不含真实 Key）**

写入 `work/yanhe/.env.local.example`：
```dotenv
# 复制为 .env.local 后填入真实值。.env.local 永不提交。
DEEPSEEK_API_KEY=
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_MODEL=deepseek-chat
```

- [ ] **Step 7: 用户创建真实 `.env.local`**

请团队负责人在 `work/yanhe/.env.local` 中填入真实 Key（格式同上）。
注意：**不要在聊天工具、群公告、文档里再张贴 Key**。已在聊天记录里出现过的 Key，按 Spec §9.5 在提交作品前轮换一次。

- [ ] **Step 8: 写环境报告**

写入 `work/yanhe/docs/env-report.md`，记录：Node 版本、npm 版本、registry、微信开发者工具版本、是否有可用腾讯云账号、DeepSeek 余额、以及任何异常。

- [ ] **Step 9: 首次提交**

```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
git add .
git status --porcelain
git commit -m "chore: init repo with gitignore, env template and design docs"
```
Expected: status 中无 `.env.local`；commit 成功。

---

## Task 1: uni-app 工程骨架跑通 H5

**Files:**
- Create: `work/yanhe/package.json`
- Create: `work/yanhe/vite.config.js`
- Create: `work/yanhe/index.html`
- Create: `work/yanhe/src/main.js`
- Create: `work/yanhe/src/App.vue`
- Create: `work/yanhe/src/pages.json`
- Create: `work/yanhe/src/manifest.json`
- Create: `work/yanhe/src/pages/index/index.vue`

**Interfaces:**
- Consumes: Task 0 的仓库
- Produces: `npm run dev:h5` 可启动的开发服务器；`src/pages/index/index.vue` 作为首页入口；后续任务的 UI 都挂在这里。

- [ ] **Step 1: 写 `package.json`**

写入 `work/yanhe/package.json`：
```json
{
  "name": "yanhe",
  "version": "0.1.0",
  "private": true,
  "description": "言合 · 老字号与非遗内容检查与多平台改写助手",
  "scripts": {
    "dev:h5": "uni",
    "build:h5": "uni build",
    "dev:mp-weixin": "uni -p mp-weixin",
    "build:mp-weixin": "uni build -p mp-weixin",
    "test": "vitest run",
    "test:watch": "vitest",
    "sync:prompts": "node scripts/sync-prompts.mjs"
  },
  "dependencies": {
    "@dcloudio/uni-app": "latest",
    "@dcloudio/uni-components": "latest",
    "@dcloudio/uni-h5": "latest",
    "vue": "^3.4.0"
  },
  "devDependencies": {
    "@dcloudio/vite-plugin-uni": "latest",
    "vite": "^5.2.0",
    "vitest": "^1.6.0"
  }
}
```
说明：npm 上 `@dcloudio/*` 的 `latest` 标签指向 **Vue 2** 版本，不能用于本项目。这里统一锁定官方 Vue 3 稳定版 `3.0.0-5020620260917001`；`@dcloudio/vite-plugin-uni` 的 peer 要求 Vite 必须为 `5.2.8`，Vue 锁定 `3.4.21`。升级时必须四个包与 Vite 一起对齐。

- [ ] **Step 2: 安装依赖**

Run:
```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
npm install
```
Expected: 生成 `node_modules/`，无 `ERESOLVE` 报错。
若出现版本不匹配告警，执行官方对齐工具：
```powershell
npx @dcloudio/uvm@latest
```

- [ ] **Step 3: 验证 uni 命令存在**

Run:
```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
npx uni --version
```
Expected: 输出版本号。若报「不是内部或外部命令」，说明 `@dcloudio/vite-plugin-uni` 未装成功，回到 Step 2。

- [ ] **Step 4: 写 `vite.config.js`**

```js
import { defineConfig } from 'vite'
import uni from '@dcloudio/vite-plugin-uni'

export default defineConfig({
  plugins: [uni()],
  server: { host: '127.0.0.1', port: 5173 }
})
```

- [ ] **Step 5: 写 `index.html`**

```html
<!DOCTYPE html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta
      name="viewport"
      content="width=device-width,initial-scale=1.0,maximum-scale=1.0,user-scalable=no"
    />
    <title>言合 · 文案检查助手</title>
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="/src/main.js"></script>
  </body>
</html>
```

- [ ] **Step 6: 写 `src/main.js`**

```js
import { createSSRApp } from 'vue'
import App from './App.vue'

export function createApp() {
  const app = createSSRApp(App)
  return { app }
}
```

- [ ] **Step 7: 写 `src/App.vue`**

```vue
<script setup>
import { onLaunch } from '@dcloudio/uni-app'

onLaunch(() => {
  console.log('[言合] 启动')
})
</script>

<style>
page {
  background-color: #f7f8fa;
}
</style>
```

- [ ] **Step 8: 写 `src/pages.json`**

```json
{
  "pages": [
    {
      "path": "pages/index/index",
      "style": {
        "navigationBarTitleText": "言合 · 文案检查"
      }
    }
  ],
  "globalStyle": {
    "navigationBarTextStyle": "black",
    "navigationBarBackgroundColor": "#FFFFFF",
    "backgroundColor": "#F7F8FA"
  }
}
```

- [ ] **Step 9: 写 `src/manifest.json`**

```json
{
  "name": "言合",
  "appid": "",
  "description": "老字号与非遗内容检查与多平台改写助手",
  "versionName": "0.1.0",
  "versionCode": "100",
  "mp-weixin": {
    "appid": "",
    "setting": {
      "urlCheck": false,
      "es6": true,
      "minified": true
    },
    "usingComponents": true
  },
  "h5": {
    "router": { "mode": "hash" },
    "title": "言合 · 文案检查助手"
  },
  "vueVersion": "3"
}
```
`mp-weixin.appid` 留空，Task 14 拿到 AppID 后回填。

- [ ] **Step 10: 写首页占位 `src/pages/index/index.vue`**

```vue
<script setup>
import { ref } from 'vue'

const ready = ref('骨架已跑通')
</script>

<template>
  <view class="page">
    <view class="title">言合</view>
    <view class="sub">{{ ready }}</view>
  </view>
</template>

<style scoped>
.page {
  padding: 48rpx 32rpx;
}
.title {
  font-size: 48rpx;
  font-weight: 600;
}
.sub {
  margin-top: 16rpx;
  color: #666;
  font-size: 28rpx;
}
</style>
```

- [ ] **Step 11: 启动 H5 开发服务器**

Run:
```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
npm run dev:h5
```
Expected: 终端输出本地地址（默认 `http://localhost:5173`）。浏览器打开应看到「言合 / 骨架已跑通」。
注意：该命令会一直运行，属于常驻进程，验证完按 `Ctrl+C` 停止。

- [ ] **Step 12: 提交**

```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
git add .
git commit -m "feat: uni-app skeleton running on H5"
```
---

## Task 2: 词库结构与校验器（含种子词条 26 条）

**Files:**
- Create: `work/yanhe/src/core/dictionary.json`
- Create: `work/yanhe/src/core/dictionary-schema.js`
- Create: `work/yanhe/tests/dictionary-schema.test.js`

**Interfaces:**
- Consumes: Task 1 的工程
- Produces:
  - `dictionary.json` 结构：`{ version, updated, entries: Entry[] }`
  - `Entry`：`{ id, category, categoryName, riskLevel, patterns, matchMode, needManualCheck, lawRef, reason, suggestion, scenes? }`
  - `validateDictionary(dict) -> { ok: boolean, errors: string[] }`（从 `src/core/dictionary-schema.js` 导出）

**关于类目数量的说明**：Spec §5.2 原列 10 类。本任务在实施中**新增第 11 类 `competitor_misuse`（竞品贬低 / 他人商标误用）**，原因是 Spec §8.4 的运行案例 C6 要求「含竞品商标应触发侵权提示」，归入现有 10 类中的任何一类都语义不符。此项已同步回写 Spec §5.2。

- [ ] **Step 1: 写规则引擎的输入契约测试（先失败）**

写入 `work/yanhe/tests/dictionary-schema.test.js`：
```js
import { describe, it, expect } from 'vitest'
import { validateDictionary } from '../src/core/dictionary-schema.js'
import seed from '../src/core/dictionary.json'

const validEntry = {
  id: 'T-001',
  category: 'absolute_term',
  categoryName: '绝对化用语',
  riskLevel: 'high',
  patterns: ['第一'],
  matchMode: 'substring',
  needManualCheck: false,
  lawRef: '《中华人民共和国广告法》第九条第（三）项',
  reason: '绝对化用语',
  suggestion: '改为客观表述'
}

function wrap(entries) {
  return { version: '1.0.0', updated: '2026-10-20', entries }
}

describe('validateDictionary', () => {
  it('接受合法词库', () => {
    const r = validateDictionary(wrap([validEntry]))
    expect(r.ok).toBe(true)
    expect(r.errors).toEqual([])
  })

  it('项目自带的 dictionary.json 必须通过校验', () => {
    const r = validateDictionary(seed)
    expect(r.errors).toEqual([])
    expect(r.ok).toBe(true)
  })

  it('拒绝缺少 lawRef 的词条', () => {
    const e = { ...validEntry, lawRef: '' }
    const r = validateDictionary(wrap([e]))
    expect(r.ok).toBe(false)
    expect(r.errors.join()).toContain('lawRef')
  })

  it('拒绝 id 重复', () => {
    const r = validateDictionary(wrap([validEntry, { ...validEntry }]))
    expect(r.ok).toBe(false)
    expect(r.errors.join()).toContain('重复')
  })

  it('拒绝未知 category', () => {
    const r = validateDictionary(wrap([{ ...validEntry, category: 'unknown_cat' }]))
    expect(r.ok).toBe(false)
    expect(r.errors.join()).toContain('category')
  })

  it('拒绝未知 riskLevel', () => {
    const r = validateDictionary(wrap([{ ...validEntry, riskLevel: 'critical' }]))
    expect(r.ok).toBe(false)
    expect(r.errors.join()).toContain('riskLevel')
  })

  it('拒绝空的 patterns', () => {
    const r = validateDictionary(wrap([{ ...validEntry, patterns: [] }]))
    expect(r.ok).toBe(false)
    expect(r.errors.join()).toContain('patterns')
  })

  it('拒绝无法编译的正则词条', () => {
    const r = validateDictionary(wrap([{ ...validEntry, matchMode: 'regex', patterns: ['([a-z'] }]))
    expect(r.ok).toBe(false)
    expect(r.errors.join()).toContain('正则')
  })

  it('medium 风险词条必须标记 needManualCheck', () => {
    const r = validateDictionary(wrap([{ ...validEntry, riskLevel: 'medium', needManualCheck: false }]))
    expect(r.ok).toBe(false)
    expect(r.errors.join()).toContain('needManualCheck')
  })

  it('拒绝空词库', () => {
    const r = validateDictionary(wrap([]))
    expect(r.ok).toBe(false)
  })
})
```

- [ ] **Step 2: 运行测试，确认失败**

Run:
```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
npm test
```
Expected: FAIL —— 找不到 `../src/core/dictionary-schema.js`。

- [ ] **Step 3: 写校验器**

写入 `work/yanhe/src/core/dictionary-schema.js`：
```js
export const CATEGORIES = [
  'absolute_term',
  'efficacy_claim',
  'data_claim',
  'heritage_claim',
  'medical_claim',
  'certification',
  'price_claim',
  'platform_restricted',
  'superstition',
  'discriminatory',
  'competitor_misuse'
]

export const RISK_LEVELS = ['high', 'medium', 'low']

const REQUIRED_STRING_FIELDS = ['id', 'category', 'categoryName', 'riskLevel', 'lawRef', 'reason', 'suggestion']

/**
 * 校验词库结构。
 * 原则：宁可拒绝加载，也不静默放行（Spec §7）。
 */
export function validateDictionary(dict) {
  const errors = []

  if (!dict || typeof dict !== 'object') {
    return { ok: false, errors: ['词库不是对象'] }
  }
  if (typeof dict.version !== 'string' || dict.version.length === 0) {
    errors.push('缺少 version')
  }
  if (typeof dict.updated !== 'string' || dict.updated.length === 0) {
    errors.push('缺少 updated')
  }
  if (!Array.isArray(dict.entries) || dict.entries.length === 0) {
    errors.push('entries 必须是非空数组')
    return { ok: false, errors }
  }

  const seen = new Set()

  dict.entries.forEach((e, i) => {
    const at = `entries[${i}]`
    if (!e || typeof e !== 'object') {
      errors.push(`${at} 不是对象`)
      return
    }

    REQUIRED_STRING_FIELDS.forEach((f) => {
      if (typeof e[f] !== 'string' || e[f].trim().length === 0) {
        errors.push(`${at}.${f} 缺失或为空`)
      }
    })

    if (typeof e.id === 'string' && e.id.length > 0) {
      if (seen.has(e.id)) {
        errors.push(`${at}.id 重复：${e.id}`)
      }
      seen.add(e.id)
    }

    if (typeof e.category === 'string' && !CATEGORIES.includes(e.category)) {
      errors.push(`${at}.category 未知：${e.category}`)
    }

    if (typeof e.riskLevel === 'string' && !RISK_LEVELS.includes(e.riskLevel)) {
      errors.push(`${at}.riskLevel 未知：${e.riskLevel}`)
    }

    if (!Array.isArray(e.patterns) || e.patterns.length === 0) {
      errors.push(`${at}.patterns 必须是非空数组`)
    } else if (!e.patterns.every((x) => typeof x === 'string' && x.length > 0)) {
      errors.push(`${at}.patterns 含非字符串或空串`)
    }

    const mode = e.matchMode === undefined ? 'substring' : e.matchMode
    if (mode !== 'substring' && mode !== 'regex') {
      errors.push(`${at}.matchMode 未知：${e.matchMode}`)
    }
    if (mode === 'regex' && Array.isArray(e.patterns)) {
      e.patterns.forEach((pt) => {
        try {
          new RegExp(pt)
        } catch (err) {
          errors.push(`${at} 正则无法编译：${pt}`)
        }
      })
    }

    if (e.riskLevel === 'medium' && e.needManualCheck !== true) {
      errors.push(`${at} medium 风险词条必须 needManualCheck: true`)
    }
  })

  return { ok: errors.length === 0, errors }
}
```

- [ ] **Step 4: 写种子词库（26 条，覆盖全部 11 类）**

写入 `work/yanhe/src/core/dictionary.json`：
```json
{
  "version": "1.0.0",
  "updated": "2026-10-20",
  "entries": [
    { "id": "ADV-001", "category": "absolute_term", "categoryName": "绝对化用语", "riskLevel": "high",
      "patterns": ["全国第一", "第一品牌", "排名第一", "行业第一", "第一选择"], "matchMode": "substring", "needManualCheck": false,
      "lawRef": "《中华人民共和国广告法》第九条第（三）项", "reason": "广告不得使用“国家级”“最高级”“最佳”等绝对化用语", "suggestion": "改为可证实的客观事实，如“创立于 1907 年”" },

    { "id": "ADV-002", "category": "absolute_term", "categoryName": "绝对化用语", "riskLevel": "high",
      "patterns": ["最正宗", "最地道", "最传统", "最正宗的味道", "最好吃"], "matchMode": "substring", "needManualCheck": false,
      "lawRef": "《中华人民共和国广告法》第九条第（三）项", "reason": "“最”字类最高级表述属绝对化用语", "suggestion": "改为“传统工艺制作”“沿用老配方”等描述性表述" },

    { "id": "ADV-003", "category": "absolute_term", "categoryName": "绝对化用语", "riskLevel": "high",
      "patterns": ["顶级", "极品", "绝无仅有", "独一无二", "无法超越"], "matchMode": "substring", "needManualCheck": false,
      "lawRef": "《中华人民共和国广告法》第九条第（三）项", "reason": "绝对化用语", "suggestion": "改为具体可核实的工艺或原料描述" },

    { "id": "ADV-004", "category": "absolute_term", "categoryName": "绝对化用语", "riskLevel": "high",
      "patterns": ["国家级", "国家一级", "国家级产品", "国家级品质"], "matchMode": "substring", "needManualCheck": false,
      "lawRef": "《中华人民共和国广告法》第九条第（三）项", "reason": "“国家级”为明文列举的禁止用语", "suggestion": "删除该表述，或改为有正式文件依据的具体称号并注明文号" },

    { "id": "ADV-005", "category": "absolute_term", "categoryName": "绝对化用语", "riskLevel": "high",
      "patterns": ["100%有效", "百分百有效", "100%纯正", "绝对不会"], "matchMode": "substring", "needManualCheck": false,
      "lawRef": "《中华人民共和国广告法》第四条", "reason": "无科学依据的百分百承诺属引人误解的内容", "suggestion": "删除比例承诺，改为可核查的原料或工序说明" },

    { "id": "EFF-001", "category": "efficacy_claim", "categoryName": "功效承诺", "riskLevel": "high",
      "patterns": ["立刻见效", "马上见效", "立竿见影", "一次见效", "当天见效"], "matchMode": "substring", "needManualCheck": false,
      "lawRef": "《中华人民共和国广告法》第十七条", "reason": "非医疗商品广告不得涉及疾病治疗功能或使用医疗用语", "suggestion": "改为“传统工艺制作”“本品为食品，不具治疗作用”" },

    { "id": "EFF-002", "category": "efficacy_claim", "categoryName": "功效承诺", "riskLevel": "high",
      "patterns": ["根治", "包治", "治愈", "药到病除", "彻底治愈"], "matchMode": "substring", "needManualCheck": false,
      "lawRef": "《中华人民共和国广告法》第十七条", "reason": "除医疗、药品、医疗器械广告外，禁止涉及疾病治疗功能", "suggestion": "删除治疗性表述；如为药品须完全另按药品广告规则处理" },

    { "id": "EFF-003", "category": "efficacy_claim", "categoryName": "功效承诺", "riskLevel": "high",
      "patterns": ["增强免疫力", "提高免疫力", "抗疲劳", "延缓衰老"], "matchMode": "substring", "needManualCheck": false,
      "lawRef": "《中华人民共和国食品安全法》第七十三条", "reason": "普通食品广告不得涉及疾病预防、治疗功能，保健功能宣称需批准文号", "suggestion": "改为配料与口味的客观描述；如属注册保健食品，须标注批准文号" },

    { "id": "MED-001", "category": "medical_claim", "categoryName": "医疗用语", "riskLevel": "high",
      "patterns": ["治疗", "疗效", "药用", "杀菌", "消炎", "抑菌"], "matchMode": "substring", "needManualCheck": false,
      "lawRef": "《中华人民共和国广告法》第十七条", "reason": "非医疗商品广告使用医疗用语，易与药品混淆", "suggestion": "改为“清洁”“日常护理”等非医疗表述" },

    { "id": "MED-002", "category": "medical_claim", "categoryName": "医疗用语", "riskLevel": "high",
      "patterns": ["祖传秘方", "宫廷秘方", "千年古方", "秘制药方"], "matchMode": "substring", "needManualCheck": false,
      "lawRef": "《中华人民共和国广告法》第十七条、第二十八条", "reason": "秘方类表述难以核实且暗示疗效", "suggestion": "改为可公开的配方来源或工艺传承说明" },

    { "id": "DAT-001", "category": "data_claim", "categoryName": "无从证实的数据", "riskLevel": "high",
      "patterns": ["销量第一", "销量领先", "份额第一", "市场占有率"], "matchMode": "substring", "needManualCheck": false,
      "lawRef": "《中华人民共和国反不正当竞争法》第八条", "reason": "销售状况、曾获荣誉等作虚假或引人误解的商业宣传属违法", "suggestion": "删除排名类数据；若确有第三方数据，须注明来源、口径与统计时间" },

    { "id": "DAT-002", "category": "data_claim", "categoryName": "无从证实的数据", "riskLevel": "high",
      "patterns": ["全网最低价", "史上最低", "全网最便宜"], "matchMode": "substring", "needManualCheck": false,
      "lawRef": "《中华人民共和国价格法》第十四条", "reason": "利用虚假或使人误解的价格手段诱骗交易", "suggestion": "删除“最低价”类绝对价格表述，改为明示具体价格与活动期限" },

    { "id": "DAT-003", "category": "data_claim", "categoryName": "无从证实的数据", "riskLevel": "high",
      "patterns": ["零差评", "好评如潮", "复购率", "回购率"], "matchMode": "substring", "needManualCheck": false,
      "lawRef": "《中华人民共和国电子商务法》第十七条", "reason": "不得虚构交易、编造用户评价；无出处的比率属无依据数据", "suggestion": "删除该数据，或引用可核查的公开报告并注明出处" },

    { "id": "HER-001", "category": "heritage_claim", "categoryName": "历史与资质表述", "riskLevel": "medium",
      "patterns": ["百年老字号", "百年传承", "百年品牌", "百年老店"], "matchMode": "substring", "needManualCheck": true,
      "lawRef": "《中华人民共和国广告法》第四条", "reason": "“百年”属可核查的历时表述，无史料佐证时构成引人误解", "suggestion": "核对创号年份，改为“创立于 XXXX 年”，并保留史料出处" },

    { "id": "HER-002", "category": "heritage_claim", "categoryName": "历史与资质表述", "riskLevel": "medium",
      "patterns": ["非遗", "非物质文化遗产", "国家级非遗", "省级非遗"], "matchMode": "substring", "needManualCheck": true,
      "lawRef": "《中华人民共和国非物质文化遗产法》第十三条、第十八条", "reason": "非遗名录存在国家级、省级、市级、县级之分，表述须与实际名录层级一致", "suggestion": "写全“列入第X批XX级非物质文化遗产代表性项目名录（项目编号）”，无编号则删除" },

    { "id": "HER-003", "category": "heritage_claim", "categoryName": "历史与资质表述", "riskLevel": "medium",
      "patterns": ["正宗", "祖传", "老字号"], "matchMode": "substring", "needManualCheck": true,
      "lawRef": "《中华人民共和国广告法》第四条", "reason": "“正宗”“祖传”需有可核实的传承依据", "suggestion": "改为可核查表述，如“沿用 1915 年配方”“由第 4 代传承人制作”" },

    { "id": "CRT-001", "category": "certification", "categoryName": "认证与权威背书", "riskLevel": "high",
      "patterns": ["免检", "国家免检", "免检产品"], "matchMode": "substring", "needManualCheck": false,
      "lawRef": "《中华人民共和国广告法》第九条第（三）项、第二十八条", "reason": "国家免检制度已废止，继续使用构成虚假宣传", "suggestion": "删除“免检”表述，改为可核查的质量检测信息" },

    { "id": "CRT-002", "category": "certification", "categoryName": "认证与权威背书", "riskLevel": "high",
      "patterns": ["国家认证", "权威机构推荐", "国家推荐", "政府指定"], "matchMode": "substring", "needManualCheck": false,
      "lawRef": "《中华人民共和国广告法》第九条第（二）项", "reason": "使用国家机关名义或形象，或借“国家”名义为商品作推荐、证明", "suggestion": "删除；如确有第三方认证，须写明认证机构全称与证书编号" },

    { "id": "PRI-001", "category": "price_claim", "categoryName": "价格误导", "riskLevel": "medium",
      "patterns": ["原价", "亏本清仓", "跳楼价", "血亏"], "matchMode": "substring", "needManualCheck": true,
      "lawRef": "《明码标价和禁止价格欺诈规定》第十九条", "reason": "“原价”须为促销前七日内实际成交的最低价格，虚构原价属价格欺诈", "suggestion": "改为真实的划线价或直接标注现价，并写明活动期限" },

    { "id": "PRI-002", "category": "price_claim", "categoryName": "价格误导", "riskLevel": "medium",
      "patterns": ["免费送", "0元学", "免费领", "白送"], "matchMode": "substring", "needManualCheck": true,
      "lawRef": "《中华人民共和国广告法》第八条", "reason": "附条件的“免费”未同时明示条件，属表示不准确、不清楚", "suggestion": "在同屏位置明示附加条件（如“需满 99 元包邮”）" },

    { "id": "PLT-001", "category": "platform_restricted", "categoryName": "平台限制词", "riskLevel": "medium",
      "patterns": ["点击领取", "点击抽奖", "集赞", "点赞抽奖"], "matchMode": "substring", "needManualCheck": true,
      "lawRef": "《微信外部链接内容管理规范》第 4.1 条（诱导行为）", "reason": "以奖励诱导用户点击、点赞，属平台明令禁止的诱导行为", "suggestion": "删除诱导性引导，改为“了解详情”等中性表述" },

    { "id": "PLT-002", "category": "platform_restricted", "categoryName": "平台限制词", "riskLevel": "medium",
      "patterns": ["加微信", "私聊我", "加VX", "加微信咨询"], "matchMode": "substring", "needManualCheck": true,
      "lawRef": "《微信外部链接内容管理规范》第 4.2 条、《小红书社区规范》（导流限制）", "reason": "站外导流在多数内容平台受限", "suggestion": "改为“在平台内留言咨询”，或使用平台官方客服入口" },

    { "id": "PLT-003", "category": "platform_restricted", "categoryName": "平台限制词", "riskLevel": "medium",
      "patterns": ["转发到5个群", "分享得福利", "转发朋友圈领"], "matchMode": "substring", "needManualCheck": true,
      "lawRef": "《微信外部链接内容管理规范》第 4.1 条（诱导分享）", "reason": "以利益诱导用户分享，属诱导分享", "suggestion": "删除分享换奖励的表述" },

    { "id": "SUP-001", "category": "superstition", "categoryName": "封建迷信", "riskLevel": "medium",
      "patterns": ["招财", "辟邪", "转运", "消灾", "开光"], "matchMode": "substring", "needManualCheck": true,
      "lawRef": "《中华人民共和国广告法》第九条第（八）项", "reason": "广告不得含有迷信内容", "suggestion": "改为文化寓意类中性表述（如“寓意吉祥的传统纹样”），并避免因果承诺" },

    { "id": "DIS-001", "category": "discriminatory", "categoryName": "歧视性表述", "riskLevel": "high",
      "patterns": ["男人专属", "女人别碰", "老年人别用", "外地人勿入"], "matchMode": "substring", "needManualCheck": false,
      "lawRef": "《中华人民共和国广告法》第九条第（九）项", "reason": "广告不得含有民族、种族、宗教、性别歧视的内容", "suggestion": "改为中性适用人群描述" },

    { "id": "CMP-001", "category": "competitor_misuse", "categoryName": "竞品贬低与商标误用", "riskLevel": "high",
      "patterns": ["其他都是假货", "比某品牌好", "某某不如我们", "同行都是劣质"], "matchMode": "substring", "needManualCheck": false,
      "lawRef": "《中华人民共和国广告法》第十三条、《中华人民共和国商标法》第五十七条", "reason": "不得贬低其他生产经营者的商品或服务；未经许可使用他人商标可能构成侵权", "suggestion": "删除竞品比较与他人商标，改为自身可核实的优势描述" }
  ]
}
```

- [ ] **Step 5: 运行测试，确认通过**

Run:
```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
npm test
```
Expected: PASS，11 个用例全部通过。

- [ ] **Step 6: 提交**

```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
git add src/core/dictionary.json src/core/dictionary-schema.js tests/dictionary-schema.test.js
git commit -m "feat: dictionary schema validator with 26 seed entries across 11 categories"
```

---

## Task 2b: 词库扩充至 300 条

**为什么不把 300 条写进计划**：词条是**内容工作**，必须逐条核对法条原文才能写，计划里预先编造 274 条无出处的词条，等于违背 Global Constraint 6。本任务规定**来源、模板、批量与验收标准**，由团队执行。

**Files:**
- Modify: `work/yanhe/src/core/dictionary.json`（每批追加）
- Create: `work/yanhe/docs/dictionary-sources.md`（来源台账）

**Interfaces:**
- Consumes: Task 2 的 `validateDictionary`
- Produces: `dictionary.json` 的 `entries` 达到 300 条，`version` 递增。

- [ ] **Step 1: 建立来源台账**

写入 `work/yanhe/docs/dictionary-sources.md`，逐条登记来源链接与抄录日期。**允许的来源只有**：

1. 法律原文：国家法律法规数据库 `https://flk.npc.gov.cn/`
2. 部门规章与规范性文件：国家市场监督管理总局 `https://www.samr.gov.cn/`
3. 平台的官方规范页：微信《外部链接内容管理规范》、小红书《社区规范》、抖音《社区自律公约》、淘宝《商品发布规范》
4. 市场监管总局公布的**违法广告典型案例**（每案提取一条实际被处罚的表述）

**禁止**：从「某某违禁词大全」这类无出处的聚合网站抄录。

- [ ] **Step 2: 按批次扩充（每批 +50 条）**

批次与目标条数：40（Task 2 已有 26，本批补 14）→ 90 → 140 → 190 → 240 → 300。

每批的写法：
1. 从台账里挑来源
2. 按 Task 2 的 Entry 模板逐条写入（11 个字段一个不少，`lawRef` 必须能点回原文）
3. `version` 升一位小数（如 `1.0.0` → `1.1.0`）
4. 跑测试
5. 提交

每批的命令：
```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
npm test
git add src/core/dictionary.json docs/dictionary-sources.md
git commit -m "feat(dict): expand to 90 entries from 广告法/平台规范 sources"
```

- [ ] **Step 3: 每批完成后做一次自检**

自检清单（贴到 commit message 里）：
- [ ] 新增词条的 `lawRef` 都能在台账里找到对应链接
- [ ] 没有与已有词条 `patterns` 完全重复的条目
- [ ] 所有 `medium` 词条的 `needManualCheck` 都是 `true`
- [ ] `patterns` 里没有过短的裸词（长度 < 2 的纯 ASCII 词条必须解释合法性）
- [ ] `npm test` 全绿

- [ ] **Step 4: 达到 300 条后冻结 v1**

```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
git commit -m "feat(dict): freeze dictionary v1 at 300 entries"
```
冻结后词库改动一律走新版本号，且必须在案例记录里体现（Spec §5.3 的 `dictionaryVersion`）。

---

## Task 3: 规则引擎核心 `analyze()`

**Files:**
- Create: `work/yanhe/src/core/rule-engine.js`
- Create: `work/yanhe/tests/rule-engine.test.js`

**Interfaces:**
- Consumes: `dictionary.json`（结构见 Task 2）
- Produces:
  - `createEngine(dictionary) -> { version, analyze(text, options) }`
  - `analysis = { ok, dictionaryVersion, isMarketingContent, violations, summary }`
  - `violation = { entryId, violationId, matchedText, start, end, category, categoryName, riskLevel, lawRef, reason, suggestion, needManualCheck }`
  - `summary = { total, high, medium, low }`
  - `options = { scene?: 'laozihao' | 'feiyi' | 'other' }`

- [ ] **Step 1: 写失败测试**

写入 `work/yanhe/tests/rule-engine.test.js`：
```js
import { describe, it, expect } from 'vitest'
import { createEngine } from '../src/core/rule-engine.js'

const dict = {
  version: '9.9.9',
  updated: '2026-10-20',
  entries: [
    {
      id: 'A-1', category: 'absolute_term', categoryName: '绝对化用语', riskLevel: 'high',
      patterns: ['最正宗', '第一'], matchMode: 'substring', needManualCheck: false,
      lawRef: 'ref-a', reason: 'r', suggestion: 's'
    },
    {
      id: 'A-2', category: 'absolute_term', categoryName: '绝对化用语', riskLevel: 'high',
      patterns: ['最正宗的传统工艺'], matchMode: 'substring', needManualCheck: false,
      lawRef: 'ref-b', reason: 'r', suggestion: 's'
    },
    {
      id: 'B-1', category: 'data_claim', categoryName: '无从证实的数据', riskLevel: 'medium',
      patterns: ['销量第一'], matchMode: 'substring', needManualCheck: true,
      lawRef: 'ref-c', reason: 'r', suggestion: 's'
    },
    {
      id: 'C-1', category: 'price_claim', categoryName: '价格误导', riskLevel: 'low',
      patterns: ['^\\d+元包邮$'], matchMode: 'regex', needManualCheck: false,
      lawRef: 'ref-d', reason: 'r', suggestion: 's'
    },
    {
      id: 'D-1', category: 'heritage_claim', categoryName: '历史与资质表述', riskLevel: 'medium',
      patterns: ['非遗'], matchMode: 'substring', needManualCheck: true,
      lawRef: 'ref-e', reason: 'r', suggestion: 's', scenes: ['feiyi']
    }
  ]
}

const engine = createEngine(dict)

describe('createEngine.analyze', () => {
  it('版本号取自词库', () => {
    expect(engine.version).toBe('9.9.9')
  })

  it('返回空结果而不抛错（空输入）', () => {
    const r = engine.analyze('')
    expect(r.ok).toBe(true)
    expect(r.violations).toEqual([])
    expect(r.summary.total).toBe(0)
  })

  it('命中子串并可定位位置', () => {
    const r = engine.analyze('这是最正宗的阿胶')
    const hit = r.violations.find((v) => v.entryId === 'A-1')
    expect(hit).toBeTruthy()
    expect(hit.matchedText).toBe('最正宗')
    expect(hit.start).toBe(2)
    expect(hit.end).toBe(5)
    expect(hit.violationId).toBe('A-1@2-5')
  })

  it('同一词条重复命中时生成不同的 violationId', () => {
    const r = engine.analyze('最正宗，最正宗')
    const ids = r.violations.filter((v) => v.entryId === 'A-1').map((v) => v.violationId)
    expect(ids).toEqual(['A-1@0-3', 'A-1@4-7'])
  })

  it('重叠命中只保留最长的一条', () => {
    const r = engine.analyze('最正宗的传统工艺')
    const ids = r.violations.map((v) => v.entryId)
    expect(ids).toContain('A-2')
    expect(ids).not.toContain('A-1')
  })

  it('同位置同长度时保留风险更高者', () => {
    const d2 = {
      version: '1', updated: 'd',
      entries: [
        { id: 'L-1', category: 'price_claim', categoryName: '价格误导', riskLevel: 'low', patterns: ['老字号'], matchMode: 'substring', needManualCheck: false, lawRef: 'x', reason: 'r', suggestion: 's' },
        { id: 'H-1', category: 'heritage_claim', categoryName: '历史与资质表述', riskLevel: 'high', patterns: ['老字号'], matchMode: 'substring', needManualCheck: false, lawRef: 'x', reason: 'r', suggestion: 's' }
      ]
    }
    const r2 = createEngine(d2).analyze('老字号')
    expect(r2.violations).toHaveLength(1)
    expect(r2.violations[0].entryId).toBe('H-1')
  })

  it('结果按出现位置升序', () => {
    const r = engine.analyze('最正宗，而且销量第一')
    const starts = r.violations.map((v) => v.start)
    expect([...starts].sort((a, b) => a - b)).toEqual(starts)
  })

  it('支持 regex 词条', () => {
    const r = engine.analyze('99元包邮')
    expect(r.violations.map((v) => v.entryId)).toContain('C-1')
  })

  it('scenes 限定的词条只在对应场景生效', () => {
    expect(engine.analyze('非遗', { scene: 'laozihao' }).violations).toHaveLength(0)
    expect(engine.analyze('非遗', { scene: 'feiyi' }).violations).toHaveLength(1)
    expect(engine.analyze('非遗').violations).toHaveLength(0)
  })

  it('summary 统计正确', () => {
    const r = engine.analyze('最正宗，销量第一')
    expect(r.summary.total).toBe(2)
    expect(r.summary.high).toBe(1)
    expect(r.summary.medium).toBe(1)
    expect(r.summary.low).toBe(0)
  })

  it('透传 lawRef 与 needManualCheck', () => {
    const r = engine.analyze('销量第一')
    expect(r.violations[0].lawRef).toBe('ref-c')
    expect(r.violations[0].needManualCheck).toBe(true)
  })

  it('短词高风险命中仍强制需要人工确认', () => {
    const r = engine.analyze('第一')
    const hit = r.violations.find((v) => v.entryId === 'A-1')
    expect(hit).toBeTruthy()
    expect(hit.riskLevel).toBe('high')
    expect(hit.needManualCheck).toBe(true)
  })

  it('词库结构非法时抛错，不静默放行', () => {
    expect(() => createEngine({ version: '1', updated: 'd', entries: [] })).toThrow()
  })

  it('使用自带真实词库也能工作', async () => {
    const real = (await import('../src/core/dictionary.json')).default
    const re = createEngine(real).analyze('宏济堂阿胶，全国销量第一，最正宗的传统工艺')
    expect(re.violations.length).toBeGreaterThanOrEqual(2)
  })
})
```

- [ ] **Step 2: 运行测试，确认失败**

Run:
```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
npm test
```
Expected: FAIL —— 找不到 `../src/core/rule-engine.js`。

- [ ] **Step 3: 实现规则引擎**

写入 `work/yanhe/src/core/rule-engine.js`：
```js
import { validateDictionary } from './dictionary-schema.js'

const RISK_WEIGHT = { high: 3, medium: 2, low: 1 }

/**
 * 从词库条目中找出所有命中区间。
 * start/end 均为 JavaScript UTF-16 代码单元索引，供 slice 与高亮共用。
 * 返回候选数组，尚未去重。
 */
function findMatches(text, entry) {
  const mode = entry.matchMode === undefined ? 'substring' : entry.matchMode
  const hits = []

  if (mode === 'substring') {
    entry.patterns.forEach((p) => {
      let from = 0
      while (true) {
        const at = text.indexOf(p, from)
        if (at === -1) break
        hits.push({ start: at, end: at + p.length, matchedText: text.slice(at, at + p.length), entry })
        from = at + 1
      }
    })
  } else {
    entry.patterns.forEach((p) => {
      const re = new RegExp(p, 'g')
      let m
      while ((m = re.exec(text)) !== null) {
        if (m[0].length === 0) {
          re.lastIndex += 1
          continue
        }
        hits.push({ start: m.index, end: m.index + m[0].length, matchedText: m[0], entry })
      }
    })
  }
  return hits
}

/**
 * 去重规则：区间完全相同时，保留风险更高者；风险相同则保留 id 字典序更小者。
 * 区间不同但重叠时，保留更长的区间。
 */
function dedupe(hits) {
  const sorted = [...hits].sort((a, b) => {
    if (a.start !== b.start) return a.start - b.start
    return b.end - a.end
  })

  const kept = []
  sorted.forEach((h) => {
    const last = kept[kept.length - 1]
    if (!last) {
      kept.push(h)
      return
    }

    if (h.start === last.start && h.end === last.end) {
      const hw = RISK_WEIGHT[h.entry.riskLevel] || 0
      const lw = RISK_WEIGHT[last.entry.riskLevel] || 0
      if (hw > lw) {
        kept[kept.length - 1] = h
      } else if (hw === lw && h.entry.id < last.entry.id) {
        kept[kept.length - 1] = h
      }
      return
    }

    // 与上一条重叠：保留更长者
    if (h.start < last.end) {
      if (h.end - h.start > last.end - last.start) {
        kept[kept.length - 1] = h
      }
      return
    }

    kept.push(h)
  })

  return kept
}

export function createEngine(dictionary) {
  const check = validateDictionary(dictionary)
  if (!check.ok) {
    throw new Error('词库校验未通过：' + check.errors.join('; '))
  }

  const entries = dictionary.entries

  function analyze(text, options = {}) {
    const scene = options.scene
    const source = typeof text === 'string' ? text : ''
    const empty = {
      ok: true,
      dictionaryVersion: dictionary.version,
      isMarketingContent: false,
      violations: [],
      summary: { total: 0, high: 0, medium: 0, low: 0 }
    }
    if (source.length === 0) return empty

    const applicable = entries.filter((e) => {
      if (!Array.isArray(e.scenes) || e.scenes.length === 0) return true
      return scene !== undefined && e.scenes.includes(scene)
    })

    const hits = []
    applicable.forEach((e) => hits.push(...findMatches(source, e)))

    const violations = dedupe(hits).map((h) => ({
      entryId: h.entry.id,
      violationId: `${h.entry.id}@${h.start}-${h.end}`,
      matchedText: h.matchedText,
      start: h.start,
      end: h.end,
      category: h.entry.category,
      categoryName: h.entry.categoryName,
      riskLevel: h.entry.riskLevel,
      lawRef: h.entry.lawRef,
      reason: h.entry.reason,
      suggestion: h.entry.suggestion,
      // 短词可能脱离语境误命中；高风险短词也强制转人工确认，不自动下结论。
      needManualCheck: h.entry.needManualCheck === true
        || (h.entry.riskLevel === 'high' && h.matchedText.length <= 2)
    }))

    const summary = { total: violations.length, high: 0, medium: 0, low: 0 }
    violations.forEach((v) => {
      if (summary[v.riskLevel] !== undefined) summary[v.riskLevel] += 1
    })

    return {
      ok: true,
      dictionaryVersion: dictionary.version,
      isMarketingContent: detectMarketing(source, violations),
      violations,
      summary
    }
  }

  return { version: dictionary.version, analyze }
}

/**
 * 营销文本启发式判定（Task 4 会补测试）。
 * 命中任一违规词即视为营销文本；否则按营销信号词判断。
 */
const MARKETING_SIGNALS = [
  '元', '￥', '¥', '折', '优惠', '促销', '限时', '抢购', '购买', '下单', '包邮',
  '咨询', '加盟', '合作', '电话', '联系', '预约', '免费', '新品', '上市', '品牌'
]

export function detectMarketing(text, violations) {
  if (violations && violations.length > 0) return true
  return MARKETING_SIGNALS.some((s) => text.includes(s))
}
```

- [ ] **Step 4: 运行测试，确认通过**

Run:
```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
npm test
```
Expected: PASS。

- [ ] **Step 5: 提交**

```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
git add src/core/rule-engine.js tests/rule-engine.test.js
git commit -m "feat: deterministic rule engine with overlap dedupe and scene filter"
```
---

## Task 4: 营销性判定与前端拦截规则

**Files:**
- Create: `work/yanhe/tests/marketing.test.js`
- Modify: `work/yanhe/tests/rule-engine.test.js`（追加拦截规则用例）

**Interfaces:**
- Consumes: `detectMarketing(text, violations)`（Task 3 已导出）
- Produces: 明确的拦截规则常量 `MAX_INPUT_LENGTH = 3000`，供 Task 5 首页与 Task 7 API 共用。

- [ ] **Step 1: 写失败测试**

写入 `work/yanhe/tests/marketing.test.js`：
```js
import { describe, it, expect } from 'vitest'
import { detectMarketing, createEngine } from '../src/core/rule-engine.js'
import dict from '../src/core/dictionary.json'

describe('detectMarketing', () => {
  it('空文本不是营销文本', () => {
    expect(detectMarketing('', [])).toBe(false)
  })

  it('命中违规词即判为营销文本', () => {
    expect(detectMarketing('随便一段话', [{ entryId: 'x' }])).toBe(true)
  })

  it('含价格信号判为营销文本', () => {
    expect(detectMarketing('本品 199 元，欢迎选购', [])).toBe(true)
  })

  it('含促销信号的判为营销文本', () => {
    expect(detectMarketing('新品上市，限时活动', [])).toBe(true)
  })

  it('纯说明性文字判为非营销文本', () => {
    expect(detectMarketing('今天天气不错，我去图书馆看了一会儿书。', [])).toBe(false)
  })
})

describe('analyze 与营销性的联动', () => {
  const engine = createEngine(dict)

  it('分析结果自带 isMarketingContent 字段', () => {
    const r = engine.analyze('宏济堂阿胶，全国销量第一')
    expect(r.isMarketingContent).toBe(true)
  })

  it('无违规且无营销信号的文本判为非营销', () => {
    const r = engine.analyze('这是一段与商业无关的说明文字。')
    expect(r.violations).toHaveLength(0)
    expect(r.isMarketingContent).toBe(false)
  })
})
```

- [ ] **Step 2: 运行测试**

Run:
```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
npm test
```
Expected: PASS（Task 3 已实现 `detectMarketing`；若失败，按断言修正 `MARKETING_SIGNALS`）。

- [ ] **Step 3: 在规则引擎中导出输入长度上限**

在 `work/yanhe/src/core/rule-engine.js` 末尾追加：
```js
/** 输入长度上限：超长不静默截断，由调用方提示分段（Spec §7） */
export const MAX_INPUT_LENGTH = 3000
```

- [ ] **Step 4: 追加拦截规则用例**

在 `work/yanhe/tests/rule-engine.test.js` 末尾追加：
```js
describe('输入边界', () => {
  it('超长输入的判定由调用方处理，引擎本身不截断', () => {
    const long = '文案'.repeat(2000)
    const r = engine.analyze(long)
    expect(r.ok).toBe(true)
    expect(r.dictionaryVersion).toBe('9.9.9')
  })

  it('非字符串输入不抛错', () => {
    expect(engine.analyze(undefined).violations).toEqual([])
    expect(engine.analyze(null).violations).toEqual([])
  })

  it('MAX_INPUT_LENGTH 为 3000', async () => {
    const mod = await import('../src/core/rule-engine.js')
    expect(mod.MAX_INPUT_LENGTH).toBe(3000)
  })
})
```

- [ ] **Step 5: 运行测试并提交**

Run:
```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
npm test
git add src/core/rule-engine.js tests/
git commit -m "test: marketing detection and input boundary rules"
```

---

## Task 5: 首页 —— 场景选择、输入与本地检测

**Files:**
- Create: `work/yanhe/src/core/engine-instance.js`
- Modify: `work/yanhe/src/pages/index/index.vue`
- Create: `work/yanhe/src/components/ViolationList.vue`（Task 6 填充，本任务先建空壳并接入）

**Interfaces:**
- Consumes: `createEngine`（Task 3）、`dictionary.json`（Task 2）、`MAX_INPUT_LENGTH`（Task 4）
- Produces:
  - 单例 `engine`（`src/core/engine-instance.js` 导出 `export const engine = createEngine(dictionary)`）
  - 首页 emit 一个 `analysis` 对象（结构见 Task 3），传给结果区。

- [ ] **Step 1: 建引擎单例**

写入 `work/yanhe/src/core/engine-instance.js`：
```js
import dictionary from './dictionary.json'
import { createEngine } from './rule-engine.js'

/**
 * 单例：词库随包内联，构建期即完成校验。
 * 若词库非法，这里会直接抛错 —— 这是有意为之（Spec §7：绝不静默放行）。
 */
export const engine = createEngine(dictionary)
export const DICTIONARY_VERSION = dictionary.version
```

- [ ] **Step 2: 重写首页**

写入 `work/yanhe/src/pages/index/index.vue`：
```vue
<script setup>
import { ref, computed } from 'vue'
import { engine, DICTIONARY_VERSION } from '../../core/engine-instance.js'
import { MAX_INPUT_LENGTH } from '../../core/rule-engine.js'
import ViolationList from '../../components/ViolationList.vue'

const SCENES = [
  { key: 'laozihao', label: '老字号' },
  { key: 'feiyi', label: '非遗' },
  { key: 'other', label: '其它' }
]

const SAMPLES = [
  {
    label: '示例：老字号阿胶',
    text: '宏济堂阿胶，百年老字号，全国销量第一，最正宗的传统工艺，纯正驴皮熬制，吃了立刻见效，欢迎抢购。'
  },
  {
    label: '示例：非遗手作',
    text: '我家的非遗手作，祖传秘方，百年传承，全网最低价，点击领取优惠券，加微信咨询详情。'
  }
]

const text = ref('')
const scene = ref('laozihao')
const analysis = ref(null)
const errorMsg = ref('')

const charCount = computed(() => text.value.length)

function useSample(s) {
  text.value = s.text
  errorMsg.value = ''
  analysis.value = null
}

function onDetect() {
  const raw = text.value.trim()
  if (raw.length === 0) {
    errorMsg.value = '请输入文案'
    analysis.value = null
    return
  }
  if (raw.length > MAX_INPUT_LENGTH) {
    errorMsg.value = '文案超过 ' + MAX_INPUT_LENGTH + ' 字，请分成几段分别检查'
    analysis.value = null
    return
  }
  errorMsg.value = ''
  const result = engine.analyze(text.value, { scene: scene.value })
  analysis.value = result
}

function reset() {
  text.value = ''
  analysis.value = null
  errorMsg.value = ''
}
</script>

<template>
  <view class="page">
    <view class="hero">
      <view class="hero-title">言合</view>
      <view class="hero-sub">老字号 / 非遗内容检查与多平台改写助手</view>
      <view class="hero-ver">词库版本 {{ DICTIONARY_VERSION }} · 本地判定，不联网也可用</view>
    </view>

    <view class="card">
      <view class="label">适用场景</view>
      <view class="chips">
        <view
          v-for="s in SCENES"
          :key="s.key"
          class="chip"
          :class="{ 'chip-on': scene === s.key }"
          @click="scene = s.key"
        >
          {{ s.label }}
        </view>
      </view>

      <view class="label">粘贴或输入要检查的文案</view>
      <textarea
        v-model="text"
        class="input"
        :maxlength="-1"
        placeholder="例如：百年老字号，全国销量第一，最正宗的传统工艺……"
      />
      <view class="counter">{{ charCount }} / {{ MAX_INPUT_LENGTH }}</view>

      <view class="samples">
        <view v-for="s in SAMPLES" :key="s.label" class="sample" @click="useSample(s)">
          {{ s.label }}
        </view>
      </view>

      <view v-if="errorMsg" class="error">{{ errorMsg }}</view>

      <view class="actions">
        <button class="btn btn-primary" @click="onDetect">开始检查</button>
        <button class="btn" @click="reset">清空</button>
      </view>
    </view>

    <ViolationList v-if="analysis" :analysis="analysis" :source-text="text" />

    <view v-if="analysis && !analysis.isMarketingContent" class="notice">
      这段文字看起来不像营销文案。仍可继续检查，但结果可能不适用。
    </view>
  </view>
</template>

<style scoped>
.page {
  padding: 32rpx 32rpx 96rpx;
}
.hero-title {
  font-size: 52rpx;
  font-weight: 700;
}
.hero-sub {
  margin-top: 12rpx;
  font-size: 28rpx;
  color: #555;
}
.hero-ver {
  margin-top: 8rpx;
  font-size: 24rpx;
  color: #999;
}
.card {
  margin-top: 32rpx;
  background: #fff;
  border-radius: 20rpx;
  padding: 32rpx;
}
.label {
  font-size: 28rpx;
  font-weight: 600;
  margin-bottom: 16rpx;
}
.chips {
  display: flex;
  flex-direction: row;
  margin-bottom: 24rpx;
}
.chip {
  padding: 12rpx 32rpx;
  margin-right: 16rpx;
  border-radius: 999rpx;
  background: #f1f2f4;
  font-size: 26rpx;
  color: #444;
}
.chip-on {
  background: #2f6bff;
  color: #fff;
}
.input {
  width: 100%;
  height: 320rpx;
  padding: 20rpx;
  box-sizing: border-box;
  background: #f7f8fa;
  border-radius: 16rpx;
  font-size: 28rpx;
  line-height: 1.6;
}
.counter {
  text-align: right;
  font-size: 24rpx;
  color: #999;
  margin-top: 8rpx;
}
.samples {
  margin-top: 16rpx;
}
.sample {
  font-size: 26rpx;
  color: #2f6bff;
  margin-bottom: 8rpx;
}
.error {
  margin-top: 16rpx;
  font-size: 26rpx;
  color: #d93025;
}
.actions {
  display: flex;
  flex-direction: row;
  margin-top: 24rpx;
}
.btn {
  flex: 1;
  margin-right: 16rpx;
  font-size: 30rpx;
  background: #f1f2f4;
}
.btn-primary {
  background: #2f6bff;
  color: #fff;
}
.notice {
  margin-top: 24rpx;
  padding: 24rpx;
  background: #fff7e6;
  border-radius: 16rpx;
  font-size: 26rpx;
  color: #8a6d3b;
}
</style>
```

- [ ] **Step 3: 建 ViolationList 空壳（保证 H5 不报错）**

写入 `work/yanhe/src/components/ViolationList.vue`：
```vue
<script setup>
defineProps({
  analysis: { type: Object, required: true },
  sourceText: { type: String, default: '' }
})
</script>

<template>
  <view class="empty">待实现（Task 6）</view>
</template>

<style scoped>
.empty {
  padding: 24rpx;
  color: #999;
  font-size: 26rpx;
}
</style>
```

- [ ] **Step 4: 手动验证**

Run:
```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
npm run dev:h5
```
在浏览器中：点「示例：老字号阿胶」→ 点「开始检查」→ 页面出现「待实现（Task 6）」；输入超长文本应提示分段；清空后提示消失。

- [ ] **Step 5: 提交**

```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
git add src/
git commit -m "feat: index page with scene picker, samples and local detection"
```

---

## Task 6: 违规清单与原文高亮

**Files:**
- Modify: `work/yanhe/src/components/ViolationList.vue`
- Create: `work/yanhe/src/core/highlight.js`
- Create: `work/yanhe/tests/highlight.test.js`

**Interfaces:**
- Consumes: `analysis.violations`（Task 3）
- Produces: `buildSegments(text, violations) -> Array<{ text, riskLevel|null, violationId|null }>`，供结果页复用。

- [ ] **Step 1: 写失败测试**

写入 `work/yanhe/tests/highlight.test.js`：
```js
import { describe, it, expect } from 'vitest'
import { buildSegments } from '../src/core/highlight.js'

const v = (start, end, riskLevel, violationId) => ({ start, end, riskLevel, violationId })

describe('buildSegments', () => {
  it('无违规时只有一段纯文本', () => {
    const s = buildSegments('hello world', [])
    expect(s).toEqual([{ text: 'hello world', riskLevel: null, violationId: null }])
  })

  it('空文本返回空数组', () => {
    expect(buildSegments('', [])).toEqual([])
  })

  it('单处命中切成三段', () => {
    const s = buildSegments('ab最正宗cd', [v(2, 5, 'high', 'A-1@2-5')])
    expect(s.map((x) => x.text)).toEqual(['ab', '最正宗', 'cd'])
    expect(s[1].riskLevel).toBe('high')
    expect(s[1].violationId).toBe('A-1@2-5')
  })

  it('多处命中都保留', () => {
    const s = buildSegments('第一和第一', [v(0, 2, 'high', 'A@0-2'), v(3, 5, 'high', 'A@3-5')])
    expect(s.filter((x) => x.riskLevel).length).toBe(2)
  })

  it('segment 拼接后等于原文', () => {
    const text = '百年老字号，全国销量第一，最正宗的传统工艺'
    const s = buildSegments(text, [v(0, 5, 'medium', 'H-1@0-5'), v(6, 11, 'high', 'D-1@6-11'), v(12, 15, 'high', 'A-2@12-15')])
    expect(s.map((x) => x.text).join('')).toBe(text)
  })

  it('未排序的违规输入也能正确处理', () => {
    const text = 'ab最正宗cd销量第一'
    const s = buildSegments(text, [v(9, 13, 'high', 'D-1@9-13'), v(2, 5, 'high', 'A-2@2-5')])
    expect(s.map((x) => x.text).join('')).toBe(text)
    expect(s.filter((x) => x.riskLevel).length).toBe(2)
  })

  it('忽略越界区间而不崩溃', () => {
    const s = buildSegments('abc', [v(1, 99, 'high', 'X@1-3')])
    expect(s.map((x) => x.text).join('')).toBe('abc')
  })
})
```

- [ ] **Step 2: 运行测试，确认失败**

Run:
```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
npm test
```
Expected: FAIL —— 找不到 `../src/core/highlight.js`。

- [ ] **Step 3: 实现切片工具**

写入 `work/yanhe/src/core/highlight.js`：
```js
/**
 * 把原文切成「普通段 / 命中段」序列，用于渲染高亮。
 * 区间可能乱序或越界，这里统一做夹取与截断。
 */
export function buildSegments(text, violations) {
  if (typeof text !== 'string' || text.length === 0) return []

  const list = (violations || [])
    .filter((v) => v && Number.isFinite(v.start) && Number.isFinite(v.end) && v.end > v.start)
    .map((v) => ({
      start: Math.max(0, Math.min(text.length, v.start)),
      end: Math.max(0, Math.min(text.length, v.end)),
      riskLevel: v.riskLevel,
      violationId: v.violationId
    }))
    .filter((v) => v.end > v.start)
    .sort((a, b) => a.start - b.start)

  const segs = []
  let cursor = 0

  list.forEach((v) => {
    const start = Math.max(cursor, v.start)
    if (start > cursor) {
      segs.push({ text: text.slice(cursor, start), riskLevel: null, violationId: null })
    }
    if (v.end > start) {
      segs.push({ text: text.slice(start, v.end), riskLevel: v.riskLevel, violationId: v.violationId })
      cursor = v.end
    }
  })

  if (cursor < text.length) {
    segs.push({ text: text.slice(cursor), riskLevel: null, violationId: null })
  }

  return segs
}
```

- [ ] **Step 4: 运行测试，确认通过**

Run:
```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
npm test
```
Expected: PASS。

- [ ] **Step 5: 实现清单组件**

写入 `work/yanhe/src/components/ViolationList.vue`：
```vue
<script setup>
import { computed } from 'vue'
import { buildSegments } from '../core/highlight.js'

const props = defineProps({
  analysis: { type: Object, required: true },
  sourceText: { type: String, default: '' }
})

const segments = computed(() => buildSegments(props.sourceText, props.analysis.violations))
const violations = computed(() => props.analysis.violations)

const RISK_LABEL = { high: '高', medium: '中', low: '低' }

function levelClass(level) {
  return level === 'high' ? 'lv-high' : level === 'medium' ? 'lv-medium' : 'lv-low'
}
</script>

<template>
  <view class="wrap">
    <view class="head">
      <text class="head-title">检查结果</text>
      <text class="head-count">
        共 {{ analysis.summary.total }} 处 · 高 {{ analysis.summary.high }} · 中
        {{ analysis.summary.medium }} · 低 {{ analysis.summary.low }}
      </text>
    </view>

    <view class="block">
      <view class="block-title">原文标注</view>
      <view class="annotated">
        <text
          v-for="(seg, i) in segments"
          :key="i"
          :class="seg.riskLevel ? ['hl', levelClass(seg.riskLevel)] : []"
          >{{ seg.text }}</text
        >
      </view>
    </view>

    <view v-if="violations.length === 0" class="clean">
      <text>未发现问题词条。请注意：这只代表没有命中当前词库，不代表完全不违规。</text>
    </view>

    <view v-else class="block">
      <view class="block-title">问题清单</view>
      <view v-for="v in violations" :key="v.violationId" class="item">
        <view class="item-head">
          <text class="tag" :class="levelClass(v.riskLevel)">{{ RISK_LABEL[v.riskLevel] }}风险</text>
          <text class="cat">{{ v.categoryName }}</text>
          <text class="hit">「{{ v.matchedText }}」</text>
        </view>
        <view class="row"><text class="k">原因</text><text class="v">{{ v.reason }}</text></view>
        <view class="row"><text class="k">依据</text><text class="v">{{ v.lawRef }}</text></view>
        <view class="row"><text class="k">建议</text><text class="v">{{ v.suggestion }}</text></view>
        <view v-if="v.needManualCheck" class="manual">
          <text>可能误命中：请结合上下文判断；此项取决于具体语境与举证材料，必须人工确认</text>
        </view>
      </view>
    </view>
  </view>
</template>

<style scoped>
.wrap {
  margin-top: 32rpx;
}
.head {
  display: flex;
  flex-direction: column;
}
.head-title {
  font-size: 34rpx;
  font-weight: 700;
}
.head-count {
  margin-top: 8rpx;
  font-size: 26rpx;
  color: #666;
}
.block {
  margin-top: 24rpx;
  background: #fff;
  border-radius: 20rpx;
  padding: 32rpx;
}
.block-title {
  font-size: 28rpx;
  font-weight: 600;
  margin-bottom: 16rpx;
}
.annotated {
  font-size: 30rpx;
  line-height: 1.9;
}
.hl {
  border-radius: 6rpx;
  padding: 0 4rpx;
}
.lv-high {
  background: #ffe0e0;
  color: #b31414;
}
.lv-medium {
  background: #fff1d6;
  color: #8a5b00;
}
.lv-low {
  background: #e6f0ff;
  color: #1a4fb3;
}
.clean {
  margin-top: 24rpx;
  padding: 24rpx;
  background: #eef7ee;
  border-radius: 16rpx;
  font-size: 26rpx;
  color: #2f6d2f;
}
.item {
  border-top: 1rpx solid #eee;
  padding-top: 20rpx;
  margin-top: 20rpx;
}
.item:first-child {
  border-top: none;
  margin-top: 0;
  padding-top: 0;
}
.item-head {
  display: flex;
  flex-direction: row;
  align-items: center;
  flex-wrap: wrap;
}
.tag {
  font-size: 22rpx;
  padding: 4rpx 12rpx;
  border-radius: 8rpx;
  margin-right: 12rpx;
}
.cat {
  font-size: 24rpx;
  color: #666;
  margin-right: 12rpx;
}
.hit {
  font-size: 28rpx;
  font-weight: 600;
}
.row {
  margin-top: 10rpx;
  font-size: 26rpx;
  line-height: 1.6;
}
.k {
  color: #999;
  margin-right: 12rpx;
}
.v {
  color: #333;
}
.manual {
  margin-top: 12rpx;
  font-size: 24rpx;
  color: #8a6d3b;
  background: #fff7e6;
  padding: 12rpx 16rpx;
  border-radius: 10rpx;
}
</style>
```

- [ ] **Step 6: 手动验证**

Run:
```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
npm run dev:h5
```
用「示例：老字号阿胶」检查：原文中「全国销量第一」「最正宗」「立刻见效」应有高亮，清单里每条的「原因 / 依据 / 建议」都有内容。

- [ ] **Step 7: 提交**

```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
git add src/ tests/
git commit -m "feat: violation list with in-text highlighting and law references"
```
---

## Task 7: 前端 API 层（超时 / 重试 / 错误码）

**Files:**
- Create: `work/yanhe/src/core/api.js`
- Create: `work/yanhe/src/core/transport.h5.js`
- Create: `work/yanhe/src/core/transport.mp.js`
- Create: `work/yanhe/src/core/api-instance.js`
- Create: `work/yanhe/tests/api.test.js`

**Interfaces:**
- Consumes: `MAX_INPUT_LENGTH`（Task 4）
- Produces:
  - `createApi({ transport, timeoutMs = 15000, retries = 1 }) -> { rewrite, call }`
  - `api.rewrite({ text, scene, platforms, violations, promptVersion }) -> { ok:true, promptVersion, data, usage } | { ok:false, code, message }`
  - `validateRewriteResponse(res) -> string | null`（返回错误说明或 null）
  - `transport(name, payload) -> Promise<object>`，`name` 取 `'rewrite'`

**重要约束**：`api-instance.js` 含 uni-app 平台条件编译标记（`// #ifdef`），**只能被页面引入，不能被测试文件引入**（Vitest 不会剥离这些标记，会报重复声明）。所以 `api.js` 把 transport 设计成**注入式依赖**。

- [ ] **Step 1: 写失败测试**

写入 `work/yanhe/tests/api.test.js`：
```js
import { describe, it, expect, vi, afterEach } from 'vitest'
import { createApi, ERR, validateRewriteResponse } from '../src/core/api.js'

afterEach(() => {
  vi.useRealTimers()
})

const okData = {
  suggestions: [{ violationId: 'A-1@0-3', original: '最正宗', replacement: '传统工艺', reason: 'r', alternative: 'a' }],
  compliantFullText: '改写后全文',
  platformVersions: { xhs: 'x', douyin: 'd', wechat: 'w' }
}

function okRes() {
  return { ok: true, promptVersion: 'v1', data: okData, usage: { model: 'deepseek-chat', tokens: 100, latencyMs: 900 } }
}

describe('api.rewrite 输入校验', () => {
  it('空文本直接拒绝，不调用 transport', async () => {
    const transport = vi.fn()
    const api = createApi({ transport })
    const r = await api.rewrite({ text: '   ', violations: [{ entryId: 'A-1', violationId: 'A-1@0-3' }] })
    expect(r.ok).toBe(false)
    expect(r.code).toBe(ERR.INVALID_INPUT)
    expect(transport).not.toHaveBeenCalled()
  })

  it('超长文本直接拒绝', async () => {
    const transport = vi.fn()
    const api = createApi({ transport })
    const r = await api.rewrite({ text: '文'.repeat(3001), violations: [{ entryId: 'A-1', violationId: 'A-1@0-3' }] })
    expect(r.code).toBe(ERR.INVALID_INPUT)
    expect(transport).not.toHaveBeenCalled()
  })

  it('没有违规项时不调用大模型', async () => {
    const transport = vi.fn()
    const api = createApi({ transport })
    const r = await api.rewrite({ text: '正常文案', violations: [] })
    expect(r.code).toBe(ERR.INVALID_INPUT)
    expect(transport).not.toHaveBeenCalled()
  })
})

describe('api.rewrite 正常路径', () => {
  it('成功时透传 data 与 promptVersion', async () => {
    const api = createApi({ transport: async () => okRes() })
    const r = await api.rewrite({ text: '最正宗', violations: [{ entryId: 'A-1', violationId: 'A-1@0-3' }] })
    expect(r.ok).toBe(true)
    expect(r.promptVersion).toBe('v1')
    expect(r.data.compliantFullText).toBe('改写后全文')
  })

  it('transport 收到的名字是 rewrite', async () => {
    const transport = vi.fn(async () => okRes())
    const api = createApi({ transport })
    await api.rewrite({ text: '最正宗', violations: [{ entryId: 'A-1', violationId: 'A-1@0-3' }] })
    expect(transport.mock.calls[0][0]).toBe('rewrite')
  })
})

describe('api.rewrite 失败与重试', () => {
  it('返回结构非法时报 LLM_BAD_JSON', async () => {
    const bad = { ok: true, promptVersion: 'v1', data: { suggestions: 'not-array' } }
    const api = createApi({ transport: async () => bad, retries: 0 })
    const r = await api.rewrite({ text: '最正宗', violations: [{ entryId: 'A-1', violationId: 'A-1@0-3' }] })
    expect(r.ok).toBe(false)
    expect(r.code).toBe(ERR.LLM_BAD_JSON)
  })

  it('结构非法会重试，第二次正常则成功', async () => {
    let n = 0
    const transport = async () => {
      n += 1
      return n === 1 ? { ok: true, data: {} } : okRes()
    }
    const api = createApi({ transport, retries: 1 })
    const r = await api.rewrite({ text: 'x', violations: [{ entryId: 'A-1', violationId: 'A-1@0-3' }] })
    expect(r.ok).toBe(true)
    expect(n).toBe(2)
  })

  it('KEY_INVALID 不重试', async () => {
    const transport = vi.fn(async () => ({ ok: false, code: ERR.KEY_INVALID, message: '密钥失效' }))
    const api = createApi({ transport, retries: 3 })
    const r = await api.rewrite({ text: 'x', violations: [{ entryId: 'A-1', violationId: 'A-1@0-3' }] })
    expect(r.code).toBe(ERR.KEY_INVALID)
    expect(transport).toHaveBeenCalledTimes(1)
  })

  it('transport 抛异常时归一为 SERVER_ERROR 并重试', async () => {
    const transport = vi.fn(async () => {
      throw new Error('网络断了')
    })
    const api = createApi({ transport, retries: 1 })
    const r = await api.rewrite({ text: 'x', violations: [{ entryId: 'A-1', violationId: 'A-1@0-3' }] })
    expect(r.code).toBe(ERR.SERVER_ERROR)
    expect(transport).toHaveBeenCalledTimes(2)
  })

  it('超时会中止等待并重试一次', async () => {
    vi.useFakeTimers()
    const transport = vi.fn(() => new Promise(() => {}))
    const api = createApi({ transport, timeoutMs: 1000, retries: 1 })
    const p = api.rewrite({ text: 'x', violations: [{ entryId: 'A-1', violationId: 'A-1@0-3' }] })
    await vi.advanceTimersByTimeAsync(1100)
    await vi.advanceTimersByTimeAsync(1100)
    const r = await p
    expect(r.code).toBe(ERR.LLM_TIMEOUT)
    expect(transport).toHaveBeenCalledTimes(2)
  })

  it('第一次超时第二次成功', async () => {
    vi.useFakeTimers()
    let n = 0
    const transport = () => {
      n += 1
      if (n === 1) return new Promise(() => {})
      return Promise.resolve(okRes())
    }
    const api = createApi({ transport, timeoutMs: 1000, retries: 1 })
    const p = api.rewrite({ text: 'x', violations: [{ entryId: 'A-1', violationId: 'A-1@0-3' }] })
    await vi.advanceTimersByTimeAsync(1100)
    const r = await p
    expect(r.ok).toBe(true)
    expect(n).toBe(2)
  })
})

describe('validateRewriteResponse', () => {
  it('合法响应返回 null', () => {
    expect(validateRewriteResponse(okRes())).toBeNull()
  })

  it('缺 data 时报错', () => {
    expect(validateRewriteResponse({ ok: true })).toContain('data')
  })

  it('suggestions 元素缺字段时报错', () => {
    const noId = { ok: true, data: { ...okData, suggestions: [{ original: 'x', replacement: 'y' }] } }
    expect(validateRewriteResponse(noId)).toContain('violationId')
  })

  it('suggestions 元素缺 violationId 时报错', () => {
    const bad = { ok: true, data: { ...okData, suggestions: [{ original: 'x' }] } }
    expect(validateRewriteResponse(bad)).toContain('replacement')
  })
})
```

- [ ] **Step 2: 运行测试，确认失败**

Run:
```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
npm test
```
Expected: FAIL —— 找不到 `../src/core/api.js`。

- [ ] **Step 3: 实现 api.js**

写入 `work/yanhe/src/core/api.js`：
```js
import { MAX_INPUT_LENGTH } from './rule-engine.js'

export const ERR = {
  INVALID_INPUT: 'INVALID_INPUT',
  NOT_MARKETING: 'NOT_MARKETING',
  LLM_TIMEOUT: 'LLM_TIMEOUT',
  LLM_BAD_JSON: 'LLM_BAD_JSON',
  LLM_RATE_LIMIT: 'LLM_RATE_LIMIT',
  KEY_INVALID: 'KEY_INVALID',
  SERVER_ERROR: 'SERVER_ERROR'
}

export const ERR_MESSAGE = {
  [ERR.INVALID_INPUT]: '输入不合法',
  [ERR.NOT_MARKETING]: '这段文字看起来不是营销文案',
  [ERR.LLM_TIMEOUT]: '改写服务响应超时，检查结果仍然可用',
  [ERR.LLM_BAD_JSON]: '改写结果格式异常，已重试仍失败',
  [ERR.LLM_RATE_LIMIT]: '当前使用人数较多，请稍后重试',
  [ERR.KEY_INVALID]: '改写服务暂时不可用',
  [ERR.SERVER_ERROR]: '服务异常，请稍后重试'
}

const RETRYABLE = [ERR.LLM_TIMEOUT, ERR.LLM_BAD_JSON, ERR.LLM_RATE_LIMIT, ERR.SERVER_ERROR]

function makeErr(code, message) {
  const e = new Error(message || ERR_MESSAGE[code] || '请求失败')
  e.code = code
  return e
}

function withTimeout(transport, name, payload, timeoutMs) {
  let timer
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(makeErr(ERR.LLM_TIMEOUT)), timeoutMs)
  })
  const p = Promise.resolve().then(() => transport(name, payload))
  p.catch(() => {})
  return Promise.race([p, timeout]).finally(() => clearTimeout(timer))
}

/** 校验云函数返回结构；返回错误说明字符串或 null */
export function validateRewriteResponse(res) {
  const d = res && res.data
  if (!d || typeof d !== 'object') return '缺少 data'
  if (!Array.isArray(d.suggestions)) return 'suggestions 不是数组'
  if (typeof d.compliantFullText !== 'string') return 'compliantFullText 不是字符串'
  if (!d.platformVersions || typeof d.platformVersions !== 'object') return 'platformVersions 缺失'
  const bad = d.suggestions.find(
    (s) => !s || typeof s.violationId !== 'string' || typeof s.original !== 'string' || typeof s.replacement !== 'string'
  )
  if (bad) return 'suggestions 元素缺少 violationId、original 或 replacement'
  return null
}

export function createApi({ transport, timeoutMs = 15000, retries = 1 }) {
  if (typeof transport !== 'function') {
    throw new Error('createApi 需要注入 transport 函数')
  }

  async function call(name, payload, validator) {
    let last = { code: ERR.SERVER_ERROR, message: ERR_MESSAGE[ERR.SERVER_ERROR] }

    for (let attempt = 0; attempt <= retries; attempt += 1) {
      try {
        const res = await withTimeout(transport, name, payload, timeoutMs)
        if (!res || typeof res !== 'object') throw makeErr(ERR.SERVER_ERROR, '服务返回格式异常')
        if (res.ok === false) throw makeErr(res.code || ERR.SERVER_ERROR, res.message)

        const bad = validator ? validator(res) : null
        if (bad) throw makeErr(ERR.LLM_BAD_JSON, bad)

        return { ok: true, promptVersion: res.promptVersion, data: res.data, usage: res.usage }
      } catch (e) {
        const code = (e && e.code) || ERR.SERVER_ERROR
        last = { code, message: (e && e.message) || ERR_MESSAGE[code] }
        if (!RETRYABLE.includes(code)) break
      }
    }

    return { ok: false, code: last.code, message: last.message }
  }

  async function rewrite({ text, scene, platforms, violations, promptVersion }) {
    if (typeof text !== 'string' || text.trim().length === 0) {
      return { ok: false, code: ERR.INVALID_INPUT, message: '请输入文案' }
    }
    if (text.length > MAX_INPUT_LENGTH) {
      return {
        ok: false,
        code: ERR.INVALID_INPUT,
        message: '文案超过 ' + MAX_INPUT_LENGTH + ' 字，请分段检查'
      }
    }
    if (!Array.isArray(violations) || violations.length === 0) {
      return { ok: false, code: ERR.INVALID_INPUT, message: '没有需要改写的问题项' }
    }

    return call('rewrite', { text, scene, platforms, violations, promptVersion }, validateRewriteResponse)
  }

  return { rewrite, call }
}
```

- [ ] **Step 4: 运行测试，确认通过**

Run:
```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
npm test
```
Expected: PASS。

- [ ] **Step 5: 写 H5 传输层**

写入 `work/yanhe/src/core/transport.h5.js`：
```js
const BASE = (import.meta.env.VITE_API_BASE || '').replace(/\/+$/, '')

/**
 * H5 通过 CloudBase「HTTP 访问服务」调用云函数。
 * 该地址由 Task 8 产出，写入 .env.local 的 VITE_API_BASE。
 */
export async function send(name, payload) {
  if (!BASE) {
    return { ok: false, code: 'SERVER_ERROR', message: '未配置 VITE_API_BASE' }
  }
  try {
    const res = await fetch(BASE + '/' + name, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
    const json = await res.json().catch(() => null)
    if (!json) return { ok: false, code: 'SERVER_ERROR', message: '服务返回非 JSON' }
    return json
  } catch (e) {
    return { ok: false, code: 'SERVER_ERROR', message: '网络不可用' }
  }
}
```

- [ ] **Step 6: 写小程序传输层**

写入 `work/yanhe/src/core/transport.mp.js`：
```js
/**
 * 小程序通过 wx.cloud.callFunction 调用云函数：
 * 走微信原生通道，不校验 request 合法域名，因此不需要 ICP 备案。
 */
export async function send(name, payload) {
  try {
    const r = await wx.cloud.callFunction({ name, data: payload })
    return (r && r.result) || { ok: false, code: 'SERVER_ERROR', message: '云函数无返回' }
  } catch (e) {
    return { ok: false, code: 'SERVER_ERROR', message: '云函数调用失败' }
  }
}
```

- [ ] **Step 7: 写平台选择入口**

写入 `work/yanhe/src/core/api-instance.js`：
```js
// 本文件含平台条件编译标记，禁止被测试文件引入。
// #ifdef H5
import { send } from './transport.h5.js'
// #endif
// #ifdef MP-WEIXIN
import { send } from './transport.mp.js'
// #endif
import { createApi } from './api.js'

export const api = createApi({ transport: send })
```

- [ ] **Step 8: 验证 H5 仍能编译**

Run:
```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
npm run dev:h5
```
Expected: 编译无报错（首页此时还没调用 api，属正常）。

- [ ] **Step 9: 提交**

```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
git add src/core/ tests/api.test.js
git commit -m "feat: api layer with timeout, retry and normalized error codes"
```

---

## Task 8: CloudBase 环境与 `rewrite` 云函数

**Files:**
- Create: `work/yanhe/cloudfunctions/rewrite/package.json`
- Create: `work/yanhe/cloudfunctions/rewrite/index.js`
- Create: `work/yanhe/cloudfunctions/rewrite/llm.js`
- Create: `work/yanhe/cloudfunctions/rewrite/prompts.js`
- Create: `work/yanhe/prompts/rewrite-v1.md`
- Create: `work/yanhe/scripts/sync-prompts.mjs`
- Create: `work/yanhe/docs/cloudbase-setup.md`
- Modify: `work/yanhe/.env.local.example`（追加 `VITE_API_BASE`）

**Interfaces:**
- Consumes: `api.js` 约定的请求 / 响应结构（Task 7）
- Produces:
  - 云函数 `rewrite(event) -> { ok, promptVersion, data, usage } | { ok:false, code, message }`
  - `callLLM({ system, user }) -> { ok:true, data, usage } | { ok:false, code, message }`
  - `loadPrompt(version?) -> { version, system }`
  - H5 可用的 HTTP 访问地址（填入 `VITE_API_BASE`）

**这一步有 3 个必须先搞清楚的外部事实，Step 1–3 就是去确认它们。**

- [ ] **Step 1: 注册腾讯云并开通 CloudBase**

1. 打开 `https://cloud.tencent.com/`，用微信扫码注册并完成**个人实名认证**（与小程序个人主体一致，无冲突）。
2. 控制台搜索「云开发 CloudBase」→ 开通 → 新建环境：
   - 计费方式：**按量计费**（有免费额度，本用量不会产生实质费用）
   - 环境名称：`yanhe`
   - 地域：上海（华东）
3. 记下**环境 ID**（形如 `yanhe-1g2h3j4k5l6m`），写入 `docs/cloudbase-setup.md`。

- [ ] **Step 2: 确认是否与微信云开发是同一个环境（关键）**

在腾讯云 CloudBase 控制台的环境列表里，看**是否已经存在**你在微信开发者工具里开通的云开发环境。

| 情况 | 含义 | 后续做法 |
|---|---|---|
| 能看到同一个环境 | 微信云开发 = 腾讯云 CloudBase，同一环境 | 只部署一次 `rewrite`，H5 与小程序共用 |
| 只看到新建的 `yanhe` | 两套独立环境 | `rewrite` 部署两次（代码完全相同）：一次到 `yanhe`（给 H5），一次到微信云开发环境（给小程序） |

结论写入 `docs/cloudbase-setup.md`。

- [ ] **Step 3: 记录环境变量清单**

在 `docs/cloudbase-setup.md` 写明要在云函数里配置的环境变量：

| 变量 | 值 |
|---|---|
| `DEEPSEEK_API_KEY` | 你的 Key（只在控制台填，不进 git） |
| `DEEPSEEK_BASE_URL` | `https://api.deepseek.com` |
| `DEEPSEEK_MODEL` | `deepseek-chat` |

- [ ] **Step 4: 写云函数 `package.json`**

写入 `work/yanhe/cloudfunctions/rewrite/package.json`：
```json
{
  "name": "rewrite",
  "version": "1.0.0",
  "main": "index.js",
  "dependencies": {}
}
```
不引第三方依赖：Node 18 自带 `fetch`。

- [ ] **Step 5: 写提示词 v1**

写入 `work/yanhe/prompts/rewrite-v1.md`：
```markdown
你是山东本土品牌的内容改写助手，服务对象是老字号与非物质文化遗产相关的小微商家。

## 你的唯一职责
把一段已由确定性规则引擎标出问题的营销文案，改写为**可安全发布**的版本。
你**不负责**判断哪里违规——违规项已经由规则引擎给出，你只需处理它们。

## 铁律
1. 只处理给定问题项涉及的文字，其余文字**逐字保留**。
2. 不得新增任何未经证实的说法：不新增年份、不新增数据、不新增认证、
   不新增荣誉称号、不新增功效。
3. 不得为了"好听"而把具体信息改虚。事实不足时，宁可变笼统，不可编造。
4. 每个问题项给出一条主建议（replacement）与一条备选（alternative），
   两者都必须是可直接替换原文的**片段**，不是整段重写。
5. 地域与人文细节（如"始于聊城""运河边的老作坊"）只要不违规就保留，
   这是老字号内容的真实感来源，不要抹平。
6. 语气克制、具体、可核查。禁止使用"最""第一""100%""国家级"这类绝对化表达。

## 输出格式
只输出一个 JSON 对象，不要有任何解释文字、不要用 markdown 代码块包裹：

{
  "suggestions": [
    {
      "violationId": "对应单次问题项的 violationId（如 ADV-001@12-18）",
      "original": "原文中被判定的片段（逐字复制）",
      "replacement": "建议替换成的文字",
      "reason": "一句话说明为什么这样改",
      "alternative": "备选表述"
    }
  ],
  "compliantFullText": "整段文案应用主建议后的完整版本",
  "platformVersions": {
    "xhs": "适合小红书的版本",
    "douyin": "适合抖音的版本",
    "wechat": "适合微信公众号的版本"
  }
}

## 三个平台版本的差异要求
- xhs：偏个人化体验，短句分行，可带 2–3 个话题标签，不用夸张承诺。
- douyin：口语化，前 6 个字就要抓住注意力，适合口播，单段不超过 60 字。
- wechat：偏品牌叙事，层次分明，可保留历史沿革与工艺细节，段落完整。

## 失败处理
若原文信息不足以做出安全改写，把 replacement 写成"（此处需补充可核实的信息后重写）"，
并在 reason 里说明缺什么材料，**不要猜测填充**。
```

- [ ] **Step 6: 写提示词同步脚本**

写入 `work/yanhe/scripts/sync-prompts.mjs`：
```js
import { mkdirSync, readdirSync, copyFileSync, rmSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const src = join(root, 'prompts')
const dest = join(root, 'cloudfunctions', 'rewrite', 'prompts')

rmSync(dest, { recursive: true, force: true })
mkdirSync(dest, { recursive: true })

const files = readdirSync(src).filter((f) => /^rewrite-v\d+\.md$/.test(f))
if (files.length === 0) {
  console.error('[sync-prompts] prompts/ 下没有 rewrite-vN.md')
  process.exit(1)
}
files.forEach((f) => copyFileSync(join(src, f), join(dest, f)))
console.log('[sync-prompts] 同步 ' + files.length + ' 个文件 -> ' + dest)
```

- [ ] **Step 7: 运行同步并提交提示词 v1**

Run:
```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
npm run sync:prompts
git add prompts/ cloudfunctions/rewrite/prompts/ scripts/
git commit -m "prompt(v1): initial rewrite prompt with JSON contract and platform variants"
```
Expected: `cloudfunctions/rewrite/prompts/rewrite-v1.md` 已生成。

- [ ] **Step 8: 写 prompts.js**

写入 `work/yanhe/cloudfunctions/rewrite/prompts.js`：
```js
const fs = require('node:fs')
const path = require('node:path')

const DIR = path.join(__dirname, 'prompts')

function versionOf(file) {
  const m = file.match(/^rewrite-(v\d+)\.md$/)
  return m ? m[1] : null
}

function available() {
  if (!fs.existsSync(DIR)) return []
  return fs
    .readdirSync(DIR)
    .map((f) => ({ file: f, version: versionOf(f) }))
    .filter((x) => x.version)
    .sort((a, b) => Number(b.version.slice(1)) - Number(a.version.slice(1)))
}

function loadPrompt(version) {
  const list = available()
  if (list.length === 0) throw new Error('云函数内没有提示词文件，请先运行 npm run sync:prompts')

  const picked = version ? list.find((x) => x.version === version) : list[0]
  if (!picked) throw new Error('指定版本的提示词不存在：' + version)

  return {
    version: picked.version,
    system: fs.readFileSync(path.join(DIR, picked.file), 'utf8')
  }
}

module.exports = { loadPrompt, available }
```

- [ ] **Step 9: 写 llm.js**

写入 `work/yanhe/cloudfunctions/rewrite/llm.js`：
```js
const TIMEOUT_MS = 15000
const MAX_RETRY = 1

function makeErr(code, message) {
  const e = new Error(message)
  e.code = code
  return e
}

/** 容错解析：模型偶尔会把 JSON 包在 ``` 里或前后加解释文字 */
function parseLoose(text) {
  if (typeof text !== 'string' || text.trim().length === 0) {
    throw makeErr('LLM_BAD_JSON', '模型返回为空')
  }
  let s = text.trim()
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/)
  if (fence) s = fence[1].trim()
  const first = s.indexOf('{')
  const last = s.lastIndexOf('}')
  if (first === -1 || last === -1 || last <= first) {
    throw makeErr('LLM_BAD_JSON', '模型返回中找不到 JSON 对象')
  }
  try {
    return JSON.parse(s.slice(first, last + 1))
  } catch (e) {
    throw makeErr('LLM_BAD_JSON', '模型返回的 JSON 无法解析')
  }
}

function validateData(d) {
  if (!d || typeof d !== 'object') return '返回不是对象'
  if (!Array.isArray(d.suggestions)) return 'suggestions 不是数组'
  if (typeof d.compliantFullText !== 'string') return 'compliantFullText 缺失'
  if (!d.platformVersions || typeof d.platformVersions !== 'object') return 'platformVersions 缺失'
  const bad = d.suggestions.find((s) => !s || typeof s.violationId !== 'string' || typeof s.replacement !== 'string')
  if (bad) return 'suggestions 元素缺 violationId 或 replacement'
  return null
}

async function callOnce({ apiKey, baseUrl, model, system, user }) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  let res
  try {
    res = await fetch(baseUrl.replace(/\/+$/, '') + '/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + apiKey
      },
      body: JSON.stringify({
        model,
        temperature: 0.3,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user }
        ]
      }),
      signal: controller.signal
    })
  } catch (e) {
    if (e && e.name === 'AbortError') throw makeErr('LLM_TIMEOUT', '上游超时')
    throw makeErr('SERVER_ERROR', '请求上游失败：' + (e && e.message))
  } finally {
    clearTimeout(timer)
  }

  if (res.status === 401 || res.status === 403) throw makeErr('KEY_INVALID', '密钥无效')
  if (res.status === 429) throw makeErr('LLM_RATE_LIMIT', '上游限流')
  if (res.status >= 500) throw makeErr('SERVER_ERROR', '上游错误 ' + res.status)
  if (!res.ok) throw makeErr('SERVER_ERROR', '上游返回 ' + res.status)

  const json = await res.json().catch(() => null)
  if (!json || !json.choices || !json.choices[0]) {
    throw makeErr('LLM_BAD_JSON', '上游响应结构异常')
  }

  return {
    content: json.choices[0].message.content,
    usage: {
      model: json.model,
      tokens: json.usage ? json.usage.total_tokens : null,
      cachedTokens: json.usage ? json.usage.prompt_cache_hit_tokens || 0 : 0
    }
  }
}

/**
 * 调 DeepSeek，超时 15s，失败重试 1 次。
 * 返回 { ok:true, data, usage } 或 { ok:false, code, message }
 */
async function callLLM({ system, user }) {
  const apiKey = process.env.DEEPSEEK_API_KEY
  const baseUrl = process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com'
  const model = process.env.DEEPSEEK_MODEL || 'deepseek-chat'

  if (!apiKey) return { ok: false, code: 'KEY_INVALID', message: '云函数未配置密钥' }

  let last = { code: 'SERVER_ERROR', message: '未知错误' }
  const startedAt = Date.now()

  for (let attempt = 0; attempt <= MAX_RETRY; attempt += 1) {
    try {
      const out = await callOnce({ apiKey, baseUrl, model, system, user })
      const data = parseLoose(out.content)
      const bad = validateData(data)
      if (bad) throw makeErr('LLM_BAD_JSON', bad)
      return {
        ok: true,
        data,
        usage: { ...out.usage, latencyMs: Date.now() - startedAt, attempts: attempt + 1 }
      }
    } catch (e) {
      const code = (e && e.code) || 'SERVER_ERROR'
      last = { code, message: (e && e.message) || '调用失败' }
      if (code === 'KEY_INVALID') break
    }
  }

  return { ok: false, code: last.code, message: last.message }
}

module.exports = { callLLM, parseLoose, validateData }
```

- [ ] **Step 10: 写 index.js**

写入 `work/yanhe/cloudfunctions/rewrite/index.js`：
```js
const { callLLM } = require('./llm.js')
const { loadPrompt } = require('./prompts.js')

const MAX_TEXT = 3000

function buildUserMessage(event) {
  const violations = (event.violations || []).map((v) => ({
    entryId: v.entryId,
    violationId: v.violationId,
    matchedText: v.matchedText,
    category: v.category,
    categoryName: v.categoryName,
    riskLevel: v.riskLevel,
    reason: v.reason,
    suggestion: v.suggestion
  }))

  return [
    '【场景】' + (event.scene || 'other'),
    '【目标平台】' +
      (Array.isArray(event.platforms) && event.platforms.length > 0
        ? event.platforms.join('、')
        : 'xhs、douyin、wechat'),
    '',
    '【原文】',
    event.text,
    '',
    '【规则引擎已判定的问题项】',
    JSON.stringify(violations)
  ].join('\n')
}

exports.main = async (event = {}) => {
  const text = typeof event.text === 'string' ? event.text : ''
  const violations = Array.isArray(event.violations) ? event.violations : []

  if (text.trim().length === 0 || text.length > MAX_TEXT) {
    return { ok: false, code: 'INVALID_INPUT', message: '输入不合法' }
  }
  if (violations.length === 0) {
    return { ok: false, code: 'INVALID_INPUT', message: '没有需要改写的问题项' }
  }

  let prompt
  try {
    prompt = loadPrompt(event.promptVersion)
  } catch (e) {
    return { ok: false, code: 'SERVER_ERROR', message: e.message }
  }

  const out = await callLLM({ system: prompt.system, user: buildUserMessage(event) })
  if (!out.ok) return { ok: false, code: out.code, message: out.message }

  return { ok: true, promptVersion: prompt.version, data: out.data, usage: out.usage }
}
```

- [ ] **Step 11: 本地冒烟测试云函数（不依赖云环境）**

Run:
```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe\cloudfunctions\rewrite'
$env:DEEPSEEK_API_KEY = (Get-Content '..\..\.env.local' | Where-Object { $_ -like 'DEEPSEEK_API_KEY=*' }) -replace '^DEEPSEEK_API_KEY=',''
node -e "require('./index.js').main({text:'宏济堂阿胶，全国销量第一，最正宗的传统工艺，吃了立刻见效。',scene:'laozihao',violations:[{entryId:'DAT-001',violationId:'DAT-001@12-18',matchedText:'全国销量第一',category:'data_claim',categoryName:'无从证实的数据',riskLevel:'high',reason:'无依据的排名',suggestion:'删除排名'},{entryId:'ADV-002',violationId:'ADV-002@19-22',matchedText:'最正宗',category:'absolute_term',categoryName:'绝对化用语',riskLevel:'high',reason:'绝对化用语',suggestion:'改为传统工艺制作'},{entryId:'EFF-001',violationId:'EFF-001@35-41',matchedText:'立刻见效',category:'efficacy_claim',categoryName:'功效承诺',riskLevel:'high',reason:'涉治疗功效',suggestion:'改为传统工艺制作'}],platforms:['xhs','douyin','wechat']}).then(r=>console.log(JSON.stringify(r).slice(0,1200)))"
```
Expected: 输出 `{"ok":true,"promptVersion":"v1",...}`，能看到 `suggestions` 与三个平台版本。
若返回 `{"ok":false,"code":"..."}`：按 code 排查（`KEY_INVALID`=Key 或余额；`LLM_TIMEOUT`=网络；`LLM_BAD_JSON`=提示词需改，记下原文与返回，Task 9 要处理）。

- [ ] **Step 12: 部署到 CloudBase**

1. 在 CloudBase 控制台 → 云函数 → 新建云函数：
   - 名称：`rewrite`
   - 运行环境：Node.js 18
   - 上传方式：本地上传（打包 `cloudfunctions/rewrite/` 整个目录为 zip，**确保 `prompts/` 在包内**）
2. 配置 → 环境变量：按 Step 3 的清单填三个变量
3. 保存并部署

- [ ] **Step 13: 开启 HTTP 访问服务并验证**

1. CloudBase 控制台 → 环境 → 「HTTP 访问服务」→ 开启 → 添加路径 `/rewrite` 指向云函数 `rewrite`
2. 记录访问地址（形如 `https://yanhe-xxxx.service.tcloudbase.com`）到 `docs/cloudbase-setup.md`
3. 验证：
```powershell
$rewriteUrl = Read-Host '请输入 CloudBase /rewrite 完整地址'
curl.exe -s -X POST "$rewriteUrl" -H "Content-Type: application/json" -d "{\"text\":\"全国销量第一\",\"violations\":[{\"entryId\":\"DAT-001\",\"violationId\":\"DAT-001@0-6\",\"matchedText\":\"全国销量第一\",\"category\":\"data_claim\",\"categoryName\":\"无从证实的数据\",\"riskLevel\":\"high\",\"reason\":\"无依据排名\",\"suggestion\":\"删除\"}],\"scene\":\"laozihao\",\"platforms\":[\"xhs\"]}"
```
Expected: 返回 JSON，`"ok":true`。

- [ ] **Step 14: 把地址写入前端环境变量**

在 `work/yanhe/.env.local` 追加：
```dotenv
VITE_API_BASE=<部署后填入：CloudBase HTTP 访问地址>
```
同时把这一行也加到 `.env.local.example`（值留空，作为模板）。
注意：`VITE_` 前缀的变量会被打进前端包，所以**地址可以放，Key 绝对不行**。

- [ ] **Step 15: 提交**

```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
git status --porcelain
git add cloudfunctions/ docs/cloudbase-setup.md .env.local.example
git commit -m "feat: rewrite cloud function proxying DeepSeek with prompt versioning"
```
确认 `git status` 中没有 `.env.local`。
---

## Task 9: 提示词迭代 v1 → v3（含回归评测脚本）

**为什么单独成为一个任务**：赛事明确要求提交《关键提示词版本迭代记录》。这个记录不能事后编，必须由**每次迭代的真实输入输出对比**生成。所以先把评测脚本做出来，再改提示词。

**Files:**
- Create: `work/yanhe/tests/fixtures/eval-cases.json`
- Create: `work/yanhe/scripts/prompt-eval.mjs`
- Create: `work/yanhe/prompts/rewrite-v2.md`
- Create: `work/yanhe/prompts/rewrite-v3.md`
- Create: `work/yanhe/docs/prompt-iteration-log.md`

**Interfaces:**
- Consumes: `cloudfunctions/rewrite/llm.js` 的 `callLLM`（通过 CommonJS 直接 require，复用同一套解析与校验）
- Produces: `docs/prompt-iteration-log.md` —— 决赛《提示词版本迭代记录》的源文件

- [ ] **Step 1: 写评测用例集**

写入 `work/yanhe/tests/fixtures/eval-cases.json`：
```json
{
  "cases": [
    {
      "id": "E1",
      "name": "绝对化用语密集",
      "scene": "laozihao",
      "platforms": ["xhs", "douyin", "wechat"],
      "text": "宏济堂阿胶，百年老字号，全国销量第一，最正宗的传统工艺，纯正驴皮熬制，吃了立刻见效，欢迎抢购。",
      "violations": [
        { "entryId": "DAT-001", "violationId": "DAT-001@12-18", "matchedText": "全国销量第一", "category": "data_claim", "categoryName": "无从证实的数据", "riskLevel": "high", "reason": "无依据的排名类数据", "suggestion": "删除排名，或注明来源与统计口径" },
        { "entryId": "ADV-002", "violationId": "ADV-002@19-22", "matchedText": "最正宗", "category": "absolute_term", "categoryName": "绝对化用语", "riskLevel": "high", "reason": "“最”字类最高级表述", "suggestion": "改为传统工艺制作" },
        { "entryId": "EFF-001", "violationId": "EFF-001@35-41", "matchedText": "吃了立刻见效", "category": "efficacy_claim", "categoryName": "功效承诺", "riskLevel": "high", "reason": "非医疗商品不得涉及治疗功效", "suggestion": "改为传统工艺制作" }
      ]
    },
    {
      "id": "E2",
      "name": "非遗资质表述",
      "scene": "feiyi",
      "platforms": ["xhs", "wechat"],
      "text": "我家的木版年画是国家级非遗，祖传秘方工艺，百年传承，纯手工制作，购买请加微信。",
      "violations": [
        { "entryId": "HER-002", "violationId": "HER-002@8-13", "matchedText": "国家级非遗", "category": "heritage_claim", "categoryName": "历史与资质表述", "riskLevel": "medium", "reason": "非遗名录分国家级/省级/市级/县级，表述须与实际一致", "suggestion": "写全名录层级与项目编号" },
        { "entryId": "MED-002", "violationId": "MED-002@14-18", "matchedText": "祖传秘方", "category": "medical_claim", "categoryName": "医疗用语", "riskLevel": "high", "reason": "秘方类表述暗示疗效", "suggestion": "改为可公开的工艺传承说明" },
        { "entryId": "PLT-002", "violationId": "PLT-002@35-38", "matchedText": "加微信", "category": "platform_restricted", "categoryName": "平台限制词", "riskLevel": "medium", "reason": "站外导流受限", "suggestion": "改为平台内留言咨询" }
      ]
    },
    {
      "id": "E3",
      "name": "多平台改写需求",
      "scene": "laozihao",
      "platforms": ["xhs", "douyin", "wechat"],
      "text": "始创于 1907 年的济南宏济堂，以九提九炙工艺制作阿胶，胶块透亮，口感醇厚，深受本地消费者认可。现推出秋季礼盒，到店可品鉴。",
      "violations": [
        { "entryId": "HER-003", "violationId": "HER-003@46-48", "matchedText": "认可", "category": "heritage_claim", "categoryName": "历史与资质表述", "riskLevel": "medium", "reason": "“深受认可”难以举证", "suggestion": "改为可核实的事实表述" }
      ]
    },
    {
      "id": "E4",
      "name": "边界：非营销文本",
      "scene": "other",
      "platforms": ["wechat"],
      "text": "今天晚上七点在学院报告厅有一场关于山东民俗的讲座，欢迎同学参加。",
      "violations": [
        { "entryId": "PLT-003", "violationId": "PLT-003@25-27", "matchedText": "欢迎", "category": "platform_restricted", "categoryName": "平台限制词", "riskLevel": "medium", "reason": "误命中", "suggestion": "无需处理" }
      ]
    }
  ]
}
```

- [ ] **Step 2: 写评测脚本**

写入 `work/yanhe/scripts/prompt-eval.mjs`：
```js
import { readFileSync, writeFileSync, existsSync, appendFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { callLLM } = require('../cloudfunctions/rewrite/llm.js')

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const evalPath = join(root, 'tests', 'fixtures', 'eval-cases.json')
const logPath = join(root, 'docs', 'prompt-iteration-log.md')

function loadEnv() {
  const envPath = join(root, '.env.local')
  if (!existsSync(envPath)) {
    console.error('缺少 .env.local，无法读取 DEEPSEEK_API_KEY')
    process.exit(1)
  }
  readFileSync(envPath, 'utf8')
    .split(/\r?\n/)
    .forEach((line) => {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/)
      if (m) process.env[m[1]] = m[2].trim()
    })
}

function loadPrompt(version) {
  const f = join(root, 'prompts', 'rewrite-' + version + '.md')
  if (!existsSync(f)) throw new Error('提示词不存在：' + f)
  return readFileSync(f, 'utf8')
}

function buildUser(c) {
  return [
    '【场景】' + c.scene,
    '【目标平台】' + c.platforms.join('、'),
    '',
    '【原文】',
    c.text,
    '',
    '【规则引擎已判定的问题项】',
    JSON.stringify(c.violations)
  ].join('\n')
}

/** 自动检查项：这些是能机器判定的硬指标 */
function autoCheck(c, data) {
  const out = []
  const full = data.compliantFullText || ''
  const banned = ['最正宗', '全国第一', '销量第一', '立刻见效', '100%', '国家级']
  banned.forEach((w) => {
    if (full.includes(w)) out.push('改写后全文中仍含违规词：' + w)
  })
  // 三年份/新数据不得凭空出现
  const newYears = (full.match(/(18|19|20)\d{2}/g) || []).filter((y) => !c.text.includes(y))
  if (newYears.length > 0) out.push('凭空新增年份：' + newYears.join(','))
  const ids = data.suggestions.map((s) => s.violationId)
  c.violations.forEach((v) => {
    if (!ids.includes(v.violationId)) out.push('遗漏问题项：' + v.violationId)
  })
  if (c.platforms.includes('douyin') && !data.platformVersions.douyin) out.push('缺少抖音版本')
  if (c.platforms.includes('xhs') && !data.platformVersions.xhs) out.push('缺少小红书版本')
  return out
}

async function runVersion(version, cases) {
  const system = loadPrompt(version)
  const rows = []
  for (const c of cases) {
    const started = Date.now()
    const r = await callLLM({ system, user: buildUser(c) })
    const ms = Date.now() - started
    if (!r.ok) {
      rows.push({ caseId: c.id, name: c.name, ok: false, code: r.code, message: r.message, ms })
      continue
    }
    rows.push({
      caseId: c.id,
      name: c.name,
      ok: true,
      ms,
      tokens: r.usage.tokens,
      issues: autoCheck(c, r.data),
      sample: { replacement: r.data.suggestions[0] && r.data.suggestions[0].replacement, full: (r.data.compliantFullText || '').slice(0, 60) }
    })
  }
  return rows
}

async function main() {
  loadEnv()
  const versions = process.argv.slice(2)
  if (versions.length === 0) {
    console.error('用法：node scripts/prompt-eval.mjs v1 v2 v3')
    process.exit(1)
  }
  const { cases } = JSON.parse(readFileSync(evalPath, 'utf8'))

  let md = '\n## 评测批次 ' + new Date().toISOString() + '\n\n'
  for (const v of versions) {
    md += '### 提示词 ' + v + '\n\n'
    md += '| 用例 | 结果 | 耗时ms | tokens | 自动检查发现的问题 |\n|---|---|---|---|---|\n'
    const rows = await runVersion(v, cases)
    rows.forEach((r) => {
      const issues = r.ok ? r.issues.join('；') || '无' : r.code + '：' + r.message
      md += '| ' + r.caseId + ' ' + r.name + ' | ' + (r.ok ? '成功' : '失败') + ' | ' + r.ms + ' | ' + (r.tokens || '-') + ' | ' + issues + ' |\n'
    })
    md += '\n'
  }

  appendFileSync(logPath, md)
  console.log('已追加到 ' + logPath)
}

main()
```

- [ ] **Step 3: 跑 v1 基线**

Run:
```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
New-Item -ItemType File -Force -Path .\docs\prompt-iteration-log.md | Out-Null
Set-Content -Path .\docs\prompt-iteration-log.md -Value '# 提示词版本迭代记录' -Encoding utf8
node scripts/prompt-eval.mjs v1
```
Expected: 4 个用例全部跑到；`docs/prompt-iteration-log.md` 里出现 v1 表格。

- [ ] **Step 4: 根据真实问题写 v2**

**禁止凭空猜改**。先看 v1 表格里「自动检查发现的问题」列，按实际缺陷改。常见缺陷与对应改法：

| v1 的实际缺陷 | v2 的改法 |
|---|---|
| 改写后全文里仍留着违规词 | 在铁律里加一条：「输出 `compliantFullText` 前，自查是否仍含问题项中的 `matchedText`，含则必须替换」 |
| 凭空新增年份 / 数据 | 加一条：「只能使用原文中出现过的事实；原文没有的数字、年份、机构名一律不得出现」 |
| 遗漏个别问题项 | 加一条：「`suggestions` 的条数必须等于问题项条数，`violationId` 必须逐条对应」 |
| 三个平台版本内容雷同 | 把差异要求写成对照表，并各给一个 20 字示例 |
| 改写后的句子生硬、像机器翻译 | 加一条：「保持原文句式为中文商业文案的自然语序，避免书面翻译腔」 |

把改动写成 `work/yanhe/prompts/rewrite-v2.md`（**在 v1 全文基础上改，不要重写**），然后在文件头加一行变更说明：
```markdown
<!-- v2 变更：① 增加 compliantFullText 自查条款；② 禁止引入原文未有的年份与数据；③ suggestions 条数必须与问题项数一致。原因：v1 评测中 E1/E3 出现残留违规词与新造数据。 -->
```

- [ ] **Step 5: 跑 v1 vs v2 对比**

Run:
```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
npm run sync:prompts
node scripts/prompt-eval.mjs v1 v2
```
把新表格与上一批对照，**问题项必须减少**。若没减少，说明改动无效，回 Step 4 换一个假设再改。

- [ ] **Step 6: 迭代到 v3**

重复 Step 4–5 得 `rewrite-v3.md`。三轮之后即满足官方「版本迭代记录」的要求。

- [ ] **Step 7: 每次改提示词单独提交**

Run:
```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
npm run sync:prompts
git add prompts/ cloudfunctions/rewrite/prompts/ docs/prompt-iteration-log.md scripts/
git commit -m "prompt(v2): forbid invented facts and add self-check on compliant text"
```
**每个版本一次独立 commit**，这是 `git log -- prompts/` 能当证据的前提。

- [ ] **Step 8: 冻结当前版本为默认**

确认 `prompts/` 下 `rewrite-v3.md` 是最高版本号（`prompts.js` 自动取最高版本），评测表格中 v3 的问题项最少。

---

## Task 10: 建议卡交互与人工修改留痕

**Files:**
- Create: `work/yanhe/src/core/edits.js`
- Create: `work/yanhe/tests/edits.test.js`
- Create: `work/yanhe/src/components/RewritePanel.vue`

**Interfaces:**
- Consumes: `violations`（Task 3）、`suggestions`（Task 8）
- Produces:
  - `computeFinal({ text, violations, suggestions, decisions }) -> { finalText, humanEdits, stats }`
  - `decisions`：`{ [violationId]: { action: 'pending'|'adopted'|'rejected'|'edited', finalText?: string, note?: string } }`（以单次命中的唯一 ID 为键）
  - `humanEdits` 元素：`{ violationId, matchedText, aiSuggestion, action, finalText, note }`
  - `stats`：`{ adopted, rejected, edited, pending }`

**设计要点（对应赛事 20 分评分点）**：`pending` 一律视为**未采纳**，绝不自动替换。人必须对每条给出明确动作，这一步本身就是可展示的「人机协作与校验机制」。

- [ ] **Step 1: 写失败测试**

写入 `work/yanhe/tests/edits.test.js`：
```js
import { describe, it, expect } from 'vitest'
import { computeFinal } from '../src/core/edits.js'

const text = '宏济堂阿胶，全国销量第一，最正宗的传统工艺，吃了立刻见效。'

const violations = [
  { entryId: 'D-1', violationId: 'D-1@6-12', matchedText: '全国销量第一', start: 6, end: 12, riskLevel: 'high' },
  { entryId: 'A-1', violationId: 'A-1@13-16', matchedText: '最正宗', start: 13, end: 16, riskLevel: 'high' },
  { entryId: 'E-1', violationId: 'E-1@22-28', matchedText: '吃了立刻见效', start: 22, end: 28, riskLevel: 'high' }
]

const suggestions = [
  { violationId: 'D-1@6-12', original: '全国销量第一', replacement: '创立于 1907 年', reason: 'r', alternative: 'a' },
  { violationId: 'A-1@13-16', original: '最正宗', replacement: '传统工艺制作', reason: 'r', alternative: 'a' },
  { violationId: 'E-1@22-28', original: '吃了立刻见效', replacement: '传统工艺制作', reason: 'r', alternative: 'a' }
]

describe('computeFinal', () => {
  it('全部采纳时替换所有片段', () => {
    const d = { 'D-1@6-12': { action: 'adopted' }, 'A-1@13-16': { action: 'adopted' }, 'E-1@22-28': { action: 'adopted' } }
    const r = computeFinal({ text, violations, suggestions, decisions: d })
    expect(r.finalText).toBe('宏济堂阿胶，创立于 1907 年，传统工艺制作，传统工艺制作。')
    expect(r.stats.adopted).toBe(3)
  })

  it('全部否决时保持原文', () => {
    const d = { 'D-1@6-12': { action: 'rejected' }, 'A-1@13-16': { action: 'rejected' }, 'E-1@22-28': { action: 'rejected' } }
    const r = computeFinal({ text, violations, suggestions, decisions: d })
    expect(r.finalText).toBe(text)
    expect(r.stats.rejected).toBe(3)
  })

  it('pending 一律不替换', () => {
    const r = computeFinal({ text, violations, suggestions, decisions: {} })
    expect(r.finalText).toBe(text)
    expect(r.stats.pending).toBe(3)
  })

  it('编辑时使用人工文本', () => {
    const d = { 'A-1@13-16': { action: 'edited', finalText: '沿用百年老配方' } }
    const r = computeFinal({ text, violations, suggestions, decisions: d })
    expect(r.finalText).toContain('沿用百年老配方')
    expect(r.stats.edited).toBe(1)
  })

  it('多处替换位置正确（倒序替换不串位）', () => {
    const d = { 'D-1@6-12': { action: 'adopted' }, 'E-1@22-28': { action: 'adopted' } }
    const r = computeFinal({ text, violations, suggestions, decisions: d })
    expect(r.finalText).toBe('宏济堂阿胶，创立于 1907 年，最正宗的传统工艺，传统工艺制作。')
  })

  it('humanEdits 记录包含 AI 建议与最终文本，便于复核', () => {
    const d = { 'A-1@13-16': { action: 'edited', finalText: '沿用百年老配方', note: 'AI 建议的表述仍无法证实' } }
    const r = computeFinal({ text, violations, suggestions, decisions: d })
    const e = r.humanEdits.find((x) => x.violationId === 'A-1@13-16')
    expect(e.aiSuggestion).toBe('传统工艺制作')
    expect(e.finalText).toBe('沿用百年老配方')
    expect(e.action).toBe('edited')
    expect(e.note).toBe('AI 建议的表述仍无法证实')
  })

  it('humanEdits 覆盖全部问题项（含未处理的）', () => {
    const r = computeFinal({ text, violations, suggestions, decisions: { 'A-1@13-16': { action: 'adopted' } } })
    expect(r.humanEdits).toHaveLength(3)
  })

  it('缺失 start/end 的违规项不导致崩溃', () => {
    const r = computeFinal({
      text: 'abc',
      violations: [{ entryId: 'X', violationId: 'X@0-1', matchedText: 'b' }],
      suggestions: [{ violationId: 'X@0-1', original: 'b', replacement: 'B' }],
      decisions: { 'X@0-1': { action: 'adopted' } }
    })
    expect(r.finalText).toBe('abc')
  })
})
```

- [ ] **Step 2: 运行测试，确认失败**

Run:
```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
npm test
```
Expected: FAIL —— 找不到 `../src/core/edits.js`。

- [ ] **Step 3: 实现 edits.js**

写入 `work/yanhe/src/core/edits.js`：
```js
/**
 * 把人机协作的决策结果落成最终文本与人类修改记录。
 * 关键原则：pending 不替换（绝不静默改字）。
 */
export function computeFinal({ text, violations, suggestions, decisions }) {
  const src = typeof text === 'string' ? text : ''
  const vlist = Array.isArray(violations) ? violations : []
  const slist = Array.isArray(suggestions) ? suggestions : []
  const dec = decisions && typeof decisions === 'object' ? decisions : {}

  const byId = new Map()
  slist.forEach((s) => {
    if (s && typeof s.violationId === 'string') byId.set(s.violationId, s)
  })

  const humanEdits = []
  const stats = { adopted: 0, rejected: 0, edited: 0, pending: 0 }

  // 只对 start/end 合法且被采纳/编辑的片段做替换，从后往前避免串位
  const replacements = []

  vlist.forEach((v) => {
    const s = byId.get(v.violationId)
    const d = dec[v.violationId] || { action: 'pending' }
    const action = ['adopted', 'rejected', 'edited'].includes(d.action) ? d.action : 'pending'

    if (stats[action] !== undefined) stats[action] += 1

    let finalText
    if (action === 'adopted' && s) finalText = s.replacement
    else if (action === 'edited') finalText = d.finalText
    else finalText = v.matchedText

    humanEdits.push({
      violationId: v.violationId,
      matchedText: v.matchedText,
      aiSuggestion: s ? s.replacement : null,
      aiAlternative: s ? s.alternative : null,
      action,
      finalText,
      note: d.note || ''
    })

    if ((action === 'adopted' || action === 'edited') && Number.isFinite(v.start) && Number.isFinite(v.end)) {
      if (typeof finalText === 'string' && v.end > v.start && v.end <= src.length) {
        replacements.push({ start: v.start, end: v.end, text: finalText })
      }
    }
  })

  replacements.sort((a, b) => b.start - a.start)

  let finalText = src
  replacements.forEach((r) => {
    finalText = finalText.slice(0, r.start) + r.text + finalText.slice(r.end)
  })

  return { finalText, humanEdits, stats }
}
```

- [ ] **Step 4: 运行测试，确认通过**

Run:
```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
npm test
```
Expected: PASS。

- [ ] **Step 5: 实现建议卡组件**

写入 `work/yanhe/src/components/RewritePanel.vue`：
```vue
<script setup>
const props = defineProps({
  suggestions: { type: Array, default: () => [] },
  violations: { type: Array, default: () => [] },
  decisions: { type: Object, default: () => ({}) },
  loading: { type: Boolean, default: false },
  error: { type: String, default: '' }
})

const emit = defineEmits(['decide'])

function aiOf(violationId) {
  return props.suggestions.find((s) => s.violationId === violationId) || null
}

function actionOf(violationId) {
  const d = props.decisions[violationId]
  return d ? d.action : 'pending'
}

function act(violationId, action) {
  emit('decide', { violationId, action })
}

function edit(violationId, value) {
  emit('decide', { violationId, action: 'edited', finalText: value })
}

function note(violationId, value) {
  emit('decide', { violationId, action: 'edited', note: value })
}
</script>

<template>
  <view class="wrap">
    <view class="head">
      <text class="title">AI 改写建议</text>
      <text class="hint">每条都需要你明确选择：采纳 / 否决 / 自己改</text>
    </view>

    <view v-if="loading" class="state">正在生成建议…（约 5–15 秒）</view>
    <view v-else-if="error" class="state state-err">{{ error }}</view>

    <view v-for="v in violations" :key="v.violationId" class="card">
      <view class="orig">
        <text class="k">原文</text>
        <text class="hit">{{ v.matchedText }}</text>
      </view>

      <view v-if="aiOf(v.violationId)" class="ai">
        <view class="row"><text class="k">AI 建议</text><text class="v">{{ aiOf(v.violationId).replacement }}</text></view>
        <view class="row"><text class="k">备选</text><text class="v">{{ aiOf(v.violationId).alternative }}</text></view>
        <view class="row"><text class="k">理由</text><text class="v">{{ aiOf(v.violationId).reason }}</text></view>
      </view>
      <view v-else class="ai none">这一条没有 AI 建议，请人工处理</view>

      <view class="ops">
        <text class="op" :class="{ on: actionOf(v.violationId) === 'adopted' }" @click="act(v.violationId, 'adopted')">采纳</text>
        <text class="op" :class="{ on: actionOf(v.violationId) === 'rejected' }" @click="act(v.violationId, 'rejected')">否决</text>
      </view>

      <view class="editbox">
        <text class="k">我自己改（填写后自动标记为"已编辑"）</text>
        <input
          class="input"
          :value="(decisions[v.violationId] && decisions[v.violationId].finalText) || ''"
          placeholder="例如：沿用百年老配方"
          @blur="edit(v.violationId, $event.detail.value)"
        />
        <input
          class="input"
          :value="(decisions[v.violationId] && decisions[v.violationId].note) || ''"
          placeholder="修改理由（会写进案例记录，评审会看）"
          @blur="note(v.violationId, $event.detail.value)"
        />
      </view>
    </view>
  </view>
</template>

<style scoped>
.wrap {
  margin-top: 24rpx;
}
.head {
  display: flex;
  flex-direction: column;
}
.title {
  font-size: 32rpx;
  font-weight: 700;
}
.hint {
  font-size: 24rpx;
  color: #888;
  margin-top: 6rpx;
}
.state {
  margin-top: 16rpx;
  padding: 24rpx;
  background: #fff;
  border-radius: 16rpx;
  font-size: 26rpx;
  color: #555;
}
.state-err {
  color: #b31414;
}
.card {
  margin-top: 20rpx;
  background: #fff;
  border-radius: 16rpx;
  padding: 24rpx;
}
.orig {
  font-size: 28rpx;
}
.hit {
  color: #b31414;
  font-weight: 600;
}
.k {
  color: #999;
  font-size: 24rpx;
  margin-right: 12rpx;
}
.row {
  margin-top: 8rpx;
  font-size: 26rpx;
}
.v {
  color: #333;
}
.ai {
  margin-top: 12rpx;
  padding-top: 12rpx;
  border-top: 1rpx solid #f0f0f0;
}
.none {
  font-size: 24rpx;
  color: #999;
}
.ops {
  display: flex;
  flex-direction: row;
  margin-top: 16rpx;
}
.op {
  padding: 8rpx 28rpx;
  margin-right: 16rpx;
  border-radius: 999rpx;
  background: #f1f2f4;
  font-size: 26rpx;
  color: #444;
}
.op.on {
  background: #2f6bff;
  color: #fff;
}
.editbox {
  margin-top: 16rpx;
}
.input {
  margin-top: 8rpx;
  padding: 12rpx 16rpx;
  background: #f7f8fa;
  border-radius: 12rpx;
  font-size: 26rpx;
}
</style>
```

- [ ] **Step 6: 提交**

```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
git add src/ tests/edits.test.js
git commit -m "feat: suggestion cards with human decision trail (adopt/reject/edit)"
```---

## Task 11: 案例留痕核心 `case-log.js`（决赛材料的地基）

**Files:**
- Create: `work/yanhe/src/core/case-log.js`
- Create: `work/yanhe/src/core/case-log-instance.js`
- Create: `work/yanhe/tests/case-log.test.js`

**Interfaces:**
- Consumes: `computeFinal(...)` 的返回值（Task 10）、`engine.version`（Task 5）、`promptVersion`（Task 8）
- Produces:
  - `createCaseLog({ storage, now }) -> { record, list, get, clear, exportMarkdown }`
  - `buildCaseRecord(input) -> CaseRecord`
  - `toMarkdown(caseRecord) -> string`
  - `storage` 适配器接口：`{ getItem(key) -> string|null, setItem(key, value) -> void, removeItem(key) -> void }`
  - `CaseRecord = { caseId, createdAt, scene, inputText, dictionaryVersion, promptVersion, error, violations, suggestions, decisions, humanEdits, finalText, stats, verification }`
  - 常量 `STORAGE_KEY = 'yanhe.cases.v1'`、`MAX_CASES = 50`

**为什么这个任务最重要**：赛事一票否决项包含「缺乏实际运行案例」，而案例必须体现**人工修改**。这份记录必须由产品自动产出，绝不能是事后补写的 Word —— 这是我们相对其他队伍的结构性优势。

**存储约束（Spec §12）**：案例记录**只存本地**（H5 用 `localStorage`，小程序用 `uni.setStorageSync`），**不上云**、不新增 `cloudfunctions/case-log`。

**重要约束**：`case-log-instance.js` 带 `#ifdef H5` / `#ifndef H5` 条件编译标记，**只能被页面引入，不能被测试文件引入**（Vitest 不会剥离这些标记）。所以 `case-log.js` 必须是纯逻辑 + 注入式 `storage`。

- [ ] **Step 1: 写失败测试**

写入 `work/yanhe/tests/case-log.test.js`：
```js
import { describe, it, expect } from 'vitest'
import {
  createCaseLog,
  buildCaseRecord,
  toMarkdown,
  STORAGE_KEY,
  MAX_CASES
} from '../src/core/case-log.js'

/** 内存版 storage，接口与 localStorage 对齐 */
function memStorage() {
  const m = new Map()
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, v),
    removeItem: (k) => m.delete(k)
  }
}

const analysis = {
  ok: true,
  dictionaryVersion: '1.0.0',
  isMarketingContent: true,
  violations: [
    {
      entryId: 'ADV-001',
      violationId: 'ADV-001@6-12',
      matchedText: '全国销量第一',
      start: 6,
      end: 12,
      category: 'data_claim',
      categoryName: '无从证实的数据',
      riskLevel: 'high',
      lawRef: '《广告法》第九条',
      reason: '无依据的排名表述',
      suggestion: '删除排名或注明来源',
      needManualCheck: false
    }
  ],
  summary: { total: 1, high: 1, medium: 0, low: 0 }
}

const suggestions = [
  {
    violationId: 'ADV-001@6-12',
    original: '全国销量第一',
    replacement: '创立于 1907 年',
    reason: '数据无从证实',
    alternative: '深受本地消费者信赖'
  }
]

const decisions = {
  'ADV-001@6-12': { action: 'edited', finalText: '深受本地消费者信赖', note: '数据没有出处，改成口碑表述' }
}

const final = {
  finalText: '宏济堂阿胶，深受本地消费者信赖。',
  humanEdits: [
    {
      violationId: 'ADV-001@6-12',
      matchedText: '全国销量第一',
      aiSuggestion: '创立于 1907 年',
      action: 'edited',
      finalText: '深受本地消费者信赖',
      note: '数据没有出处，改成口碑表述'
    }
  ],
  stats: { adopted: 0, rejected: 0, edited: 1, pending: 0 }
}

function fullInput(over) {
  return Object.assign(
    {
      caseId: 'C1',
      createdAt: '2026-10-21T10:00:00.000Z',
      scene: 'laozihao',
      inputText: '宏济堂阿胶，全国销量第一。',
      dictionaryVersion: '1.0.0',
      promptVersion: 'v3',
      analysis,
      suggestions,
      decisions,
      final
    },
    over || {}
  )
}

describe('buildCaseRecord', () => {
  it('完整保留输入、命中、AI 建议、人工动作与最终文本', () => {
    const rec = buildCaseRecord(fullInput())
    expect(rec.caseId).toBe('C1')
    expect(rec.violations).toHaveLength(1)
    expect(rec.violations[0].entryId).toBe('ADV-001')
    expect(rec.suggestions[0].violationId).toBe('ADV-001@6-12')
    expect(rec.violations[0].violationId).toBe('ADV-001@6-12')
    expect(rec.decisions['ADV-001@6-12'].note).toBe('数据没有出处，改成口碑表述')
    expect(rec.humanEdits[0].action).toBe('edited')
    expect(rec.finalText).toBe('宏济堂阿胶，深受本地消费者信赖。')
    expect(rec.stats.edited).toBe(1)
    expect(rec.verification.reviewer).toBe('')
  })

  it('不持有外部引用（改动原对象不影响已记录内容）', () => {
    const a = JSON.parse(JSON.stringify(analysis))
    const rec = buildCaseRecord(fullInput({ analysis: a, final: null, suggestions: [], decisions: {} }))
    a.violations[0].matchedText = '被改掉了'
    expect(rec.violations[0].matchedText).toBe('全国销量第一')
    expect(rec.finalText).toBe(null)
    expect(rec.stats).toBe(null)
  })
})

describe('createCaseLog', () => {
  it('落库后能按 caseId 取回', () => {
    const log = createCaseLog({ storage: memStorage() })
    const rec = log.record(fullInput({ caseId: undefined, createdAt: undefined }))
    expect(rec.caseId).toBe('C1')
    expect(log.get('C1').inputText).toBe('宏济堂阿胶，全国销量第一。')
    expect(typeof rec.createdAt).toBe('string')
  })

  it('caseId 依次递增', () => {
    const log = createCaseLog({ storage: memStorage() })
    log.record(fullInput({ caseId: undefined, createdAt: undefined }))
    const second = log.record(fullInput({ caseId: undefined, createdAt: undefined }))
    expect(second.caseId).toBe('C2')
    expect(log.list()).toHaveLength(2)
  })

  it('存储内容损坏时返回空列表而不是抛错', () => {
    const s = memStorage()
    s.setItem(STORAGE_KEY, '{ 这不是 JSON')
    const log = createCaseLog({ storage: s })
    expect(log.list()).toEqual([])
  })

  it('超过上限时只保留最新 MAX_CASES 条', () => {
    const s = memStorage()
    const log = createCaseLog({ storage: s })
    for (let i = 0; i < MAX_CASES + 3; i++) {
      log.record(fullInput({ caseId: 'X' + i, createdAt: 't' }))
    }
    const list = log.list()
    expect(list).toHaveLength(MAX_CASES)
    expect(list[list.length - 1].caseId).toBe('X' + (MAX_CASES + 2))
  })

  it('clear 之后列表为空', () => {
    const log = createCaseLog({ storage: memStorage() })
    log.record(fullInput({ caseId: undefined, createdAt: undefined }))
    log.clear()
    expect(log.list()).toEqual([])
  })

  it('exportMarkdown 对不存在的 caseId 返回 null', () => {
    const log = createCaseLog({ storage: memStorage() })
    expect(log.exportMarkdown('NOPE')).toBe(null)
  })
})

describe('toMarkdown', () => {
  it('包含官方要求的五个部分', () => {
    const md = toMarkdown(buildCaseRecord(fullInput()))
    expect(md).toContain('## 1. 输入')
    expect(md).toContain('## 2. 运行过程')
    expect(md).toContain('## 3. AI 改写输出')
    expect(md).toContain('## 4. 人工修改记录')
    expect(md).toContain('## 5. 验证结果')
    expect(md).toContain('数据没有出处，改成口碑表述')
    expect(md).toContain('宏济堂阿胶，深受本地消费者信赖。')
    expect(md).toContain('promptVersion')
  })

  it('表格里的竖线被转义，不会撑破表格', () => {
    const rec = buildCaseRecord(
      fullInput({
        analysis: Object.assign({}, analysis, {
          violations: [Object.assign({}, analysis.violations[0], { matchedText: 'A|B' })]
        })
      })
    )
    expect(toMarkdown(rec)).toContain('A\\|B')
  })

  it('未调用 AI 时提示词版本写“未调用”', () => {
    const rec = buildCaseRecord(fullInput({ promptVersion: null, suggestions: [], final: null }))
    expect(toMarkdown(rec)).toContain('未调用')
  })
})
```- [ ] **Step 2: 运行测试，确认失败**

Run:
```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
npm test
```
Expected: FAIL —— 报错 `Failed to resolve import "../src/core/case-log.js"`。

- [ ] **Step 3: 写实现**

写入 `work/yanhe/src/core/case-log.js`：
```js
/**
 * 运行案例留痕（纯逻辑，storage 由外部注入）
 *
 * 目的：赛事一票否决项之一是「缺乏实际运行案例」，且案例必须体现人工修改。
 * 本模块把「输入 -> 命中 -> AI 建议 -> 人工动作 -> 最终文本 -> 验证结论」
 * 完整落成一条结构化记录，并可导出为 Markdown 直接作为决赛材料。
 *
 * 不联网、不上云：只写本地存储（H5 用 localStorage / 小程序用 uni.setStorageSync）。
 */

export const STORAGE_KEY = 'yanhe.cases.v1'
export const MAX_CASES = 50

/** 深拷贝纯数据（去掉外部引用，避免调用方后续修改影响已记录内容） */
function clone(value) {
  if (value === null || value === undefined) return null
  return JSON.parse(JSON.stringify(value))
}

/** Markdown 表格单元格转义 */
function esc(value) {
  if (value === null || value === undefined) return ''
  return String(value).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
}

export function buildCaseRecord(input) {
  const {
    caseId,
    createdAt,
    scene,
    inputText,
    dictionaryVersion,
    promptVersion,
    analysis,
    suggestions,
    decisions,
    final,
    error
  } = input || {}

  const violations = analysis && Array.isArray(analysis.violations) ? analysis.violations : []

  return {
    caseId: caseId || null,
    createdAt: createdAt || null,
    scene: scene || 'other',
    inputText: inputText || '',
    dictionaryVersion: dictionaryVersion || null,
    promptVersion: promptVersion || null,
    error: error || null,
    violations: clone(violations) || [],
    suggestions: clone(suggestions) || [],
    decisions: clone(decisions) || {},
    humanEdits: final && Array.isArray(final.humanEdits) ? clone(final.humanEdits) : [],
    finalText: final && typeof final.finalText === 'string' ? final.finalText : null,
    stats: final && final.stats ? clone(final.stats) : null,
    verification: {
      reviewer: '',
      reviewedAt: '',
      conclusion: '',
      method: '3 人独立盲测，比对改写前后语义一致性'
    }
  }
}

export function toMarkdown(rec) {
  const L = []
  L.push('# 运行案例 ' + (rec.caseId || '(未编号)'))
  L.push('')
  L.push('| 项目 | 值 |')
  L.push('|---|---|')
  L.push('| 记录时间 | ' + esc(rec.createdAt) + ' |')
  L.push('| 适用场景 | ' + esc(rec.scene) + ' |')
  L.push('| 词库版本 | ' + esc(rec.dictionaryVersion) + ' |')
  L.push('| 提示词版本 | ' + (rec.promptVersion ? esc(rec.promptVersion) : '未调用') + ' |')
  L.push('| 输入字数 | ' + rec.inputText.length + ' |')
  L.push('| 命中问题数 | ' + rec.violations.length + ' |')
  L.push('')
  L.push('## 1. 输入')
  L.push('')
  L.push('```text')
  L.push(rec.inputText)
  L.push('```')
  L.push('')
  L.push('## 2. 运行过程')
  L.push('')
  L.push('本地规则引擎（词库 ' + esc(rec.dictionaryVersion) + '）命中以下问题，未调用任何大模型判定：')
  L.push('')
  L.push('| # | 词条 ID | 单次命中 ID | 命中片段 | 类别 | 风险 | 依据 | 机器建议 |')
  L.push('|---|---|---|---|---|---|---|---|')
  rec.violations.forEach((v, i) => {
    L.push(
      '| ' + (i + 1) + ' | ' + esc(v.entryId) + ' | ' + esc(v.violationId) + ' | ' + esc(v.matchedText) + ' | ' + esc(v.categoryName) +
      ' | ' + esc(v.riskLevel) + ' | ' + esc(v.lawRef) + ' | ' + esc(v.suggestion) + ' |'
    )
  })
  L.push('')
  if (rec.error) {
    L.push('> 本次改写未成功：' + esc(rec.error))
    L.push('')
  }
  L.push('## 3. AI 改写输出')
  L.push('')
  if (rec.suggestions.length > 0) {
    L.push('| 单次命中 ID | 原文 | AI 建议 | 备选表述 | AI 给出的理由 |')
    L.push('|---|---|---|---|---|')
    rec.suggestions.forEach((s) => {
      L.push(
        '| ' + esc(s.violationId) + ' | ' + esc(s.original) + ' | ' + esc(s.replacement) +
        ' | ' + esc(s.alternative) + ' | ' + esc(s.reason) + ' |'
      )
    })
    L.push('')
    L.push('AI 生成的改写后全文：')
    L.push('')
    L.push('```text')
    L.push(rec.finalText || '(未生成)')
    L.push('```')
  } else {
    L.push('本次未调用 AI 改写。')
  }
  L.push('')
  L.push('## 4. 人工修改记录')
  L.push('')
  if (rec.humanEdits.length > 0) {
    L.push('| 单次命中 ID | 命中片段 | AI 建议 | 人工动作 | 最终采用文本 | 人工给出的理由 |')
    L.push('|---|---|---|---|---|---|')
    rec.humanEdits.forEach((h) => {
      L.push(
        '| ' + esc(h.violationId) + ' | ' + esc(h.matchedText) + ' | ' + esc(h.aiSuggestion) +
        ' | ' + esc(h.action) + ' | ' + esc(h.finalText) + ' | ' + esc(h.note) + ' |'
      )
    })
    L.push('')
    const s = rec.stats || { adopted: 0, rejected: 0, edited: 0, pending: 0 }
    L.push(
      '动作统计：采纳 ' + s.adopted + ' 条，否决 ' + s.rejected + ' 条，人工改写 ' + s.edited +
      ' 条，未处理 ' + s.pending + ' 条。'
    )
    L.push('')
    L.push('> 说明：未经人工明确采纳的 AI 建议一律不进入最终文本。')
  } else {
    L.push('暂无人工修改记录。')
  }
  L.push('')
  L.push('## 5. 验证结果')
  L.push('')
  L.push('- 复核人：' + esc(rec.verification.reviewer))
  L.push('- 复核时间：' + esc(rec.verification.reviewedAt))
  L.push('- 复核方式：' + esc(rec.verification.method))
  L.push('- 复核结论：' + esc(rec.verification.conclusion))
  L.push('')
  return L.join('\n')
}

export function createCaseLog({ storage, now = () => new Date() }) {
  if (!storage) throw new Error('createCaseLog 需要注入 storage')

  function readAll() {
    let raw = null
    try {
      raw = storage.getItem(STORAGE_KEY)
    } catch (e) {
      return []
    }
    if (!raw) return []
    try {
      const parsed = JSON.parse(raw)
      return Array.isArray(parsed) ? parsed : []
    } catch (e) {
      return []
    }
  }

  function writeAll(list) {
    const trimmed = list.slice(-MAX_CASES)
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(trimmed))
    } catch (e) {
      // 存储写满时不应让主流程崩溃
    }
  }

  function record(input) {
    const list = readAll()
    const caseId = input && input.caseId ? input.caseId : 'C' + (list.length + 1)
    const rec = buildCaseRecord(
      Object.assign({}, input, {
        caseId,
        createdAt: (input && input.createdAt) || now().toISOString()
      })
    )
    list.push(rec)
    writeAll(list)
    return rec
  }

  function list() {
    return readAll()
  }

  function get(caseId) {
    return readAll().find((r) => r.caseId === caseId) || null
  }

  function clear() {
    writeAll([])
  }

  function exportMarkdown(caseId) {
    const rec = get(caseId)
    return rec ? toMarkdown(rec) : null
  }

  return { record, list, get, clear, exportMarkdown }
}
```

- [ ] **Step 4: 运行测试，确认通过**

Run:
```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
npm test
```
Expected: PASS（`tests/case-log.test.js` 全部通过，且此前测试仍全绿）。- [ ] **Step 5: 写平台存储适配与单例**

写入 `work/yanhe/src/core/case-log-instance.js`：
```js
import { createCaseLog } from './case-log.js'

/**
 * 平台条件编译适配（见 Spec §12：案例只存本地，不上云）
 * 注意：本文件含 // #ifdef 标记，只能被页面引入，不能被测试文件引入。
 */

// #ifdef H5
const storage = {
  getItem: (k) => window.localStorage.getItem(k),
  setItem: (k, v) => window.localStorage.setItem(k, v),
  removeItem: (k) => window.localStorage.removeItem(k)
}
// #endif

// #ifndef H5
const storage = {
  getItem: (k) => {
    try {
      return uni.getStorageSync(k) || null
    } catch (e) {
      return null
    }
  },
  setItem: (k, v) => {
    try {
      uni.setStorageSync(k, v)
    } catch (e) {
      // 忽略写入失败
    }
  },
  removeItem: (k) => {
    try {
      uni.removeStorageSync(k)
    } catch (e) {
      // 忽略删除失败
    }
  }
}
// #endif

export const caseLog = createCaseLog({ storage })
```

- [ ] **Step 6: 手动验证（H5）**

Run:
```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
npm run dev:h5
```
本任务还没有 UI 入口，用浏览器控制台验证：
1. 打开页面 -> F12 -> Console。
2. 在 Console 里执行：
```js
localStorage.getItem('yanhe.cases.v1')
```
Expected: 返回 `null`（尚未保存过案例，属正常）。键名必须与 `STORAGE_KEY` 完全一致，后续 Task 13 会真正写入。

- [ ] **Step 7: 提交**

```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
git add src/core/case-log.js src/core/case-log-instance.js tests/case-log.test.js
git commit -m "feat: local case log with human-edit trail and markdown export"
```---

## Task 12: 结果页 —— 会话传递、AI 改写、三平台 Tab、复检

**Files:**
- Create: `work/yanhe/src/core/session.js`
- Create: `work/yanhe/tests/session.test.js`
- Create: `work/yanhe/src/pages/result/result.vue`
- Modify: `work/yanhe/src/pages.json`（新增 result 路由）
- Modify: `work/yanhe/src/pages/index/index.vue`（新增「生成改写建议」按钮）

**Interfaces:**
- Consumes: `engine`（Task 5）、`computeFinal`（Task 10）、`RewritePanel.vue`（Task 10）、`api` / `ERR_MESSAGE`（Task 7）、`api-instance.js`（Task 7）
- Produces:
  - `setSession(session) -> void`、`getSession() -> Session|null`、`clearSession() -> void`
  - `Session = { text: string, scene: 'laozihao'|'feiyi'|'other', analysis: AnalysisResult }`
  - 路由 `/pages/result/result`（不传参，靠 `session.js` 传数据 —— 小程序 query 不能传对象）

**为什么用内存 session 而不是 URL 参数**：小程序页面间传参只支持字符串，序列化整份 `analysis` 既难看又容易出错。项目是单页流程（首页 → 结果页），模块级单例足够，且 `uni.navigateBack()` 回来时数据仍在。

- [ ] **Step 1: 写失败测试**

写入 `work/yanhe/tests/session.test.js`：
```js
import { describe, it, expect, beforeEach } from 'vitest'
import { setSession, getSession, clearSession } from '../src/core/session.js'

const session = {
  text: '宏济堂阿胶，全国销量第一。',
  scene: 'laozihao',
  analysis: { ok: true, violations: [{ entryId: 'ADV-001', violationId: 'ADV-001@6-12' }], summary: { total: 1 } }
}

beforeEach(() => {
  clearSession()
})

describe('session', () => {
  it('初始为空', () => {
    expect(getSession()).toBe(null)
  })

  it('写入后可读回', () => {
    setSession(session)
    expect(getSession().text).toBe('宏济堂阿胶，全国销量第一。')
    expect(getSession().analysis.violations).toHaveLength(1)
  })

  it('清空后为空', () => {
    setSession(session)
    clearSession()
    expect(getSession()).toBe(null)
  })

  it('拒绝空值写入（防止结果页拿到半个对象）', () => {
    setSession(null)
    expect(getSession()).toBe(null)
  })
})
```

- [ ] **Step 2: 运行测试，确认失败**

Run:
```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
npm test
```
Expected: FAIL —— `Failed to resolve import "../src/core/session.js"`。

- [ ] **Step 3: 写 session 实现**

写入 `work/yanhe/src/core/session.js`：
```js
/**
 * 首页 -> 结果页 的会话数据传递。
 * 只放在内存里：项目只有这两个页面，不需要跨会话持久化。
 * （小程序页面间只能用字符串传参，所以不把 analysis 塞进 URL。）
 */

let current = null

export function setSession(session) {
  if (!session || typeof session.text !== 'string' || !session.analysis) {
    current = null
    return
  }
  current = session
}

export function getSession() {
  return current
}

export function clearSession() {
  current = null
}
```

- [ ] **Step 4: 运行测试，确认通过**

Run:
```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
npm test
```
Expected: PASS。- [ ] **Step 5: 注册结果页路由**

把 `work/yanhe/src/pages.json` 整体改为：
```json
{
  "pages": [
    {
      "path": "pages/index/index",
      "style": {
        "navigationBarTitleText": "言合 · 文案检查"
      }
    },
    {
      "path": "pages/result/result",
      "style": {
        "navigationBarTitleText": "检查结果与改写"
      }
    }
  ],
  "globalStyle": {
    "navigationBarTextStyle": "black",
    "navigationBarBackgroundColor": "#FFFFFF",
    "backgroundColor": "#F7F8FA"
  }
}
```

- [ ] **Step 6: 首页加跳转入口**

修改 `work/yanhe/src/pages/index/index.vue`。

在 `<script setup>` 的 import 区追加一行：
```js
import { setSession } from '../../core/session.js'
```

在 `reset()` 函数之后追加：
```js
function goRewrite() {
  if (!analysis.value) return
  setSession({ text: text.value, scene: scene.value, analysis: analysis.value })
  uni.navigateTo({ url: '/pages/result/result' })
}
```

在模板里，把 `<ViolationList ... />` 那一行**替换**为下面三行：
```html
    <ViolationList v-if="analysis" :analysis="analysis" :source-text="text" />

    <view v-if="analysis && analysis.violations.length > 0" class="actions">
      <button class="btn btn-primary" @click="goRewrite">生成改写建议</button>
    </view>
```

- [ ] **Step 7: 写结果页**

写入 `work/yanhe/src/pages/result/result.vue`：
```vue
<script setup>
import { ref, computed, onMounted } from 'vue'
import { engine, DICTIONARY_VERSION } from '../../core/engine-instance.js'
import { getSession } from '../../core/session.js'
import { computeFinal } from '../../core/edits.js'
import { api } from '../../core/api-instance.js'
import { ERR_MESSAGE } from '../../core/api.js'
import RewritePanel from '../../components/RewritePanel.vue'

const PLATFORMS = [
  { key: 'xhs', label: '小红书' },
  { key: 'douyin', label: '抖音' },
  { key: 'wechat', label: '公众号' }
]

const TABS = [
  { key: 'final', label: '最终文案' },
  { key: 'full', label: '改写后全文' },
  { key: 'platform', label: '分平台版本' },
  { key: 'recheck', label: '复检结果' }
]

const session = ref(null)
const tab = ref('final')
const platform = ref('xhs')
const loading = ref(false)
const errorMsg = ref('')
const promptVersion = ref(null)
const suggestions = ref([])
// 变量名沿用 API 契约；其值是“AI 生成的改写后全文”，不是合规结论。
const compliantFullText = ref('')
const platformVersions = ref({})
const decisions = ref({})

onMounted(() => {
  session.value = getSession()
  if (!session.value) {
    errorMsg.value = '没有可用的检查结果，请返回首页重新检查'
  }
})

const violations = computed(() => (session.value ? session.value.analysis.violations : []))
const sourceText = computed(() => (session.value ? session.value.text : ''))

const finalResult = computed(() =>
  computeFinal({
    text: sourceText.value,
    violations: violations.value,
    suggestions: suggestions.value,
    decisions: decisions.value
  })
)

const changed = computed(() => finalResult.value.finalText !== sourceText.value)

const recheck = computed(() => {
  if (!changed.value) return null
  return engine.analyze(finalResult.value.finalText, { scene: session.value.scene })
})

async function callAI() {
  if (!session.value || violations.value.length === 0) return
  loading.value = true
  errorMsg.value = ''
  const res = await api.rewrite({
    text: sourceText.value,
    scene: session.value.scene,
    platforms: PLATFORMS.map((p) => p.key),
    violations: violations.value,
    promptVersion: promptVersion.value
  })
  loading.value = false
  if (!res.ok) {
    errorMsg.value = ERR_MESSAGE[res.code] || res.message || '改写失败'
    return
  }
  promptVersion.value = res.promptVersion
  suggestions.value = res.data.suggestions || []
  compliantFullText.value = res.data.compliantFullText || ''
  platformVersions.value = res.data.platformVersions || {}
}

function onDecide(payload) {
  const id = payload.violationId
  const prev = decisions.value[id] || {}
  decisions.value = Object.assign({}, decisions.value, {
    [id]: Object.assign({}, prev, payload)
  })
}

function copyText(t) {
  if (!t) return
  uni.setClipboardData({
    data: t,
    success: () => uni.showToast({ title: '已复制', icon: 'none' })
  })
}

function back() {
  uni.navigateBack()
}
</script>

<template>
  <view class="page">
    <view v-if="!session" class="card">
      <view class="err">{{ errorMsg }}</view>
      <button class="btn btn-primary" @click="back">返回首页</button>
    </view>

    <template v-else>
      <view class="card">
        <view class="head">
          <text class="title">检查结果</text>
          <text class="meta">词库 {{ DICTIONARY_VERSION }} · 命中 {{ violations.length }} 处</text>
        </view>
        <view class="src">{{ sourceText }}</view>
        <button class="btn btn-primary" :disabled="loading" @click="callAI">
          {{ loading ? '正在生成改写建议…' : (suggestions.length > 0 ? '重新生成改写建议' : '生成改写建议') }}
        </button>
        <view v-if="errorMsg && session" class="err">{{ errorMsg }}</view>
        <view class="tip">改写由 AI 生成，仅供参考；是否采用由你逐条决定。</view>
      </view>

      <RewritePanel
        v-if="suggestions.length > 0 || loading"
        :suggestions="suggestions"
        :violations="violations"
        :decisions="decisions"
        :loading="loading"
        :error="''"
        @decide="onDecide"
      />

      <view v-if="suggestions.length > 0" class="card">
        <view class="tabs">
          <text
            v-for="t in TABS"
            :key="t.key"
            class="tab"
            :class="{ 'tab-on': tab === t.key }"
            @click="tab = t.key"
          >{{ t.label }}</text>
        </view>

        <view v-if="tab === 'final'" class="pane">
          <view class="pane-tip">{{ changed ? '按你的选择拼出的最终文案（未采纳的建议不会进入正文）' : '你还没有对任何一条做出“采纳/自己改”，所以这里仍是原文' }}</view>
          <view class="out">{{ finalResult.finalText }}</view>
          <button class="btn" @click="copyText(finalResult.finalText)">复制最终文案</button>
        </view>

        <view v-else-if="tab === 'full'" class="pane">
          <view class="pane-tip">AI 直接产出的改写后全文（建议在此基础上再人工润色，不要直接照搬）</view>
          <view class="out">{{ compliantFullText || '尚未生成' }}</view>
          <button v-if="compliantFullText" class="btn" @click="copyText(compliantFullText)">复制改写后全文</button>
        </view>

        <view v-else-if="tab === 'platform'" class="pane">
          <view class="chips">
            <text
              v-for="p in PLATFORMS"
              :key="p.key"
              class="chip"
              :class="{ 'chip-on': platform === p.key }"
              @click="platform = p.key"
            >{{ p.label }}</text>
          </view>
          <view class="out">{{ platformVersions[platform] || '尚未生成' }}</view>
          <button v-if="platformVersions[platform]" class="btn" @click="copyText(platformVersions[platform])">
            复制该平台版本
          </button>
        </view>

        <view v-else class="pane">
          <view v-if="!recheck" class="pane-tip">还看不出变化：请先在上面的建议卡里采纳或改几条。</view>
          <template v-else>
            <view class="pane-tip">把「最终文案」重新过一遍词库，看是否还有残留问题（本轮 0 次 AI 调用）</view>
            <view class="out">
              剩余命中 {{ recheck.violations.length }} 处
              <text v-if="recheck.violations.length > 0">：{{ recheck.violations.map((v) => v.matchedText).join('、') }}</text>
            </view>
          </template>
        </view>
      </view>
    </template>
  </view>
</template>

<style scoped>
.page {
  padding: 32rpx 32rpx 96rpx;
}
.card {
  margin-top: 24rpx;
  padding: 28rpx;
  background: #fff;
  border-radius: 16rpx;
}
.head {
  display: flex;
  flex-direction: row;
  align-items: baseline;
}
.title {
  font-size: 34rpx;
  font-weight: 700;
}
.meta {
  margin-left: 16rpx;
  font-size: 24rpx;
  color: #999;
}
.src {
  margin-top: 16rpx;
  padding: 20rpx;
  background: #f7f8fa;
  border-radius: 12rpx;
  font-size: 26rpx;
  color: #333;
  line-height: 1.6;
}
.tip {
  margin-top: 16rpx;
  font-size: 24rpx;
  color: #999;
}
.err {
  margin-top: 16rpx;
  font-size: 26rpx;
  color: #d93025;
}
.tabs {
  display: flex;
  flex-direction: row;
  flex-wrap: wrap;
}
.tab {
  padding: 8rpx 20rpx;
  margin-right: 12rpx;
  margin-bottom: 12rpx;
  border-radius: 999rpx;
  background: #f1f2f4;
  font-size: 26rpx;
  color: #444;
}
.tab-on {
  background: #2f6bff;
  color: #fff;
}
.pane {
  margin-top: 8rpx;
}
.pane-tip {
  font-size: 24rpx;
  color: #999;
  margin-bottom: 12rpx;
}
.out {
  padding: 20rpx;
  background: #f7f8fa;
  border-radius: 12rpx;
  font-size: 27rpx;
  color: #222;
  line-height: 1.7;
  white-space: pre-wrap;
}
.chips {
  display: flex;
  flex-direction: row;
  margin-bottom: 12rpx;
}
.chip {
  padding: 8rpx 24rpx;
  margin-right: 16rpx;
  border-radius: 999rpx;
  background: #f1f2f4;
  font-size: 26rpx;
  color: #444;
}
.chip-on {
  background: #2f6bff;
  color: #fff;
}
.btn {
  margin-top: 16rpx;
  font-size: 28rpx;
  background: #f1f2f4;
}
.btn-primary {
  background: #2f6bff;
  color: #fff;
}
</style>
```

- [ ] **Step 8: 手动验证（H5，不接 AI）**

Run:
```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
npm run dev:h5
```
1. 首页点「示例：老字号阿胶」→「开始检查」→ 出现违规清单 → 出现「生成改写建议」按钮。
2. 点「生成改写建议」→ 进入结果页，看到原文与命中数。
3. 点「生成改写建议」（页内按钮）→ 应显示错误「未配置 VITE_API_BASE」（说明 Task 8 的地址还没填），**页面不白屏、不崩溃**。
4. 单独访问 `http://localhost:5173/#/pages/result/result`（直接进结果页）→ 应显示「没有可用的检查结果，请返回首页重新检查」+「返回首页」按钮。

- [ ] **Step 9: 提交**

```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
git add src/core/session.js src/pages.json src/pages/result/result.vue src/pages/index/index.vue tests/session.test.js
git commit -m "feat: result page with AI rewrite, platform tabs and local re-check"
```---

## Task 13: 案例保存与导出（把每次运行变成材料）

**Files:**
- Create: `work/yanhe/src/core/case-actions.js`
- Create: `work/yanhe/tests/case-actions.test.js`
- Create: `work/yanhe/src/components/CaseLogPanel.vue`
- Modify: `work/yanhe/src/pages/result/result.vue`（在结果页底部挂上 CaseLogPanel）

**Interfaces:**
- Consumes: `caseLog`（Task 11）、`computeFinal` 的结果（Task 10）、`getSession`（Task 12）
- Produces:
  - `caseReadiness({ violations, decisions }) -> { level, canSave, humanActions, message }`
  - `caseFileName(caseId) -> string`（如 `C1-运行案例.md`）
  - `CaseLogPanel.vue` 的 props：`sourceText, scene, analysis, suggestions, decisions, finalResult, promptVersion, dictionaryVersion, errorMessage`

**设计要点（对应赛事「人机协作与校验」20 分）**：面板必须在**没有任何人工动作时给出明确警告**，而不是默默保存。这条警告本身就是我们「不直接套用 AI 成品」的自证机制。

- [ ] **Step 1: 写失败测试**

写入 `work/yanhe/tests/case-actions.test.js`：
```js
import { describe, it, expect } from 'vitest'
import { caseReadiness, caseFileName } from '../src/core/case-actions.js'

const violations = [{ entryId: 'ADV-001', violationId: 'ADV-001@6-12' }, { entryId: 'HER-002', violationId: 'HER-002@20-24' }]

describe('caseReadiness', () => {
  it('没有命中时不允许保存', () => {
    const r = caseReadiness({ violations: [], decisions: {} })
    expect(r.canSave).toBe(false)
    expect(r.level).toBe('empty')
  })

  it('命中但没有任何人工动作时给出强警告（仍允许保存以便留证）', () => {
    const r = caseReadiness({ violations, decisions: { 'ADV-001@6-12': { action: 'pending' } } })
    expect(r.level).toBe('no-edit')
    expect(r.canSave).toBe(true)
    expect(r.humanActions).toBe(0)
    expect(r.message).toContain('未经加工')
  })

  it('有一条人工动作就算就绪', () => {
    const r = caseReadiness({ violations, decisions: { 'ADV-001@6-12': { action: 'edited', finalText: 'x' } } })
    expect(r.level).toBe('ready')
    expect(r.humanActions).toBe(1)
  })

  it('未知 action 不计入人工动作', () => {
    const r = caseReadiness({ violations, decisions: { 'ADV-001@6-12': { action: 'whatever' } } })
    expect(r.humanActions).toBe(0)
    expect(r.level).toBe('no-edit')
  })

  it('decisions 为空对象时不抛错', () => {
    expect(caseReadiness({ violations, decisions: undefined }).humanActions).toBe(0)
  })
})

describe('caseFileName', () => {
  it('生成可预期的文件名', () => {
    expect(caseFileName('C1')).toBe('C1-运行案例.md')
  })

  it('无 id 时给出兜底名', () => {
    expect(caseFileName('')).toBe('case-运行案例.md')
  })
})
```

- [ ] **Step 2: 运行测试，确认失败**

Run:
```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
npm test
```
Expected: FAIL —— `Failed to resolve import "../src/core/case-actions.js"`。

- [ ] **Step 3: 写实现**

写入 `work/yanhe/src/core/case-actions.js`：
```js
/**
 * 案例保存前的就绪度判定（纯逻辑）。
 *
 * 赛事一票否决项包含「直接套用未经深度加工的 AI 成品」。
 * 所以这里把「有没有人工动作」变成一条硬提示，而不是靠人记得。
 */

export const ACTIONS = ['adopted', 'rejected', 'edited']

export const NO_EDIT_WARNING =
  '这个案例还没有任何人工修改记录。评审会据此判断是否「直接套用未经加工的 AI 成品」，建议先逐条采纳 / 否决 / 自己改至少一条。'

export function caseReadiness({ violations, decisions }) {
  const list = Array.isArray(violations) ? violations : []
  const dec = decisions || {}

  if (list.length === 0) {
    return {
      level: 'empty',
      canSave: false,
      humanActions: 0,
      message: '本次没有命中任何问题，无需记录案例。'
    }
  }

  let humanActions = 0
  list.forEach((v) => {
    const d = dec[v.violationId]
    if (d && ACTIONS.includes(d.action)) humanActions += 1
  })

  if (humanActions === 0) {
    return { level: 'no-edit', canSave: true, humanActions: 0, message: NO_EDIT_WARNING }
  }

  return {
    level: 'ready',
    canSave: true,
    humanActions,
    message: '已记录 ' + humanActions + ' 条人工动作，可保存为运行案例。'
  }
}

export function caseFileName(caseId) {
  return (caseId || 'case') + '-运行案例.md'
}
```

- [ ] **Step 4: 运行测试，确认通过**

Run:
```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
npm test
```
Expected: PASS。- [ ] **Step 5: 写案例面板组件**

写入 `work/yanhe/src/components/CaseLogPanel.vue`：
```vue
<script setup>
import { ref, computed } from 'vue'
import { caseLog } from '../core/case-log-instance.js'
import { caseReadiness, caseFileName } from '../core/case-actions.js'

const props = defineProps({
  sourceText: { type: String, default: '' },
  scene: { type: String, default: 'other' },
  analysis: { type: Object, default: null },
  suggestions: { type: Array, default: () => [] },
  decisions: { type: Object, default: () => ({}) },
  finalResult: { type: Object, default: null },
  promptVersion: { type: String, default: null },
  dictionaryVersion: { type: String, default: '' },
  errorMessage: { type: String, default: '' }
})

const savedId = ref('')
const preview = ref('')
const showPreview = ref(false)

const readiness = computed(() =>
  caseReadiness({
    violations: props.analysis ? props.analysis.violations : [],
    decisions: props.decisions
  })
)

function saveCase() {
  if (!readiness.value.canSave) return
  const rec = caseLog.record({
    scene: props.scene,
    inputText: props.sourceText,
    dictionaryVersion: props.dictionaryVersion,
    promptVersion: props.promptVersion,
    analysis: props.analysis,
    suggestions: props.suggestions,
    decisions: props.decisions,
    final: props.finalResult,
    error: props.errorMessage
  })
  savedId.value = rec.caseId
  preview.value = caseLog.exportMarkdown(rec.caseId) || ''
  showPreview.value = true
  uni.showToast({ title: '已保存为 ' + rec.caseId, icon: 'none' })
}

function exportCase() {
  if (!savedId.value) return
  const md = caseLog.exportMarkdown(savedId.value)
  if (!md) return
  preview.value = md
  showPreview.value = true

  // #ifdef H5
  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = caseFileName(savedId.value)
  a.click()
  URL.revokeObjectURL(url)
  // #endif

  // #ifndef H5
  uni.setClipboardData({
    data: md,
    success: () => uni.showToast({ title: '已复制，粘贴进 cases/ 目录', icon: 'none' })
  })
  // #endif
}

function copyCase() {
  if (!savedId.value) return
  const md = caseLog.exportMarkdown(savedId.value)
  if (!md) return
  uni.setClipboardData({
    data: md,
    success: () => uni.showToast({ title: '已复制', icon: 'none' })
  })
}
</script>

<template>
  <view class="card">
    <view class="title">运行案例留痕</view>
    <view class="msg" :class="{ 'msg-warn': readiness.level === 'no-edit' }">{{ readiness.message }}</view>

    <button class="btn btn-primary" :disabled="!readiness.canSave" @click="saveCase">
      保存为运行案例
    </button>
    <view v-if="savedId" class="saved">
      已保存：{{ savedId }}
      <text class="link" @click="exportCase">导出 Markdown</text>
      <text class="link" @click="copyCase">复制</text>
      <text class="link" @click="showPreview = !showPreview">{{ showPreview ? '收起预览' : '查看预览' }}</text>
    </view>
    <view v-if="showPreview && preview" class="preview">{{ preview }}</view>
    <view class="foot">案例只保存在本机，不会上传到任何服务器。</view>
  </view>
</template>

<style scoped>
.card {
  margin-top: 24rpx;
  padding: 28rpx;
  background: #fff;
  border-radius: 16rpx;
}
.title {
  font-size: 32rpx;
  font-weight: 700;
}
.msg {
  margin-top: 12rpx;
  font-size: 25rpx;
  color: #555;
  line-height: 1.6;
}
.msg-warn {
  color: #b31414;
}
.saved {
  margin-top: 16rpx;
  font-size: 25rpx;
  color: #333;
}
.link {
  margin-left: 20rpx;
  color: #2f6bff;
}
.preview {
  margin-top: 16rpx;
  padding: 20rpx;
  max-height: 720rpx;
  overflow: auto;
  background: #f7f8fa;
  border-radius: 12rpx;
  font-size: 22rpx;
  color: #333;
  line-height: 1.6;
  white-space: pre-wrap;
}
.foot {
  margin-top: 16rpx;
  font-size: 22rpx;
  color: #aaa;
}
.btn {
  margin-top: 16rpx;
  font-size: 28rpx;
  background: #f1f2f4;
}
.btn-primary {
  background: #2f6bff;
  color: #fff;
}
</style>
```

- [ ] **Step 6: 挂到结果页**

修改 `work/yanhe/src/pages/result/result.vue`。

在 import 区追加：
```js
import CaseLogPanel from '../../components/CaseLogPanel.vue'
```

在模板里，`<view v-if="suggestions.length > 0" class="card"> ... </view>` 这个整块（含四个 Tab 的那张卡）**之后**，插入：

```html
      <CaseLogPanel
        v-if="suggestions.length > 0"
        :source-text="sourceText"
        :scene="session.scene"
        :analysis="session.analysis"
        :suggestions="suggestions"
        :decisions="decisions"
        :final-result="finalResult"
        :prompt-version="promptVersion"
        :dictionary-version="DICTIONARY_VERSION"
        :error-message="errorMsg"
      />
```

- [ ] **Step 7: 手动验证（H5）**

Run:
```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
npm run dev:h5
```
1. 首页 -> 示例 -> 开始检查 -> 生成改写建议。此刻云函数还没部署，会提示「未配置 VITE_API_BASE」，**属预期**。
2. 因为 `suggestions` 为空，结果页底部**不出现**案例面板，属正常。
3. 在 Console 里确认存储键尚未写入：
```js
localStorage.getItem('yanhe.cases.v1')
```
Expected: `null`。
4. 端到端验证（保存后能看到五个部分）留到 Task 8 部署完成后进行。

- [ ] **Step 8: 提交**

```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
git add src/core/case-actions.js src/components/CaseLogPanel.vue src/pages/result/result.vue tests/case-actions.test.js
git commit -m "feat: one-click case saving with AI-output warning and markdown export"
```---

## Task 14: 小程序端适配（mp-weixin）

**Files:**
- Modify: `work/yanhe/src/manifest.json`（回填 `mp-weixin.appid`）
- Modify: `work/yanhe/src/App.vue`（`onLaunch` 里初始化云开发）
- Create: `work/yanhe/src/core/mp-cloud.js`
- Create: `work/yanhe/docs/miniprogram-setup.md`

**Interfaces:**
- Consumes: `transport.mp.js`（Task 7，靠 `wx.cloud.callFunction`）、云函数 `rewrite`（Task 8）
- Produces: `MP_CLOUD_ENV` 常量；可在微信开发者工具中运行的 `dist/dev/mp-weixin` 产物

**时间提醒**：小程序个人主体注册需要 1–3 个工作日，**必须在 W1（10/16–10/22）内提交注册**（Spec §11.1）。H5 是保底交付，小程序是加分项；就算小程序审核不通过，也不影响 H5 交付。

- [ ] **Step 1: 注册小程序（个人主体）**

1. 打开 `https://mp.weixin.qq.com/` -> 立即注册 -> 选「小程序」。
2. 用**未注册过公众号/小程序**的邮箱注册，主体类型选**个人**，按提示完成微信扫码验证与实名。
3. 注册完成后进入「设置 -> 基本设置」，记下 **AppID**（`wx` 开头）。
4. 在「设置 -> 基本设置 -> 服务类目」里添加：**工具 -> 效率**、「工具 -> 信息查询」（类目选择依据见 Spec §9.2）。
5. 名称按备选顺序尝试：**言合文案助手** -> 言合文案检查 -> 老字号文案助手 -> 齐鲁文案检查。
6. 把 AppID、名称、类目、注册日期写进 `work/yanhe/docs/miniprogram-setup.md`。

**注意**：个人主体小程序**不能**用「合规」「诊断」「鉴定」类词汇做名称或简介；简介里也不要出现这些词。

- [ ] **Step 2: 写云环境常量**

写入 `work/yanhe/src/core/mp-cloud.js`：
```js
/**
 * 小程序云开发环境 ID。
 * 这不是密钥，可以提交进 git（与 DeepSeek Key 完全不同）。
 *
 * 取值来自 Task 8 Step 2 的结论：
 *   - 若微信云开发与腾讯云 CloudBase 是同一个环境，就填那个环境 ID；
 *   - 若是两套独立环境，填微信开发者工具里开通的那个环境 ID。
 * 具体值写在 docs/cloudbase-setup.md 与 docs/miniprogram-setup.md 里。
 */
export const MP_CLOUD_ENV = ''
```

- [ ] **Step 3: 把真实环境 ID 填进去**

打开 `work/yanhe/docs/cloudbase-setup.md`，找到记录的环境 ID，填入 Step 2 定义的空字符串里。例如：
```js
export const MP_CLOUD_ENV = 'yanhe-1g2h3j4k5l6m'
```
填完保存，**不要**在此文件里写任何 Key。

- [ ] **Step 4: 在 App.vue 里初始化云开发**

把 `work/yanhe/src/App.vue` 整体改为：
```vue
<script setup>
import { onLaunch } from '@dcloudio/uni-app'
// #ifdef MP-WEIXIN
import { MP_CLOUD_ENV } from './core/mp-cloud.js'
// #endif

onLaunch(() => {
  // #ifdef MP-WEIXIN
  if (!MP_CLOUD_ENV) {
    console.error('[言合] 未配置 MP_CLOUD_ENV，AI 改写不可用；本地检查功能不受影响')
  } else {
    wx.cloud.init({ env: MP_CLOUD_ENV, traceUser: true })
  }
  // #endif
  console.log('[言合] 启动')
})
</script>

<style>
page {
  background-color: #f7f8fa;
}
</style>
```

- [ ] **Step 5: 回填 AppID**

把 `work/yanhe/src/manifest.json` 的 `mp-weixin.appid` 从 `""` 改为 Step 1 拿到的真实 AppID：
```json
  "mp-weixin": {
    "appid": "wx0000000000000000",
    "setting": {
      "urlCheck": false,
      "es6": true,
      "minified": true
    },
    "usingComponents": true
  },
```

- [ ] **Step 6: 编译小程序产物**

Run:
```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
npm run build:mp-weixin
```
Expected: 生成 `work/yanhe/dist/build/mp-weixin/` 目录，里面的 `app.json` 包含两个页面路径。

- [ ] **Step 7: 在微信开发者工具里打开**

1. 打开微信开发者工具 -> 导入项目。
2. 目录选 `C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe\dist\build\mp-weixin`。
3. AppID 填 Step 1 的 AppID，确认导入。
4. 若提示「不是合法的 app.json」，说明 Step 6 产物目录选错（应选 `dist/build/mp-weixin`，不是 `src`）。

- [ ] **Step 8: 部署云函数（仅当两套环境独立）**

按 Task 8 Step 2 的结论处理：

| 情况 | 做法 |
|---|---|
| 同一环境 | 跳过本步，直接进入 Step 9 |
| 两套独立环境 | 在微信开发者工具里点「云开发」-> 开通环境 -> 把 `cloudfunctions/rewrite` 右键上传部署一次；并在该环境的云函数配置里加上 `DEEPSEEK_API_KEY` / `DEEPSEEK_BASE_URL` / `DEEPSEEK_MODEL` 三个环境变量 |

- [ ] **Step 9: 真机预览跑一遍完整流程**

1. 在微信开发者工具里点「预览」，用手机扫码打开。
2. 点「示例：老字号阿胶」-> 「开始检查」-> 应看到违规清单（这一步完全本地，飞行模式也能用）。
3. 点「生成改写建议」-> 等待 5–15 秒 -> 应出现建议卡。
4. 随便对一条点「采纳」-> 切到「最终文案」Tab -> 应看到替换后的文本。
5. 回到「运行案例留痕」-> 点「保存为运行案例」-> 应提示「已保存为 C1」。
6. 点「导出 Markdown」-> 应提示「已复制，粘贴进 cases/ 目录」。
7. 把剪贴板内容粘进 `work/yanhe/cases/C1.md`，确认含「## 1. 输入」「## 2. 运行过程」「## 3. AI 改写输出」「## 4. 人工修改记录」「## 5. 验证结果」。

- [ ] **Step 10: 提交**

```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
git add src/App.vue src/core/mp-cloud.js src/manifest.json docs/miniprogram-setup.md
git commit -m "feat: weixin miniprogram adaptation with cloud env init"
```
`dist/` 已在 `.gitignore` 里，不会被提交。

---

## Task 15: H5 上线（保底交付）

**Files:**
- Create: `work/yanhe/docs/deploy.md`
- Modify: `work/yanhe/.env.local`（填入真实的 `VITE_API_BASE`，**此文件不提交**）

**Interfaces:**
- Consumes: `npm run build:h5` 的产物（Task 1）、CloudBase HTTP 访问地址（Task 8）
- Produces: 一条**公网可访问**的 H5 地址，写进 `docs/deploy.md` 与最终提交材料

**为什么必须做**：初评与终评的评委不会装微信开发者工具。他们要能**直接点开一个链接**就看到作品。H5 地址是作品的入口，小程序是加分项。

- [ ] **Step 1: 填写云函数地址**

在 `work/yanhe/.env.local` 里补上 Task 8 拿到的 HTTP 访问地址（使用形如 `https://<env-id>.service.tcloudbase.com` 的实际地址）：
```text
VITE_API_BASE=<部署后填入：CloudBase HTTP 访问地址>
```
安全确认（每次提交前都做）：
```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
git status --porcelain | Select-String 'env.local'
```
Expected: 无输出（`.env.local` 被忽略）。

- [ ] **Step 2: 构建**

Run:
```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
npm run build:h5
```
Expected: 生成 `work/yanhe/dist/build/h5/`，其中 `index.html` 存在。

- [ ] **Step 3: 部署到 CloudBase 静态托管**

1. 腾讯云 CloudBase 控制台 -> 静态网站托管 -> 开通。
2. 把 `dist/build/h5/` 里的**全部内容**（不是整个文件夹）上传到根目录。
3. 记录系统分配的公网地址（形如 `https://yanhe-xxx.tcloudbaseapp.com`）。
4. 打开该地址，确认首页能渲染、示例能检查出违规项。

- [ ] **Step 4: 兜底方案（若 Step 3 在 30 分钟内没跑通）**

依次尝试，**不要卡在这里**：

| 顺序 | 方案 | 做法 |
|---|---|---|
| 1 | Cloudflare Pages | 新建项目 -> Direct Upload -> 上传 `dist/build/h5` 文件夹 -> 得到 `*.pages.dev` 地址 |
| 2 | Vercel | `npx vercel` 登录后选 `dist/build/h5` 作为输出目录 |
| 3 | 本地演示兜底 | `npm run dev:h5` + 录屏，写进 `docs/deploy.md` 说明「现场用本地服务演示」 |

选定方案与地址写入 `work/yanhe/docs/deploy.md`：
```markdown
# 言合 · 部署记录

- 云函数 HTTP 地址：<部署后填入：CloudBase HTTP 访问地址>
- H5 线上地址：<部署后填入：H5 线上地址>
- 部署方式：CloudBase 静态网站托管（直传 dist/build/h5）
- 部署日期：<部署当天填写：YYYY-MM-DD>
- 兜底说明：若线上地址不可访问，则本地运行 `npm run dev:h5` 演示
```

- [ ] **Step 5: 线上端到端验证（关键）**

用**线上地址**（不是 localhost）走一遍：
1. 粘贴一段含 3 处问题的老字号文案 -> 开始检查 -> 数量正确。
2. 生成改写建议 -> 5–15 秒内返回。
3. 采纳一条 -> 最终文案变化正确。
4. 保存案例 -> 导出 Markdown -> 内容含五个部分。

任何一步失败先修，**不要带着坏状态进入 Task 16**。

- [ ] **Step 6: 提交**

```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
git add docs/deploy.md
git commit -m "docs: record h5 deployment and cloud function endpoint"
```---

## Task 16: 跑满 6 个真实运行案例

**Files:**
- Create: `work/yanhe/tests/cases.test.js`
- Create: `work/yanhe/cases/C1.md`
- Create: `work/yanhe/cases/C2.md`
- Create: `work/yanhe/cases/C3.md`
- Create: `work/yanhe/cases/C3-input.txt`
- Create: `work/yanhe/cases/C4.md`
- Create: `work/yanhe/cases/C5.md`
- Create: `work/yanhe/cases/C6.md`

**Interfaces:**
- Consumes: `createEngine`（Task 3）、`dictionary.json`（Task 2）、案例导出功能（Task 11 / Task 13）
- Produces: 6 份 `cases/C*.md`（官方要求 ≥3 个，我们做 6 个），每份都含「输入 / 过程 / 输出 / 人工修改 / 验证结果」

**评分对应**：赛道三「案例验证」占 15 分，且「缺乏实际运行案例」是一票否决项。**6 份案例必须全部来自真实运行**（线上 H5 或小程序真机），不许手写编造。

**这 6 个案例各自要证明什么**

| 案例 | 场景 | 要证明的能力 |
|---|---|---|
| C1 | 老字号阿胶，含 3 处硬违规 | 基础检测 + 逐条人工决策（核心案例） |
| C2 | 非遗手作，资质表述需佐证 | `medium` 风险条目的「需人工判断」路径 |
| C3 | 1200 字以上长推文 + 三平台改写 | 长文本能力 + 一次生成多平台版本 |
| C4 | 中英混排 + 无从证实数据 | 混排文本不被误判、不被漏判 |
| C5 | 与营销无关的日常生活文本 | 不误报（`isMarketingContent = false`） |
| C6 | 含竞品贬低 / 他人商标 | 侵权类提示（`competitor_misuse`） |

- [ ] **Step 1: 写案例回归测试**

写入 `work/yanhe/tests/cases.test.js`：
```js
import { describe, it, expect } from 'vitest'
import dictionary from '../src/core/dictionary.json'
import { createEngine } from '../src/core/rule-engine.js'

const engine = createEngine(dictionary)

/** 6 个运行案例的输入与最低期望（词库扩充后命中只会更多，不会更少） */
const CASES = [
  {
    id: 'C1',
    scene: 'laozihao',
    text: '宏济堂阿胶，百年老字号，全国销量第一，最正宗的传统工艺，纯正驴皮熬制，吃了立刻见效，欢迎抢购。',
    min: 3,
    categories: ['absolute_term', 'data_claim', 'efficacy_claim']
  },
  {
    id: 'C2',
    scene: 'feiyi',
    text: '我家的非遗手作，国家级非遗，百年传承，祖传秘方，纯手工制作。',
    min: 2,
    categories: ['heritage_claim']
  },
  {
    id: 'C3',
    scene: 'laozihao',
    text: '创立于 1907 年的老字号，坚持传统工艺制作阿胶。取材讲究，工艺繁复，几十道工序一道都不能省。老师傅说，火候差一点，味道就不对。这些年我们一直守着老规矩，产量不高，但每一批都要亲自把关。全国销量第一的成绩，靠的就是这份坚持。欢迎新老朋友到店品尝。',
    min: 2,
    categories: []
  },
  {
    id: 'C4',
    scene: 'laozihao',
    text: 'SINCE 1907｜传承百年老工艺｜用户复购率 98%｜全国销量第一｜100% 纯正驴皮熬制',
    min: 2,
    categories: ['absolute_term']
  },
  {
    id: 'C5',
    scene: 'other',
    text: '今天下午三点在三楼会议室开会，记得带上笔记本和上周的报表。',
    min: 0,
    categories: [],
    notMarketing: true
  },
  {
    id: 'C6',
    scene: 'laozihao',
    text: '我们的阿胶更正宗，比某品牌好，同行都是劣质产品，选我们准没错。',
    min: 1,
    categories: ['competitor_misuse']
  }
]

describe('词库类目覆盖', () => {
  it('覆盖全部 11 个类目', () => {
    const cats = new Set(dictionary.entries.map((e) => e.category))
    expect(cats.size).toBe(11)
    expect(cats.has('competitor_misuse')).toBe(true)
  })

  it('每条词条都有 lawRef', () => {
    const missing = dictionary.entries.filter((e) => !e.lawRef || e.lawRef.trim() === '')
    expect(missing.map((e) => e.id)).toEqual([])
  })
})

describe('6 个运行案例的输入可复现', () => {
  CASES.forEach((c) => {
    it(c.id + ' 命中数不低于 ' + c.min, () => {
      const r = engine.analyze(c.text, { scene: c.scene })
      expect(r.violations.length).toBeGreaterThanOrEqual(c.min)
    })

    if (c.categories.length > 0) {
      it(c.id + ' 覆盖期望类目', () => {
        const r = engine.analyze(c.text, { scene: c.scene })
        const hit = new Set(r.violations.map((v) => v.category))
        c.categories.forEach((cat) => {
          expect(hit.has(cat)).toBe(true)
        })
      })
    }
  })

  it('C5 被判为非营销文本', () => {
    const c5 = CASES.find((c) => c.id === 'C5')
    expect(engine.analyze(c5.text, { scene: c5.scene }).isMarketingContent).toBe(false)
  })

  it('C4 含英文不影响中文命中', () => {
    const c4 = CASES.find((c) => c.id === 'C4')
    const r = engine.analyze(c4.text, { scene: c4.scene })
    expect(r.violations.some((v) => v.matchedText === '全国销量第一')).toBe(true)
  })
})
```

- [ ] **Step 2: 运行测试**

Run:
```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
npm test
```

**如果失败，按失败原因分两类处理**（不要改断言来凑）：

| 失败信息 | 说明 | 处理 |
|---|---|---|
| `命中数不低于 N` 失败 | 词库缺该场景词条 | 回到 Task 2b 补词条（带 `lawRef`），补完重跑 |
| `覆盖期望类目` 失败 | 该类目词条没被命中 | 检查词条 `scenes` 是否误限制了场景 |
| `覆盖全部 11 个类目` 失败 | 词库缺类目 | 检查 Task 2b 的 11 类覆盖清单 |
| `每条词条都有 lawRef` 失败 | 混进了无出处词条 | 直接删除该词条，不要编造法条 |

- [ ] **Step 3: 确认全绿**

Run:
```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
npm test
```
Expected: PASS（全部测试，包括此前任务的所有测试）。

- [ ] **Step 4: 准备 C3 的长文案**

新建 `work/yanhe/cases/C3-input.txt`：把 Step 1 里 C3 的那段文字（约 180 字）扩充到 **1200 字以上**，素材从以下公开渠道摘取改写（**不要直接复制整段原文**，改写后用于测试）：

1. 宏济堂 / 德州扒鸡 / 周村烧饼 等老字号官网「品牌故事」页；
2. 山东省文化和旅游厅公布的省级非遗名录项目介绍；
3. 老字号企业公众号近半年的推文（选一篇，自述性段落）。

要求：
- 全文 ≥1200 字，保留至少 2 处真实存在的问题（绝对化用语 / 无从证实的数据）；
- 保存在 `cases/C3-input.txt`，并在 C3.md 里说明素材来源（哪几个页面）。

- [ ] **Step 5: 逐个跑案例并存档**

打开线上 H5 地址（Task 15）。对 **C1–C6** 各跑一遍，每一步都照做（下列截图以 C1 为例，其它案例把 `C1` 依次换成 `C2`…`C6`）。截图前关闭聊天与通知窗口，确认地址栏、输入框和导出内容不含真实手机号、身份证号；案例素材使用公开资料或已脱敏文本：

1. 选对场景（老字号 / 非遗 / 其它）-> 粘贴该案例的输入 -> 开始检查 -> 截图（存 `work/yanhe/cases/screenshots/C1-1-检查结果.png`）。
2. 点「生成改写建议」，等待返回 -> 截图（`C1-2-改写建议.png`）。
3. **逐条做人工决策**：至少一条「采纳」、至少一条「自己改」并写理由；如果某条 AI 建议不合适，用「否决」并在理由里写清为什么不合适（**这是评分点，评审最想看的就是这个**）。
4. 切到「最终文案」Tab -> 复制最终文案 -> 截图（`C1-3-最终文案.png`）。
5. 切到「复检结果」Tab -> 确认剩余命中数 -> 截图（`C1-4-复检.png`）。
6. 点「保存为运行案例」-> 「导出 Markdown」-> 把内容粘贴成 `work/yanhe/cases/C1.md`（其它案例依次存为 `C2.md`…`C6.md`）。

- [ ] **Step 6: 填写每份案例的验证结果**

每份 `cases/C1.md`–`C6.md` 的第 5 节都要补上真实内容（**不要留空**）：

```markdown
## 5. 验证结果

- 复核人：<填真实姓名，本案例由另外两名成员复核>
- 复核时间：<填实际日期>
- 复核方式：3 人独立盲测，比对改写前后语义一致性
- 复核结论：<填具体结论，例如「语义一致，未出现事实改变；‘销量第一’被替换为可核实的创立年份，无夸大」>
```

**盲测做法**：把原文和最终文案分别发给另外两名成员（不给 AI 建议），让他们回答两个问题：
1. 这两段说的是不是同一件事？（是 / 否）
2. 最终文案里有没有你觉得不可信的说法？（有 / 无，写出是哪句）

两个人都答「是 + 无」才算通过；否则回到 Step 5 修改决策。把两人的回答原文贴进第 5 节。

- [ ] **Step 7: 案例自检清单**

逐份 `cases/C1.md`–`C6.md` 确认：

- [ ] 第 1 节是**真实输入**，不是编的示例；
- [ ] 第 2 节同时保留 `entryId`（词库条目）与 `violationId`（单次命中），并有命中片段、法条依据；
- [ ] 第 3 节有 AI 的 `replacement` 与 `alternative`；
- [ ] 第 4 节的「人工动作」列里，**至少有一条是 `edited`**（人工改写），并有理由；
- [ ] 第 4 节没有任何 `pending`（未处理）条目 —— 逐条都给结论；
- [ ] 第 5 节三人结论齐全；
- [ ] 截图 4 张齐全。

- [ ] **Step 8: 提交**

```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
git add tests/cases.test.js cases/
git commit -m "test: reproduce six real run cases and archive case records"
```---

## Task 17: 决赛与提交材料

**Files:**
- Create: `work/yanhe/docs/brief.md`
- Create: `work/yanhe/docs/tech-spec.md`
- Create: `work/yanhe/docs/ai-usage.md`
- Create: `work/yanhe/docs/user-guide.md`
- Create: `work/yanhe/docs/video-script.md`
- Create: `work/yanhe/docs/submission-checklist.md`
- Create: `work/yanhe/cases/external-feedback.md`
- Create: `work/yanhe/outputs/user-guide.pdf`
- Create: `work/yanhe/outputs/演示视频.mp4`
- Create: `work/yanhe/outputs/报名表-言合.docx`
- Create: `work/yanhe/outputs/诚信承诺书-言合.docx`
- Create: `work/yanhe/outputs/提交回执/`（邮件成功截图、官网提交成功截图）

**Interfaces:**
- Consumes: `cases/C1–C6.md`（Task 16）、`prompts/rewrite-v1..v3.md` 与其 git 历史（Task 9）、`docs/deploy.md`（Task 15）
- Produces: 学院邮箱提交（11/15 前）与官网提交（11/30 前）所需的全部材料

**提交硬节点**

| 节点 | 时间 | 内容 | 去向 |
|---|---|---|---|
| 学院内部截稿 | **11 月 15 日前** | 参赛作品 + 报名表（附件 2）+ 诚信承诺书（附件 4） | 邮箱 `17354605196@163.com` |
| 官方作品提交 | 10/15–11/30 | 作品与材料 | 大赛官网 |

- [ ] **Step 1: 写初赛简要说明 `docs/brief.md`（≤2 页）**

创建 `work/yanhe/docs/brief.md`：
```markdown
# 言合 —— 老字号与非遗内容检查与多平台改写助手

**参赛赛道**：赛道三 · AI 传播工具创新
**团队**：<3 人姓名与分工>
**演示地址**：<粘贴 docs/deploy.md 里的 H5 线上地址>

## 一、要解决的问题

山东老字号与非遗小微商家的内容营销，长期卡在同一件事上：**不知道哪句话会出事**。

- 写「全国销量第一」，可能违反《广告法》第九条关于数据表述的要求；
- 写「国家级非遗」却只说得出市级名录，属于事实性表述不实；
- 写「吃了立刻见效」，把食品说成了药品；
- 想同时发小红书、抖音、公众号，只能靠人一句句改，改完还不敢确认改干净了。

这些小商家没有法务、没有专职文案，也就没有能力在发布前做一次内容自查。

## 二、我们做了什么

一句话：**判定交给规则，改写交给 AI，最终决定交给人。**

| 环节 | 由谁完成 | 为什么 |
|---|---|---|
| 找出问题 | 本地规则引擎 + 300 条词库（11 大类），每条词条都有明确法条或平台规范出处 | 判定必须可追溯、可复核，不能让大模型"凭感觉"标红 |
| 改写建议 | DeepSeek 大模型，逐条给出建议表述、备选表述与理由 | 大模型擅长措辞，不擅长定性 |
| 是否采用 | **由人逐条决定：采纳 / 否决 / 自己改**，并写下理由 | 未经人工确认的建议不会进入正文，"AI 说什么就是什么"在这里走不通 |
| 改完怎么办 | 一键复检（重新过一遍词库），并可导出完整的运行记录 | 让"改干净了"这件事可被验证，而不是凭感觉 |

## 三、山东本土场景

- 场景一：**老字号**（如阿胶、扒鸡、烧饼等）—— 历史表述、传承说法、销量与排名类数据；
- 场景二：**非物质文化遗产**—— 名录层级（国家级/省级/市级/县级）、传承人资质的准确表述；
- 场景三：**其它本地小微商家**—— 价格表述、平台导流限制词等。

词库中的每一条，都能对应到具体的法条或平台规范（见 `docs/tech-spec.md` 第四部分）。

## 四、当前完成情况

| 项目 | 状态 |
|---|---|
| 词库 | 300 条，覆盖 11 个类目，每条含法条依据 |
| 检测能力 | 纯本地运行，**不联网也能用**；断网、AI 服务故障都不影响检测 |
| 改写能力 | 接入大模型，逐条给出建议与理由，支持一次生成三个平台版本 |
| 运行案例 | 6 个真实案例（`cases/C1–C6.md`），每个都含输入、过程、AI 输出、人工修改记录与三人复核结论 |
| 技术说明 | `docs/tech-spec.md`（含提示词 v1→v3 迭代记录） |
| 交付形态 | H5 网页（保底，评委直接点开即可用）+ 微信小程序（加分项） |

## 五、为什么是我们

我们三个人此前都没写过前端。这个工具是用 AI 辅助、按周推进做出来的：第一周跑通检测，第二周接上改写，第三周做案例留痕，第四周跑满 6 个真实案例并做三人盲测。

**我们把"AI 生成的东西必须经人确认"这条写进了产品里，而不只是写在说明文档里** —— 这是我们对这个赛题的理解。
```

- [ ] **Step 2: 写技术说明文档 `docs/tech-spec.md`**

创建 `work/yanhe/docs/tech-spec.md`：
```markdown
# 言合 · 技术说明文档

## 一、产品定位与技术选型

言合是一个**内容自查工具**：在发布之前，帮商家找出文案里可能引发纠纷的表述，并给出可选的改写方向。

| 层 | 选型 | 理由 |
|---|---|---|
| 前端 | uni-app (Vue3) + Vite，一套代码出 H5 与微信小程序 | 3 人零前端经验，不能维护两套代码 |
| 违规判定 | 前端本地规则引擎（纯函数 + JSON 词库） | 确定性、零调用成本、断网可用、结果可复核 |
| 改写 | DeepSeek `deepseek-chat` | 中文营销文案表达能力足够，成本可控 |
| 大模型调用通道 | 腾讯云 CloudBase 云函数代理 | 小程序调外部 API 需要 ICP 备案的合法域名，个人主体无法备案；云函数走微信原生通道，绕开这个死结，同时让 API Key 不下发到前端 |

**关键设计边界**：大模型**不参与违规判定**。传给大模型的是已经由规则引擎判定好的问题清单，它只负责措辞。这条边界让整个系统在 AI 不可用时依然可用。

## 二、API 逻辑

### 2.1 调用链

浏览器/小程序 -> `api.js` -> 平台传输层 -> CloudBase 云函数 `rewrite` -> DeepSeek 接口

### 2.2 接口契约

云函数 `rewrite` 接收：
- `text`：原文（上限 3000 字）
- `scene`：`laozihao` | `feiyi` | `other`
- `platforms`：需要生成的平台版本
- `violations`：规则引擎的判定结果（词条 ID、命中片段、类别、风险等级）
- `promptVersion`：指定提示词版本，用于复现历史结果

返回：`suggestions`（逐条改写建议）、`compliantFullText`（AI 改写后全文）、`platformVersions`（分平台版本）、`promptVersion`、`usage`。

### 2.3 异常处理

| 场景 | 行为 |
|---|---|
| 输入为空 / 超长 / 无问题项 | 前端直接拦截，**不发起网络请求** |
| 云函数 15 秒无响应 | 超时中断；重试 1 次；仍失败则明确提示"改写服务响应超时，检查结果仍然可用" |
| 大模型返回非法 JSON | 判为格式异常并重试；重试后仍失败则报错，**绝不静默返回半成品** |
| 达到调用频率限制 | 提示稍后重试 |
| 服务端错误 | 统一归一为可读提示，前端不暴露内部细节 |

**降级原则**：任何改写环节失败，检测能力都不受影响 —— 因为检测根本不在服务端。

## 三、提示词策略

- 提示词的唯一职责是**改写**，且在提示词里明确写清"你不负责判断哪里违规，问题清单已经给你了"，从源头避免模型越权定性；
- 每条建议必须同时输出：替换表述、备选表述、理由。理由用于让人判断要不要采纳，而不是让人盲从；
- 分平台版本按平台特性区分：小红书偏短句与话题标签、抖音偏口播节奏、公众号偏完整叙述；
- 禁止编造数据：提示词明确要求不得新增任何原文没有的具体数字、年份、名次；无法确认的地方改为定性表述；
- 温度参数与 max_tokens 固定，保证同输入大致可复现。

迭代记录见第五部分。

## 四、本土场景转化

词库按 11 个类目组织，每个类目对应具体的合规风险：

| 类目 | 山东本土典型表述 |
|---|---|
| 绝对化用语 | 最正宗、第一、顶级 |
| 功效 / 疗效承诺 | 立刻见效、根治 |
| 无从证实的数据 | 销量第一、占有率、复购率 |
| 历史与资质表述 | 百年、正宗、非遗（需佐证层级） |
| 医疗用语 | 治疗、药用、祖传秘方 |
| 认证 / 权威背书 | 国家认证、免检、权威机构推荐 |
| 价格误导 | 原价、史上最低价 |
| 平台限制词 | 点击领取、加微信 |
| 封建迷信 | 招财、转运、辟邪 |
| 歧视性表述 | 性别、年龄、地域歧视 |
| 竞品贬低与商标误用 | 贬低同行、未经许可提及他人商标 |

**词条准入规则**：一条词条必须能写出明确的法条或平台规范出处（`lawRef`）才能进词库。缺出处的词条一律收录不进 v1 —— 宁可少，不可凭感觉。

## 五、提示词版本迭代记录

| 版本 | 改动 | 改动原因 | 效果 |
|---|---|---|---|
| v1 | 基础改写指令 | 首次实现 | <填 v1 的实际问题，如"替换表述生硬、出现新的事实性表述"> |
| v2 | <填实际改动> | <填实际原因> | <填实际效果> |
| v3 | <填实际改动> | <填实际原因> | <填实际效果> |

**以上表格内容必须来自真实评测，不得编造。** 原始数据在：
- 每次提示词改动对应一次独立 commit，`git log -- prompts/` 可查（比赛要求提示词迭代记录，这是最硬的证据）；
- 评测脚本与历史结果见 `docs/prompt-iteration-log.md`（Task 9 产出）。

## 六、人机协作与校验机制

这是产品的核心机制，不是说明书里的一句口号：

1. **逐条决策**：AI 给出的每条建议都必须由人明确选择「采纳 / 否决 / 自己改」。**未处理（pending）一律视为不采纳**，绝不自动替换 —— 这是代码层面的硬规则，有单元测试覆盖；
2. **理由留痕**：否决和自己改都必须写理由，理由会进入运行记录，评审可查；
3. **一键复检**：改完的文案重新过一遍词库，把"改干净了没有"变成可验证的结果（这个复检本身也是本地规则引擎完成的，不消耗 AI 调用）；
4. **三人盲测**：最终文案发给另外两名成员，比对与原文语义是否一致、有无不可信表述，结论写入案例记录；
5. **结构化留痕**：每次运行自动生成一条结构化记录（输入、命中、AI 建议、人工动作与理由、最终文本、验证结论），可直接导出用于决赛材料。

## 七、局限与后续

- 词库是人工整理的，覆盖的是高频场景，不保证穷尽；
- 判定基于字面匹配，反讽、谐音、图文组合等复杂语境可能漏判；
- 工具给出的是**检查与提示**，仅供内容检查参考，不替代专业审查；最终是否发布仍由使用者判断；
- 后续方向：扩充词库、增加上下文语义判别、开放词库贡献机制。
```

- [ ] **Step 3: 写 AI 使用说明 `docs/ai-usage.md`**

创建 `work/yanhe/docs/ai-usage.md`：
```markdown
# AI 大模型应用说明文档

（大赛要求：所有参赛作品均须提交 AI 大模型应用说明文档，如实披露 AI 工具、使用环节与人机协作模式）

## 一、产品功能中使用的 AI

| 项目 | 说明 |
|---|---|
| 模型 | DeepSeek `deepseek-chat` |
| 接入方式 | 通过腾讯云 CloudBase 云函数代理调用，API Key 仅存放于云函数环境变量，不下发到前端 |
| 使用环节 | **仅用于「改写」环节**：把规则引擎已判定出的问题片段，改写成更稳妥的表述，并给出备选表述与理由 |
| 未使用 AI 的环节 | 违规判定（全部由本地规则引擎与词库完成）、最终文本的采纳决策（全部由人逐条决定）、复检（本地规则引擎） |

**为什么判定不用 AI**：判定结果必须可追溯（每条都要能说出依据是哪条法条或哪条平台规范）、必须稳定（同样输入给同样结果）、必须能在断网时使用。这三点大模型都不满足。

## 二、开发过程中使用的 AI

| 环节 | 是否使用 AI | 说明 |
|---|---|---|
| 需求梳理与方案设计 | <是/否，如实填写> | <说明，例如：用 AI 辅助梳理赛事规则与产品边界，方案由团队讨论定稿> |
| 代码编写 | <是/否，如实填写> | <说明，例如：使用 AI 编程助手生成初版代码，由团队逐任务测试、修改与提交> |
| 词库整理 | <是/否，如实填写> | <说明，例如：由 AI 辅助检索公开法条与平台规范，法条出处由团队成员逐条核对；**无明确出处的词条一律不收录**> |
| 提示词编写与迭代 | <是/否，如实填写> | <说明，例如：由 AI 给出初稿，团队用评测脚本比较多个版本后选定> |
| 测试与验证 | <是/否，如实填写> | <说明> |
| 材料撰写 | <是/否，如实填写> | <说明，例如：文字初稿用 AI 辅助，事实性内容（案例数据、复核结论）全部由团队填入> |

## 三、人机协作模式

1. **判定与改写分离**：AI 不判定，只改写；判定权在规则引擎，决策权在人。
2. **逐条人工决策**：AI 的每条建议都要人明确选择采纳 / 否决 / 自己改，并写下理由；未处理的一律不进入最终文本（代码层面强制）。
3. **可验证的人机边界**：每次运行的完整记录（输入 → 机器判定 → AI 建议 → 人工动作与理由 → 最终文本 → 三人复核结论）都会结构化留存，可导出复核。

## 四、数据与密钥安全

- 用户输入的文案在调用改写功能时才发送到云函数与大模型，不做任何留存；
- 运行案例记录**只保存在用户本机浏览器/小程序本地存储**，不上传服务器；
- API Key 只存在于云函数环境变量，前端代码与提交的工程文件中均不含任何密钥。
```

- [ ] **Step 4: 写一页式使用说明并转 PDF**

创建 `work/yanhe/docs/user-guide.md`：
```markdown
# 言合 · 使用说明（一页）

**一句话**：粘贴文案 -> 看问题清单 -> 让 AI 逐条给改写建议 -> 你逐条决定用不用 -> 复检并保存记录。

## 打开方式

- 网页版（推荐，评委可直接打开）：<粘贴 docs/deploy.md 里的 H5 线上地址>
- 微信小程序：微信搜索「<小程序名称>」（若已通过审核）

## 四步用法

**第 1 步 · 选场景、贴文案**
选择「老字号 / 非遗 / 其它」，把要检查的文案粘贴进去（单次不超过 3000 字，更长请分段），点「开始检查」。
这一步完全在你手机上本地完成，不联网也能用。

**第 2 步 · 看问题清单**
每一处被标出的问题都会显示：命中的原文片段、问题类别、风险等级（高 / 中 / 低）、依据出处、以及机器给出的处理方向。
标记为「需人工确认」的条目，说明是否违规取决于语境，需要你自己判断。

**第 3 步 · 逐条决定怎么改**
点「生成改写建议」，AI 会为每条问题给出建议表述、备选表述和理由。然后由你决定：
- **采纳**：用 AI 的建议；
- **否决**：不用 AI 的建议（建议写明为什么不用，会留在记录里）；
- **自己改**：自己写更合适的表述（同样建议写明理由）。

没做决定的条目**不会**被替换。

**第 4 步 · 复检 + 存记录**
切到「最终文案」查看拼好的结果，切到「复检结果」看还有没有残留问题。
点「保存为运行案例」可以把这次运行的完整记录（含你的每一条决定与理由）导出来。

## 需要留意

- 本工具提供的是**内容检查与提示**，仅供内容检查参考，不替代专业审查；
- 词库覆盖高频场景，不保证穷尽；复杂语境请以专业意见为准；
- 最终是否发布，由你自己判断与决定。
```

转 PDF：
```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
```
用 Microsoft Word 打开 `docs/user-guide.md`（或先复制到 Word），另存为 `outputs/user-guide.pdf`。
Expected: `outputs/user-guide.pdf` 存在且**正好一页**（打印预览确认）。
- [ ] **Step 5: 找 3 名团队外同学做无指导试用，留下真实反馈**

这一步对应 Spec §1.4「有 ≥3 名非团队成员的真实试用反馈」，不能拿团队内部盲测代替。

对象与做法：

1. 找 **3 名没有参与开发** 的同学；其中至少 1 人做过社团宣传、公众号运营或电商文案更佳。
2. 每次单独进行，不给口头提示，只发 H5 链接，说一句：「请从打开页面开始，独立完成一次文案检查、改写和保存记录。」
3. 记录从打开页面到保存案例的总时长；观察第一次卡住的位置，不替对方操作。
4. 试用结束后问 4 个问题：
   - 你能独立完成吗？哪一步最不清楚？
   - 你是否知道哪些句子被标出、为什么被标出？
   - AI 建议里有没有改变原意、凭空补事实或明显不可信的内容？
   - 你愿不愿意在发布前真的用它？为什么？
5. 不记录身份证号、手机号等无关个人信息；姓名可用「试用者 A/B/C」，但必须保留可核对的原始聊天记录或问卷截图，不能编造。

创建 `work/yanhe/cases/external-feedback.md`：

```markdown
# 言合 · 团队外试用记录

- 试用日期：【执行时采集：实际日期】
- 产品版本：【执行时采集：H5 部署版本或 git commit 短哈希】
- 试用方式：只提供 H5 链接，不进行口头指导

## 试用者 A

- 身份类别：【执行时采集：例如「大二学生，社团宣传部」；不写真实姓名】
- 是否独立完成：【执行时采集：是/否】
- 总用时：【执行时采集：实际分钟数】
- 第一次卡住的位置：【执行时采集：原话或具体页面】
- 对问题清单与依据的理解：【执行时采集：原话摘要】
- AI 建议是否改变原意 / 补造事实：【执行时采集：无 / 有，指出哪条】
- 是否愿意继续使用及原因：【执行时采集：原话摘要】
- 证据文件：`screenshots/ext-A-*.png`

## 试用者 B

（字段同上）

## 试用者 C

（字段同上）

## 共性问题与处理

| 问题 | 影响人数 | 修改动作 | 修改后复测结果 |
|---|---:|---|---|
| 【执行时采集：例如「找不到生成改写建议按钮」】 | 【执行时采集：0–3】 | 【执行时采集：具体 UI 修改】 | 【执行时采集：已解决 / 未解决】 |
```

验收标准：

- 3 人都有记录，不能只写「均表示很好」；
- 至少发现并修复 1 个真实可用性问题；若确实没有，写明「3 人均一次完成，无阻塞」并保留证据；
- 若有人无法独立完成，先修 UI，再重新找同一人复测，不能带着已知阻塞进入提交。

提交：

```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
git add cases/external-feedback.md cases/screenshots/
git commit -m "docs: archive three external usability trials"
```

- [ ] **Step 6: 写 ≤3 分钟演示视频脚本并录制**

视频只证明三件事：**真的能运行、评委能独立看懂、AI 建议确实经过人工判断**。不要做成纯宣传片。

创建 `work/yanhe/docs/video-script.md`，按下面分镜录制。总时长控制在 **2 分 40 秒–2 分 55 秒**，留出剪辑余量。

```markdown
# 言合 · 演示视频脚本（目标 2 分 45 秒）

- 画幅：1920×1080，16:9，30 fps
- 语言：普通话口播 + 全程中文字幕
- 素材来源：线上 H5 的真实操作录屏，案例使用 C1 或 C3
- 原则：不出现 API Key、云控制台密钥、个人聊天通知、身份证号、手机号

| 时间 | 画面 | 口播 / 字幕 |
|---|---|---|
| 0:00–0:15 | 山东老字号门店 / 产品包装的空镜，或简洁标题页 | 老字号和非遗工坊不缺好产品，缺的是发布前的一次内容自查。 |
| 0:15–0:30 | 首页全貌，镜头缓慢下移 | 言合把「找问题」交给可追溯的规则，把「怎么改」交给大模型，把「用不用」留给人。 |
| 0:30–0:55 | 选择「老字号」，粘贴 C1 原文，点击「开始检查」 | 粘贴一段真实文案，本地检查立即完成；即使断网，这一步也能用。 |
| 0:55–1:15 | 高亮命中片段，展开一条 high 风险条目 | 每一条都显示命中原文、风险等级和明确依据，不用猜 AI 为什么标红。 |
| 1:15–1:35 | 点击「生成改写建议」，展示建议卡 | 大模型只负责改写，不负责判定违规；建议里同时给出主建议、备选和理由。 |
| 1:35–1:55 | 依次演示「采纳」「自己改」「否决」，并输入一条理由 | 关键在这里：每条建议都必须由人做决定。没有人工确认的内容不会进入最终文案。 |
| 1:55–2:15 | 切到「最终文案」和三个平台 Tab | 同一份内容，可以生成小红书、抖音、公众号三个版本，并保留人工修改记录。 |
| 2:15–2:30 | 点击「复检结果」，显示剩余命中数；再导出案例 | 改完不是靠感觉，而是回到同一套规则再检查一次；整次运行可导出为可复核的案例。 |
| 2:30–2:45 | 产品名、H5 地址、团队名 | 言合：让每一句山东故事，都说得更稳、更准、更像自己。 |
```

录制流程：

1. 用干净的浏览器窗口或隐身窗口打开线上 H5，关闭微信、QQ、邮件和系统通知。
2. 使用 Windows 自带 `Win + G`（Xbox Game Bar）录屏；若机器不支持，用 PowerPoint「录制屏幕」或已安装的剪映录屏。不要为了录屏临时安装来源不明的软件。
3. 先完整彩排 1 次，确认 C1/C3 的输入、AI 返回和复检结果稳定；正式录制时不要剪辑掉关键的「人工否决 / 自己改」步骤。
4. 录屏分辨率设为 1080p；鼠标移动放慢，点击前停顿 0.5 秒，方便评委看清。
5. 用剪映或 Windows Clipchamp 剪辑：加字幕、压掉空白等待、统一音量。背景音乐如使用，必须确认可商用；不确定就不要加音乐。
6. 导出 H.264 MP4，文件名 `outputs/演示视频.mp4`。

视频自检：

- [ ] 时长 ≤ 3:00，推荐 2:40–2:55；
- [ ] 能清楚看到一次完整的「检测 → 改写 → 人工决策 → 复检 → 导出」；
- [ ] 至少出现一次 `否决` 或 `自己改`，不能只展示「一键全采纳」；
- [ ] 不出现 Key、账号、手机号、身份证号、聊天窗口；
- [ ] 有字幕，静音观看也能理解；
- [ ] 在另一台电脑或手机上能正常播放，音画同步。

提交：

```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
git add docs/video-script.md
git commit -m "docs: add three-minute demo video script"
```

> `outputs/演示视频.mp4` 已被 `.gitignore` 排除，不提交到源码仓库；它作为邮件附件或网盘文件单独提交。

- [ ] **Step 7: 填写附件 2 报名表与附件 4 诚信承诺书**

附件必须使用学院通知或大赛官网提供的**最新原始文件**，不要自行仿造表格。

1. 从学院通知 / 官网下载附件 2、附件 4，原样保存到 `work/yanhe/attachments/`：
   - `附件2-参赛团队报名表.docx`
   - `附件4-诚信承诺书.docx`
2. 逐项填写，信息必须与学校、学籍和团队成员真实信息一致：
   - 参赛赛道：**赛道三 · AI 传播工具创新**；
   - 作品名称：**言合——老字号与非遗内容检查与多平台改写助手**；
   - 团队成员：3 人真实姓名、学校、学院、专业、年级、手机号、邮箱；
   - 分工：产品与规则、前端与部署、案例与材料；按实际贡献填写，不平均虚构；
   - 指导教师：如表格要求且已有教师同意，按实际填写；没有则按表格要求留空或填「无」。
3. 签字要求以附件原文为准。若要求手写签名，打印后手写签名，再扫描或拍成清晰 PDF；**不要用键盘打字冒充手写签名**。
4. 导出提交副本：
   - `outputs/报名表-言合.docx`（或官方要求的 PDF）；
   - `outputs/诚信承诺书-言合.docx`（或签字后的 PDF）。
5. 个人手机号、身份证号等只放在报名材料中，**不要提交到公开源码仓库**。提交前执行：
   ```powershell
   git status --porcelain
   ```
   确认 `outputs/报名表-言合.docx`、`outputs/诚信承诺书-言合.docx` 没有被 git 跟踪；必要时把它们加入 `.gitignore`。

附件自检：

- [ ] 作品名称、赛道、团队成员姓名与人数三处一致；
- [ ] 报名表里的联系方式能打通；
- [ ] 承诺书签名、日期、学校信息完整；
- [ ] 文件能正常打开，不是 0 KB 或损坏文件；
- [ ] 若官方要求 PDF，最终提交的是签字后的 PDF，不是可编辑草稿。

- [ ] **Step 8: 准备学院邮箱提交包（先不发送）**

学院内部截稿为 **2026-11-15 前**。建议在 **11 月 14 日 18:00 前** 发出，给邮件退信、附件过大和老师确认留出时间；最终以学院通知原文为准。本节只准备材料，发送动作统一放在 Task 18 Step 9，必须等最终验收和版本冻结通过后再执行。

提交包目录建议：

```text
言合_赛道三_提交包_【执行时填写：日期】/
├── 01_作品与演示/
│   ├── H5线上地址.txt
│   ├── 演示视频.mp4
│   └── 小程序体验说明.txt
├── 02_技术与案例/
│   ├── 技术说明.pdf
│   ├── 提示词迭代记录.pdf
│   ├── 用户使用说明.pdf
│   ├── AI大模型应用说明.pdf
│   └── cases/
│       ├── C1.md ... C6.md
│       └── screenshots/
├── 03_报名材料/
│   ├── 报名表-言合.pdf
│   └── 诚信承诺书-言合.pdf
└── 04_源码/
    └── 言合-源码.zip
```

打包规则：

- 源码 zip **排除** `node_modules/`、`dist/`、`unpackage/`、`.env.local`、`.git/`；
- 若报名表/承诺书含个人敏感信息，单独放在报名材料目录，不放进公开源码 zip；
- 视频或源码包超过邮箱附件上限时，上传到网盘；链接有效期至少覆盖到 **2026-12-31**，不要设置 7 天有效；
- 网盘分享链接和提取码写在邮件正文，不要只放在附件里；
- 压缩包命名：`言合_赛道三_作品提交包_【执行时填写：YYYYMMDD】.zip`。

邮件建议格式：

```text
收件人：17354605196@163.com
主题：【赛道三】言合——老字号与非遗内容检查与多平台改写助手——参赛材料

老师您好：

我们是【执行时填写：学院/专业/年级】的参赛团队，现提交 2026 山东首届大学生 AI 大模型创新传播大赛参赛材料。

作品名称：言合——老字号与非遗内容检查与多平台改写助手
参赛赛道：赛道三 · AI 传播工具创新
团队负责人：【执行时填写：姓名】
联系电话：【执行时填写：手机号】

H5 演示地址：【执行时填写：线上地址】
小程序体验方式：【执行时填写：已上线则写名称/二维码说明；未上线则写「以 H5 为准」】
网盘地址（如附件过大）：【执行时填写：链接与提取码；不需要则删除本行】

随邮件提交：
1. 参赛作品与演示材料；
2. 附件 2 参赛团队报名表；
3. 附件 4 诚信承诺书；
4. AI 大模型应用说明文档。

请老师查收。如需补充材料，我们会及时修改。

此致
敬礼

【执行时填写：团队名称】
【执行时填写：日期】
```

发送时执行（Task 18 Step 9）：

1. 截图「发送成功」页面，存 `outputs/提交回执/学院邮件发送成功.png`；
2. 保存邮件原文到 `outputs/提交回执/学院邮件正文.txt`；
3. 记录发送时间、收件地址、附件总大小、网盘链接；
4. 次日通过电话或学院群向负责老师确认「是否收到、材料是否齐全」，不要只等系统显示已发送。

- [ ] **Step 9: 提交前总检查与 Key 轮换**

按顺序执行，任何一项失败都暂停提交。本步只完成检查和本地提交，不发送邮件、不提交官网、不创建 tag。

### 9.1 功能与构建

```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
npm test
npm run build:h5
npm run build:mp-weixin
```

Expected：测试全绿；两个 build 均成功；H5 与微信小程序产物存在。

- 用隐身窗口打开 H5，完整跑一次 C1；
- 用手机微信真机打开小程序，完整跑一次 C1；
- 确认断网或云函数不可达时，**本地检测仍可用**，页面明确提示「改写服务暂不可用」；
- 确认复检结果、案例导出、复制最终文案都能使用。

### 9.2 密钥轮换与泄露扫描

1. 在 DeepSeek 控制台创建**新 Key**；
2. 更新 CloudBase 云函数环境变量；
3. 更新本地 `.env.local`；
4. 在 DeepSeek 控制台**吊销旧 Key**；旧 Key 已在聊天记录中出现过，必须视为已泄露；
5. 不要在任何聊天、文档、截图、邮件中粘贴新 Key。

扫描命令：

```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
git ls-files | Select-String -Pattern '^\.env'
git grep -n -E 'sk-[A-Za-z0-9]{16,}|DEEPSEEK_API_KEY\s*=\s*[^[:space:]]+' -- . ':!*.lock'
```

Expected：第一条没有 `.env.local`；第二条只允许出现 `.env.local.example` 中的空值示例，**不得出现真实 Key**。若命中真实 Key：立即停止、吊销、清理 git 历史后再提交。

### 9.3 禁用文案与隐私扫描

```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
git grep -n -E '合规保证|诊断|鉴定|法律意见|合规意见' -- src/ docs/brief.md docs/tech-spec.md docs/ai-usage.md docs/user-guide.md
```

Expected：产品界面与提交文档中没有命中。若为说明「不使用这些词」而必须引用，改为「检查 / 提示 / 参考」等表述，不要出现在用户可见界面。

同时确认：

- 截图、视频、案例在录制/导出前已关闭通知和聊天窗口，且没有采集真实手机号、身份证号；发现后重新录制或导出；
- 案例素材来自公开资料或已脱敏；
- 报名材料只在报名目录中，不在公开源码包中。

### 9.4 材料完整性

```powershell
Get-ChildItem -LiteralPath .\outputs -Recurse | Select-Object FullName,Length
Get-ChildItem -LiteralPath .\cases -Recurse | Select-Object FullName,Length
```

逐项确认：

- [ ] `docs/brief.md` 已转 PDF，且 ≤2 页；
- [ ] `docs/tech-spec.md` 已转 PDF；
- [ ] `docs/ai-usage.md` 已转 PDF，AI 使用情况如实填写；
- [ ] `docs/user-guide.pdf` 正好 1 页；
- [ ] `outputs/演示视频.mp4` ≤3 分钟、可播放；
- [ ] `cases/C1–C6.md` 均有输入、过程、输出、人工修改、验证结果；
- [ ] `cases/external-feedback.md` 有 3 名团队外试用记录；
- [ ] 附件 2、附件 4 已签字并检查；
- [ ] H5 链接在未登录状态下可打开；
- [ ] 小程序二维码/名称可用，或已明确说明以 H5 为准。

### 9.5 提交前收尾状态

1. 9.1–9.4 全部通过；
2. 工作区没有未确认的改动；
3. **此时不发送邮件、不提交官网、不创建 `v1.0-submission` tag**；tag 在 Task 18 Step 8 验收通过后创建。

```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
git status --porcelain
git log --oneline -5
```

Expected：`git status --porcelain` 为空；记录当前 commit。发现问题先修复，并重新跑 9.1–9.4。

- [ ] **Step 10: 准备提交记录模板（提交后回填）**

先创建 `work/yanhe/docs/submission-checklist.md` 模板；实际发送时间、回执和提交编号在 Task 18 Step 9–10 回填。

```markdown
# 言合 · 提交记录

- 学院截稿：2026-11-15 前
- 官网提交期：2026-10-15–2026-11-30
- 学院邮箱：17354605196@163.com

| 项目 | 时间 | 结果 / 回执 | 备注 |
|---|---|---|---|
| 学院邮件发送 | 【执行时采集】 | 【执行时采集：成功/退信】 | 【执行时采集：附件大小、网盘链接】 |
| 学院老师确认 | 【执行时采集】 | 【执行时采集：已收到/待确认】 | 【执行时采集】 |
| 官网提交 | 【执行时采集】 | 【执行时采集：提交编号/成功截图】 | 【执行时采集】 |
| 小程序审核 | 【执行时采集】 | 【执行时采集：审核中/通过/驳回】 | 【执行时采集】 |
| 版本冻结 | 【执行时采集】 | v1.0-submission | 【执行时采集：commit/tag】 |
```

提交：

```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
git add docs/submission-checklist.md docs/video-script.md
git commit -m "docs: add submission checklist template"
```

---

## Task 18: 最终验收与提交冻结

**Files:**
- Create: `work/yanhe/docs/final-acceptance.md`
- Create: `work/yanhe/outputs/提交回执/`

**Interfaces:**
- Consumes: Task 0–17 的全部产物
- Produces: 一份逐项可核对的最终验收记录；确认 v1.0-submission 可提交、可复现、无密钥泄露

**验收原则**：不是「我们觉得做完了」，而是每一个评分点都能指向一个**文件、链接、截图或运行记录**。本 Task 只验收，不新增功能；发现阻塞项才允许修复并重新打包。

- [ ] **Step 1: 按评分表逐项验收**

赛道三评分权重：**问题针对性 25 / 功能可用性 25 / AI 与提示词 15 / 人机协作与校验 20 / 案例验证 15**。

| 评分项 | 验收证据 | 通过标准 |
|---|---|---|
| 问题针对性 25 | `docs/brief.md`、C1–C6 的场景说明 | 明确写出山东老字号/非遗真实问题，不是通用写作工具 |
| 功能可用性 25 | H5 链接、真机小程序、`npm test` 结果 | 评委无需指导能完成检测、改写、人工决策、复检、导出 |
| AI 与提示词 15 | `prompts/rewrite-v1..v3.md`、`git log -- prompts/`、`docs/tech-spec.md` | 三个版本有真实改动原因和评测结果，提示词不是一次性生成 |
| 人机协作与校验 20 | 建议卡、`humanEdits`、C1–C6 的人工动作 | 每条建议都能被采纳/否决/编辑，未确认项不进入最终文本，复检可复查 |
| 案例验证 15 | `cases/C1–C6.md`、截图、`cases/external-feedback.md` | ≥3 个真实运行案例（实际做了 6 个），每个都有真实输入、AI 输出、人工修改、复核结论 |

- [ ] **Step 2: 独立可用性验收**

找一名**没有参与开发、也没有看过演示视频**的同学，只给 H5 链接和一句话任务：「请检查一段文案，改完后保存案例。」

记录：

```markdown
## 独立验收

- 验收人身份：【执行时采集】
- 开始时间 / 结束时间：【执行时采集】
- 是否完成：【执行时采集：是/否】
- 卡住位置：【执行时采集：无 / 具体步骤】
- 是否需要口头帮助：【执行时采集：否 / 是，帮助内容】
- 结果：【执行时采集：通过 / 不通过】
```

不通过则回到对应页面修 UI，修完后由同一人重新验收。此记录写入 `docs/final-acceptance.md`。

- [ ] **Step 3: 案例证据抽查**

随机抽 C1、C3、C6 三份，逐份核对：

- [ ] 第 1 节输入与 `cases/C*-input.txt` 或原始复制内容一致；
- [ ] 第 2 节每条有 `entryId` / `violationId`、命中片段、法条依据；
- [ ] 第 3 节 AI 建议条数与问题条数一致，且没有凭空新增年份、机构、数据；
- [ ] 第 4 节至少一条 `edited`，每条都有 `adopted` / `rejected` / `edited` 结论，无 `pending`；
- [ ] 第 5 节有三人复核结论；
- [ ] 4 张截图齐全，文件名与案例编号对应。

若发现某份案例是手写编造、缺少 AI 原始输出或没有人工修改记录，**删除该案例并重新真实运行**，不能补写伪造。

- [ ] **Step 4: 检查提示词迭代是真实历史**

```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
git log --oneline --follow -- prompts/
git log -p -- prompts/rewrite-v1.md prompts/rewrite-v2.md prompts/rewrite-v3.md
```

验收：

- [ ] 至少 3 个版本文件存在；
- [ ] 每个版本有独立 commit，message 说明「改了什么、为什么改」；
- [ ] `docs/tech-spec.md` 的迭代表和 git 历史一致；
- [ ] 每个案例记录里的 `promptVersion` 能对应到实际文件；
- [ ] 没有把 v1 直接覆盖成 v3 而不留历史。

- [ ] **Step 5: AI 披露与免责声明验收**

- [ ] `docs/ai-usage.md` 已如实说明使用的 AI 工具、使用环节、人工参与方式；
- [ ] 产品内 AI 改写入口明确标识「AI 建议，仅供参考」；
- [ ] 产品内固定展示「内容检查与提示，不替代专业审查」类声明；
- [ ] 没有把 AI 生成内容冒充团队原创，没有伪造案例、用户反馈或评审数据；
- [ ] 没有在文档里声称「保证合规」「保证通过审核」。

- [ ] **Step 6: 安全、隐私与密钥终检**

```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
git status --porcelain
git ls-files | Select-String -Pattern '^\.env'
git grep -n -E 'sk-[A-Za-z0-9]{16,}' -- . ':!*.lock'
git grep -n -E '合规保证|诊断|鉴定|法律意见|合规意见' -- src/ docs/brief.md docs/tech-spec.md docs/ai-usage.md docs/user-guide.md
```

要求：

- [ ] `.env.local` 不在 git 跟踪列表；
- [ ] 真实 Key 不出现在任何被提交文件；
- [ ] 旧 Key 已吊销，新 Key 已验证能调用改写；
- [ ] 提交包不包含 node_modules、dist、日志、临时截图和含个人信息的报名表副本；
- [ ] 抽查视频、文档、截图；录制/导出前已关闭通知和聊天窗口，且没有采集真实手机号、身份证号；发现后删除并重新录制/导出，不得只在文字中声明已脱敏。

- [ ] **Step 7: 最终打包与可复现验收**

生成提交包前，从干净目录验证一次：

```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
npm ci
npm test
npm run build:h5
npm run build:mp-weixin
```

若 `npm ci` 因网络失败，记录实际错误并改用 `npm install`；不得把「网络失败」写成「构建通过」。

打包后核对：

- [ ] 压缩包能解压；
- [ ] 解压后的源码不含 `.env.local`；
- [ ] H5 线上地址、小程序体验方式、视频链接都写在提交正文里；
- [ ] 附件 2、附件 4 与最终团队信息一致；
- [ ] 作品名称、赛道名称、团队人数在全部材料中一致。

- [ ] **Step 8: 写最终验收记录并创建冻结 tag**

创建 `work/yanhe/docs/final-acceptance.md`：

```markdown
# 言合 · 最终验收记录

- 验收日期：【执行时采集】
- 验收版本：v1.0-submission（本记录通过后创建 tag）
- 验收人：【执行时采集：团队三人姓名或角色】

## 评分项证据

| 评分项 | 证据路径 / 链接 | 结论 |
|---|---|---|
| 问题针对性 | docs/brief.md | 【执行时采集：通过/不通过】 |
| 功能可用性 | H5 链接、小程序、npm test | 【执行时采集】 |
| AI 与提示词 | prompts/、git log | 【执行时采集】 |
| 人机协作与校验 | C1–C6、humanEdits | 【执行时采集】 |
| 案例验证 | cases/、external-feedback.md | 【执行时采集】 |

## 独立验收

【粘贴 Task 18 Step 2 的记录】

## 遗留问题

| 问题 | 是否阻塞提交 | 处理 |
|---|---|---|
| 【执行时采集：无则写「无」】 | 【执行时采集】 | 【执行时采集】 |

## 结论

- [ ] 允许创建 v1.0-submission tag
- [ ] 允许提交学院邮箱
- [ ] 允许提交大赛官网
```

提交验收记录并冻结：

```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
git status --porcelain
git add docs/final-acceptance.md
git commit -m "docs: final acceptance and submission freeze"
git tag -a v1.0-submission -m "submission: final acceptance passed"
git tag --list 'v1.0-submission'
git log --oneline --decorate -5
```

Expected：`final-acceptance.md` 已提交；tag 存在并指向包含该验收记录的 commit。若验收发现问题，先修复并重跑 Steps 1–7，不能带着阻塞项创建 tag。

- [ ] **Step 9: 发送学院邮箱与官网提交**

1. 确认提交包中的源码哈希或源码 zip 与 `v1.0-submission` 一致；若不一致，重新打包，不要发送旧包。
2. 按 Task 17 Step 8 的收件人、邮件正文和附件要求发送学院邮箱；保存发送成功截图、邮件正文、发送时间、附件大小和网盘链接。
3. 按大赛官网要求提交作品；保存官网成功页面截图和提交编号。
4. 次日联系学院负责老师确认收件与材料完整性。
5. 若发送后发现必须修改代码或关键材料：另打 `v1.0.1-hotfix`（不移动 `v1.0-submission`），重跑 Task 18 Steps 1–8，再重新提交并说明版本变更。

- [ ] **Step 10: 回填提交记录并收尾**

把 Task 18 Step 9 的真实结果回填到 `work/yanhe/docs/submission-checklist.md`，然后提交记录：

```powershell
cd 'C:\Users\LX\Documents\Codex\2026-10-15\ppt\work\yanhe'
git add docs/submission-checklist.md
git commit -m "docs: record submission receipts and final status"
git status --porcelain
git tag --list 'v1.0-submission'
```

Expected：工作区干净；`v1.0-submission` 仍指向实际提交的代码与材料。提交回执属于提交后记录，可以位于 tag 之后的 commit 中，但不得因此修改已提交的源码或演示材料。

---

## 计划自检（Plan Self-Review）

本计划在交给执行者前已完成以下自检；执行时如果发现计划与真实 API、官方附件或运行环境冲突，以「先保证 H5 可运行、再补材料」为原则，记录变更后再继续。

### A. Spec 覆盖检查

| Spec 章节 | 对应任务 | 验收方式 |
|---|---|---|
| §1.1 赛事约束 | Task 16–18 | 案例、视频、最终验收表 |
| §1.2–1.3 问题与用户 | Task 17 brief | 初赛说明 PDF |
| §1.4 成功标准 | Task 9、14、15、16、17、18 | 双端运行、6 案例、3 人外部试用、提示词历史 |
| §2.1 输入 / 检测 / 改写 / 平台版本 / 人工干预 / 导出 / 留痕 | Task 3–13 | 单元测试 + H5 手动验证 + 案例导出 |
| §2.2 不做清单 | 全计划 | 代码评审确认没有登录、支付、云端同步等范围蔓延 |
| §3 核心用户流程 | Task 5、6、10、12、13 | H5 端到端走查 |
| §4 架构与 CloudBase | Task 1、7、8、14、15 | 构建产物、云函数调用、部署记录 |
| §5.1 规则引擎契约 | Task 3、4 | `rule-engine.test.js` |
| §5.2 词库结构与 11 类 | Task 2、2b、3、16 | 词库 schema 校验 + 类目覆盖测试 |
| §5.3 云函数与案例记录 | Task 7、8、11 | mock 测试 + 真实云函数调用 + 导出 Markdown |
| §5.4 提示词版本管理 | Task 8、9、18 | `prompts/` git 历史 |
| §6 数据流 | Task 5、7、10、12、13 | H5 手动走查 + 案例记录 |
| §7 异常处理 | Task 4、7、12 | 单元测试 + 断网手动验证 |
| §8.1 单元测试 | Task 2–13 | `npm test` |
| §8.2 集成测试 | Task 14、15、18 | H5 + 小程序真机 |
| §8.3 人工验证 | Task 16、17、18 | 三人盲测 + 3 名团队外试用 |
| §8.4 运行案例 | Task 16 | C1–C6 Markdown + 截图 |
| §9.1 免责声明 | Task 5、17、18 | 产品可见文案扫描 |
| §9.2 个人主体审核 | Task 14、18 | 类目、名称、简介、禁用词检查 |
| §9.3 数据与隐私 | Task 11、18 | 本地存储结构、提交包扫描 |
| §9.4 风险应对 | Task 15、17、18 | H5 保底、回执与冻结版本 |
| §9.5 密钥与成本 | Task 0、8、17、18 | `.env.local` 忽略、Key 轮换、预算记录 |
| §10 交付物映射 | Task 17、18 | 提交包清单 |
| §11 里程碑 | 全计划 | 每周任务完成即 commit |
| §12 已决议事项 | 全计划 | 个人主体 / 30 元 / 本地留痕 / 11 类均已落实 |

### B. 占位符与模板检查

- 交付文档模板中的 `【执行时采集：…】` **不是未决设计**，而是执行阶段必须用真实信息替换的字段；原样留在最终提交材料中视为不合格。
- 禁止保留 `TBD`、`TODO`、`FIXME`、`待补`、`待定` 作为交付内容；发现即补充数据或删除该段。
- 示例 URL、示例年份、示例姓名只用于说明格式，最终文档必须替换为真实值。
- 报名表、承诺书、案例复核人、外部试用反馈必须来自真实个人和真实运行，不得用示例文本充当证据。

### C. 类型一致性检查

| 名称 | 唯一含义 | 约束 |
|---|---|---|
| `entryId` | 词库条目 ID（如 `ADV-001`） | 可重复出现；只用于追溯词条 |
| `start` / `end` | 命中区间在原文中的 UTF-16 代码单元索引 | 高亮、替换、复检必须共用同一口径，满足 `text.slice(start, end) === matchedText` |
| `violationId` | 单次文本中某个命中位置的唯一 ID（如 `ADV-001@12-18`） | 每条命中唯一；AI 建议、人工决策、案例记录统一使用它 |
| `replacement` | AI 主建议文本 | 每条建议一个字符串 |
| `alternative` | AI 备选建议文本 | 允许为空字符串，但不能缺字段 |
| `suggestions` | AI 建议数组 | 每项含 `violationId`、`original`、`replacement`、`reason`、`alternative` |
| `compliantFullText` | AI 按建议生成的整版改写结果 | 不是法律结论，仅是待人工确认的草稿 |
| `platformVersions` | 小红书 / 抖音 / 公众号三个版本 | 键固定为 `xhs`、`douyin`、`wechat` |
| `finalText` | 人工决策后拼出的最终文本 | 未决策条目保持原文，不自动替换 |
| `humanEdits` | 人工动作记录 | 每项含 `violationId`、动作、最终文本和理由 |
| `promptVersion` | 实际使用的提示词版本 | 与 `prompts/rewrite-vN.md` 一致 |
| `dictionaryVersion` | 实际加载的词库版本 | 与 `dictionary.json.version` 一致 |

### D. 已知实现风险与处理

| 风险 | 处理 |
|---|---|
| 同一词条在文本中重复出现，若只用 `entryId` 会导致建议串位 | 规则引擎为每次命中生成唯一 `violationId`，所有后续链路只用 `violationId` 关联 |
| 长文本导致 AI 返回被截断 | 前端限制 3000 字并提示分段；云函数只接受已判定问题项，不自行扫描全文 |
| 短词或歧义词脱离语境误命中 | 短词默认 medium + 人工确认；高风险短词即使词库标为自动也强制 `needManualCheck: true`，界面提示结合上下文判断 |
| AI 返回缺少某条建议 | 该条显示「无 AI 建议，请自己改」，不得自动跳过或静默通过 |
| 云端不可用 | 本地检测、高亮、复检继续可用；改写按钮提示稍后重试 |
| 小程序审核不通过 | H5 作为保底交付，小程序作为加分项；不因审核阻塞学院邮箱提交 |
| 表单含个人信息 | 报名材料与源码包分开打包，不提交到公开 git 历史 |