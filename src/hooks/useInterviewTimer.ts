import { useEffect, useState } from 'react'

export const interviewPresets = [15, 30, 45] as const
export type InterviewDuration = (typeof interviewPresets)[number]

export function formatTimer(totalSeconds: number) {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const minutes = Math.floor(safe / 60)
  const seconds = safe % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

export function useInterviewTimer(defaultMinutes: InterviewDuration = 30) {
  const [durationMinutes, setDurationMinutes] = useState<InterviewDuration>(defaultMinutes)
  const [secondsLeft, setSecondsLeft] = useState(defaultMinutes * 60)
  const [isRunning, setIsRunning] = useState(false)

  useEffect(() => {
    if (!isRunning) return
    const timer = window.setInterval(() => {
      setSecondsLeft((current) => {
        if (current <= 1) {
          setIsRunning(false)
          return 0
        }
        return current - 1
      })
    }, 1000)
    return () => window.clearInterval(timer)
  }, [isRunning])

  function selectDuration(minutes: InterviewDuration) {
    setDurationMinutes(minutes)
    setSecondsLeft(minutes * 60)
    setIsRunning(false)
  }

  function toggle() {
    if (secondsLeft === 0) {
      setSecondsLeft(durationMinutes * 60)
      setIsRunning(true)
      return
    }
    setIsRunning((current) => !current)
  }

  function pause() {
    setIsRunning(false)
  }

  function reset() {
    setIsRunning(false)
    setSecondsLeft(durationMinutes * 60)
  }

  const totalSeconds = durationMinutes * 60
  const elapsedSeconds = Math.max(0, totalSeconds - secondsLeft)
  const isLow = secondsLeft > 0 && secondsLeft <= 300
  const isDone = secondsLeft === 0

  return {
    durationMinutes,
    secondsLeft,
    elapsedSeconds,
    isRunning,
    isLow,
    isDone,
    selectDuration,
    toggle,
    pause,
    reset,
  }
}
