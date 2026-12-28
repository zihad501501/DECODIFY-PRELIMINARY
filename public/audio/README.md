# Put your audio here

The game makes its own music and effects in `src/core/music.ts` and
`src/core/audio.ts`, and its voice clips live in `public/voice/`. Use this folder if
you would rather load recorded audio.

Suggested files:

| Key     | File        | When                |
| ------- | ----------- | ------------------- |
| `jump`  | `jump.wav`  | player jumps        |
| `coin`  | `coin.wav`  | coin collected      |
| `stomp` | `stomp.wav` | enemy stomped       |
| `music` | `music.ogg` | looping level theme |

Load them in `src/scenes/BootScene.ts` → `PreloadScene.preload()`:

```ts
this.load.audio('jump', 'audio/jump.wav');
this.load.audio('music', 'audio/music.ogg');
```

Keep files small, and guard playback so deleting this folder never breaks the
game:

```ts
if (scene.sound.get(key)) scene.sound.play(key, { volume: 0.6 });
```

Only use audio you can license. Record the source and license in
`docs/ASSETS.md` or a `CREDITS.md`.
