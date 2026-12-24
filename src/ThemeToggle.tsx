import { useEffect, useRef } from 'react'
import { mountThemeToggle } from './lib/themeMode'

/**
 * Light / dark switch, a sibling of the stream switch next to it. On the way the
 * moon closes into an eclipse and opens as the sun, and the light spreads over the
 * page from it. Everything inside is drawn by lib/themeMode; React owns the button.
 */
export function ThemeToggle({ phone = false }: { phone?: boolean }) {
  const btn = useRef<HTMLButtonElement>(null)
  useEffect(() => mountThemeToggle(btn.current!), [])
  return <button ref={btn} type="button" className={phone ? 'tt tt-m' : 'tt'} />
}
