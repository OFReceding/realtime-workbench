import { useEffect, useRef } from 'react'
import CustomAssistantPanel from '@/components/CustomAssistantPanel'
import { api, getErrorMessage } from '@/lib/api'
import { useInterviewStore } from '@/stores/configStore'
import { useCustomAssistantStore } from '@/stores/customAssistantStore'

export default function AssistantWorkspacePanel() {
  const config = useInterviewStore((s) => s.config)
  const setConfig = useInterviewStore((s) => s.setConfig)
  const setToastMessage = useInterviewStore((s) => s.setToastMessage)
  const answerProfile = useCustomAssistantStore((s) => s.answerProfile)
  const migrationStartedRef = useRef(false)
  const examSyncChainRef = useRef<Promise<unknown>>(Promise.resolve())

  useEffect(() => {
    if (!config) return

    // “题目解答”是回答策略的一部分。旧的 written_exam_mode 只作为
    // 后端兼容字段，由当前策略单向同步，不能再反向覆盖用户选中的策略。
    const shouldUseExamPrompt = answerProfile === 'exam'
    let nextConfig = config
    if ((config.written_exam_mode === true) !== shouldUseExamPrompt) {
      nextConfig = { ...nextConfig, written_exam_mode: shouldUseExamPrompt }
      examSyncChainRef.current = examSyncChainRef.current
        .catch(() => undefined)
        .then(() => api.updateConfig({ written_exam_mode: shouldUseExamPrompt }))
        .catch((error) => {
          setToastMessage(getErrorMessage(error, '题目解答策略同步失败'))
        })
    }

    if (config.assistant_mode !== 'custom' && !migrationStartedRef.current) {
      migrationStartedRef.current = true
      nextConfig = { ...nextConfig, assistant_mode: 'custom' }
      void api.updateConfig({ assistant_mode: 'custom' }).catch((error) => {
        setToastMessage(getErrorMessage(error, '统一工作台初始化失败'))
      })
    }

    if (nextConfig !== config) setConfig(nextConfig)
  }, [answerProfile, config, setConfig, setToastMessage])

  return <CustomAssistantPanel />
}
