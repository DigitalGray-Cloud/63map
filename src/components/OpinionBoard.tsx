import { useEffect, useMemo, useState } from 'react'
import {
  addDoc,
  arrayUnion,
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  type Timestamp,
} from 'firebase/firestore'
import { db } from '../firebase'

const MASTER_CODE = '27108367'

type Opinion = {
  id: string
  name: string
  content: string
  password: string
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

function canEdit(input: string, saved: string) {
  return input === MASTER_CODE || input === saved
}

type Props = {
  recommendationOpen?: boolean
}

export default function OpinionBoard({ recommendationOpen = false }: Props) {
  const [open, setOpen] = useState(false)
  const [opinions, setOpinions] = useState<Opinion[]>([])
  const [name, setName] = useState('')
  const [content, setContent] = useState('')
  const [password, setPassword] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingContent, setEditingContent] = useState('')
  const [editPassword, setEditPassword] = useState('')
  const [commentsByOpinion, setCommentsByOpinion] = useState<Record<string, CommentState>>({})

  useEffect(() => {
    const q = query(collection(db, 'opinions'), orderBy('createdAt', 'desc'))
    return onSnapshot(q, snap => {
      setOpinions(snap.docs.map(item => ({ id: item.id, ...item.data() } as Opinion)).filter(item => !item.isDeleted))
    })
  }, [])

  useEffect(() => {
    if (name === '') setName(`한화인${opinions.length + 1}`)
  }, [name, opinions.length])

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
              name: current?.name || `한화인${comments.length + 1}`,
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

  const resetForm = () => {
    setName(`한화인${opinions.length + 2}`)
    setContent('')
    setPassword('')
  }

  const submitOpinion = async () => {
    const trimmedContent = content.trim()
    const trimmedName = name.trim() || `한화인${opinions.length + 1}`
    if (!trimmedContent || password.length < 1) return

    await addDoc(collection(db, 'opinions'), {
      name: trimmedName,
      content: trimmedContent,
      password,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      isDeleted: false,
      editHistory: [],
    })
    resetForm()
  }

  const deleteOpinion = async (opinion: Opinion) => {
    const input = window.prompt('삭제 비밀번호') ?? ''
    if (!canEdit(input, opinion.password)) return window.alert('비밀번호가 맞지 않습니다.')
    await updateDoc(doc(db, 'opinions', opinion.id), {
      isDeleted: true,
      deletedAt: serverTimestamp(),
      deletedByMaster: input === MASTER_CODE,
    })
  }

  const startEdit = (opinion: Opinion) => {
    setEditingId(opinion.id)
    setEditingContent(opinion.content)
    setEditPassword('')
  }

  const saveEdit = async (opinion: Opinion) => {
    if (!canEdit(editPassword, opinion.password)) return window.alert('비밀번호가 맞지 않습니다.')
    if (!editingContent.trim()) return
    await updateDoc(doc(db, 'opinions', opinion.id), {
      content: editingContent.trim(),
      updatedAt: serverTimestamp(),
      editedByMaster: editPassword === MASTER_CODE,
      editHistory: arrayUnion({ content: opinion.content, editedAt: new Date().toISOString() }),
    })
    setEditingId(null)
    setEditingContent('')
    setEditPassword('')
  }

  const updateCommentState = (opinionId: string, patch: Partial<CommentState>) => {
    setCommentsByOpinion(prev => ({
      ...prev,
      [opinionId]: {
        comments: prev[opinionId]?.comments ?? [],
        name: prev[opinionId]?.name ?? '한화인1',
        content: prev[opinionId]?.content ?? '',
        password: prev[opinionId]?.password ?? '',
        open: prev[opinionId]?.open ?? false,
        ...patch,
      },
    }))
  }

  const submitComment = async (opinionId: string) => {
    const state = commentsByOpinion[opinionId]
    if (!state?.content.trim() || state.password.length < 1) return
    await addDoc(collection(db, 'opinions', opinionId, 'comments'), {
      name: state.name.trim() || `한화인${state.comments.length + 1}`,
      content: state.content.trim(),
      password: state.password,
      createdAt: serverTimestamp(),
      isDeleted: false,
    })
    updateCommentState(opinionId, {
      content: '',
      password: '',
      name: `한화인${state.comments.length + 2}`, // next visible sequence after saved comment
    })
  }

  const deleteComment = async (opinionId: string, comment: Comment) => {
    const input = window.prompt('댓글 삭제 비밀번호') ?? ''
    if (!canEdit(input, comment.password)) return window.alert('비밀번호가 맞지 않습니다.')
    await updateDoc(doc(db, 'opinions', opinionId, 'comments', comment.id), {
      isDeleted: true,
      deletedAt: serverTimestamp(),
      deletedByMaster: input === MASTER_CODE,
    })
  }

  const containerTop = recommendationOpen ? 'top-6' : 'top-40'
  const containerMobileTop = recommendationOpen ? 'max-sm:top-7' : 'max-sm:top-44'

  return (
    <div className={`absolute right-4 ${containerTop} z-30 flex flex-col items-end gap-2 pointer-events-none max-sm:right-3 ${containerMobileTop}`}>
      <button
        type="button"
        onClick={() => setOpen(value => !value)}
        className={`pointer-events-auto flex min-h-12 w-36 items-center justify-center gap-2 rounded-full bg-teal-600 px-4 py-2 text-white shadow-xl shadow-teal-600/25 ring-4 ring-white/80 transition hover:bg-teal-700 active:scale-95 max-sm:w-36 ${recommendationOpen && !open ? 'opacity-0 pointer-events-none -translate-y-2' : ''}`}
        aria-label="자유 의견"
        title="자유 의견"
      >
        <span className="text-lg" aria-hidden="true">💬</span>
        <span className="whitespace-nowrap text-sm font-black leading-4">자유 의견</span>
      </button>

      {open && (
        <section className="pointer-events-auto relative flex max-h-[calc(100vh-9.5rem)] w-72 flex-col overflow-hidden rounded-2xl border border-teal-100 bg-white shadow-2xl max-sm:max-h-[calc(100vh-10rem)] max-sm:w-[calc(100vw-1rem)]">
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
              <div className="grid grid-cols-[44px_52px_1fr_34px] gap-1">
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
                  className="h-7 rounded-md border border-gray-200 bg-white px-1.5 text-[10px] outline-none focus:border-teal-500"
                />
                <button
                  type="button"
                  onClick={submitOpinion}
                  disabled={!content.trim() || password.length < 1}
                  className="h-7 rounded-md bg-teal-600 text-[10px] font-bold text-white transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:bg-gray-300"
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
                          <input value={editPassword} onChange={e => setEditPassword(e.target.value)} type="password" placeholder="비밀번호/마스터" className="h-7 rounded border border-gray-200 px-2 text-[11px] outline-none focus:border-teal-500" />
                          <button type="button" onClick={() => saveEdit(opinion)} className="h-7 rounded bg-teal-600 text-[11px] font-bold text-white">저장</button>
                          <button type="button" onClick={() => setEditingId(null)} className="h-7 rounded bg-gray-100 text-[11px] font-bold text-gray-600">취소</button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="grid grid-cols-[14px_40px_1fr] items-start gap-1 text-[10px] leading-4 text-gray-700">
                          <span className="font-semibold text-gray-400">{index + 1}.</span>
                          <span className="truncate font-bold text-gray-900">{opinion.name}</span>
                          <p className="min-w-0 whitespace-pre-wrap break-words text-gray-700">{opinion.content}</p>
                        </div>
                        <div className="ml-[55px] mt-0.5 flex items-center gap-1 text-[8px] leading-3 text-gray-400">
                          <span>{formatTime(opinion.createdAt)}</span>
                          <button type="button" onClick={() => startEdit(opinion)} className="font-bold text-gray-500">수정</button>
                          <button type="button" onClick={() => deleteOpinion(opinion)} className="font-bold text-red-500">삭제</button>
                        </div>
                        <div className="hidden">
                        </div>

                        <div className="mt-0.5 space-y-0.5 pl-[61px]">
                          {state?.comments.map(comment => (
                            <div key={comment.id} className="grid grid-cols-[10px_40px_1fr_auto] items-start gap-1 text-[9px] leading-4 text-gray-500">
                              <span aria-hidden="true" className="text-teal-600">↳</span>
                              <span className="truncate font-bold text-gray-700">{comment.name}</span>
                              <p className="min-w-0 whitespace-pre-wrap break-words">{comment.content}</p>
                              <button type="button" onClick={() => deleteComment(opinion.id, comment)} className="text-[9px] font-bold text-red-400">삭제</button>
                            </div>
                          ))}
                        </div>

                        {state?.open && (
                          <div className="mt-1 grid grid-cols-[42px_50px_1fr_34px] gap-1 pl-[16px]">
                            <input value={state.name} onChange={e => updateCommentState(opinion.id, { name: e.target.value })} placeholder="이름" className="h-7 rounded border border-gray-200 px-1 text-[9px] outline-none focus:border-teal-500" />
                            <input value={state.password} onChange={e => updateCommentState(opinion.id, { password: e.target.value })} type="password" placeholder="비번" className="h-7 rounded border border-gray-200 px-1 text-[9px] outline-none focus:border-teal-500" />
                            <input value={state.content} onChange={e => updateCommentState(opinion.id, { content: e.target.value })} placeholder="댓글" className="h-7 rounded border border-gray-200 px-1 text-[9px] outline-none focus:border-teal-500" />
                            <button type="button" onClick={() => submitComment(opinion.id)} disabled={!state.content.trim() || state.password.length < 1} className="h-7 rounded bg-teal-600 text-[9px] font-bold text-white disabled:bg-gray-300">저장</button>
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => updateCommentState(opinion.id, { open: !state?.open })}
                          className="ml-[55px] mt-0.5 text-[9px] font-bold text-teal-600"
                        >
                          댓글 {state?.comments.length ?? 0}개
                        </button>
                      </>
                    )}
                  </article>
                )
              })}            </div>
          </div>
        </section>
      )}
    </div>
  )
}
