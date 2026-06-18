import { useEffect, useRef } from 'react'

export default function useAutoScroll(deps) {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    if (el) {
      const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 120
      if (nearBottom) {
        el.scrollTop = el.scrollHeight
      }
    }
  }, deps)
  return ref
}
