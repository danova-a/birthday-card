# 🎂 Открытка для Даши

Интерактивная открытка с днём рождения: воздушные шарики, торт со свечами, конверт с письмом,
звёздное небо и ваша песня.

## Что уже настроено

| Что | Значение | Где менять |
|---|---|---|
| Имя именинницы | Даша | `config.js` → `partnerName` |
| Дата рождения | 23 декабря 2026 г. (в `config.js`: `2026-12-23`) | `config.js` → `birthdayDate` |
| Текст поздравления | «С днём рождения, дорогая! 🎉 Это песня написана специально для тебя 🎵💜» | `config.js` → `letterText` |
| Подпись | Алёна Д. | `config.js` → `creatorName` |
| Фразы при лопании шариков | 13 пожеланий | `config.js` → `romanticSentences` |
| Музыка | `assets/audio/hbdmusic.mp3` (играет по кругу) | `config.js` → `musicFiles` |
| Фото | нет (блоки фото скрыты) | `config.js` → `images` |

## Как поменять

1. **Тексты и имя** — откройте `config.js` и отредактируйте значения.
2. **Музыка** — замените файл `assets/audio/hbdmusic.mp3` своим (имя файла должно остаться тем же).
3. **Фото** — положите файлы в папку `assets/images/`, затем в `config.js`:
   ```js
   images: {
     cover: "assets/images/main.jpg",
     memories: ["assets/images/photo-1.jpg", "assets/images/photo-2.jpg"]
   }
   ```

## Важно про музыку 🔊

Браузеры запрещают автозапуск звука до первого действия пользователя, поэтому песня
стартует **после первого клика (тапа) по экрану**. Кнопка с динамиком в правом верхнем
углу включает и выключает музыку.

## Как это работает

- `index.html` — разметка страницы;
- `style.css` — все стили и анимации;
- `config.js` — настройки (имя, дата, текст, подпись, музыка, фото);
- `script.js` — логика: музыка (`const bgMusic = new Audio(CONFIG.musicFiles.bgMusic)`),
  шарики, свечи, письмо, звёзды.

## Благодарность

Шаблон: [ravanaliyev/birthday-surprise-website](https://github.com/ravanaliyev/birthday-surprise-website)
(MIT License, © 2026 Ravan Aliyev — см. файл `LICENSE`).
