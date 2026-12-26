# Карта проекта для редизайна

Снимок ветки `redesign-saas` на 26.12.2026 (коммит `29614bd`, до изменений). Номера строк указывают на этот снимок: после разноса файлов (этап 1) ищите по имени функции. Общее описание продукта: `PROJECT.md`.

## 1. Файлы и слои

| Слой | Файл | Строк | Что внутри |
|---|---|---|---|
| Страница | `index.html` | 1958 | CSS 35–561, разметка 563–791, подключение скриптов 794–800, ядро 801–1860, движение 1861–1917, карусель 1919–1953 |
| Модули | `chat.js` / `career.js` / `team.js` | 168 / 91 / 246 | помощник в опросе / карта профессии / командные проекты |
| Язык | `lang.js`, `kk.js` | 58, 1361 | `L()`, `L.page()`, кнопка языка / словарь `window.MANSAP_KK`, 1356 ключей |
| Бегунок вкладок | `glass.js`, `glass.css` | 47, 14 | общий с `admin.html` |
| Стили модулей | `chat.css`, `career.css`, `team.css` | 29, 37, 35 | |
| Отдельные страницы | `admin.html`, `reset.html`, `404.html`, `privacy.html` | 291, 113, 62, 161 | у каждой своя копия токенов и стартового скрипта темы |
| База | `supabase/schema.sql`, `admin.sql`, `auth-mail.sql` | 1136, 155, 35 | таблицы, RLS, функции |
| Письма и ИИ | `google/apps-script.gs` | 232 | `doGet` 26, `doPost` 32 |
| Дизайн-система | `design-system/mansap/` | | `MASTER.md`, `tokens.json`, `palette.css` |

Сборки нет. Хостинг: GitHub Pages и Vercel, оба из `main`.

## 2. Порядок загрузки (его нельзя нарушить)

1. `<head>`: скрипт языка (ставит `html[lang=kk]` и класс `tr-wait`), скрипт темы (класс `light`), `window.MOTION`, класс `motion`.
2. CSS: `glass.css`, `chat.css`, `career.css`, `team.css`, затем встроенный `<style>`. При равной специфичности побеждает `<style>`.
3. Конец `<body>`: `kk.js` через `document.write` (только казахский) → `lang.js` → `L.page()` → `supabase-js@2` с CDN → `chat.js` → `career.js` → `team.js` → ядро → движение и карусель → `glass.js`.
4. `chat.js`, `career.js`, `team.js` только объявляют фабрики `window.mansapChat/Career/Team`. Вызывает их ядро в конце (1857–1859), уже после первого `render()` (1855).

Ядро обёрнуто в блок `{ … }` (802–1860). Поэтому `const`, `let` и `async function` снаружи не видны, а обычные `function` попадают в `window` (проверено: `render`, `openTask`, `login`, `ask` есть, а `S`, `$`, `sync`, `q` нет).

## 3. Маршруты

`render()` 1719, права `VIEWS/START/ALLOW/NEED/MENU` 1702–1710, слушатель `hashchange` 1851.

| Адрес | Секция | Рендер | Гость | Студент | Компания |
|---|---|---|---|---|---|
| `#home` | `#v-home` | `renderHome` 1086 | да | да | да |
| `#tasks` | `#v-tasks` | `renderFeed` 1142 | да | да | переброс на `#cabinet` |
| `#create` | `#v-create` | `renderCreate` 1161 | окно регистрации | переброс | да |
| `#cabinet` | `#v-cabinet` | `renderCabinet` 1293 | окно регистрации | переброс | да |
| `#portfolio` | `#v-portfolio` | `renderPortfolio` 1505 | окно регистрации | своё | «Студенты» |
| `#p/<id>` | `#v-portfolio` | `renderPublic` 1534 | да | да | да |

