# Звуковое ядро и редактор

```sh
rustup target add wasm32-unknown-unknown
bun run dev
```

Команды `bun run dev` и `bun run build` собирают Rust в WASM. TanStack Start рендерит общий HTML-документ. После правок в Rust при запущенном Vite выполни `bun run audio:build` и обнови страницу. Скрипт ищет стандартный Cargo от rustup, затем Cargo из PATH. Можно выбрать другой Cargo через `AUDIO_CARGO`.

## От Play до индикаторов

1. [player.tsx](../src/features/soundscape/player.tsx) хранит настройки в состоянии React и сохраняет уровни и параметры в localStorage. Solo и mute временно меняют уровни, которые уходят движку. Загруженные аудиофайлы хранятся в текущей вкладке.
2. [audio.ts](../src/features/soundscape/audio.ts) через `AudioContext` открывает аудиовыход и декодирует локальные файлы. [processor.ts](../src/features/soundscape/processor.ts) передаёт команды и сэмплы в WASM.
3. [lib.rs](src/lib.rs) отсчитывает доли, применяет аранжировку, сглаживает параметры и возвращает аудио и пики слоёв. [wasm.rs](src/wasm.rs) связывает его с браузером. Нативный вывод может вызывать тот же `Engine::render` из своего адаптера.
4. Движок передаёт позицию удара или ноты внутри блока аудио. Браузер учитывает задержку вывода, а [очередь событий](../src/features/soundscape/onsets.ts) удерживает импульсы до момента воспроизведения. [stage-art.tsx](../src/features/soundscape/stage-art.tsx) передаёт их вместе с уровнями дорожек в точечные сцены WebGL. Касания создают рябь в Meditation и смещают точки во всех режимах. Индикаторы дорожек используют пики после регулятора уровня, до мастер-громкости.

## Сценарии прослушивания

- **Focus** запускает Golden Hour. В **Meditation** открой Sound settings → Session → Meditation soundscape, чтобы выбрать Singing Bowls, Quiet Forest или Handpan. **Sleep** запускает Nightfall с отдельным фейдером Shore для синтезированного прибоя.
- **Timer** считает только время воспроизведения. Последние 20 секунд звук плавно затихает. Обработчик работает внутри AudioWorklet. При остановке браузером самого аудиоконтекста отсчёт также приостанавливается.
- **Поставка записей.** Скрипт сборки включает Cargo feature `external-banks`. Модуль резервирует буферы под фоновые записи и хэндпан. Браузер загружает исходный стерео PCM для запрошенной сцены и преобразует каналы в [фоновом потоке](../src/features/soundscape/bank-worker.ts). При прослушивании чаш или хэндпана приложение заранее готовит Quiet Forest, если браузер не сообщает об экономии трафика или медленном соединении. Worklet заполняет буферы по частям и подтверждает готовность перед переключением. При размещении приложения копируй весь каталог клиентской сборки вместе с файлами .pcm. Сборка Cargo без этого флага включает все записи.
- **Проверки.** В корне запусти `bun test`, затем `cargo test --release --manifest-path engine/Cargo.toml`.

## Где менять звук

- [scene.rs](src/scene.rs) — рисунок брейка и шесть частей. `bars` задаёт длительность, `dynamics` — уровни, `harmony` — смены аккорда. Ноты заданы в MIDI, такты и шестнадцатые считаются с нуля.
- [motif.rs](src/motif.rs) — профили настроения и планировщик фраз. Минимальный интервал считается в секундах, вступление привязано к свободному такту.
- [themes.rs](src/themes.rs) — самостоятельные темы с собственным временем, звуковыми банками и правилами вступлений. Здесь задаются этапы, паузы между акцентами и переходы между темами.
- [arrangement.rs](src/arrangement.rs) — выбор следующей части и огибающая, идущая через обе стороны её границы.
- [recording.rs](src/recording.rs) — загрузка PCM, транспонирование, хвосты ударов и склейка фоновых текстур. [Источники записей](samples/SOURCES.md)
- [pad.rs](src/pad.rs) — пэд из двух записей группы виолончелей. Общая нота продолжает играть при смене гармонии. Остальные ноты мягко входят и уходят.
- [space.rs](src/space.rs) — короткие отражения для пианино. Регулятор ширины управляет боковым сигналом, бочка и бас остаются по центру.
- [lib.rs](src/lib.rs) — выбор ударов по силе, сглаживание уровней и мастер-выход.
- [mix.ts](../src/features/soundscape/mix.ts) — видимые диапазоны и исходные настройки редактора. `Mix::default()` в Rust задаёт параметры нативных вызовов. Браузер передаёт свой микс при запуске.
- [Анализ звука](AUDIO-ANALYSIS.md) — замеры, методика и исследования по выбору сэмплов и переходам.

