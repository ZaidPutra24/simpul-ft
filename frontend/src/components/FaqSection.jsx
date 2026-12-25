import { useRef } from 'react'
import { FAQ_ITEMS } from '../data/simpulData'

export function FaqSection() {
  const detailsRefs = useRef([])
  const animsRef = useRef(new WeakMap())

  const setFaqOpen = (item, shouldOpen) => {
    const summary = item.querySelector('summary')
    const content = item.querySelector('p')
    if (!summary) return

    const prev = animsRef.current.get(item)
    if (prev) {
      prev.cancel()
      animsRef.current.delete(item)
    }

    const reduceMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches

    if (reduceMotion) {
      item.open = shouldOpen
      if (content) content.style.opacity = ''
      return
    }

    if (shouldOpen) {
      if (item.open) return
      const startH = item.offsetHeight
      item.open = true
      const endH = item.scrollHeight
      if (content) content.style.opacity = '0'
      const anim = item.animate(
        [{ height: `${startH}px` }, { height: `${endH}px` }],
        { duration: 280, easing: 'cubic-bezier(.22,1,.36,1)' }
      )
      animsRef.current.set(item, anim)
      requestAnimationFrame(() => {
        if (content) content.style.opacity = '1'
      })
      anim.onfinish = () => {
        item.style.height = ''
        animsRef.current.delete(item)
      }
      anim.oncancel = () => {
        item.style.height = ''
      }
    } else {
      if (!item.open) return
      const startH = item.offsetHeight
      const endH = summary.offsetHeight
      if (content) content.style.opacity = '0'
      const anim = item.animate(
        [{ height: `${startH}px` }, { height: `${endH}px` }],
        { duration: 240, easing: 'cubic-bezier(.4,0,.2,1)' }
      )
      animsRef.current.set(item, anim)
      anim.onfinish = () => {
        item.open = false
        item.style.height = ''
        if (content) content.style.opacity = ''
        animsRef.current.delete(item)
      }
      anim.oncancel = () => {
        item.style.height = ''
      }
    }
  }

  const handleToggle = (e, idx) => {
    e.preventDefault()
    const item = detailsRefs.current[idx]
    if (!item) return
    const willOpen = !item.open
    if (willOpen) {
      detailsRefs.current.forEach((other, otherIdx) => {
        if (other && otherIdx !== idx && other.open) {
          setFaqOpen(other, false)
        }
      })
    }
    setFaqOpen(item, willOpen)
  }

  return (
    <section
      className="w-[88%] md:w-[84%] max-w-[1320px] mx-auto py-[50px] md:py-[60px] lg:pt-[88px] lg:pb-[96px] md:grid md:grid-cols-[40%_1fr] gap-[6%]"
      id="faq"
    >
      <h2 className="text-[clamp(32px,2.8vw,48px)] font-bold tracking-[-0.04em] leading-[1.16] mb-6 md:mb-0">
        Pertanyaan Umum
      </h2>
      <div>
        {FAQ_ITEMS.map((faq, idx) => (
          <details
            key={faq.q}
            ref={(el) => {
              detailsRefs.current[idx] = el
            }}
            className="border-b border-line"
          >
            <summary onClick={(e) => handleToggle(e, idx)}>{faq.q}</summary>
            <p className="pb-[26px] text-muted">{faq.a}</p>
          </details>
        ))}
      </div>
    </section>
  )
}
