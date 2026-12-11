# Архитектура

## Обзор

Клиент-серверное приложение: браузер (Next.js) обращается к FastAPI. Аутентификация — локальный JWT (`AUTH_MODE=local`) или проверка JWT Supabase (`AUTH_MODE=supabase`).

**Хранение данных:**
- `AUTH_MODE=local` — JSON в `backend/data/store`, CSV в `backend/storage`
- `AUTH_MODE=supabase` — Auth + таблицы `scenarios` / `optimization_runs` / `pareto_points` в проекте mko; CSV локально (и зеркало в Storage `datasets`). Проверка access token через Auth API.

```mermaid
flowchart LR
  UI[Next.js] -->|Bearer JWT| API[FastAPI]
  UI -->|Auth| Auth[Local JWT / Supabase Auth]
  API --> GA[NSGA-II / VEGA / Симплекс]
  API --> Store[JSON store / Supabase DB]
  API --> Files[CSV storage]
  GA --> Problems[portfolio / linear_mo / zdt / custom]
```

## Роли

| Роль | Как задаётся | Возможности |
|------|--------------|-------------|
| Пользователь | любой зарегистрированный аккаунт | демо: просмотр и запуск; свои сценарии (CRUD, CSV); история и сравнение своих прогонов; экспорт CSV/PNG/PDF |
| Админ | email в `ADMIN_EMAILS` (по умолчанию `test_admin@gmail.com`) | всё выше + `/admin` (статистика) + правка системных сценариев и их CSV |

Флаг `is_admin` отдаётся в `/api/auth/me` и в ответе login/register. Отдельной таблицы ролей нет. Учётка админа создаётся скриптом `backend/scripts/ensure_admin.py` (пароль `ADMIN_BOOTSTRAP_PASSWORD`).

Системные сценарии (`is_system`) для обычных пользователей **read-only**; правки — через копию или админ-API.

## Сценарий

Именованная постановка:

| Поле | Назначение |
|------|------------|
| `problem_type` | `portfolio` \| `linear_mo` \| `zdt` \| `custom` |
| `config` | границы, имена критериев, параметры типа |
| `default_ga_params` | population, generations, pc, pm, операторы, seed |
| `dataset_path` | путь к CSV (если нужен) |
| `is_system` | системный демо (read-only для user) |

## Движок оптимизации

- Вход: функция `evaluate(x) -> objectives[]`, направления min/max, bounds, repair/constraints.
- **NSGA-II**: non-dominated sorting + crowding distance.
- **VEGA**: подпопуляции по каждому критерию, затем слияние.
- **Симплекс (ε-constraint)**: точный метод для `linear_mo` / `custom` — оптимизация критерия 0 при сетке ограничений на критерий 1; каждая ЛП-задача решается `scipy.optimize.linprog` (HiGHS). Число точек сетки — из `population_size`.
- Операторы ГА: кроссовер `sbx` \| `blend`, мутация `polynomial` \| `gaussian` (не используются для симплекса).
- Выход: множество недоминируемых точек `{x, objectives}` + `metrics.history`.

### portfolio

CSV: строки времени, столбцы активов → средний вектор доходностей \(r\) и ковариация \(\Sigma\).  
\(f_1 = w^\top r\) (max), \(f_2 = \sqrt{w^\top\Sigma w}\) (min), \(w_i\ge 0\), \(\sum w_i=1\).

### linear_mo

CSV: две строки коэффициентов целей (или секции в config) + bounds.  
\(f_k = c_k^\top x\), направления из config.

### zdt

Стандартные ZDT1/ZDT2, \(n\) переменных в \([0,1]\), оба критерия minimize.

### custom (свободный формат)

Тот же движок, что у linear_mo: CSV коэффициентов двух целей, `maximize[]`,
границы `low`/`high`, опционально simplex. Пользователь задаёт имена и направления
критериев в мастере.

## API (основные маршруты)

- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`
- `CRUD /api/scenarios`, `POST /api/scenarios/{id}/dataset`, `POST .../duplicate`
- `POST /api/optimize`
- `GET /api/runs`, `GET /api/runs/{id}`, `POST /api/runs/compare`
- `GET /api/admin/stats`, `GET/PATCH /api/admin/scenarios/{id}`, `POST .../dataset`
- `GET /api/health`

## Защита информации

- Обязательный Bearer JWT для мутаций и истории
- Изоляция данных по `user_id` (RLS в Supabase / фильтры в local store)
- Админ-маршруты через `require_admin` (email ∈ `ADMIN_EMAILS`)
- Валидация Pydantic, лимиты population/generations/размера CSV
- Секреты только в `.env`
