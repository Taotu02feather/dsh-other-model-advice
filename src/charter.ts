import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { isAbsolute, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expandHomePath } from './config.js'
import { clipCodePoints, codePointLength } from './model.js'

export const CHARTER_MAX_CHARS = 2000

export const PACKAGE_ROOT = fileURLToPath(new URL('..', import.meta.url))

/**
 * Built-in degraded copy used when the file is absent or unreadable. It is
 * deliberately short, still names the model from the caller's state, and
 * contains no workspace-specific facts.
 */
export const FALLBACK_CHARTER = [
  '# 外部顾问使用章程（降级文案）',
  '',
  '你是执行主模型；外部顾问只提供按需第二意见，不接管任务，也不直接修改环境。先独立分析，再验证顾问的结论，最终责任仍在你。',
  '',
  '方案取舍、疑难定位、数学或算法推导、关键代码或设计的解读评审可以咨询；确定的小事不必转交。先用 `advisor_models` 查看模型（当前默认 `{{defaultModel}}`，可换）；挑必要材料，用 `context_excerpts` 给主模型自行选定的对话/代码片段，或用 `context_refs` 指定文件行，不要倾倒完整历史。同一主题用 `keep`，新主题用 `new` 或新 `contextKey`。换模型或 provider 会新建上下文并重建旧缓存，非必要不要切换。用 `mode`（解读/方案/推导/评审/补丁；补丁仅给建议，须由你核对落地）与 `effort` 指定任务类型和力度；`maxOutputChars` 是软限制。',
  '',
  '不把密钥、令牌、凭据、隐私或无关敏感内容交给顾问；引用读不到时不要绕过。用 `advisor_log`（引用 `advisor_ask` 的 `callId`）记录 purpose 与 adopted。只使用已配置套餐，不自动升级或购买；额度高时先保存关键结论。压缩保持 system 快照与近期轮次，但会重建被更新的历史后缀缓存。',
].join('\n')

export interface RenderedCharter {
  text: string
  template: string
  fallback: boolean
  sourcePath: string
}

export function charterFile(configPath: string, packageRoot = PACKAGE_ROOT, homeDir = homedir()): string {
  const expanded = expandHomePath(configPath, homeDir)
  return isAbsolute(expanded) ? resolve(expanded) : resolve(packageRoot, expanded)
}

/** Replace only the default model placeholder; the file itself stays model-agnostic. */
export function renderCharter(template: string, defaultModel: string, maxChars = CHARTER_MAX_CHARS): string {
  const shortModel = clipCodePoints(defaultModel.trim() || '未配置', 80)
  let rendered = template.replaceAll('{{defaultModel}}', shortModel)
  if (!template.includes('{{defaultModel}}')) {
    rendered += `\n\n顾问模型由 \`advisor_models\` 决定（当前默认 \`${shortModel}\`，可换）。`
  }
  if (codePointLength(rendered) > maxChars) rendered = clipCodePoints(rendered, maxChars)
  return rendered
}

export async function loadCharter(path: string, defaultModel: string): Promise<RenderedCharter> {
  let template: string
  let fallback = false
  try {
    template = await readFile(path, 'utf8')
    if (!template.trim()) {
      template = FALLBACK_CHARTER
      fallback = true
    }
  } catch {
    template = FALLBACK_CHARTER
    fallback = true
  }
  return { text: renderCharter(template, defaultModel), template, fallback, sourcePath: path }
}
