# Supabase

1. Создайте проект на https://supabase.com
2. Скопируйте URL, anon key, service role key, JWT secret в корневой `.env`
3. В SQL Editor выполните [`migrations/001_init.sql`](migrations/001_init.sql)
4. Storage → New bucket → имя `datasets`, private
5. Политика Storage (пример): объекты только в папке `auth.uid()::text`

Для разработки по умолчанию достаточно `AUTH_MODE=local` без облака.
