# Japanese GBA player: design

Status: approach approved. Built: text extraction, the player for GBA and N64, word explanations,
flashcards, and Google sign-in with syncing. A Translate button reads the screen for anything the
panel misses. Online at Vercel, for the owner's account only.
Revised 2026-12-27: saves sync through Firebase, and any GBA game can be used.

## What and why

A browser app for learning Japanese by playing Japanese GBA games. The game shows its
original text. A panel shows the same line with kanji, the English, and an explanation
of the words and grammar. Words can be saved and reviewed on flashcards. It is inspired
by Emulingo. Pokémon Emerald is the first game and gets extra support.

## Goals

- Drop in any GBA game and play it on a computer, a phone or an AYN Thor.
- Get an explanation of Japanese text in any of those games.
- In Emerald, the panel follows the dialogue by itself and shows the official English.
- Save a word in one tap and review it later.
- Game saves, words and review progress follow the player across devices.

## Not in the first version

- Other users. The site works for Ethan's account only.
- Spoken audio.
- Official English for unprepared games, or for Emerald's battles and menus.
- Syncing save states (snapshots). In-game saves sync.

## Must not happen

- Losing or silently overwriting a game save or saved words.
- A ROM, the Emerald script or the Claude key being reachable by anyone but Ethan.
- Strangers being able to spend money on the Claude key.

## Approaches

**Getting the text**

| Option | Trade-off |
|---|---|
| Read game memory only | Exact and instant, but each game needs its own setup. |
| Read the screen only | Works with any game, but can misread pixel fonts and costs per screen. |
| **Both (proposed)** | Memory for Emerald, screen reading for every other game. |

**Explanations**

| Option | Trade-off |
|---|---|
| Write them ahead of time | No API, but impossible for a game nobody has prepared. |
| Offline dictionary | Free, but gave a clearly wrong meaning for about one word in five when tested. |
| **Claude API while playing (proposed)** | Works for any game. Needs a key, costs per line, and new lines take a moment. |

**Syncing**

| Option | Trade-off |
|---|---|
| **Firebase Firestore (Firebase picked by Ethan)** | Has a free tier. Each document can hold 1 MiB, and Emerald's save is 128 KB. |
| Firebase Cloud Storage | Meant for files, but now needs a project on the paid plan. |

## What was tested

- The Emerald ROM is Japanese (`BPEJ`), and its text decodes cleanly.
- 5,418 of the 5,505 dialogue lines found were paired with the English script from
  pokeemerald. A name check agreed in 503 of 540 cases. Some pairs are wrong: one of
  ten lines read in a later sample was mismatched.
- Learning a text code, using Emerald's ROM as if its code were unknown: 37 of 40 two-line
  boxes gave a single answer, and all 37 were right. After 20 boxes, three runs could read
  92 to 96% of the script's characters and 41 to 62% of its lines in full, with no wrong
  characters. This assumed the screen was read perfectly. One wrong character usually
  means no answer.
- Not tested: learning the code of any other game. It will not work as it stands where text
  uses two bytes per character or is never unpacked into memory.
- Not tested: reading memory from the running game, Claude reading GBA screens, recognising
  a repeated screen by its pixels, and the Thor's second screen.

## How it works

**Game.** Next.js, with mGBA compiled for the browser (`@thenick775/mgba-wasm`). The
player adds a ROM once. It is saved to their private library, and each device downloads it
the first time it is played, then keeps a copy. Input is keyboard, controller, or on-screen buttons on a phone. mGBA needs
cross-origin isolation headers.

**Text in Emerald.** mGBA has no official memory access. Its JavaScript creates the
emulator's memory, so the app can keep a reference to it, find the game's RAM inside it,
and read the current message several times a second. Names are filled in by the game, so
lines are matched as templates to the official English. The panel updates by itself.

**Text the panel misses, and other games.** A "Translate" button (or T) sends the current game picture to
Claude, which returns the Japanese it can read plus the explanation, shown like any other line. It is a
button, not automatic, so the player controls the cost. The page only shows a wait indicator: it does not
show the picture or mention Claude.

**Prepared games.** `node tools/extract.mjs <rom>` builds a file of Japanese lines paired
with English. It supports Emerald, Metroid: Zero Mission (whose ROM holds both languages
plus an all-kana version), Zelda: The Minish Cap (official English, paired by message number)
Zelda: Ocarina of Time (N64, first Japanese version; official English from the same cartridge)
and Super Mario Advance 4 (story messages only, translated by Claude because the ROM has no
English). The page can follow Emerald and both Zeldas live; Metroid and Mario still need that. Adding a game means working out its text format once. Unprepared games still work through the Translate button.

**Library.** Adding a ROM processes it once, in the browser. The game's lines and English are
saved to the library in Firestore along with the ROM, so other devices skip that step. A ROM
is too big for one Firestore document (1 MiB), so it is stored in pieces and checked against
its fingerprint after download. The four current ROMs total 44 MB of the free 1 GiB.

- Prepared game: recognised by its game code, and all supported text is extracted.
- Unknown game: the app searches for common Japanese words stored in kana order. If one code
  clearly stands out, it extracts the Japanese lines, without English. Tested blind, this
  found Emerald's code (8 words, 367 hits) but not Metroid's, Mario's or Zelda's, which have too
  little text or a different layout.
- Otherwise the game is added without text, and lines join the library as they are explained.

Explanations are made as lines are met. "Explain whole game" is optional, shows the price
first, and uses the half-price batch service. With Sonnet that is about $35 for Emerald,
$0.80 for Metroid, $0.14 for Mario and $17 for Zelda.

