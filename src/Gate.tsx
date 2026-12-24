import { useRef, useState } from 'react'
import { reducedMotion } from './lib/spring'
import { STATUS } from './theme'
import { Icon } from './ui'
import { LogoMark } from './Shell'

/**
 * Password screen in the finance login look: one white card on the grey page,
 * the logo mark and the project, a grey field, a black button. Same mechanics as
 * v2: the dataset is decrypted in the browser, a wrong password simply fails.
 */
export default function Gate({
  project,
  error,
  onSubmit,
}: {
  project: string
  error: string | null
  onSubmit: (pw: string, remember: boolean) => Promise<boolean>
}) {
  const input = useRef<HTMLInputElement>(null)
  const field = useRef<HTMLDivElement>(null)
  const [show, setShow] = useState(false)
  const [remember, setRemember] = useState(false)
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    // Read the field itself, not React state: a password the browser filled in
    // is not announced to the page until the user touches it, and the button
    // used to sit greyed out next to a visibly filled field.
    const pw = input.current?.value ?? ''
    if (!pw) {
      input.current?.focus()
      return
    }
    if (busy) return
    setBusy(true)
    const ok = await onSubmit(pw, remember)
    setBusy(false)
    if (!ok) {
      input.current?.select()
      // the field says «no» the way a login window does; the red line below says why
      if (!reducedMotion())
        field.current?.animate(
          { transform: ['none', 'translateX(-9px)', 'translateX(7px)', 'translateX(-4px)', 'translateX(2px)', 'none'] },
          { duration: 380, easing: 'ease-out' },
        )
    }
  }

  return (
    <div className="grid min-h-screen place-items-center bg-desk px-4 py-10">
      <form
        onSubmit={submit}
        noValidate
        className="rise grid w-full max-w-[380px] gap-3.5 rounded-[18px] border border-hair2 bg-card p-7
                   shadow-[0_12px_32px_rgba(24,24,27,.14),0_2px_6px_rgba(24,24,27,.06)]"
      >
        <div className="flex items-center gap-2.5 text-[20px] font-[650] tracking-[-0.02em]">
          <LogoMark size={24} hole="var(--color-card)" />
          {project}
        </div>
        <p className="-mt-1 text-[13.5px] text-stone">Рекламный дашборд. Данные зашифрованы и откроются после ввода пароля.</p>

        <label htmlFor="gate-pw" className="sr-only">
          Пароль
        </label>
        <div
          ref={field}
          className="flex h-11 items-center rounded-[10px] border border-hair2 bg-soft pr-1 transition-[border-color,background-color,box-shadow]
                     focus-within:border-blue focus-within:bg-card focus-within:shadow-[0_0_0_3px_rgba(37,125,224,.14)]"
        >
          <input
            id="gate-pw"
            ref={input}
            name="password"
            type={show ? 'text' : 'password'}
            autoFocus
            autoComplete="current-password"
            placeholder="Пароль"
            className="gate-input h-full min-w-0 flex-1 bg-transparent pl-[13px] pr-2 text-[16px] text-coal outline-none placeholder:text-pebble"
          />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            aria-label={show ? 'Скрыть пароль' : 'Показать пароль'}
            aria-pressed={show}
            className="press grid h-9 w-9 shrink-0 place-items-center rounded-[8px] text-pebble hover:bg-soft2 hover:text-coal"
          >
            <Icon name={show ? 'eyeOff' : 'eye'} size={18} />
          </button>
        </div>

        <label className="flex w-fit cursor-pointer select-none items-center gap-2.5 text-[13.5px] text-ink2">
          <span className="relative grid h-[17px] w-[17px] shrink-0 place-items-center">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="peer absolute inset-0 m-0 cursor-pointer appearance-none rounded-[5px] border-[1.5px] border-[var(--scroll)] bg-card
                         transition-colors checked:border-coal checked:bg-coal"
            />
            <Icon
              name="check"
              size={12}
              stroke={2.6}
              className="pointer-events-none relative text-onink opacity-0 transition-opacity peer-checked:opacity-100"
            />
          </span>
          Запомнить на этом устройстве
        </label>

        {error && (
          <div
            role="alert"
            className="rounded-[10px] px-3 py-2.5 text-[13px]"
            style={{ background: STATUS.bad.bg, color: STATUS.bad.fg }}
          >
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={busy}
          className="press-soft flex h-11 w-full items-center justify-center gap-1.5 rounded-[10px] bg-coal text-[14.5px] font-[560] text-onink
                     hover:brightness-[1.15] disabled:cursor-wait disabled:opacity-70"
        >
          {busy ? 'Проверяю пароль…' : 'Открыть дашборд'}
        </button>

        {import.meta.env.DEV && (
          <a
            href="?local"
            className="block text-center text-[12px] text-stone underline decoration-hair2 underline-offset-4 hover:text-coal"
          >
            Открыть на локальных данных (только в режиме разработки)
          </a>
        )}
      </form>
    </div>
  )
}
