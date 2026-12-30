import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Crosshair, X } from 'lucide-react'
import { advisorSteps, toRacketProfile, type RacketProfile } from '../services/racketFinder'

export function ChatRacketFinder({ busy, onClose, onSubmit }: {
  busy: boolean
  onClose: () => void
  onSubmit: (profile: RacketProfile, summary: string) => void
}) {
  const [step, setStep] = useState(0)
  const [answers, setAnswers] = useState<number[]>([])
  const question = advisorSteps[step]
  const firstOption = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    firstOption.current?.focus({ preventScroll: true })
  }, [])

  function choose(index: number) {
    const next = [...answers]
    next[step] = index
    if (step < advisorSteps.length - 1) {
      setAnswers(next)
      setStep(step + 1)
      return
    }
    const profile = toRacketProfile(next)
    const summary = ['Tìm vợt phù hợp với mình', ...advisorSteps.map((item, i) => (
      `${item.label} · ${item.options[next[i]]}`
    ))].join('\n')
    onSubmit(profile, summary)
  }

  return (
    <section className="chat-racket-finder" aria-label="Tìm vợt của bạn">
      <div className="chat-finder-heading">
        <strong><Crosshair size={16} aria-hidden="true" />Tìm vợt của bạn</strong>
        <button type="button" aria-label="Đóng phần tìm vợt" onClick={onClose}><X size={17} /></button>
      </div>
      <div role="status" className="chat-finder-question">
        <small>Câu {step + 1}/{advisorSteps.length} · {question.label}</small>
        <p>{question.title}</p>
      </div>
      <div className="chat-prompts" aria-label={question.label}>
        {question.options.map((option, index) => (
          <button key={option} ref={index === 0 ? firstOption : undefined} type="button" disabled={busy} onClick={() => choose(index)}>
            {option}
          </button>
        ))}
      </div>
      {step > 0 && <button className="chat-finder-back" type="button" disabled={busy} onClick={() => setStep(step - 1)}>
        <ArrowLeft size={14} aria-hidden="true" /> Quay lại
      </button>}
    </section>
  )
}
