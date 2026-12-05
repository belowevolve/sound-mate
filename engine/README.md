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
4. [signal.tsx](../src/features/soundscape/signal.tsx) рисует историю пиков мастер-выхода из `AnalyserNode`. Индикаторы дорожек используют пики после регулятора уровня, до мастер-громкости.

## Где менять звук

- [scene.rs](src/scene.rs) — шесть рукописных частей сцены. `bars` задаёт длительность части, `dynamics` задаёт целевые уровни, а `harmony` меняет аккорд и бас в указанных тактах. `piano` содержит только сыгранные ноты. Пустая фраза даёт затихнуть хвостам. Такты и шестнадцатые считаются с нуля, ноты заданы номерами MIDI.
- [recording.rs](src/recording.rs) — акустические хэты, малый и тихие удары из той же установки, контрабас, пианино и дождевая текстура. Здесь происходит транспонирование, наложение ударов и кроссфейд записи. [Источники записей](samples/SOURCES.md)
- [kit.rs](src/kit.rs) — форма синтезируемой бочки.
- [lib.rs](src/lib.rs) — плавный переход громкости между частями и перекрытие аккордов. Когда две гармонии содержат одну ноту, её фаза продолжается.
- [mix.ts](../src/features/soundscape/mix.ts) — видимые диапазоны и исходные настройки редактора. `Mix::default()` в Rust задаёт параметры нативных вызовов. Браузер передаёт свой микс при запуске.

## Transition and variation

The last two bars interpolate toward the next part's mix. A lighter drum pattern answers the full break on the way down, and the quiet sections retain a low pulse. The piano rotates through four written variants with different pitches and rests. Its notes can overlap without shortening each other's tails.