- Задание, проект, вход, опрос и все подтверждения живут в одном окне `<dialog id="dlg">`.
- Прокрутка на главной: `data-scroll` = `how`, `tpls`, `prices`, `faq` (1741).
- Хеш занят и письмами Supabase: `HASH0`, `fromMail`, `badLink` (903) читаются до `createClient`.
- На `#cabinet`, `#portfolio`, `#tasks`, `#p/<id>` ведут уже отправленные письма (`notify_payload`, schema.sql 926–1111). Эти адреса должны работать всегда.

## 4. Состояние

| Имя | Строка | Что хранит |
|---|---|---|
| `S = {user, tasks, subs, students}` | 888–893 | копия данных, лежит в `localStorage['mansap-v3']` |
| `contact, claims, stContacts, teams` | 994 | только в памяти, в браузер не сохраняются |
| `prefs, dbDirs, dirsOk` | 829 | ответы опроса, направления из базы |
| `loaded` 894, `loadErr` 1055 | | загрузка и сбой |
| `filter, surveyed, selTpl, pfId` | 897 | фильтр ленты, опрос показан, выбранный шаблон, открытый студент |
| `form` 1183, `lintOk` 1207, `aiRes` 1265 | | правка или повтор задания, принятые замечания, ответ ИИ |
| `askNow` 1361, `reeval` 1457 | | текущее окно `ask()`, решение на переоценке |
| `authMode, backTask` | 1602 | режим входа, задание для возврата |
| `pubCache` 1526, `wcCache` 1337 | | кэш портфолио и контактов |

Поля задания после `mapTask` 988: `id, at, co, coId, title, tpl, dir, res, criteria, about, dl, rw, amt, mat, rev, note, shut` (закрыто в базе), `closed` (закрыто или срок прошёл), `out, outNote, by` (итог до), `n` (решений), `proj, n0`. Поля решения после `mapSub` 989: `id, at, task, st, stId, kind, content, file, ev {c, txt, win, rwd}`.

Ключи браузера: `mansap-v3`, `mansap-theme`, `mansap-lang`, `mansap-cookies`, `mansap-back` и сессия Supabase.

## 5. Функции ядра

- **Данные:** `TPL` 810, `DG` 819, `OWN` 831, `EXAMPLES` 855, `RW` 873, `ERR` 926, `SURVEY` 1099, `MATS` 1184, `RWST` 1348, `FILES` 1578.
- **Сервер:** `fail` 906, `q` 925, `loadUser` 995, `sync` 1002, `notify` 1039, `wipe` 977, `dropSession` 978.
- **Карточки:** `tplCard` 1058, `ownCard` 1069, `taskCard` 1077, `stars` 1050, `winPill` 1053, `empty` 872.
- **Подбор:** `ints` 1096, `fit` 1135, `suits` 1136, `askInterests` 1112, `maybeSurvey` 1138.
- **Форма задания:** `readMats` 1187, `setMats` 1195, `resetForm` 1199, `fillForm` 1200, `lint` 1235, `showLint` 1259, `aiCheck` 1272, `aiUse` 1287, отправка 1773–1798.
- **Кабинет:** `outcomeNote` 1310, `taskActs` 1318, `subBlock` 1458, `awardBox` 1349, `contactPanel` 1332, `fillContacts` 1339, `askTask` 1397, `askSub` 1418, оценка 1799–1811.
- **Окна:** `ask` 1362, `runAsk` 1369, `askContact` 1385.
- **Портфолио:** `pfHtml` 1474, `subState` 1489, `mySubs` 1497, `loadPf` 1527.
- **Задание и сдача:** `openTask` 1546, `submitSolution` 1580.
- **Вход:** `login` 1604, `checkMail` 1630, `mailConfirmed` 1651, `doAuth` 1659.
- **События:** общий `click` 1738, `submit` 1768, `onAct` 1432. Тема 1822–1842.
- **Движение (`window.*`):** `reveal` 1875, `confetti` 1902, живая оценка 1911.

## 6. Обращения к серверу

