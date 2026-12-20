![Pet Park Panic](assets/banner.svg)

**▶ [Play free](https://games.sensicode99.com/pet-park-panic/)** · 📱 Mobile ready · [MIT License](LICENSE) · [All SensiCode99 games](https://games.sensicode99.com)

# Pet Park Panic

A tiny browser arcade game about the most important job in the dog park: **catching the treats before they hit the dirt — and letting the onions hit anything they want.**

**Play it:** open `index.html` in any browser. No installs, no libraries, no build step. One file.

## How to play

1. **Pick a pet** from the roster — every one of them is a real pet from the SensimillHAI Discord **#share-your-pet** channel.
2. **Move** along the bottom of the park with the **← → arrow keys**, **A/D**, your **mouse**, or **touch**.
3. **Catch the good stuff:**
   - 🦴 Bone — **+10**
   - 🍪 Biscuit — **+15**
   - 🌟 Golden treat — **+50** (rare, and it falls fast)
4. **Dodge the bad stuff:** 🧅 onions and 🍫 chocolate each cost a life if your pet catches one. You have **3 lives**. Let them fall — the dirt can have them.
5. Everything falls faster the longer you survive. High score is saved in your browser.

**Special pets:** 👼 **Riley** and 👼 **Diesel** float above the park with a **wider catch zone** — they're watching over everyone.

**Catch streaks:** every good catch in a row builds your streak — a treat hitting the dirt or a hazard resets it. Every **10-catch streak** pays a **+25 bonus**, and your longest streak shows on the game-over screen.

Pause with **P** or the Pause button — the game also pauses itself if you switch tabs or windows.

## Controls

| Action | Desktop | Mobile |
|---|---|---|
| Move your pet | Move the mouse — your pet follows — or hold ← / → or A / D | Drag — your pet follows your finger |
| Pick your pet / start | Click a pet on the select screen | Tap a pet on the select screen |
| Pause | P | Pause button |
| Mute | M | 🔊 button |

## The roster

| Pet | Owner | Note |
|---|---|---|
| Willow | Rich | Rich's golden. Riley's daughter. |
| Summer | Rich | Rich's golden. Once made the local news on a water swing. |
| Riley 👼 | Peggy | The OG. Watching over the park. 2008-2026. Special: floats, wider catch zone. |
| Diesel 👼 | Taz | In memory of Diesel. The best boy. Watching over the park with Riley. Special: floats, wider catch zone. |
| Puzle | Rich | Rich's mystery pet. |
| Gretsch | No-Go | |
| Daphne | No-Go | That underbite. |
| Theo | HuggyBurr | HuggyBurr's Rottweiler. |
| Khloe | HuggyBurr | HuggyBurr's Rottweiler. |
| Sarg | CiGrip | |
| The Terrier in Sunglasses | Community | The sunglasses never come off. 😎 |
| Thick the Cat | WetPuh | WetPuh's cat. |
| Shiba | GoldenTipo | GoldenTipo's Shiba Inu. |
| The Spaniel | bonddee | bonddee's spaniel. |
| Grey Cat | Bryceguy | |
| Orange Cat | Bryceguy | Wears a shirt. Owns it. |
| The Puppy Next Door | The neighbors | Name still being decided by YouTube. |

## Add your pet

The roster is **data-driven**. Every pet is one entry in the `PETS` array near the top of the script in `index.html`:

```js
{ name: "Biscuit", owner: "YourName", emoji: "🐶", color: "#7ac74f",
  blurb: "One line about your pet." }
```

Append an entry and the character-select screen, the HUD, and the game pick the new pet up automatically — no other code changes needed.

**In the community:** post your pet in the **#share-your-pet** channel of the SensimillHAI Discord, and new pets get added to the roster in game updates. The park grows with the channel.

## Tech

One single `index.html` file. Vanilla JavaScript + canvas. All art is emoji and canvas shapes — zero external assets.

## License

MIT — see [LICENSE](LICENSE).
