# Oído

App para entrenar el oído: suena una nota de piano y tú dices cuál es. Empieza con dos notas y termina con las doce en cinco octavas.

**Abrir:** https://juanpablogza1.github.io/Oido/

## Instalar en el celular
- **iPhone (Safari):** Compartir y luego «Agregar a inicio». Ábrela desde ahí: el récord se guarda dentro de la app instalada, no en Safari.
- **Android (Chrome):** menú ⋮ y «Instalar app».

Funciona sin conexión y solo en vertical.

## Qué trae
- **Do de referencia opcional:** apagado de inicio; se pide con un botón o se vuelve automático en Ajustes o en la hoja de cada nivel.
- **30 niveles** en cinco capítulos: teclas blancas, teclas negras, cualquier octava (solo el nombre), nota y octava, oído absoluto (sin Do de referencia). Con 70 % de aciertos se abre el siguiente.
- **Sin fin:** tres vidas y todas las notas desde el inicio. Cuatro modos: con o sin negras, y con o sin octava. Cada uno con su récord.
- **Piano libre:** toca y mira el color y la figura de cada nota.
- **Récord histórico:** mejor racha, precisión, tiempo de respuesta, dominio por nota, las que confundes, 14 días y partidas. Se puede respaldar y restaurar desde Ajustes.

Las notas que más fallas salen más seguido.

## Diseño
El silencio es gris y el sonido es color: cada nota tiene un color y una figura de Chladni (el patrón que forma la arena sobre una placa que vibra). La octava cambia la luz del color, aprieta la figura y angosta la letra.

## Estructura
- `js/music.js` notas, colores y figuras. `js/levels.js` niveles y modos. `js/engine.js` reglas de la partida. `js/store.js` récord.
- `js/audio.js` piano. `js/sand.js` placa de arena. `js/keyboard.js` teclado. `js/app.js` pantallas.
- `sw.js` modo sin conexión: **sube `VERSION` en cada publicación** para que el teléfono baje los cambios.
- `tools/` regenera íconos (`build-icons.py`), muestras (`build-samples.py`) y el signo ♯ (`build-sharp.py`).
- Pruebas: `npm test`.

## Créditos
Piano: Salamander Grand Piano V3 de Alexander Holm, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/); recortado, con volumen parejo y afinado a La 440. Letra: Anybody (SIL OFL, ver `fonts/LICENSE-Anybody.txt`). Íconos: Phosphor (MIT).
