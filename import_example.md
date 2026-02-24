# Пример данных для импорта в Travel Book

## Формат Excel файла

Файл должен содержать следующие колонки:

| Колонка | Обязательная | Описание |
|---------|--------------|----------|
| country | Да | Название страны |
| country_flag | Нет | Эмодзи флага (🇹🇭) |
| city | Да | Название города |
| district | Нет | Название района |
| name | Да | Название места |
| category | Да | Категория (Еда, Жильё, Развлечения и т.д.) |
| description | Нет | Описание места |
| address | Нет | Адрес |
| cover_image | Нет | URL обложки |
| media_urls | Нет | URL фото/видео через ; |
| is_vip | Нет | TRUE/FALSE для VIP контента |

## Пример данных

```
country,country_flag,city,district,name,category,description,address,cover_image,media_urls,is_vip
Таиланд,🇹🇭,Бангкок,Сукхумвит,Tasty Thai,Еда,Отличный тайский ресторан,123 Sukhumvit Rd,https://i.ibb.co/xxx/cover.jpg,https://i.ibb.co/xxx/photo1.jpg;https://i.ibb.co/xxx/photo2.jpg,FALSE
Таиланд,🇹🇭,Бангкок,Сукхумвит,Rooftop Bar,Развлечения,Бар с видом на город,456 Sukhumvit Rd,https://i.ibb.co/xxx/bar.jpg,https://youtu.be/VIDEO_ID;https://i.ibb.co/xxx/view.jpg,FALSE
Таиланд,🇹🇭,Пхукет,Патонг,Beach Resort,Жильё,Отель на берегу,Patong Beach,https://i.ibb.co/xxx/hotel.jpg,,TRUE
```

## Как загрузить фото на imgbb.com (бесплатно)

1. Зайти на https://imgbb.com
2. Нажать "Start uploading"
3. Выбрать фото
4. После загрузки скопировать "Direct link" - это и есть URL для Excel

## Как добавить YouTube видео

Просто скопировать ссылку на видео:
- `https://youtu.be/VIDEO_ID`
- `https://youtube.com/watch?v=VIDEO_ID`

## Несколько медиа файлов

Разделяйте URL точкой с запятой (;):
```
https://i.ibb.co/photo1.jpg;https://i.ibb.co/photo2.jpg;https://youtu.be/VIDEO_ID
```
