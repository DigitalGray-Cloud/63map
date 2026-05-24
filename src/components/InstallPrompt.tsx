import { useEffect, useState } from 'react'

export default function InstallPrompt() {
  const [prompt, setPrompt] = useState<Event & { prompt: () => void } | null>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault()
      setPrompt(e as Event & { prompt: () => void })
      setVisible(true)
    }
    window.addEventListener('beforeinstallprompt', handler)
    return () => window.removeEventListener('beforeinstallprompt', handler)
  }, [])

  if (!visible || !prompt) return null

  const install = () => {
    prompt.prompt()
    setVisible(false)
  }

  return (
    <div className="absolute bottom-20 left-3 right-3 z-50 flex items-center gap-3 rounded-2xl bg-gray-950 px-4 py-3 shadow-2xl ring-2 ring-white/10 animate-fade-up-in">
      <img src="/icon.png" alt="63맵" className="h-10 w-10 rounded-xl object-contain" />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-black text-white">63맵 앱 설치</p>
        <p className="text-xs text-gray-400">홈 화면에 추가하고 앱처럼 사용하세요</p>
      </div>
      <div className="flex gap-2">
        <button
          onClick={() => setVisible(false)}
          className="rounded-full px-3 py-1.5 text-xs text-gray-400 hover:text-white transition"
        >
          나중에
        </button>
        <button
          onClick={install}
          className="rounded-full bg-orange-500 px-4 py-1.5 text-xs font-black text-white hover:bg-orange-600 transition"
        >
          설치
        </button>
      </div>
    </div>
  )
}
