import { useRef, useState } from 'react'
import { C, STATUS } from './theme'
import { Icon } from './ui'
import { Monogram, initials } from './Shell'

/**
 * Password screen. Same mechanics as before (the dataset is decrypted in the
 * browser, a wrong password simply fails to decrypt), dressed as the dashboard:
 * a graphite band with the fog «folder tab» rising into it, the DH monogram on
 * the right as in the page header.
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
    if (!ok) input.current?.select()
  }

  return (
    <div className="grid min-h-screen place-items-center bg-desk px-4 py-10">
      <div className="w-full max-w-[420px] overflow-clip rounded-[34px] bg-fog shadow-[0_30px_80px_-40px_rgba(31,31,29,.55)]">
        <div className="relative h-[88px] bg-graphite">
          {/* only the outer corner is rounded: the inner edge flows straight into the curve */}
          <div className="absolute bottom-0 left-4 flex h-[58px] items-end rounded-tl-[24px] bg-fog pb-2 pl-6 pr-3">
            <span className="font-display text-[28px] font-medium leading-none text-coal">Вход</span>
            <svg
              className="absolute bottom-0 left-[calc(100%-1px)] h-[58px] w-[54px]"
              viewBox="0 0 54 58"
              preserveAspectRatio="none"
              aria-hidden
            >
              <path d="M0 0 C29 0 25 58 54 58 L0 58 Z" fill={C.fog} />
            </svg>
          </div>
          <div className="absolute right-6 top-1/2 -translate-y-1/2">
            <Monogram size={40} text={initials(project)} />
          </div>
        </div>

        <form onSubmit={submit} noValidate className="px-6 pb-7 pt-5">
          <div className="text-[12px] font-semibold text-stone">Рекламный дашборд</div>
          <h1 className="font-display text-[30px] font-medium leading-tight text-coal">{project}</h1>
          <p className="mt-1 text-[13px] text-stone">Данные зашифрованы, откроются после ввода пароля.</p>

          <label htmlFor="gate-pw" className="sr-only">
            Пароль
          </label>
          <div
            className="mt-6 flex h-12 items-center rounded-full bg-white pr-1.5 ring-1 ring-black/[0.07] transition-shadow
                       shadow-[0_8px_20px_-14px_rgba(31,31,29,.6)] focus-within:ring-[1.5px] focus-within:ring-graphite"
          >
            <input
              id="gate-pw"
              ref={input}
              name="password"
              type={show ? 'text' : 'password'}
              autoFocus
              autoComplete="current-password"
              placeholder="Пароль"
              className="gate-input h-full min-w-0 flex-1 rounded-full bg-transparent pl-5 pr-2 text-[15px] text-coal outline-none placeholder:text-pebble"
            />
            <button
              type="button"
              onClick={() => setShow((s) => !s)}
              aria-label={show ? 'Скрыть пароль' : 'Показать пароль'}
              aria-pressed={show}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-pebble transition-colors hover:bg-soft hover:text-coal"
            >
              <Icon name={show ? 'eyeOff' : 'eye'} size={18} />
            </button>
          </div>

          <label className="mt-4 flex w-fit cursor-pointer select-none items-center gap-2.5 text-[13px] font-medium text-stone">
            <span className="relative grid h-[18px] w-[18px] shrink-0 place-items-center">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
                className="peer absolute inset-0 m-0 cursor-pointer appearance-none rounded-[6px] border-[1.5px] border-black/25 bg-white
                           transition-colors checked:border-graphite checked:bg-graphite"
              />
              <Icon
                name="check"
                size={12}
                stroke={2.6}
                className="pointer-events-none relative text-white opacity-0 transition-opacity peer-checked:opacity-100"
              />
            </span>
            Запомнить на этом устройстве
          </label>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-2xl px-4 py-2.5 text-[13px] font-medium"
              style={{ background: STATUS.bad.bg, color: STATUS.bad.fg }}
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="group mt-5 flex h-12 w-full items-center justify-center gap-1.5 rounded-full bg-graphite text-[15px] font-semibold text-white
                       transition-colors hover:bg-graphite2 disabled:cursor-wait disabled:opacity-70"
          >
            {busy ? (
              'Проверяю пароль…'
            ) : (
              <>
                Открыть дашборд
                <Icon name="chevron" size={16} stroke={2.2} className="transition-transform group-hover:translate-x-0.5" />
              </>
            )}
          </button>

          {import.meta.env.DEV && (
            <a
              href="?local"
              className="mt-4 block text-center text-[12px] text-stone underline decoration-hair underline-offset-4 hover:text-coal"
            >
              Открыть на локальных данных (только в режиме разработки)
            </a>
          )}
        </form>
      </div>
    </div>
  )
}
