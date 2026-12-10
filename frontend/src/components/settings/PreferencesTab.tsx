import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  AlignVerticalSpaceAround,
  BookOpen,
  Keyboard,
  LayoutGrid,
  Monitor,
  Palette,
} from 'lucide-react'
import { useInterviewStore } from '@/stores/configStore'
import { useUiPrefsStore } from '@/stores/uiPrefsStore'
import { updateConfigAndRefresh } from '@/lib/configSync'
import { COLOR_SCHEME_OPTIONS } from '@/lib/colorScheme'
import {
  Field,
  SaveStateBadge,
  matchSettingsSearch,
  useAutoSaveSetting,
  useSettingsSearch,
} from './shared'
import QuickPromptsEditor from './QuickPromptsEditor'
import GlobalShortcutsEditor from './GlobalShortcutsEditor'

function Collapsible({
  title,
  searchTitle,
  icon,
  keywords,
  children,
}: {
  title: React.ReactNode
  searchTitle?: string
  icon?: React.ReactNode
  keywords?: string
  children: React.ReactNode
}) {
  const query = useSettingsSearch()
  const titleText = searchTitle ?? (typeof title === 'string' ? title : '')
  if (!matchSettingsSearch(titleText, keywords, query)) return null

  return (
    <section
      className="overflow-hidden rounded-xl border border-bg-hover/60 bg-bg-primary/35"
      data-search-title={titleText}
    >
      <div className="flex items-center gap-2 px-4 py-3">
        {icon && <span className="flex-shrink-0 text-text-muted">{icon}</span>}
        <span className="text-sm font-semibold text-text-primary">{title}</span>
      </div>
      <div className="space-y-3 border-t border-bg-hover/50 px-4 pb-4">{children}</div>
    </section>
  )
}

function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean
  onChange: (value: boolean) => void
  label: string
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="h-4 w-4 rounded border-bg-hover bg-bg-tertiary text-accent-blue focus:ring-accent-blue focus:ring-offset-0"
      />
      <span className="text-xs text-text-secondary">{label}</span>
    </label>
  )
}

function NumberInput({
  value,
  min,
  max,
  step,
  onCommit,
  className,
}: {
  value: number
  min: number
  max: number
  step?: number
  onCommit: (value: number, immediate: boolean) => void
  className?: string
}) {
  const [text, setText] = useState(String(value))
  const [focused, setFocused] = useState(false)

  useEffect(() => {
    if (!focused) setText(String(value))
  }, [focused, value])

  const clamp = (next: number) => Math.max(min, Math.min(max, next))

  return (
    <input
      type="number"
      min={min}
      max={max}
      step={step}
      value={text}
      onFocus={() => setFocused(true)}
      onChange={(event) => {
        const raw = event.target.value
        setText(raw)
        if (!raw.trim()) return
        const next = Number(raw)
        if (!Number.isFinite(next) || next < min || next > max) return
        onCommit(next, false)
      }}
      onBlur={() => {
        setFocused(false)
        const parsed = Number(text)
        const next = text.trim() && Number.isFinite(parsed) ? clamp(parsed) : value
        setText(String(next))
        if (next !== value) onCommit(next, true)
      }}
      className={className}
    />
  )
}

