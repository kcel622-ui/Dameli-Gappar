# DAMELI GAPPAR — сайт студии наращивания ресниц

Статический сайт (HTML + CSS + JS) и одна serverless-функция для приёма заявок. Сборка не нужна.

## Структура
```
index.html          страница (все секции)
css/styles.css      стили, палитра в :root, адаптив (1180 px и 820 px)
js/main.js          прайс (массив S), меню, FAQ, форма записи, WhatsApp-кнопка
img/hero.jpg        фото первого экрана (670×760, 1005×1140 px)
img/master.jpg      фото мастера (500×548)
api/booking.js      POST /api/booking — приём заявок (Vercel Function)
favicon.svg, robots.txt
vercel.json         заголовки и кеш
.env.example        переменные для уведомлений в Telegram
```
Шрифты (Cormorant Garamond, Cormorant SC, Inter) подключаются с Google Fonts в `<head>` страницы.

## Запуск локально
- Только сайт: `npm start` (откроется http://localhost:3000). Заявки при этом сохраняются в браузере.
- Сайт вместе с API: `npm i -g vercel`, затем `vercel dev`.

## Публикация на Vercel
**Через GitHub:** загрузите папку в репозиторий → vercel.com → *Add New → Project* → выберите репозиторий. Framework Preset: **Other**, Build Command и Output Directory оставьте пустыми.

**Через CLI:** `npm i -g vercel`, в папке проекта `vercel`, затем `vercel --prod`.

## Заявки мастеру
1. Создайте бота в Telegram через @BotFather, получите токен.
2. Напишите боту любое сообщение и узнайте свой chat_id (например, через @userinfobot).
3. В Vercel: *Project → Settings → Environment Variables* добавьте `TELEGRAM_BOT_TOKEN` и `TELEGRAM_CHAT_ID`, затем сделайте Redeploy.

Без этих переменных заявка записывается в логи функции (*Project → Logs*). Кнопка «Отправить мастеру в WhatsApp» (+7 771 366 58 88) работает независимо: номер задан в `js/main.js` (`wa.me/77713665888`).

## Что редактировать
- Цены и услуги: массив `S` в начале `js/main.js`.
- Цвета: переменные в `:root` в `css/styles.css`.
- Фото: заменить файлы в `img/` (сохраняя пропорции).
