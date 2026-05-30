import { useEffect, useMemo, useState } from 'react'
import {
  addDoc,
  arrayUnion,
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  type Timestamp,
} from 'firebase/firestore'
import { db } from '../firebase'

const MASTER_CODE = import.meta.env.VITE_MASTER_CODE ?? ''

const NICKNAME_WORDS = [
  '익명',
  '지나가던 사람',
  '나그네',
  '행인',
  '아무개',
  '홍길동',
  '김철수',
  '김영희',
  '사용자',
  'Guest',
  '무명',
  '이름없음',
  '직박구리',
  '한화인',
  '자유인',
  '점심탐험가',
  '63층손님',
  '여의도러',
  '지도요정',
  '오늘뭐먹지',
  '익명의미식가',
  '퇴근희망자',
]


function fallbackNickname() {
  return NICKNAME_WORDS[Math.floor(Math.random() * NICKNAME_WORDS.length)]
}

function splitNickname(name: string) {
  const trimmed = name.trim()
  const matched = [...NICKNAME_WORDS]
    .sort((a, b) => b.length - a.length)
    .find(word => trimmed === word || trimmed.startsWith(word) && /^\d+$/.test(trimmed.slice(word.length)))
  if (!matched) return { base: trimmed, suffix: 0, isCandidate: false }
  const rest = trimmed.slice(matched.length)
  return { base: matched, suffix: rest ? Number(rest) : 0, isCandidate: true }
}

function baseNickname(name: string) {
  const { base, isCandidate } = splitNickname(name)
  return isCandidate ? base : ''
}

function displayNickname(name: string) {
  const { base, suffix, isCandidate } = splitNickname(name)
  if (!isCandidate) return ''
  if (suffix >= 10) return base
  return name.trim()
}

async function nextNickname() {
  const cursorRef = doc(db, 'app_state', 'opinionNicknameRotation')
  try {
    return await runTransaction(db, async transaction => {
      const snap = await transaction.get(cursorRef)
      const cursor = snap.exists() ? Number(snap.data().cursor ?? 0) : 0
      const name = NICKNAME_WORDS[cursor % NICKNAME_WORDS.length]
      transaction.set(cursorRef, {
        cursor: cursor + 1,
        candidates: NICKNAME_WORDS,
        updatedAt: serverTimestamp(),
      }, { merge: true })
      return name
    })
  } catch {
    return fallbackNickname()
  }
}

async function sha256(text: string): Promise<string> {
  const buffer = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(buffer)).map(b => b.toString(16).padStart(2, '0')).join('')
}

async function canEdit(input: string, saved: string, isHashed: boolean): Promise<boolean> {
  if (MASTER_CODE && input === MASTER_CODE) return true
  if (isHashed) {
    const hashed = await sha256(input)
    return hashed === saved
  }
  return input === saved
}

type Opinion = {
  id: string
  name: string
  content: string
  password: string
  hashed?: boolean
  createdAt?: Timestamp
  updatedAt?: Timestamp
  isDeleted?: boolean
  deletedAt?: Timestamp
  editHistory?: Array<{ content: string; editedAt: string }>
}

type Comment = {
  id: string
  name: string
  content: string
  password: string
  hashed?: boolean
  createdAt?: Timestamp
  isDeleted?: boolean
  deletedAt?: Timestamp
}

type CommentState = {
  comments: Comment[]
  name: string
  content: string
  password: string
  open: boolean
}

