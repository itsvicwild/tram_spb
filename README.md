# Трамвай № 3 — готовый пакет данных для симулятора

## Состав

- `data/city.json` — добавляет маршрут № 3 в список; маршрут № 64 остаётся маршрутом по умолчанию.
- `data/routes/3/` — метаданные, две направленные линии и расчётное расписание.
- `data/maps/central/` — картографическая основа центральной части Санкт-Петербурга, дороги и перекрёстки.
- Совместимость с флагами OSM-переходов уже добавлена в `main` (движок `20270101-spb-v16`, коммит `1255247`). Дополнительный патч движка не требуется.

## Геометрия маршрута

Источник — OSM route relations `2804937` и `2804938`, дополненные платформенными node references. Прямое направление: Финляндский вокзал → площадь Репина, 8 480,8 м и 20 остановок. Обратное: площадь Репина → Финляндский вокзал, 8 439,0 м и 19 остановок. В единой замкнутой линии пути соединены на обеих конечных; точки и накопленные chainage сохранены в `lines.json`.

## Расписание

Официальная таблица СПб ГУП «Горэлектротранс» для рабочих дней с 29.12.2026 указывает первое/последнее отправление: с Финляндского вокзала 05:58–23:55, с площади Репина 06:20–00:06. Опубликованы диапазоны интервалов по времени суток, а не все минуты отправлений. Поэтому `timetable.json` содержит расчётную сетку, построенную по представительным интервалам внутри этих диапазонов, а не заявляет точность до минуты.

Источник: https://www.electrotrans.spb.ru/passazhiram

## Транспортная модель

- В карте собраны 1 142 направленных автомобильных коридора и 574 прямых продолжения между участками улиц.
- Из OSM выделены 38 регулируемых перекрёстков и 117 подходов с дорожными стоп-линиями.
- На 13 пересечениях трамвайных путей с регулируемыми дорогами настроена отдельная приоритетная фаза трамвая: 12 секунд разрешающего сигнала и 4 секунды на освобождение зоны.
- На 37 перекрёстках предусмотрена пешеходная фаза там, где в выгрузке присутствует размеченный переход.

## Ограничения текущей версии

- Геометрия маршрута, точки остановок и доступные ссылки на платформы взяты из OSM. Полигоны платформ есть не для всех остановок: в этих местах игра использует небольшие приближённые посадочные площадки у бордюра. Предусмотрены два fallback-места.
- Passenger demand weights and 28-minute running time are simulation parameters, not official passenger statistics or a published running-time promise.
- Road surfaces, buildings, water, green areas, track lines, signal/crossing locations and names are included in the central map package.
- The central map includes 1,142 OSM-derived directed road corridors and 574 near-collinear continuation links. Cars can flow straight through 38 modelled signalised controllers. Thirteen rail-road crossings have a separate tram-priority phase, and mapped pedestrian crossings receive a generated walk phase. Turning movements are not modelled yet; vehicles may leave the simulation at unlinked way ends. OSM does not provide controller phase timings, so the 12-second tram phase and 4-second clearance are simulation parameters, not real-world signal plans.
- The Finnish Station stop platform relation (`16206840`) is absent from the source extract. Its terminal stop is retained using the stop-position node and a small approximate landing.

## Attribution

© OpenStreetMap contributors. Data licensed under ODbL: https://www.openstreetmap.org/copyright
## Подключение пакета к репозиторию

Распакуйте содержимое архива в корень `itsvicwild/tram_spb`, сохраняя каталоги. Пакет добавляет `data/routes/3/` и `data/maps/central/`, а его `data/city.json` регистрирует маршрут № 3 и направляет только его на новую карту. Файл `data/city.json` заменяется целиком; остальные каталоги старых маршрутов и `data/map/` не заменяйте. Поддержка флагов переходов уже есть в `main` (движок `20270101-spb-v16`).
