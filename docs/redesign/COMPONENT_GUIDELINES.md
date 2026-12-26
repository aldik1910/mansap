# Компоненты

Точный CSS в `preview.html`; здесь размеры и состояния. Все цвета через переменные из `COLOR_PALETTE.md`. Фокус у всех: `outline:2px solid var(--focus); outline-offset:2px`. Выключенное: `opacity:.5; cursor:not-allowed`, не нажимается. Старые классы-контракты D10 сохранены, новые помечены (новый).

## Button `.btn`
Общее: `min-height:44px; padding:10px 18px; radius 10; border 1px transparent; 15px/500`, иконка 16px с зазором 8. Переход цвета 150 мс.
| Вид | Класс | Обычное | Наведение | Нажато |
|---|---|---|---|---|
| Primary | `.btn` | фон `--accent-student`, текст `--on-accent` | `--accent-student-hover` | сдвиг 1px вниз |
| Secondary | `.btn.ghost` | фон `--s1`, граница `--line-strong`, текст `--ink` | фон `--s2` | сдвиг 1px |
| Ghost (новый) | `.btn.quiet` | прозрачный | фон `--s2` | сдвиг 1px |
| Danger | `.btn.danger` | фон `--danger-solid`, текст `--on-danger` | `brightness(.92)` | сдвиг 1px |
| Business | `.btn.biz` | `--accent-business`, текст `--on-accent` | `brightness(.95)` | только «Разместить задание» |
- `.sm`: высота 36, `padding:6px 12px`, 14px; зона нажатия 44 через `::before{inset:-4px 0}`. `.wide`: на всю ширину.
- Загрузка: `.is-loading` + `aria-busy="true"`: спиннер 16px справа от текста, клики блокируются, текст остаётся.
- Ошибка действия: кнопка не меняется, ошибка в `.notice.err` над ней. Выключена: см. выше.
- Иконка-кнопка `.icon-btn`: 44×44, цвет `--mut`, наведение фон `--s2`, `aria-pressed=true` заливает иконку `--accent-student-text`.
- На странице одна primary. Danger только в диалоге подтверждения или рядом с названием действия.

## Field `.field` + `.input`
Подпись 14/500 над полем, зазор 6. Поле: `min-height:44; padding:10px 12px; radius 8; border 1px var(--line-strong); bg --s1; 16px`. Подсказка 13px `--mut` под полем.
- Наведение: граница `--ink`. Фокус: граница `--focus` и кольцо 2px. Выключено: фон `--s2`, текст `--mut`, граница `--line`.
- Ошибка: `aria-invalid="true"`, граница `--danger-text`, под полем `.err` (иконка 16 + текст 13px `--danger-text`) с `aria-describedby`. Цвет не единственный признак: есть иконка и текст.
- Загрузка (проверка ИИ): под полем строка `.hint` с текстом статуса, `aria-live="polite"`. Textarea: `min-height:96`, `resize:vertical`.

## Select `.select`
Нативный `<select>` в обёртке, `appearance:none`, правый отступ 40, шеврон 20px `--mut` в `<svg>` поверх (`pointer-events:none`). Состояния как у поля.

## Checkbox `.check`
Строка `min-height:44`, зазор 12, 15px. Квадрат 20×20, радиус 5, граница 1.5px `--line-strong`. Отмечен: фон и граница `--accent-student-text`, галочка цветом `--bg`. Выключен: фон `--s2`, подпись `--mut`. Ошибка: граница `--danger-text`. Нажатие по всей строке.

## Card `.card`
`bg --s1; border 1px --line; radius 12; padding 20; без тени`. `.card.soft`: фон `--dcs`, без границы. `.card.link`: наведение граница `--line-strong`, фокус внутри ссылки обводит карточку.