**Learning a game's text code.** Each game stores text in its own code, so a new ROM cannot
simply be read. When Claude reads a screen, the app searches the game's memory for data with
the same pattern of repeated characters. If exactly one code fits, it keeps it. After enough
screens it can read lines from memory, as in Emerald: exact text, reliable lookups, and a
panel that updates by itself. Lines with unknown characters, and games where no code is
found, keep using the screen picture.

**Explanations.** The app's server calls Claude, so the key never reaches the browser.
Claude returns: Japanese with kanji and readings, English, words (as used, dictionary
form, reading, meaning) and grammar notes. For Emerald it receives the exact text and the
official English, and is asked to say when the two do not match.

**Looking up earlier explanations.** Every explanation is saved in Firestore, per game, and
shared by all devices. Claude is only called when nothing is saved.

- Emerald: looked up by the line itself, ignoring filled-in names, so a repeat is always
  found.
- Translate: looked up by the exact picture. A moving background or a blinking arrow can cause a miss, which
  costs one more call but never shows the wrong explanation. Matching only the text's area is not built.

**Checking answers.** Claude returns the line split into words, and the app checks that they spell
out exactly the line on screen. An answer that fails is never saved; the player can try again.
A line is only sent after a second on screen, so lines skipped quickly cost nothing. While waiting, the panel shows the official
English when there is one.

**Cost.** Measured on ten real lines, at low effort, in the trial's answer format. Ethan picked Sonnet.
The app's format also explains particles: a short line cost $0.006 in a check of one.

| Model | Price per million tokens, in / out | Per 1,000 new lines | Typical wait |
|---|---|---|---|
| Claude Haiku 5.5 | $0.10 / $0.50 | $0.86 | 9 s |
| Claude Sonnet 5.6 (chosen) | $2 / $10 | $12.61 | 6 s |
| Claude Opus 5.6 | $4 / $20 | $24.35 | 6 s |

**Look.** A see-through 90s console: tinted plastic with a circuit board (`public/board.svg`) underneath. The
tint comes from the box art of the game being looked at or played (`vividHue`), so every game gets its own colour.
The home screen shows one game large with the rest on a shelf, as GBA or N64 cartridges with their box art. The
art comes from the libretro thumbnail collection, found by game code (`tools/covers.mjs`). Text sits in
role-playing-game message windows, light or dark to match the device; flashcards have a foil edge, with a binder
of all saved words below. The game's screen has a bezel and spills its light onto the shell. Motion plays
once or answers the player, and is off when the device asks for less. Computer: text on the left, large game on the right.
Phone: game, text, then touch controls, which hide when a controller is connected. A "Two screens" button puts
the text above the game, with a hinge between, as on a DS and as wanted on the Thor. You can step back through the
last 50 lines, which are also listed under the current one.

**Panel.** On the Thor it is
its own page, opened on the top screen, with the game on the bottom one. The two talk
directly inside the browser. The panel passes controller input to the game, because
touching the panel may take the controller's focus.

**Saved words and flashcards.** Tapping a word saves it with the line it came from.

- Front: the word as the game wrote it and its Japanese line. Back: kanji, meaning and English line.
- Two answers, "Again" and "Got it". "Got it" moves the next review out through
  1, 3, 7, 14 and 30 days. "Again" returns the card to the start.
- Words can be deleted.

**Syncing.** Games, in-game saves, box art, game text, words and explanations are kept on the device
first, then in Firestore, so playing offline works. When a game opens, the newest save is loaded. If
two devices both have progress the other has not seen, the app asks which to keep, and the other one
is stored under `replaced`. There is no screen for getting it back yet. For words, the latest change to each one wins.

**Sign-in and access.** Google sign-in through Firebase, on a page of its own (`/sign-in`) because the
emulators' isolation settings cut a page off from Google's window. Firestore rules let only the owner's Google
account reach any data. Online, only the owner's account (`lib/owner.mjs`) gets past the sign-in page, and the
server asks Firebase who is calling before it uses Claude. The computer that runs the app needs no sign-in. The
page that serves prepared game text works only there; other devices get that text by syncing.
ROMs and game text are excluded from the code repository and from deploys, and the repository must stay
private. If anyone else is ever given access, ROM storage has to be reconsidered. A spending limit is set on the Claude account.

## Build order

1. (Done, tested with Emerald and Zelda) Proof: a ROM runs in the browser, and Emerald's current line appears as text on the
   page. If this fails, stop and revisit the approach with Ethan.
2. (Done for keyboard and touch; controller untested) Player for any game, with controls and saves on the device.
3. (Done; screen reading not yet tried with a real answer) Panel and Claude explanations, for Emerald and by screen reading. Compare models,
   and measure how often repeated screens are recognised. Explanations are saved on the
   device until step 5.
4. Library, automatic text search and learning text codes, tested on a second Japanese game. If it does not work there, the
   Explain button remains and the rest is unaffected.
5. (Done) Firebase sign-in and syncing.
6. (Done) Saved words and flashcards.
7. Phone layout, Thor second screen and deploy. Ethan tests on the Thor.

## Checks

- Automated: text decoding, line matching with names filled in, review dates, save
  conflicts, repeated lines being looked up without calling Claude, and access rules refusing other accounts.
- In a real browser: start the game, reach dialogue, see the right panel entry, then load
  the same save in a second browser.

## Left to the builder

Visual style, how the game's RAM is located, matching details, prompt wording, and hosting.
