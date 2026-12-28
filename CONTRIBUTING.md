# Make it yours

Fork the repository, run `npm install && npm run dev`, and change something. The browser reloads as you save.

## Five things to try in ten minutes

1. **Write a line of dialogue.** Edit `src/data/voiceLines.json`. Run `npm run voices` to hear it (needs Python, `pip install espeakng-loader`, and FFmpeg). Every line needs a clip; `npm test` tells you if one is missing.
2. **Add a paint job.** Add an entry to `PAINTS` in `src/config/paint.ts`.
3. **Change a hero, or add a fourth.** Edit `HEROES` in `src/config/heroes.ts`. Speed, jump count, silhouette and fold shape are all data.
4. **Build a level.** Copy `src/levels/world1/_template.json`, draw the map in text, and register it in `src/levels/worlds.ts`. `npm run validate` catches mistakes. See [docs/LEVEL_FORMAT.md](docs/LEVEL_FORMAT.md).
5. **Write a song.** Songs are patterns of `x` and `.` in `src/core/music.ts`.

## Something bigger

- **A new machine:** extend `Enemy`, draw it in `src/core/robotArt.ts`, and register it in `src/content/index.ts`. `src/entities/enemies/Stowaway.ts` is a good one to copy.
- **A new hazard:** see `src/entities/hazards/`.
- **A new sector:** Worlds 1 to 3 are taken. What is past the Foundry?

## Before you send a pull request

- `npm run check` passes.
- You have played the level you changed.
- Art, sound and characters are your own or openly licensed, and credited in the README.

Small pull requests are welcome, and so are questions. Contact details are in the [README](README.md#contact).
