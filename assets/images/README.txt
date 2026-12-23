Сюда можно положить фото для открытки.

Например:
  assets/images/main.jpg      -> главное фото в письме
  assets/images/photo-1.jpg   -> фото-сердечки внизу письма

После этого пропишите пути в config.js:

  images: {
    cover: "assets/images/main.jpg",
    memories: ["assets/images/photo-1.jpg", "assets/images/photo-2.jpg"]
  }

Пока файлов нет — блоки с фото на странице просто скрыты.
