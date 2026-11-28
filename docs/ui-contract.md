# Контракт между двумя блоками frontend

## Что есть сейчас

`frontend/src/lib/api.ts` определяет `AgentEvent` и читает SSE из `POST /api/chat`. Тело запроса: `{ message: string, session_id: string | null }`.

| SSE event | Поля |
| --- | --- |
| `session` | `session_id` |
| `text` | `delta` |
| `tool_call` | `id`, `name`, `arguments` |
| `tool_result` | `id`, `name`, `result` |
| `done` | без дополнительных обязательных полей |
| `error` | `message` |

Есть `DELETE /api/chat/{session_id}` для сброса и `GET /api/mock/profile`, `GET /api/mock/trips`. Отдельного HTTP endpoint для погоды или структурированного плана нет: погода доступна агенту как локальный mock tool.

## Минимальная модель UI — предложение, не существующий API

FE1 и FE2 сначала согласуют этот эскиз, затем FE1 переносит его в `frontend/src/types/rental.ts`. Backend payload и UI-модель могут различаться; преобразование выполняет один адаптер FE2. Не копируйте произвольные tool results прямо в компоненты.

```ts
type Money = { amountMinor: number; currency: string } // integer; currency-specific minor units
type TripFact = {
  key: string
  label: string
  value: string
  source: 'user' | 'suggested' | 'profile'
  confirmed: boolean
}
type Offer = {
  id: string
  title: string // category or model, as guaranteed by the source
  reasons: string[]
  total: Money | null
}
type AdaptationProposal = {
  id: string
  reason: string
  currentSummary: string
  proposedSummary: string
  priceDelta: Money | null
  demo: boolean
}
type RentalPlan = {
  revision: number
  phase: 'clarifying' | 'offers' | 'review' | 'booked'
  facts: TripFact[]
  offers: Offer[]
  selectedOfferId: string | null
  coverage: { id: string; label: string; selected: boolean }[]
  extras: { id: string; label: string; selected: boolean }[]
  total: Money | null
  priceComplete: boolean
  booking: {
    status: 'none' | 'pending' | 'confirmed' | 'error'
    id: string | null
    error?: string
  }
  proposal: AdaptationProposal | null
}
```

`plan: null` означает, что план ещё не сформирован. `total` — сумма за весь период, не цена за день. Суммы и доступность приходят из данных; `priceComplete: false` или `null` нельзя подписывать как окончательную цену. Все денежные величины одного расчёта должны иметь одну валюту; разница может быть отрицательной.

## Граница компонентов

FE2 хранит один `RentalPlan` рядом с существующим chat state и передаёт его в компоненты FE1. FE1 получает props `plan`, `busy`, `error`, `onAction`; локально хранит только временные UI-детали, например раскрытую карточку или несохранённый текст поля.

Действия — один discriminated union `RentalAction`: `set_fact { key, value }`, `remove_fact { key }`, `select_offer { offerId }`, `select_coverage { coverageId }`, `toggle_extra { extraId, selected }`, `confirm_booking { revision }`, `accept_proposal { proposalId, revision }`, `dismiss_proposal { proposalId }`. Действия не делают fetch внутри карточек: FE2 маршрутизирует их через общий store/API.

## Как подключить backend

Предпочтительный вариант для согласования: добавить SSE `ui_state` с полным нормализованным snapshot плана. Это **новое предложение**, текущий `AgentEvent` его не поддерживает. Альтернатива — адаптер известных, проверенных `tool_result`, если backend оставляет протокол прежним. Не парсить данные из свободного текста ассистента.

До согласования использовать один `frontend/src/fixtures/rental-demo.ts` с этим типом; это целевой файл, его ещё нет. Фикстура содержит четыре состояния: уточнение, три оффера, подтверждённая бронь, weather-предложение. Это synthetic demo, не реальные MCP ID.

Правила интеграции:

- Снимок относится к текущей сессии; после reset старый stream отменяется, его события игнорируются. `revision` растёт внутри сессии, устаревший snapshot не откатывает новый.
- Выбор меняет предложение/черновик, а не объявляет успешную бронь. `done` завершает ответ AI; это не подтверждение бронирования.
- Для подтверждения нужен структурированный успешный результат с booking ID. Ошибка внутри `tool_result` остаётся ошибкой, даже если event доставлен успешно.
- Во время подтверждения действие блокируется. Повтор после потери соединения сначала сверяет состояние с backend; идемпотентность и способ сверки согласуются с backend.
- Принятие предложения проверяет `proposalId` и актуальную `revision`; перед применением server повторно проверяет цену и доступность. Если условия изменились, пользователь получает новое summary.
- Исправление/удаление факта передаётся агенту до следующего поиска. Отдельное отображение памяти не создаёт отдельную копию плана.
- Без канала фоновых событий frontend не заявляет настоящую проактивность. Сценарное weather-событие демонстрируется с отметкой Demo.
