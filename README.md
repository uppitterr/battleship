# Battleship Online

Стартовый проект онлайн-морского боя: Vite + JavaScript + Supabase Realtime + Vercel.

## Что уже есть
- Лобби с никнеймом без регистрации
- Создание комнаты и подключение по пятизначному коду
- Расстановка флота вручную или случайно
- Игровое поле и передача хода через Supabase Realtime
- Локальная статистика побед/поражений в браузере
- Адаптивный тёмный военно-морской интерфейс

## 1. Запуск локально
Требуется Node.js 20+.

```bash
npm install
cp .env.example .env
npm run dev
```

## 2. Подключить Supabase
1. Создайте проект на https://supabase.com/.
2. Откройте SQL Editor и выполните содержимое `supabase/schema.sql`.
3. В Project Settings → API скопируйте Project URL и anon/public key.
4. Заполните `.env`:

```env
VITE_SUPABASE_URL=https://ВАШ-ПРОЕКТ.supabase.co
VITE_SUPABASE_ANON_KEY=ВАШ_ПУБЛИЧНЫЙ_ANON_КЛЮЧ
```

5. Перезапустите `npm run dev`.

## 3. Опубликовать на GitHub
Создайте пустой репозиторий на GitHub, затем в папке проекта:

```bash
git init
git add .
git commit -m "Initial Battleship Online project"
git branch -M main
git remote add origin https://github.com/ВАШ_ЛОГИН/ВАШ_РЕПОЗИТОРИЙ.git
git push -u origin main
```

Не добавляйте `.env` в GitHub. Добавьте его в `.gitignore` (если файла нет).

## 4. Деплой на Vercel
1. Откройте https://vercel.com/new и импортируйте GitHub-репозиторий.
2. Framework Preset: Vite; Build Command: `npm run build`; Output Directory: `dist`.
3. В Settings → Environment Variables добавьте `VITE_SUPABASE_URL` и `VITE_SUPABASE_ANON_KEY`.
4. Нажмите Deploy.

## Важно перед публичным запуском
Это MVP-прототип. SQL-политики сейчас разрешают чтение и изменение всех комнат всем посетителям. Не используйте его для чувствительных данных или публичных соревнований. Перед открытым релизом нужно перенести игровые действия в проверяемые серверные RPC-функции, ограничить доступ к комнатам, валидировать ходы и добавить защиту от повторных/поддельных запросов. Статистика пока хранится только локально в браузере и не синхронизируется между устройствами.
