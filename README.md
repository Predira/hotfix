# Hotfix 2 · Entrepôt 07

**[Jouer ou installer Hotfix](https://predira.github.io/hotfix-releases/)** · [Versions publiques](https://github.com/Predira/hotfix-releases/releases) · [Guide de publication](docs/RELEASE.md)

Un robot. Six instructions. Un seul patch par cycle. Touche une case du programme, choisis une instruction et regarde le trajet orange avant de déployer. Les douze missions de la campagne t’apprennent à franchir les trous, pousser des caisses et composer avec les machines.

Sur tablette Android, [scanne le QR code](docs/hotfix-android.png), ouvre le jeu dans Chrome et touche **Installer**. Attends **Prêt hors ligne**. À chaque nouvelle publication, l’application vérifie et télécharge la mise à jour quand tu es en ligne. Elle l’applique au menu pour te laisser terminer ta partie. La progression reste dans ce profil de navigateur. Les sauvegardes peuvent être exportées puis importées sur un autre appareil.

## Game modes

**[Play the installable game](https://predira.github.io/hotfix-releases/)** in English or French. A patch persists into the next cycle. Each solo puzzle has a minimum patch count verified by exact search.

- **Warehouse 07** has twelve handcrafted missions in four chapters with a selectable map and best stars per mission. Turntables rotate the robot clockwise, portals teleport on entry and lasers replace the executed instruction with WAIT.
- **Free play** generates replayable tickets on four difficulty levels. In this mode and the campaign, inspect the next two cycles, rewind or request a hint for the current state. The first successful hint costs one star, with a one-star minimum on victory.
- **Sprint** is an eight-ticket series. **Daily** offers five tickets based on UTC. The first completed Daily score stays official, including failed tickets. Both modes resume independently and keep their original result when you practice an individual ticket. Replays and share cards are available from the results screen.
- **Prod** is a local race for three beacons against 3–7 bots with rotating priority. Intern bots edit every other cycle. Ops and Senior bots plan every cycle. Forecasts use observed instructions and may diverge if an opponent changes its program. Active races last up to twelve cycles and end when you leave them.

The [original LOB7 edition](https://lob7.com/player/br_s_40268e3e-1e0b-4022-aebc-5f5ba61b0e42) remains available separately as `0.2.0-preview.3`. Its [static export](https://github.com/Predira/hotfix/tree/lob7-static) stays separate from the [Hotfix 2 sources](https://github.com/Predira/hotfix/tree/hotfix-v2). The installable edition runs locally without the LOB7 SDK or online rooms. See [PROGRESS.md](PROGRESS.md) for the verification history.

## Play locally

Use a static HTTP server on loopback. The source checkout works directly with native ES modules. The service worker and install prompt are enabled only in the [release export](docs/RELEASE.md).

```sh
python -m http.server 8080 --bind 127.0.0.1
# Open http://127.0.0.1:8080
```

Run the dependency-free tests with Node 24.

```sh
node tests/run.mjs
```

## Controls and rules

Select a program slot, choose an instruction, compare the forecast and press **Deploy patch**. **Run unchanged** keeps the current program. Keys `1–6` select a slot and `F B L R W J P` choose an instruction. Enter or Space deploys, Escape clears the patch, arrows move between slots and `+` or `-` changes speed. Focused buttons keep their standard keyboard behavior.

| Instruction | Effect |
| --- | --- |
| FWD | Move one tile; push the whole chain of robots/crates, unless its end meets a wall. |
| BACK | Move one tile backwards without turning or pushing. |
| LEFT / RIGHT | Turn 90 degrees without moving. |
| WAIT | Do nothing for one tick. |
| JUMP | Move two tiles forward, ignoring the intermediate tile; the landing must be unoccupied and not a wall. |
| PUSH | Push the object in front without moving the robot. |

Walls block movement, holes return the robot to its home, crates fill holes permanently, and conveyors move simultaneously after instructions. Required beacons unlock the exit. Three stars require solving at par, two stars allow one extra patch, and any other solution within the cycle budget earns one star.

The first patch is permitted before cycle 1. For simultaneous interactions, the exact resolution phases take precedence: all robot instructions, falls, conveyors, falls, devices, claims. These choices resolve ambiguities in the source specification; see [PROGRESS.md](PROGRESS.md).

## Certified procedural tickets

The generator combines several arena families with reflected layouts, geometric variants and broken-program variants. Puzzles include corners, switchbacks, jumps over hole barriers, crates filling holes and useful conveyors. It certifies every accepted puzzle by iterative deepening over complete patch sequences, from zero to three patches. The memoization includes mutable crates, filled holes and beacons. A stored witness speeds discovery but never substitutes for a minimality proof.

This intentionally differs from uniformly drawing every arena/program: constrained candidates keep generation bounded and provide useful puzzle structure. Corridor layouts sometimes exceed the proposed wall density. Distinct seeds can share the same logical puzzle. Generator v3 is included in the cache key so older tickets are not silently reused.

## Architecture

- `src/core/`: seeded PRNG, world, opcodes, immutable simulator, events, forecast and replay. This is the only implementation of movement rules.
- `src/tickets/`: campaign, session history, hints, procedural puzzles, exact search, daily cache and scoring.
- `src/prod/`, `src/ai/`, `src/net/`: arena setup, three deterministic bot levels, local transport and the prepared room protocol.
- `src/ui/`, `src/i18n/`: canvas warehouse, patch editor, rules, commits, storage, postmortem and translation.
- `assets/manifest.json`: received images/audio only. Missing visuals use procedural canvas artwork, and missing sound cues remain silent.
- `tests/`: Node assertions with no dependency or package manifest.

All gameplay randomness comes through `src/core/rng.js`. The clock only creates a fresh input seed, chooses the UTC daily seed, and measures presentation time; it never affects simulation outcomes.

## Media and licensing

Code, CSS and original procedural drawings are MIT licensed, copyright Cédric Bernadac, 2026. Barlow and JetBrains Mono are bundled locally under SIL OFL 1.1. The LOB7 SDK is preserved unmodified with its own provenance.

Two Suno instrumental loops and four ElevenLabs cues are included as optional game media, with separate volume settings. Audio begins only after a gesture and is muted by default on touch devices. Generated media is **not covered by the code's MIT license or declared CC0**. See [ASSETS-LICENSE.md](ASSETS-LICENSE.md), [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) and [audio provenance](assets/audio/provenance.json) for the actual terms and derivations. The cover illustration was generated for this edition with the OpenAI image tool. Its prompt and digest are in [art provenance](assets/img/provenance.json).
