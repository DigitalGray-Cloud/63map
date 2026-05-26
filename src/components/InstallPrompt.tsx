import { useEffect, useState } from 'react'

type BeforeInstallPromptEvent = Event & { prompt: () => void }

export default function InstallPrompt() {
  const [prompt, setPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches
    if (isStandalone) return

    const dismissed = sessionStorage.getItem('shortcut-prompt-dismissed')
    const handler = (e: Event) => {
      e.preventDefault()
      setPrompt(e as BeforeInstallPromptEvent)
      if (!dismissed) setVisible(true)
    }

    window.addEventListener('beforeinstallprompt', handler)
    return () => window.removeEventListener('beforeinstallprompt', handler)
  }, [])

  if (!visible || !prompt) return null

  const addShortcut = () => {
    prompt.prompt()
    setVisible(false)
  }

  const dismiss = () => {
    sessionStorage.setItem('shortcut-prompt-dismissed', '1')
    setVisible(false)
  }

  return (
    <div className="absolute bottom-4 right-3 z-40 flex items-center gap-1.5 rounded-full bg-white px-2 py-1.5 shadow-xl ring-1 ring-gray-200 max-sm:bottom-16">
      <button
        type="button"
        onClick={addShortcut}
        className="flex h-8 items-center gap-1.5 rounded-full bg-gray-950 px-3 text-[11px] font-black text-white transition hover:bg-gray-800 active:scale-95"
        aria-label="홈 화면 바로가기 추가"
      >
        <span className="text-sm leading-none" aria-hidden="true">+</span>
        <span>바로가기 추가</span>
      </button>
      <button
        type="button"
        onClick={dismiss}
        className="flex h-8 w-8 items-center justify-center rounded-full text-gray-400 transition hover:bg-gray-100 hover:text-gray-700"
        aria-label="바로가기 안내 닫기"
      >
        <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M6 6l12 12" />
          <path d="M18 6L6 18" />
        </svg>
      </button>
    </div>
  )
}
