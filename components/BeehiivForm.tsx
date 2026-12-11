'use client'

import { useEffect, useRef } from 'react'
import siteMetadata from '@/data/siteMetadata'

const LOADER_SRC = 'https://subscribe-forms.beehiiv.com/v3/loader.js'

// Beehiiv's loader renders the form where its <script> tag sits, so we inject
// the tag into this container rather than loading it in <head>. This works on
// the static GitHub Pages build because signups go straight to Beehiiv.
// The 480px cap matches the width of Beehiiv's form card.
export default function BeehiivForm() {
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const container = containerRef.current
    const formId = siteMetadata.beehiivFormId
    if (!container || !formId) return

    const script = document.createElement('script')
    script.async = true
    script.src = LOADER_SRC
    script.setAttribute('data-beehiiv-form', formId)
    container.appendChild(script)

    return () => {
      // Clear on unmount (and React Strict Mode's double-run) to avoid duplicate forms
      container.innerHTML = ''
    }
  }, [])

  return (
    <div
      ref={containerRef}
      className="mx-auto w-full max-w-[480px] overflow-hidden rounded-[10px]"
    />
  )
}
