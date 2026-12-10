/**
 * 落地站公开体验用 DeepSeek Key（服务端专用，不进浏览器）。
 * 优先读环境变量；无则用内置 Key（个人项目小流量）。
 */
export const DEFAULT_DEEPSEEK_KEY =
  process.env.DEEPSEEK_API_KEY ||
  process.env.AIHUB_DEEPSEEK_KEY ||
  'sk-5512cdbff18c46138bc333d7e18db069'

export const DEFAULT_MODEL =
  process.env.DEFAULT_MODEL || 'deepseek-chat'