## Task card `article.card.link.task` (+ `.tone-*`)
Колонка, зазор 14. Верх: направление (плитка `.tile` 36px, радиус 8, фон `--dcs`, иконка `--dct`; название 13/500 `--dct`) и статус справа. Заголовок H3 18px со ссылкой на `#task/<id>`, `a::after{inset:0}` растягивает ссылку на карточку. Описание 14px `--mut`, 2 строки. Мета 13px (срок с иконкой, награда). Низ: граница сверху, слева лента проверки с «N пунктов», справа кнопка избранного 44×44 `.fav` (`position:relative` выше растянутой ссылки, отрицательный margin, чтобы не раздувать низ). Нажато: как карточка. Загрузка: скелетон. Просрочено: статус `.pill.danger`, остальное без изменений.

## Status badge `.pill`
Высота 24, `padding:2px 8px`, радиус 6, 13/500. Нейтральный: `--s2`/`--ink`. С тоном: `--dcs`/`--dct`. Ошибка: `.danger` (`--danger-soft`/`--danger-text`). Точка `.dot` 6px слева. `.sm`: 20px, 12px. Победитель: `.tone-biz` с иконкой trophy. Не нажимается.

## Tabs `.tabs[role=tablist]`
Ряд с нижней границей `--line`, прокрутка по горизонтали, скрытый скроллбар. Вкладка `[role=tab]`: `min-height:44; padding:0 12px; 15/500; цвет --mut`. Наведение: `--ink`. Выбрана `aria-selected=true`: `--ink` и полоса 2px `--accent-student-text` снизу (поверх границы, -1px). Счётчик `.cnt` 12px. Фокус: стандартный. Выключено: `opacity:.5`.
Для `glass.js` (D8): `.glass` внутри группы получает вид подчёркивания: `::before{inset:auto 0 0 0;height:2px;background:var(--dct,var(--accent-student-text));border:0;box-shadow:none;backdrop-filter:none}`; тогда статическую полосу выбранной вкладки отключить на `.has-glass`.

## Filter chip `.filters .chip`
`min-height:36; padding:0 12px; radius 8; border 1px --line-strong; bg --s1; 14/500`, зона 44 через `::before`. Зазор 8. Наведение фон `--s2`. Включён `aria-pressed=true`: фон `--accent-student-soft`, граница и текст `--accent-student-text`. Выключен: `opacity:.5`.

## Side panel `.card.side` (aside)
Карточка с `padding:20; gap:16`. Верх: награда (24/600). Кнопки `.wide`: primary, secondary. Список `dl` из строк `padding:10px 0; border-top 1px --line; 14px`, значение справа 500. Лента проверки в строке «Пунктов проверки». От 1025px `position:sticky; top:84px`, ширина 320. Ниже 1025px идёт после основного блока; основная кнопка дублируется в закреплённой нижней полосе (решает UX, высота 64, граница сверху `--line`).

## Stepper `.stepper` (`ol`)
Колонки `1fr`, зазор 6. Каждый шаг: сегмент 8px (как лента проверки) + подпись 13px. Пройден `.done`: заливка `--accent-student-text`, подпись `--ink`. Текущий `aria-current="step"`: заливка, подпись 600. Будущий: контур, подпись `--mut`. На телефоне подписи видны только у текущего.

## Empty state `.empty`
Центр, зазор 12, `padding:40px 20px`, граница 1px dashed `--line-strong`, радиус 12, фон `--s1`. Плитка 44px (иконка 20, нейтральная), H4, текст 14px `--mut` до 44ch, одна кнопка `.btn.ghost.sm`. Иллюстраций нет.

## Skeleton `.sk`
Блок `--s2`, радиус 6, высота 14 (заголовок 20, картинка 96). Мерцание прозрачности. Контейнер `aria-busy="true"`. При reduced-motion мерцания нет.

## Notice `.notice`
`display:flex; gap:12; padding:12px 14px; radius 10; 14px`. Иконка 20 цветом тона, заголовок `<b>` 600. Виды: нейтральный (`--s1`, граница), `.stu` (`--accent-student-soft`), `.biz` (`--accent-business-soft`), `.err` (`--danger-soft`). Текст всегда `--ink`. Роли: `role="status"`, ошибка `role="alert"`. Без кнопки закрытия, действия ссылкой внутри.

