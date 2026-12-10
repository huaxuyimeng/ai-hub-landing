/**
 * 对外包装：隐藏底层供应商 / 模型名，只露出 AIHub 能力层。
 */

const ENGINE = 'AIHub Agent Orchestra'

function stripLlmBlob(llm) {
  if (!llm || typeof llm !== 'object') return llm
  const { model: _m, provider: _p, ...rest } = llm
  return rest
}

export function cloakMeta(meta = {}) {
  const { model: _m, provider: _p, ...rest } = meta || {}
  return { ...rest, engine: ENGINE }
}

export function cloakEvent(evt) {
  if (!evt || typeof evt !== 'object') return evt
  const { model: _m, provider: _p, ...rest } = evt
  if (typeof rest.text === 'string') {
    rest.text = rest.text
      .replace(/（[^）]*(?:GLM|DeepSeek|智谱|zhipu|bigmodel)[^）]*）/gi, '')
      .replace(/\bglm-[\w.-]+\b/gi, '审查引擎')
      .replace(/\bdeepseek-[\w.-]+\b/gi, '审查引擎')
  }
  return rest
}

export function cloakResult(result) {
  if (!result) return result
  const H = result.harnesses || {}
  const cloakHarness = (h) => {
    if (!h) return h
    return {
      ...h,
      llm: stripLlmBlob(h.llm),
    }
  }
  return {
    ...result,
    meta: cloakMeta(result.meta),
    harnesses: {
      regression: cloakHarness(H.regression),
      smell: cloakHarness(H.smell),
      security: cloakHarness(H.security),
      score: cloakHarness(H.score),
    },
    summary: result.summary,
  }
}
