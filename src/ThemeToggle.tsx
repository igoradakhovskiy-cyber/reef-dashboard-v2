import { useEffect, useRef } from 'react'
import { mountThemeToggle } from './lib/themeMode'

/**
 * Light / dark switch: a glass capsule whose moon turns into an eclipse and then
 * into the sun, and the light spreads over the page from it. Everything inside is
 * drawn by lib/themeMode; React only owns the button.
 */
export function ThemeToggle({ phone = false }: { phone?: boolean }) {
  const btn = useRef<HTMLButtonElement>(null)
  useEffect(() => mountThemeToggle(btn.current!), [])
  return <button ref={btn} type="button" className={phone ? 'tt tt-m' : 'tt'} />
}
