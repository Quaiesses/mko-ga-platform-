# Демо-учётки для входа

Учётные записи для локальной демонстрации и проверки UI (`AUTH_MODE=local`).  
Пароли учебные — не используйте их как боевые секреты.

## Обычный пользователь (создан в локальном store)

| Поле | Значение |
|------|----------|
| Email | `demo_user@mko-ga.local` |
| Пароль | `DemoUser123!` |
| Имя | Demo User |
| Роль | пользователь (сценарии, прогоны, сравнение) |

Создание / проверка:

```bat
backend\.venv\Scripts\python -c "import sys; from pathlib import Path; sys.path.insert(0, 'backend'); from app.store import get_store; print(get_store().ensure_user('demo_user@mko-ga.local', 'DemoUser123!', 'Demo User'))"
```

Или зарегистрируйтесь через `/register` с теми же данными.

## Администратор (bootstrap через `run.bat` / `ensure_admin.py`)

| Поле | Значение |
|------|----------|
| Email | `test_admin@gmail.com` |
| Пароль | `Admin123!` (или `ADMIN_BOOTSTRAP_PASSWORD` из `.env`) |
| Роль | админ (если email в `ADMIN_EMAILS`) |

```bat
backend\.venv\Scripts\python backend\scripts\ensure_admin.py
```

## Важно для Vercel

При `AUTH_MODE=local` файловое хранилище на serverless **не сохраняется** между запросами надёжно.  
Для публичного деплоя предпочтительно `AUTH_MODE=supabase` и свои пользователи в Auth.  
Эти логины рассчитаны на **локальный** запуск и защиту курсовой.