function formatTime(value?: Timestamp) {
  if (!value) return ''
  return value.toDate().toLocaleString('ko-KR', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

type Props = {
  mobileInline?: boolean
}

export default function OpinionBoard({ mobileInline = false }: Props) {
  const [open, setOpen] = useState(false)
  const [opinions, setOpinions] = useState<Opinion[]>([])
  const [name, setName] = useState('')
  const [content, setContent] = useState('')
  const [password, setPassword] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingContent, setEditingContent] = useState('')
  const [editPassword, setEditPassword] = useState('')
  const [editError, setEditError] = useState(false)
  const [commentsByOpinion, setCommentsByOpinion] = useState<Record<string, CommentState>>({})

  const [deletingOpinionId, setDeletingOpinionId] = useState<string | null>(null)
  const [deleteOpinionPw, setDeleteOpinionPw] = useState('')
  const [deleteOpinionError, setDeleteOpinionError] = useState(false)
  const [deletingCommentKey, setDeletingCommentKey] = useState<string | null>(null)
  const [deleteCommentPw, setDeleteCommentPw] = useState('')
  const [deleteCommentError, setDeleteCommentError] = useState(false)


  useEffect(() => {
    const q = query(collection(db, 'opinions'), orderBy('createdAt', 'desc'))
    return onSnapshot(q, snap => {
      setOpinions(snap.docs.map(item => ({ id: item.id, ...item.data() } as Opinion)).filter(item => !item.isDeleted))
    })
  }, [])


  useEffect(() => {
    const unsubs = opinions.map(opinion => {
      const commentsRef = collection(db, 'opinions', opinion.id, 'comments')
      const q = query(commentsRef, orderBy('createdAt', 'asc'))
      return onSnapshot(q, snap => {
        setCommentsByOpinion(prev => {
          const current = prev[opinion.id]
          const comments = snap.docs.map(item => ({ id: item.id, ...item.data() } as Comment)).filter(item => !item.isDeleted)
          return {
            ...prev,
            [opinion.id]: {
              comments,
              name: current?.name || '',
              content: current?.content || '',
              password: current?.password || '',
              open: current?.open ?? false,
            },
          }
        })
      })
    })
    return () => { unsubs.forEach(unsub => unsub()) }
  }, [opinions])

  const opinionCountLabel = useMemo(() => `${opinions.length}개 의견`, [opinions.length])

  const nextSequencedNickname = (baseName: string) => {
    const base = baseNickname(baseName)
    if (!base) return ''
    let maxSuffix = 0
    const collect = (savedName: string) => {
      const { base: savedBase, suffix } = splitNickname(savedName)
      if (savedBase !== base) return
      // suffix === 0 means bare name saved (legacy), treat as 1
      maxSuffix = Math.max(maxSuffix, suffix >= 10 ? 1 : suffix === 0 ? 1 : suffix)
    }
    opinions.forEach(opinion => collect(opinion.name))
    Object.values(commentsByOpinion).forEach(state => {
      state.comments.forEach(comment => collect(comment.name))
    })
    if (maxSuffix === 0) return base
    return `${base}${maxSuffix + 1}`
  }

  useEffect(() => {
    if (name.trim()) return
    let canceled = false
    nextNickname().then(next => {
      if (!canceled) setName(baseNickname(next))
    })
    return () => { canceled = true }
  }, [name])

  useEffect(() => {
    const { base, suffix, isCandidate } = splitNickname(name)
    if (!name.trim()) return
    if (!isCandidate) setName('')
    else if (suffix || base !== name) setName(base)
  }, [name])

  const resetForm = async () => {
    setName(baseNickname(await nextNickname()))
    setContent('')
    setPassword('')
  }

  const submitOpinion = async () => {
    const trimmedContent = content.trim()
    const selectedName = baseNickname(name.trim()) || baseNickname(await nextNickname())
    const trimmedName = nextSequencedNickname(selectedName)
    if (!trimmedContent || !trimmedName || password.length < 1) return
    const hashedPw = await sha256(password)
    await addDoc(collection(db, 'opinions'), {
      name: trimmedName,
      content: trimmedContent,
      password: hashedPw,
      hashed: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      isDeleted: false,
      editHistory: [],
    })
    await resetForm()
  }

  const initDeleteOpinion = (opinionId: string) => {
    setDeletingOpinionId(opinionId)
    setDeleteOpinionPw('')
    setDeleteOpinionError(false)
  }

  const cancelDeleteOpinion = () => {
    setDeletingOpinionId(null)
    setDeleteOpinionPw('')
    setDeleteOpinionError(false)
  }

  const confirmDeleteOpinion = async (opinion: Opinion) => {
    const isMaster = MASTER_CODE && deleteOpinionPw === MASTER_CODE
    const ok = await canEdit(deleteOpinionPw, opinion.password, opinion.hashed ?? false)
    if (!ok) { setDeleteOpinionError(true); return }
    await updateDoc(doc(db, 'opinions', opinion.id), {
      isDeleted: true,
      deletedAt: serverTimestamp(),
      deletedByMaster: isMaster,
    })
    cancelDeleteOpinion()
  }

  const startEdit = (opinion: Opinion) => {
    setEditingId(opinion.id)
    setEditingContent(opinion.content)
    setEditPassword('')
    setEditError(false)
  }

  const saveEdit = async (opinion: Opinion) => {
    const isMaster = MASTER_CODE && editPassword === MASTER_CODE
    const ok = await canEdit(editPassword, opinion.password, opinion.hashed ?? false)
    if (!ok) { setEditError(true); return }
    if (!editingContent.trim()) return
    await updateDoc(doc(db, 'opinions', opinion.id), {
      content: editingContent.trim(),
      updatedAt: serverTimestamp(),
      editedByMaster: isMaster,
      editHistory: arrayUnion({ content: opinion.content, editedAt: new Date().toISOString() }),
    })
    setEditingId(null)
    setEditingContent('')
    setEditPassword('')
    setEditError(false)
  }

  const updateCommentState = (opinionId: string, patch: Partial<CommentState>) => {
    setCommentsByOpinion(prev => ({
      ...prev,
      [opinionId]: {
        comments: prev[opinionId]?.comments ?? [],
        name: prev[opinionId]?.name ?? '',
        content: prev[opinionId]?.content ?? '',
        password: prev[opinionId]?.password ?? '',
        open: prev[opinionId]?.open ?? false,
        ...patch,
      },
    }))
  }

  const submitComment = async (opinionId: string) => {
    const state = commentsByOpinion[opinionId]
    const selectedName = baseNickname(state?.name.trim() || '') || baseNickname(await nextNickname())
    const commentName = nextSequencedNickname(selectedName)
    if (!state?.content.trim() || !commentName || state.password.length < 1) return
    const hashedPw = await sha256(state.password)
    await addDoc(collection(db, 'opinions', opinionId, 'comments'), {
      name: commentName,
      content: state.content.trim(),
      password: hashedPw,
      hashed: true,
      createdAt: serverTimestamp(),
      isDeleted: false,
    })
    updateCommentState(opinionId, {
      content: '',
      password: '',
      name: baseNickname(await nextNickname()),
    })
  }

  const toggleCommentInput = async (opinionId: string) => {
    const state = commentsByOpinion[opinionId]
    if (state?.open) {
      updateCommentState(opinionId, { open: false })
      return
    }
    updateCommentState(opinionId, {
      open: true,
      name: baseNickname(state?.name || '') || baseNickname(await nextNickname()),
    })
  }

  const initDeleteComment = (opinionId: string, commentId: string) => {
    setDeletingCommentKey(`${opinionId}__${commentId}`)
    setDeleteCommentPw('')
    setDeleteCommentError(false)
  }

  const cancelDeleteComment = () => {
    setDeletingCommentKey(null)
    setDeleteCommentPw('')
    setDeleteCommentError(false)
  }

  const confirmDeleteComment = async (opinionId: string, comment: Comment) => {
    const isMaster = MASTER_CODE && deleteCommentPw === MASTER_CODE
    const ok = await canEdit(deleteCommentPw, comment.password, comment.hashed ?? false)
    if (!ok) { setDeleteCommentError(true); return }
    await updateDoc(doc(db, 'opinions', opinionId, 'comments', comment.id), {
      isDeleted: true,
      deletedAt: serverTimestamp(),
      deletedByMaster: isMaster,
    })
    cancelDeleteComment()
  }

  return (
    <div className={mobileInline ? "relative z-0 flex w-full flex-col items-stretch gap-2 pointer-events-auto" : "absolute right-4 top-32 z-30 flex flex-col items-end gap-2 pointer-events-none max-sm:hidden"}>
      {!mobileInline && (
      <button
        type="button"
        onClick={() => setOpen(value => !value)}
        className="pointer-events-auto flex min-h-12 w-36 items-center justify-center gap-2 rounded-full bg-teal-600 px-4 py-2 text-white shadow-xl shadow-teal-600/25 ring-4 ring-white/80 transition hover:bg-teal-700 active:scale-95 max-sm:w-36"
        aria-label="자유 의견"
        title="자유 의견"
      >
        <span className="text-lg" aria-hidden="true">💬</span>
        <span className="whitespace-nowrap text-sm font-black leading-4">자유 의견</span>
      </button>
      )}

      {(open || mobileInline) && (
        <section className={mobileInline ? "pointer-events-auto relative flex max-h-[42dvh] w-full flex-col overflow-hidden rounded-xl border border-teal-100 bg-white shadow-lg" : "pointer-events-auto relative flex max-h-[calc(100vh-9.5rem)] w-96 flex-col overflow-hidden rounded-2xl border border-teal-100 bg-white shadow-2xl"}>
          <div className="border-b border-gray-100 px-2.5 py-1.5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold text-teal-600">로그인 없이 작성</p>
                <h2 className="text-sm font-bold text-gray-950">자유 의견</h2>
              </div>
              <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-teal-700">{opinionCountLabel}</span>
            </div>
          </div>

          <div className="space-y-1.5 overflow-y-auto overflow-x-hidden px-2.5 py-1.5">
            <div className="space-y-1 rounded-xl border border-gray-100 bg-gray-50 p-1.5">
              <div className={mobileInline ? "grid grid-cols-[minmax(104px,1fr)_82px_60px] gap-1" : "grid grid-cols-[92px_78px_1fr_48px] gap-1"}>
                <input
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="이름"
                  className="h-7 rounded-md border border-gray-200 bg-white px-1.5 text-[10px] font-medium outline-none focus:border-teal-500"
                />
                <input
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="비밀번호"
                  type="password"
                  className="h-7 rounded-md border border-gray-200 bg-white px-1.5 text-[10px] font-medium outline-none focus:border-teal-500"
                />
                <input
                  value={content}
                  onChange={e => setContent(e.target.value)}
                  placeholder="내용"
                  className={mobileInline ? "col-span-2 h-7 rounded-md border border-gray-200 bg-white px-1.5 text-[10px] outline-none focus:border-teal-500" : "h-7 rounded-md border border-gray-200 bg-white px-1.5 text-[10px] outline-none focus:border-teal-500"}
                />
                <button
                  type="button"
                  onClick={submitOpinion}
                  disabled={!content.trim() || password.length < 1}
                  className="h-7 min-w-[60px] whitespace-nowrap rounded-md bg-teal-600 px-2 text-[10px] font-bold text-white transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:bg-gray-300"
                >
                  저장
                </button>
              </div>
            </div>

            <div className="space-y-1">
              {opinions.length === 0 && (
                <div className="rounded border border-gray-100 bg-white px-2 py-1.5 text-center text-[10px] text-gray-500">첫 의견을 남겨주세요.</div>
              )}
              {opinions.map((opinion, index) => {
                const state = commentsByOpinion[opinion.id]
                return (
                  <article key={opinion.id} className="border-b border-gray-100 bg-white px-1 py-1 last:border-b-0">
                    {editingId === opinion.id ? (
                      <div className="space-y-1">
                        <textarea value={editingContent} onChange={e => setEditingContent(e.target.value)} rows={2} className="w-full resize-none rounded border border-gray-200 px-2 py-1 text-[11px] leading-4 outline-none focus:border-teal-500" />
                        <div className="grid grid-cols-[1fr_42px_42px] gap-1">
                          <input
                            value={editPassword}
                            onChange={e => { setEditPassword(e.target.value); setEditError(false) }}
                            type="password"
                            placeholder="비밀번호/마스터"
                            className={`h-7 rounded border px-2 text-[11px] outline-none ${editError ? 'border-red-400 bg-red-50' : 'border-gray-200 focus:border-teal-500'}`}
                          />
                          <button type="button" onClick={() => saveEdit(opinion)} className="h-7 rounded bg-teal-600 text-[11px] font-bold text-white">저장</button>
                          <button type="button" onClick={() => { setEditingId(null); setEditError(false) }} className="h-7 rounded bg-gray-100 text-[11px] font-bold text-gray-600">취소</button>
                        </div>
                        {editError && <p className="text-[10px] text-red-500">비밀번호가 맞지 않습니다.</p>}
                      </div>
                    ) : (
                      <>
                        <div className="grid grid-cols-[14px_88px_1fr] items-start gap-1 text-[10px] leading-4 text-gray-700 max-sm:grid-cols-[14px_76px_1fr]">
                          <span className="font-semibold text-gray-400">{index + 1}.</span>
                          <span className="min-w-0 whitespace-normal break-words font-bold text-gray-900">{displayNickname(opinion.name)}</span>
                          <p className="min-w-0 whitespace-pre-wrap break-words text-gray-700">{opinion.content}</p>
                        </div>
                        <div className="ml-[103px] max-sm:ml-[91px] mt-0.5 flex items-center gap-1 text-[8px] leading-3 text-gray-400">
                          <span>{formatTime(opinion.createdAt)}</span>
                          <button type="button" onClick={() => startEdit(opinion)} className="font-bold text-gray-500">수정</button>
                          <button type="button" onClick={() => initDeleteOpinion(opinion.id)} className="font-bold text-red-500">삭제</button>
                        </div>

                        {deletingOpinionId === opinion.id && (
                          <div className="ml-[103px] max-sm:ml-[91px] mt-1 rounded-lg border border-red-100 bg-red-50 p-1.5">
                            <p className="mb-1 text-[10px] text-red-600">삭제 확인 — 비밀번호를 입력하세요</p>
                            <div className="flex items-center gap-1">
                              <input
                                value={deleteOpinionPw}
                                onChange={e => { setDeleteOpinionPw(e.target.value); setDeleteOpinionError(false) }}
                                type="password"
                                placeholder="비밀번호"
                                autoFocus
                                className={`h-6 flex-1 rounded border px-1.5 text-[10px] outline-none ${deleteOpinionError ? 'border-red-400 bg-white' : 'border-red-200 bg-white focus:border-red-400'}`}
                              />
                              <button
                                type="button"
                                onClick={() => confirmDeleteOpinion(opinion)}
                                className="h-6 rounded bg-red-500 px-2 text-[10px] font-bold text-white hover:bg-red-600"
                              >
                                삭제
                              </button>
                              <button
                                type="button"
                                onClick={cancelDeleteOpinion}
                                className="h-6 rounded bg-gray-100 px-2 text-[10px] font-bold text-gray-600"
                              >
                                취소
                              </button>
                            </div>
                            {deleteOpinionError && <p className="mt-0.5 text-[10px] text-red-500">비밀번호가 맞지 않습니다.</p>}
                          </div>
                        )}

                        <div className="mt-0.5 space-y-0.5 pl-[103px] max-sm:pl-[24px]">
                          {state?.comments.map(comment => {
                            const commentKey = `${opinion.id}__${comment.id}`
                            return (
                              <div key={comment.id}>
                                <div className="grid grid-cols-[10px_76px_1fr_auto] items-start gap-1 text-[9px] leading-4 text-gray-500 max-sm:grid-cols-[10px_70px_1fr_auto]">
                                  <span aria-hidden="true" className="text-teal-600">↳</span>
                                  <span className="min-w-0 whitespace-normal break-words font-bold text-gray-700">{displayNickname(comment.name)}</span>
                                  <p className="min-w-0 whitespace-pre-wrap break-words">{comment.content}</p>
                                  <button
                                    type="button"
                                    onClick={() => initDeleteComment(opinion.id, comment.id)}
                                    className="text-[9px] font-bold text-red-400"
                                  >
                                    삭제
                                  </button>
                                </div>
                                {deletingCommentKey === commentKey && (
                                  <div className="ml-[11px] mt-0.5 rounded-lg border border-red-100 bg-red-50 p-1">
                                    <div className="flex items-center gap-1">
                                      <input
                                        value={deleteCommentPw}
                                        onChange={e => { setDeleteCommentPw(e.target.value); setDeleteCommentError(false) }}
                                        type="password"
                                        placeholder="비밀번호"
                                        autoFocus
                                        className={`h-5 flex-1 rounded border px-1 text-[9px] outline-none ${deleteCommentError ? 'border-red-400' : 'border-red-200 focus:border-red-400'}`}
                                      />
                                      <button
                                        type="button"
                                        onClick={() => confirmDeleteComment(opinion.id, comment)}
                                        className="h-5 rounded bg-red-500 px-1.5 text-[9px] font-bold text-white"
                                      >
                                        삭제
                                      </button>
                                      <button
                                        type="button"
                                        onClick={cancelDeleteComment}
                                        className="h-5 rounded bg-gray-100 px-1.5 text-[9px] font-bold text-gray-600"
                                      >
                                        취소
                                      </button>
                                    </div>
                                    {deleteCommentError && <p className="mt-0.5 text-[9px] text-red-500">비밀번호가 맞지 않습니다.</p>}
                                  </div>
                                )}
                              </div>
                            )
                          })}
                        </div>

                        {state?.open && (
                          <div className="mt-1 grid grid-cols-[76px_58px_1fr_56px] gap-1 pl-[16px] max-sm:grid-cols-[minmax(76px,1fr)_64px_60px] max-sm:pl-0">
                            <input value={state.name} onChange={e => updateCommentState(opinion.id, { name: e.target.value })} placeholder="이름" className="h-7 rounded border border-gray-200 px-1 text-[9px] outline-none focus:border-teal-500" />
                            <input value={state.password} onChange={e => updateCommentState(opinion.id, { password: e.target.value })} type="password" placeholder="비번" className="h-7 rounded border border-gray-200 px-1 text-[9px] outline-none focus:border-teal-500" />
                            <input value={state.content} onChange={e => updateCommentState(opinion.id, { content: e.target.value })} placeholder="댓글" className="h-7 rounded border border-gray-200 px-1 text-[9px] outline-none focus:border-teal-500 max-sm:col-span-2" />
                            <button type="button" onClick={() => submitComment(opinion.id)} disabled={!state.content.trim() || state.password.length < 1} className="h-7 min-w-[56px] whitespace-nowrap rounded bg-teal-600 px-2 text-[9px] font-bold text-white disabled:bg-gray-300 max-sm:min-w-[60px]">저장</button>
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => { void toggleCommentInput(opinion.id) }}
                          className="ml-[103px] max-sm:ml-[91px] mt-0.5 text-[9px] font-bold text-teal-600"
                        >
                          댓글 {state?.comments.length ?? 0}개
                        </button>
                      </>
                    )}
                  </article>
                )
              })}
            </div>
          </div>
        </section>
      )}
    </div>
  )
}
