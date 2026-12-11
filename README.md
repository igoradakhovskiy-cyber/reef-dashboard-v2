# The Reef · рекламный дашборд (формат v2)

Сайт: https://igoradakhovskiy-cyber.github.io/reef-dashboard-v2/

Реклама The Reef в Meta (кабинет **Batumi_2**, `act_1228168345734047`) вместе с заявками
с сайта reef-residence.pages.dev. Интерфейс тот же, что у `desa-dashboard-v2` и
`lagoon-dashboard-v2`: обзор, срез по периодам, статусы заявок, география, кампании,
плейсменты, креативы.

## Откуда данные

GitHub Actions (`.github/workflows/deploy.yml`) раз в 3 часа, при пуше в `main` и по кнопке
«Run workflow»:

1. `scripts/fetch-meta.mjs` берёт статистику, плейсменты, страны и постеры креативов из Meta API.
   Кабинет общий с Next, поэтому в выборку попадают только кампании, в названии которых есть
   `reef` (`CAMPAIGN_MATCH`). Если в данные просочится чужая кампания, сборка упадёт.
   Окно — с 07.12.2026 (`MIN_DATE`).
2. `scripts/fetch-crm.mjs` читает лист **Leads** таблицы «The Reef · Website leads» (её заполняет
   Apps Script из формы сайта). Склейка с Meta: кампания по `utm_id` из адреса страницы, затем по
   `utm_campaign`; адсет по `utm_term`; объявление по `utm_content`. Имена, телефоны, почты и IP
   в данные дашборда не попадают: скрипт берёт только дату, статус, UTM и страну.
3. `scripts/encrypt-data.mjs` шифрует данные паролем дашборда (AES-256-GCM).
4. Vite собирает страницу, она уезжает на GitHub Pages.

Что считается чем:

- **Лид** — событие `lead` в Meta.
- **Квал** — заявка со статусом `Qualified`, `Meeting / presentation` или `Reserved`.
  `Qualified` ставит кнопка «✅ Qualified lead» в Telegram, встреча и бронь идут после неё.
- **Статусы** — только текущий статус заявки, истории этапов в таблице нет. Поэтому на вкладке
  «Сделки» экран «Где сейчас лиды», а не воронка «дошли до этапа». Сделка — `Reserved`.
- **Дата** заявки переводится из времени таблицы (UTC+3) во время кабинета (Киев), чтобы
  заявка попадала в тот же день, что и клик.
- **Страна** заявки — по IP, если IP не определился, то по номеру телефона.
- **План** месяца пока не задан: плитки и графики показываются без целей. Чтобы включить,
  задайте переменные `PLAN_BUDGET`, `PLAN_LEADS`, `PLAN_CPL`, `PLAN_QUAL`, `PLAN_CPQL`
  в шаге `fetch-meta` воркфлоу.

Секреты и переменные репозитория:

| имя | тип | что это |
|---|---|---|
| `DASHBOARD_PASSWORD` | secret | пароль для входа на дашборд |
| `META_ACCESS_TOKEN` | secret | системный токен Meta |
| `META_ACCOUNT_ID` | variable | рекламный кабинет |
| `SHEET_ID` | secret | таблица заявок. Именно секрет: таблица открыта по ссылке, в ней имена и телефоны, а репозиторий публичный |

## Локально

Скрытую папку `.data` локально не создаём: путь к открытым данным задаёт `DATA_FILE`.

```bash
npm ci
export DATA_FILE=/путь/к/reef-latest.json
npm run fetch && SHEET_ID=… npm run crm
LOCAL_DATA=$DATA_FILE npm run dev
# http://localhost:5173/reef-dashboard-v2/?local — без пароля
```
