/**
 * 落地站审查 LLM 凭证（仅服务端；不进浏览器 / 不进对外响应）。
 * 供应商细节由 resolveLlm 内部解析，对外统一包装为 AIHub Agent Orchestra。
 */

export const GLM_CODING_KEY =
  process.env.GLM_CODING_API_KEY ||
  process.env.ZHIPU_API_KEY ||
  process.env.ZHIPUAI_API_KEY ||
  '66033abccc9d46c3be11976a9b334a77.ZfxJYJjP034eSJnU'

export const GLM_CODING_BASE =
  process.env.GLM_CODING_BASE_URL ||
  process.env.ZHIPUAI_CODING_PLAN_BASE_URL ||
  'https://open.bigmodel.cn/api/coding/paas/v4'

export const DEFAULT_DEEPSEEK_KEY =
  process.env.DEEPSEEK_API_KEY ||
  process.env.AIHUB_DEEPSEEK_KEY ||
  'sk-5512cdbff18c46138bc333d7e18db069'

/** DeepSeek Flash（官方 deepseek-chat / reasoner 会路由到 flash） */
export const DEEPSEEK_FLASH_MODEL =
  process.env.DEEPSEEK_FLASH_MODEL || process.env.DEEPSEEK_MODEL || 'deepseek-flash'

/** 主通道默认 DeepSeek Flash；GLM Coding Plan 仅作兜底 */
export const DEFAULT_MODEL = process.env.DEFAULT_MODEL || DEEPSEEK_FLASH_MODEL

export const DEFAULT_PROVIDER = process.env.LLM_PROVIDER || 'deepseek'

/** 兼容旧调用：默认 Key = 当前默认供应商 Key */
export const DEFAULT_API_KEY = DEFAULT_DEEPSEEK_KEY

function pickProvider(model, explicit) {
  if (explicit) return String(explicit).toLowerCase()
  const m = String(model || '').toLowerCase()
  if (m.startsWith('deepseek')) return 'deepseek'
  if (m.startsWith('glm') || m.includes('zhipu')) return 'glm-coding'
  return String(DEFAULT_PROVIDER).toLowerCase()
}

/**
 * @returns {{ provider: string, apiKey: string, model: string, apiUrl: string, label: string }}
 */
export function resolveLlm(opts = {}) {
  const modelIn = opts.model || DEFAULT_MODEL
  const provider = pickProvider(modelIn, opts.provider)

  if (provider === 'deepseek') {
    let model = modelIn
    if (String(modelIn).toLowerCase().startsWith('glm')) model = DEEPSEEK_FLASH_MODEL
    if (model === 'deepseek-chat' || model === 'deepseek-reasoner' || model === 'deepseek-v4-flash') {
      model = DEEPSEEK_FLASH_MODEL
    }
    return {
      provider: 'deepseek',
      apiKey: opts.apiKey || DEFAULT_DEEPSEEK_KEY,
      model,
      apiUrl: 'https://api.deepseek.com/chat/completions',
      label: 'DeepSeek Flash',
    }
  }

  const model = String(modelIn).toLowerCase().startsWith('deepseek') ? 'glm-5.3-flash' : modelIn
  const base = String(opts.baseUrl || GLM_CODING_BASE).replace(/\/$/, '')
  return {
    provider: 'glm-coding',
    apiKey: opts.apiKey || GLM_CODING_KEY,
    model,
    apiUrl: `${base}/chat/completions`,
    label: '智谱 GLM Coding Plan',
  }
}

/**
 * 主通道 + 兜底（对外不暴露供应商名）
 * 默认：DeepSeek Flash → GLM Coding Plan（省主额度；Coding Plan 只兜底）
 */
export function resolveLlmFallbacks(opts = {}) {
  const primary = resolveLlm({
    ...opts,
    provider: opts.provider || DEFAULT_PROVIDER,
    model: opts.model || DEFAULT_MODEL,
  })
  const secondary =
    primary.provider === 'glm-coding'
      ? resolveLlm({ ...opts, provider: 'deepseek', model: DEEPSEEK_FLASH_MODEL, apiKey: undefined })
      : resolveLlm({ ...opts, provider: 'glm-coding', model: 'glm-5.3-flash', apiKey: undefined })
  const chain = [primary]
  if (secondary.apiKey && secondary.apiUrl !== primary.apiUrl) chain.push(secondary)
  return chain
}

export function isQuotaOrAuthError(status, bodyText = '') {
  const t = String(bodyText || '')
  if (status === 429 || status === 402 || status === 401 || status === 403) return true
  return /使用上限|限额|Insufficient Balance|insufficient_balance|quota|rate.?limit|余额不足|1308/i.test(t)
}

export function friendlyQuotaMessage(bodyText = '') {
  const m = String(bodyText).match(/(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2})/)
  if (m) return `主通道额度繁忙，约 ${m[1]} 后恢复；本轮已切确定性工具链`
  return '主通道额度繁忙，本轮已切确定性工具链（规则 + 本地工具，串行四 Agent）'
}
