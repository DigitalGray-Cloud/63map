import { useEffect, useState } from 'react'

const APK_URL = 'https://github.com/DigitalGray-Cloud/63map/releases/download/apk-latest/app-release.apk'

type Map63Window = Window & {
  Map63App?: { openUpdate?: (url: string) => void }
}

export default function ApkUpdatePrompt() {
  const [show, setShow] = useState(false)

  const startUpdate = () => {
    setShow(false)
    const appBridge = (window as Map63Window).Map63App
    if (appBridge?.openUpdate) {
      appBridge.openUpdate(APK_URL)
      return
    }
    if (navigator.userAgent.includes('Map63App/')) {
      window.location.href = APK_URL
      return
    }
    const opened = window.open(APK_URL, '_blank', 'noopener,noreferrer')
    if (!opened) window.location.href = APK_URL
  }

  useEffect(() => {
    const match = navigator.userAgent.match(/Map63App\/(\d+)/)
    if (!match) return
    const installedVersion = parseInt(match[1])

    fetch('/apk-version.json')
      .then(r => r.json())
      .then(({ version }: { version: number }) => {
        if (version > installedVersion) setShow(true)
      })
      .catch(() => {})
  }, [])

  if (!show) return null

  return (
    <div className="absolute bottom-20 left-3 right-3 z-50 flex items-center gap-3 rounded-2xl bg-gray-950 px-4 py-3 shadow-2xl ring-2 ring-orange-500/40 animate-fade-up-in">
      <img src="/icon.png" alt="63맵" className="h-10 w-10 rounded-xl object-contain" />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-black text-white">업데이트 있음</p>
        <p className="text-xs text-gray-400">새 버전의 63맵 앱을 다운로드하세요</p>
      </div>
      <div className="flex gap-2">
        <button
          onClick={() => setShow(false)}
          className="rounded-full px-3 py-1.5 text-xs text-gray-400 hover:text-white transition"
        >
          나중에
        </button>
        <button
          type="button"
          onClick={startUpdate}
          className="rounded-full bg-orange-500 px-4 py-1.5 text-xs font-black text-white hover:bg-orange-600 transition"
        >
          업데이트
        </button>
      </div>
    </div>
  )
}