## Session controls

- **Session** applies arrangement changes at the next bar. Passage color sets an opening or eases new voicings into an active passage. Development and Next passage steer the next part. Changing the seed redirects future choices while the clock and current playheads continue.
- **New variation** beside Play rolls a fresh seed for the active session, including while paused. The next bars and phrases use it as they enter.
- **Theme** switches live over 2.4 seconds after the selected recordings are ready. A new switch starts at the gains already heard. Lo-fi keeps its playhead and ambient scenes park their bed and phrase positions once the fade has finished. Returning to a scene resumes from that position.
- **Meditation soundscape** switches between Singing bowls, Quiet forest and Handpan. Singing bowls has Bowl & chime, Bowl sustain and Wind & air. Quiet forest has Forest ambience and Distant birds. Its ambience crossfades between leaves and light rain while short calls enter separately. Handpan has its own sound and a separate Strings fader.
- **Handpan harmony** appears in Session when Handpan is selected. Open and Minor start from Dm(add9) and take different routes back to it. Evolving alternates the routes. A live change takes effect when the next phrase opens.
- **Sleep melody** starts with two A4–F4–E4 phrases on the Knight upright. Returning motif varies the final note later on. **Sleep background** can crossfade recordings using the Room tone sample weights or hold the current recording. The Piano track has its own spacing, sample weights and imports.
- **Mood** starts easing the mix as soon as it changes. Harmony follows at the next bar and the drum patterns blend over two bars. Flow leaves gaps in the break, Rest puts strings and ambience first, and Groove keeps the break forward. Rain Room gives the field recordings more space and uses its own chord progression. Slow Breaks places the backbeat on beat three and moves through Am7, Fmaj9 and Cadd9. **Piano appearances** controls future entries while a sounding phrase finishes.
- **Live mix** changes playback immediately. Tempo goes from 55 to 160 BPM. As tempo rises, the break removes secondary hits and shortens the hi-hat tails.
- **Fade on each side** sets the time before and after the midpoint of the section transition. The chord can change a bar later, and the ambience begins its own fade two bars into the part. A fixed seed reproduces the choices when the same settings are used.
- **Sample mix** sets how often a recording plays across sections. The section uses one position in the weight ranges for every layer, so matching drum weights keep the kit together. A zero weight stops new hits and releases the current ambience. Existing tails can finish. Mix weights are saved locally. Pitched recordings and ambience keep both channels of a stereo import for the current tab.
- **Play** beside a recording auditions its PCM in isolation, including files with zero weight. The preview plays up to five seconds without advancing the arrangement.

## Как работать со своими записями

1. Выбери **Woodland texture** в Focus, открой **How to use a recording**, нажми **Load example**. Появится `Forest rain.wav`. Кнопка Play у записи даёт услышать её отдельно, а **Use only this file** временно отдаёт ей всю дорожку. **Restore saved weights** возвращает прежний микс.
2. Для баса выбери **Bass** и загрузи одну ноту, например `Double bass E2.wav` из примера. **Source note** — исходная нота записи. У примера E2 подставляется автоматически. Для барабанов загрузи один удар. Для фона подойдёт несколько секунд ровного звука.
3. Кнопка **Download** даёт тот же WAV для ручного импорта. Записи остаются в текущей вкладке. Настройки сессии, фейдеры и веса встроенных записей сохраняются между визитами.

## Как связаны настройки и звуки

| Часть продукта | Что уже хранит и меняет |
| --- | --- |
| Настроение | Роли слоёв, характер рисунка и политика появления мотива |
| Сессия | Настроение, начальное состояние, seed и правила переходов |
| Микс | Темп, фейдеры, пространство, тембр и веса записей независимо от сессии |
| Банк записей | Встроенные файлы с лицензией и настройкой строя, предпрослушивание и один импорт на дорожку |

Для постоянной библиотеки пригодится отдельное локальное хранилище исходных файлов с ID, исходной нотой, точками обрезки и тегами. Пресет сможет ссылаться на эти ID вместе с настройками сессии и микса. Тогда одну запись можно переиспользовать в разных настроениях и переносить проект с его файлами.