| Что | Вызов | Откуда |
|---|---|---|
| Чтение | `profiles` (своя строка), `tasks`, `projects`, `submissions` + `profiles(name, study)`, `reward_claims` | `loadUser`, `sync` |
| Функции в `sync` | `task_counts`, `my_contact`, `student_contacts`, `my_prefs`, `dirs`, `team_taken`, `my_teams` | 1010–1023 |
| Запись | `tasks` insert/update/delete, `submissions` insert, `submissions` update `checks, feedback`, хранилище `works` | 1791, 1398–1401, 1594, 1805, 1591 |
| Функции действий | `save_contact`, `save_survey`, `save_interests`, `choose_winner`, `reward_given`, `reward_received`, `reward_missing`, `use_claim`, `finish_without_winner`, `winner_contact`, `public_portfolio` | ядро |
| Модули | `ai_consent` (chat), `save_career` (career), `create_project`, `join_role`, `leave_role`, `team_share`, `free_role`, `extend_project`, `close_project` (team) | |
| Вход | `signUp`, `signInWithPassword`, `resend`, `signOut`, `updateUser({data:{lang}})`; в `reset.html` `resetPasswordForEmail`, `updateUser({password})` | |
| Скрипт Google | GET: `{ai, chat, team}`; POST `action`: `notify`, `ai_check`, `ai_chat`, `ai_team`; `auth_mail` вызывает только база | `MAIL_URL` |

Виды писем: `submitted, evaluated, new_org, winner, reward, review, pending, team, team_org, team_off`.

`sync()` каждый раз загружает **все** видимые задания и решения целиком. Запускается при открытии, возврате на вкладку (1853) и после каждого действия.

## 7. Что модули берут из ядра

| Модуль | Получает | Отдаёт | Ждёт в разметке |
|---|---|---|---|
| `chat.js` | `$ sb q ic esc ask ints live tplOf sync toast errText saveSurvey askInterests aiPing SURVEY DG DIR INTL INTS OWN MAIL_URL st` | `askChat(first)` | `#dlg`, `#ask-form` |
| `career.js` | `$ ic esc ask q sb ints live tplOf score fit rwText fdate sync toast errText EXAMPLES DIR INTL st` | `{html, set, pick}` | `#a-err`; сам рисует `#career`, `#cr-h` |
| `team.js` | `$ ic esc ask q sb ints plural tplOf rwText fdate todayKZ dirPill actBtn subBlock outcomeNote contactLink askContact matRow readMats sync toast errText notify busy aiPing junk late RWI DG DIR INTL OWN MAIL_URL ERR st` | `{feed, open, can, mine, cabinet, create, act, reset}` | `#dlg`, `#dlg-body`, `#c-mode`, `#c-solo`, `#t-new`; переходит на `#portfolio` и `#cabinet` |

`st()` отдаёт свежие `S, prefs, contact, dbDirs, teams, loaded, form`: ядро эти переменные заменяет целиком, поэтому копировать их в модуль нельзя.

Обратные связи: ядро зовёт `team?.feed` 1158, `team?.create` 1162, `team?.cabinet` 1295, `team?.mine` и `career?.html` 1522, `team?.open/can` 1551, `team?.reset` 977. Нет файла или таблицы: раздел просто не виден.

`glass.js` сам следит за `.links, .filters, .seg, .rank, .tabs` и вставляет внутрь элемент `.glass.on`. Поэтому активную кнопку ищут как `button.on`, а не `.on`.

## 8. Локальная проверка

- Сервер `mansap-test` из `.claude/launch.json` (порт 5174): сайт и настоящая `schema.sql` в PGlite, рабочая база не участвует. Аккаунты `org@t.kz`, `new@t.kz`, `s1@t.kz`, `s2@t.kz`, `adm@t.kz`, пароль любой.
- Он подменяет адреса Supabase и скрипта **только внутри `.html`**. Если перенести `SB_URL` и `MAIL_URL` в `.js`, тесты молча пойдут в рабочую базу.
- Файлы сервера лежат во временной папке: её может стереть очистка Windows.