## Stat `.stats > .stat`
Блок с границей и разделителями 1px. Метка 13px `--mut`, значение 28/600 `tabular-nums`, подпись 13px. Показываются только числа не меньше 10 (D9); пустое число не рисуется.

## Table row `.table > .trow`
Колонки `2fr 1.2fr 1.4fr auto`, зазор 16, `min-height:64; padding:10px 20px; border-top 1px --line`. Наведение: фон `--s2`. Шапка `.head`: 40px, 12px `--mut`, фон `--band`. Действия справа, кнопки `.sm`. До 760px: две колонки, шапка скрыта, строка складывается. Строка оценки: аватар 36 (круг, инициалы), имя 500, ссылка на детали, лента проверки «N из M», статус или кнопка «Оценить». Победитель: бейдж `.tone-biz`.

## Dialog `dialog`
Ширина `min(560px,100% - 24px)`, граница 1px, радиус 16, `--shadow`, фон `--s1`. Шапка: H3 + `.icon-btn` закрыть 44×44. Тело `padding:12px 24px 20px`. Подвал: граница сверху, кнопки справа, primary крайняя справа; зазор 8. Подложка `--backdrop`. Появление 200 мс (opacity + сдвиг 8px). `Esc` и клик по подложке закрывают. Фокус возвращается на кнопку вызова. Идентификаторы `dlg`, `dlg-x`, `dlg-body` сохранены.

## Toast `.toast`
Графит `--ink`, текст `--bg`, радиус 10, `padding:10px 12px 10px 16px`, 14/500, `--shadow`. Снизу по центру, 24px от края (на телефоне 72px, над нижней навигацией). Иконка, текст, действие-ссылка 44px высотой. Исчезает через 5 с, при наведении и фокусе не исчезает. `role="status"`. Id `toast`, класс `.on` сохранены.

## Navbar `.nav`
Высота 64, фон `--navbg`, граница снизу `--line`, без размытия и тени. Слева `.logo` (знак 28px: квадрат с одним скруглением 2px, мятный, буква M; слово 20/700). `.links`: пункты 44px высотой, `padding:0 12px`, 15/500 `--mut`; наведение `--ink` + `--s2`; активный `.on`: `--ink` и полоса 2px `--accent-student-text` снизу. Справа `.tt` (тема), `.lng` (44px), `.who`. `.compact` только усиливает границу (`--line-strong`), высота не меняется. До 760px пункты `.links` уходят в нижнюю навигацию, шапка остаётся: логотип, тема, язык, вход.

## Bottom nav `.bnav`
Только до 760px. `position:fixed`, фон `--navbg`, граница сверху, `padding-bottom:env(safe-area-inset-bottom)`. 4 пункта, `min-height:56`, иконка 20 + подпись 12/500. Активный `aria-current=page`: `--accent-student-text` и полоса 2px сверху. Состав и порядок определяет UX. Тело страницы получает `padding-bottom:64px`.

## Footer
Фон `--band`, граница сверху, `padding:40px 0 32px`, 14px `--mut`. Колонки 2fr 1fr 1fr (на телефоне 2 колонки, первая на всю ширину). Ссылки высотой 44, наведение `--ink` с подчёркиванием. Заголовки колонок 13px `--ink`.

## Плавающая кнопка помощника `.fab` (id `fab`)
Графитовая (`--ink`/`--bg`), чтобы не спорить с мятной главной кнопкой. `min-height:48; padding:0 16px; radius 12; 15/500; --shadow`, иконка sparkles 20 + «Помощник». Справа внизу 16px. Наведение: подъём 1px. Фокус со смещением 3px. До 760px подпись остаётся видимой (владелец просил, чтобы помощника было легко найти), `min-height:44`, над нижней навигацией: `bottom:calc(64px + 12px + env(safe-area-inset-bottom))`. Скрыта, пока `hidden`.
