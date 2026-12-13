[![Sound Mate — Focus · Meditation · Sleep](public/cover.png)](https://sound-mate.vercel.app/)

<p align="center"><a href="https://sound-mate.vercel.app/"><strong>Открыть Sound Mate ↗</strong></a></p>

**Sound Mate** собирает музыку прямо в браузере. В наушниках звучат фортепиано, виолончель, мягкие ударные и полевые записи. Пока вы слушаете, меняются аранжировка и рисунок частиц на экране.

<p align="center">
  <img src="docs/screens/focus.png" width="32%" alt="Focus — золотые нити">
  <img src="docs/screens/meditation.png" width="32%" alt="Meditation — круги на воде под звуки хэндпана">
  <img src="docs/screens/sleep.png" width="32%" alt="Sleep — звёздное небо">
</p>

## Что послушать

| Режим | Как звучит | Что настроить |
| --- | --- | --- |
| **Focus** | Ломаный ритм, контрабас и короткие фразы фортепиано | Выберите настроение в Session или уберите ударные в Mixer. |
| **Meditation** | По умолчанию звучит хэндпан со струнными. Можно выбрать поющие чаши или лес с голосами птиц. | Откройте Sound settings → Session → Meditation soundscape. |
| **Sleep** | Тихая комната, редкие ноты и синтезированный прибой | Подберите громкость Shore и включите таймер. |

Нажмите **Play**, чтобы начать. Выберите режим над кнопками плеера. Мишень включает Focus, лотос — Meditation, месяц — Sleep. Касание экрана сдвигает частицы, а в Meditation оставляет круги на воде. Кнопка в правом верхнем углу скрывает управление. На компьютере пробел ставит музыку на паузу.

**Таймер** считает минуты прослушивания. Во время паузы отсчёт останавливается, а последние 20 секунд звук плавно затихает. Настройки сохраняются в браузере. Свои записи можно добавить во вкладке Track, они остаются в текущей вкладке браузера.

## Как это работает

Аудиодвижок на Rust компилируется в WebAssembly и работает в AudioWorklet. Он передаёт время каждой ноты и удара с точностью до сэмпла. WebGL учитывает задержку аудиовыхода и меняет движение частиц в такт. При смене режима те же точки перемещаются в новую сцену.

В переключателе режимов 29 SVG-точек собираются в мишень, лотос или полумесяц. Остальные иконки плеера и микшера используют общую сетку 7 × 7. На телефоне потяните панель настроек вниз или коснитесь точечной ручки, чтобы закрыть её.

[Устройство движка](engine/README.md) · [Разбор звука](engine/AUDIO-ANALYSIS.md) · [Источники записей](engine/samples/SOURCES.md) · [Обложки](docs/landscapes.md) · [Лицензии шрифтов и графики](public/licenses)

## Запуск

Понадобятся [Bun](https://bun.sh/) версии 1.4.5 или новее и [Rust через rustup](https://rustup.rs/).

```sh
git clone https://github.com/belowevolve/sound-mate.git
cd sound-mate
rustup target add wasm32-unknown-unknown
bun install --frozen-lockfile
bun run dev
```

Команда `bun run dev` собирает аудиодвижок перед запуском Vite. После правок в Rust выполните `bun run audio:build` и обновите страницу.

### Проверки и сборка

```sh
bun run lint
bun --bun tsc --noEmit
bun test
cargo test --release --manifest-path engine/Cargo.toml
bun run build
```

Готовый сайт находится в `dist/client`. Для воспроизведения через AudioWorklet откройте его по HTTPS или на localhost.
