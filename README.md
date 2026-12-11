# Платформа многокритериальных генетических алгоритмов

Клиент-серверное веб-приложение для решения многокритериальных задач оптимизации с помощью **NSGA-II** и **VEGA**. Поддерживаются сохраняемые **сценарии** (постановки задач) с загрузкой CSV.

Тема курсового проекта: *«Применение генетических алгоритмов для решения многокритериальных задач»*.

## Стек

| Слой | Технология |
|------|------------|
| Frontend | Next.js (App Router), TypeScript, Tailwind |
| Backend | FastAPI, NumPy |
| Auth / БД | Локальный режим (JWT + JSON) или **Supabase** |
| Сдача | Docker Compose |

## Типы задач (сценарии)

1. **portfolio** — шаблон портфеля: max доходность, min риск (CSV доходностей).
2. **linear_mo** — шаблон: две линейные цели по CSV коэффициентов + границы.
3. **zdt** — бенчмарк ZDT1/ZDT2 (без CSV).
4. **custom** — свободный формат: свои имена/направления критериев, границы, CSV коэффициентов.

В комплекте три системных демо-сценария (шаблоны).

## Что подготовить

1. **Node.js 20+** и **Python 3.11+**
2. (Желательно) **Docker Desktop**
3. Для облачного режима — проект **Supabase** и ключи (см. `.env.example`):
   - `SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` / `SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `SUPABASE_JWT_SECRET` (Settings → API → JWT Secret)
4. Применить SQL из `supabase/migrations/` в SQL Editor (или через MCP), создать bucket `datasets`

По умолчанию приложение стартует в **`AUTH_MODE=local`** — облако не обязательно для разработки и демонстрации.

## Быстрый старт (локально)

Самый простой способ на Windows:

```bat
run.bat
```

Скрипт поднимет API (`:8000`) и UI (`:3000`), при необходимости создаст venv и поставит зависимости.

Вручную:

```bash
# 1. Переменные окружения
copy .env.example .env

# 2. Backend
cd backend
py -3 -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000

# 3. Frontend (другой терминал)
cd frontend
npm install
npm run dev
```

Откройте http://localhost:3000 — зарегистрируйтесь и запустите демо-сценарий «Портфель (sample)».

При старте `run.bat` создаёт админа (если ещё нет):

| | |
|--|--|
| Email | `test_admin@gmail.com` |
| Пароль | значение `ADMIN_BOOTSTRAP_PASSWORD` (по умолчанию `Admin123!`) |

Админ видит пункт «Админ»: статистика и правка системных демо. Список админ-email — `ADMIN_EMAILS` в `.env`.

Демо-пользователь (не админ) — см. [`docs/DEMO_ACCOUNT.md`](docs/DEMO_ACCOUNT.md):

| | |
|--|--|
| Email | `demo_user@mko-ga.local` |
| Пароль | `DemoUser123!` |

API-документация: http://localhost:8000/docs

Учебные материалы (статья, методичка, бланк, черновик отчёта): [`docs/materials/`](docs/materials/).

## Docker Compose

Нужен установленный Docker Desktop. Файлы `docker-compose.yml`, `backend/Dockerfile`, `frontend/Dockerfile` уже в репозитории.

```bash
copy .env.example .env
docker compose up --build
```

- UI: http://localhost:3000  
- API: http://localhost:8000  

Если Docker ещё не установлен — используйте локальный запуск (выше).  

## Деплой на Vercel (frontend + FastAPI services)

В корне лежит [`vercel.json`](vercel.json): сервисы `frontend` (Next.js) и `backend` (`app.main:app`), rewrite `/api/*` → FastAPI.

1. Залейте репозиторий на GitHub и импортируйте проект в Vercel (Root Directory — корень репо, не `frontend/`).
2. Environment Variables (Production), минимум:
   - `NEXT_PUBLIC_API_URL=` *(пустая строка)*
   - `NEXT_PUBLIC_AUTH_MODE=local` (или `supabase`)
   - `AUTH_MODE=` тот же режим
   - `JWT_SECRET=` длинная случайная строка
   - `API_CORS_ORIGINS=https://<ваш-проект>.vercel.app`
   - при необходимости `ADMIN_EMAILS`, ключи Supabase
3. Deploy. UI и API будут на одном домене: `/` → Next.js, `/api/...` → FastAPI.

Локальный JSON-store на Vercel не персистентен — для постоянных пользователей лучше Supabase.

## Чеклист сдачи / защиты ПО

- [ ] Регистрация и вход работают
- [ ] Видны системные сценарии (portfolio, linear_mo, zdt)
- [ ] Можно создать свой сценарий и загрузить CSV
- [ ] Запуск NSGA-II и VEGA, график Парето, просмотр вектора решения
- [ ] История прогонов и сравнение двух запусков
- [ ] Без `.env` в архиве / git (только `.env.example`)
- [ ] `docker compose up --build` поднимает стек

## Документация

- [ROADMAP.md](ROADMAP.md) — фазы курсовой
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — архитектура
- [docs/DEMO_ACCOUNT.md](docs/DEMO_ACCOUNT.md) — демо-логины

## Структура

```
backend/     FastAPI + ГА
frontend/    Next.js UI
data/        демо-CSV
docs/        архитектура, demo-аккаунты, материалы ПЗ
supabase/    SQL-миграции
vercel.json  Vercel Services (Next.js + FastAPI)
```