export default function PreferencesTab({ variant }: { variant: 'kb' | 'appearance' }) {
  const config = useInterviewStore((state) => state.config)
  const platformInfo = useInterviewStore((state) => state.platformInfo)
  const colorScheme = useUiPrefsStore((state) => state.colorScheme)
  const setColorScheme = useUiPrefsStore((state) => state.setColorScheme)
  const answerPanelLayout = useUiPrefsStore((state) => state.answerPanelLayout)
  const setAnswerPanelLayout = useUiPrefsStore((state) => state.setAnswerPanelLayout)
  const overlayEnabled = useUiPrefsStore((state) => state.interviewOverlayEnabled)
  const overlayOpacity = useUiPrefsStore((state) => state.interviewOverlayOpacity)
  const overlayFontSize = useUiPrefsStore((state) => state.interviewOverlayFontSize)
  const overlayFontColor = useUiPrefsStore((state) => state.interviewOverlayFontColor)
  const overlayShowBg = useUiPrefsStore((state) => state.interviewOverlayShowBg)
  const setOverlayEnabled = useUiPrefsStore((state) => state.setInterviewOverlayEnabled)
  const setOverlayOpacity = useUiPrefsStore((state) => state.setInterviewOverlayOpacity)
  const setOverlayFontSize = useUiPrefsStore((state) => state.setInterviewOverlayFontSize)
  const setOverlayFontColor = useUiPrefsStore((state) => state.setInterviewOverlayFontColor)
  const setOverlayShowBg = useUiPrefsStore((state) => state.setInterviewOverlayShowBg)
  const [kbTopK, setKbTopK] = useState(4)
  const [kbDeadlineMs, setKbDeadlineMs] = useState(150)
  const [kbAsrDeadlineMs, setKbAsrDeadlineMs] = useState(80)
  const autoSave = useAutoSaveSetting<Record<string, unknown>>(updateConfigAndRefresh)

  useEffect(() => {
    if (autoSave.state === 'saving') return
    if (config?.kb_top_k != null) setKbTopK(config.kb_top_k)
    if (config?.kb_deadline_ms != null) setKbDeadlineMs(config.kb_deadline_ms)
    if (config?.kb_asr_deadline_ms != null) setKbAsrDeadlineMs(config.kb_asr_deadline_ms)
  }, [
    autoSave.state,
    config?.kb_asr_deadline_ms,
    config?.kb_deadline_ms,
    config?.kb_top_k,
  ])

  const searchQuery = useSettingsSearch()

  return (
    <div
      className="space-y-5 p-5 pb-8"
      data-in-search={searchQuery.trim() ? '1' : undefined}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-bg-hover/60 bg-bg-primary/35 px-4 py-3">
        <div>
          <p className="text-sm font-semibold text-text-primary">
            {variant === 'appearance' ? '外观与快捷操作' : '本地知识库'}
          </p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-text-muted">
            {variant === 'appearance'
              ? '主题、悬浮窗和快捷词在这里统一管理。'
              : '回答时可按需检索本地资料。'}
          </p>
        </div>
        {variant === 'kb' && (
          <SaveStateBadge mode="auto" state={autoSave.state} error={autoSave.error} />
        )}
      </div>

      {platformInfo?.needs_virtual_device && (
        <div className="space-y-2 rounded-lg border border-accent-amber/30 bg-accent-amber/10 p-3 text-xs">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0 text-accent-amber" />
            <div className="whitespace-pre-line text-text-secondary">
              {platformInfo.instructions}
            </div>
          </div>
        </div>
      )}

      {variant === 'kb' && (
        <Collapsible
          title="检索与引用"
          icon={<BookOpen className="h-3.5 w-3.5" />}
          keywords="kb knowledge base 笔记 参考 rag retrieval 引用"
        >
          <Field label="回答时检索知识库">
            <Toggle
              checked={config?.kb_enabled ?? false}
              onChange={async (enabled) => {
                try {
                  await autoSave.saveNow({ kb_enabled: enabled })
                  useInterviewStore
                    .getState()
                    .setToastMessage(enabled ? '已开启知识库' : '已关闭知识库')
                } catch (error) {
                  useInterviewStore
                    .getState()
                    .setToastMessage(error instanceof Error ? error.message : '保存失败')
                }
              }}
              label={config?.kb_enabled ? '已开启' : '已关闭'}
            />
          </Field>
          <Field label={`每次引用 ${kbTopK} 条`}>
            <NumberInput
              value={kbTopK}
              min={1}
              max={20}
              onCommit={(value, immediate) => {
                setKbTopK(value)
                if (immediate) void autoSave.flush({ kb_top_k: value })
                else autoSave.saveDebounced({ kb_top_k: value })
              }}
              className="w-full max-w-[120px] rounded-lg border border-bg-hover bg-bg-tertiary px-3 py-2 text-sm text-text-primary"
            />
          </Field>
          <details className="rounded-lg border border-bg-hover/60 bg-bg-tertiary/20 px-3 py-2">
            <summary className="cursor-pointer text-xs font-medium text-text-secondary">
              检索超时
            </summary>
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              <Field label={`手动提问 ${kbDeadlineMs} ms`}>
                <NumberInput
                  value={kbDeadlineMs}
                  min={20}
                  max={2000}
                  step={10}
                  onCommit={(value, immediate) => {
                    setKbDeadlineMs(value)
                    if (immediate) void autoSave.flush({ kb_deadline_ms: value })
                    else autoSave.saveDebounced({ kb_deadline_ms: value })
                  }}
                  className="w-full max-w-[120px] rounded-lg border border-bg-hover bg-bg-tertiary px-3 py-2 text-sm text-text-primary"
                />
              </Field>
              <Field label={`实时语音 ${kbAsrDeadlineMs} ms`}>
                <NumberInput
                  value={kbAsrDeadlineMs}
                  min={20}
                  max={1000}
                  step={10}
                  onCommit={(value, immediate) => {
                    setKbAsrDeadlineMs(value)
                    if (immediate) void autoSave.flush({ kb_asr_deadline_ms: value })
                    else autoSave.saveDebounced({ kb_asr_deadline_ms: value })
                  }}
                  className="w-full max-w-[120px] rounded-lg border border-bg-hover bg-bg-tertiary px-3 py-2 text-sm text-text-primary"
                />
              </Field>
            </div>
          </details>
        </Collapsible>
      )}

      {variant === 'appearance' && (
        <>
          <Collapsible
            title="主题"
            icon={<Palette className="h-3.5 w-3.5" />}
            keywords="主题 配色 颜色 字体 theme color scheme font"
          >
            <div className="grid grid-cols-1 gap-1.5">
              {COLOR_SCHEME_OPTIONS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => {
                    setColorScheme(option.id)
                    useInterviewStore
                      .getState()
                      .setToastMessage(`已切换为 ${option.label}`)
                  }}
                  className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left transition-all ${
                    colorScheme === option.id
                      ? 'border-accent-blue bg-accent-blue/10 ring-1 ring-accent-blue/30'
                      : 'border-bg-hover bg-bg-tertiary/30 hover:border-bg-hover'
                  }`}
                >
                  <Palette className="h-3 w-3 flex-shrink-0 text-accent-blue" />
                  <span className="text-xs font-medium text-text-primary">{option.label}</span>
                  <span className="ml-auto text-[10px] text-text-muted">{option.hint}</span>
                </button>
              ))}
            </div>
          </Collapsible>

          <Collapsible
            title="悬浮窗"
            icon={<Monitor className="h-3.5 w-3.5" />}
            keywords="overlay 悬浮窗 浮窗 透明 不透明度 字号 字体颜色"
          >
            <button
              type="button"
              onClick={() => setOverlayEnabled(!overlayEnabled)}
              className={`flex w-full items-center justify-between rounded-xl border px-3 py-3 text-left transition-colors ${
                overlayEnabled
                  ? 'border-accent-blue bg-accent-blue/10'
                  : 'border-bg-hover bg-bg-tertiary/25 hover:border-bg-hover'
              }`}
            >
              <span>
                <span className="block text-sm font-semibold text-text-primary">双栏实时悬浮窗</span>
                <span className="mt-0.5 block text-xs text-text-muted">
                  左侧转写与逐段结果，右侧回答与临时提问
                </span>
              </span>
              <span className={`text-xs font-semibold ${overlayEnabled ? 'text-accent-blue' : 'text-text-muted'}`}>
                {overlayEnabled ? '已开启' : '已关闭'}
              </span>
            </button>

            {overlayEnabled && (
              <>
                <Field label="背景">
                  <div className="grid grid-cols-2 gap-2">
                    {([
                      { showBg: false, label: '高透明' },
                      { showBg: true, label: '柔和深色' },
                    ]).map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => setOverlayShowBg(item.showBg)}
                        className={`rounded-lg border px-3 py-2 text-xs transition-colors ${
                          overlayShowBg === item.showBg
                            ? 'border-accent-blue bg-accent-blue/10 text-accent-blue'
                            : 'border-bg-hover bg-bg-tertiary/30 text-text-secondary'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </Field>
                <Field label={`不透明度 ${Math.round(overlayOpacity * 100)}%`}>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    value={Math.round(overlayOpacity * 100)}
                    onChange={(event) => setOverlayOpacity(Number(event.target.value) / 100)}
                    className="w-full max-w-[240px]"
                  />
                </Field>
                <Field label={`字号 ${overlayFontSize}px`}>
                  <input
                    type="range"
                    min={10}
                    max={48}
                    value={overlayFontSize}
                    onChange={(event) => setOverlayFontSize(Number(event.target.value))}
                    className="w-full max-w-[240px]"
                  />
                </Field>
                <Field label="字体颜色">
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={overlayFontColor}
                      onChange={(event) => setOverlayFontColor(event.target.value)}
                      className="h-7 w-7 cursor-pointer rounded border border-bg-hover bg-transparent p-0"
                    />
                    <span className="font-mono text-[10px] text-text-muted">{overlayFontColor}</span>
                  </div>
                </Field>
              </>
            )}
          </Collapsible>

          <Collapsible
            title="回答显示"
            icon={<LayoutGrid className="h-3.5 w-3.5" />}
            keywords="布局 卡片 流式 滚动 layout card stream"
          >
            <div className="grid grid-cols-2 gap-2">
              {([
                {
                  key: 'cards' as const,
                  icon: LayoutGrid,
                  label: '卡片',
                  hint: '按回答分块查看',
                },
                {
                  key: 'stream' as const,
                  icon: AlignVerticalSpaceAround,
                  label: '连续',
                  hint: '连续阅读完整内容',
                },
              ]).map(({ key, icon: Icon, label, hint }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setAnswerPanelLayout(key)}
                  className={`rounded-xl border px-3 py-2.5 text-left transition-all ${
                    answerPanelLayout === key
                      ? 'border-accent-blue bg-accent-blue/10'
                      : 'border-bg-hover bg-bg-tertiary/30 hover:border-bg-hover'
                  }`}
                >
                  <Icon
                    className={`mb-1.5 h-4 w-4 ${
                      answerPanelLayout === key ? 'text-accent-blue' : 'text-text-muted'
                    }`}
                  />
                  <span className="block text-xs font-semibold text-text-primary">{label}</span>
                  <span className="mt-0.5 block text-[10px] text-text-muted">{hint}</span>
                </button>
              ))}
            </div>
          </Collapsible>

          <Collapsible
            title="快捷提示词"
            icon={<Keyboard className="h-3.5 w-3.5" />}
            keywords="quick prompt 快捷词 模板 chip"
          >
            <QuickPromptsEditor />
          </Collapsible>

          <Collapsible
            title="键盘快捷键"
            icon={<Keyboard className="h-3.5 w-3.5" />}
            keywords="hotkey shortcut 快捷键 alt ctrl cmd shift 截图"
          >
            <GlobalShortcutsEditor />
          </Collapsible>
        </>
      )}
    </div>
  )
}
