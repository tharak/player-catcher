# Save the Date

A joke about scheduling an RPG session. You are the one with the net, the
butterflies are your players, and every one of them has an excuse. Get them all
to confirm the same Saturday before the year runs out, or press **Schedule day**
and play with whoever you have.

## Controls

- **Phone or tablet:** stick to run, **Attack** to swing. Tapping a butterfly works too.
- **Mouse:** click where to swing.
- **Keyboard:** arrow keys or WASD, and Space.
- **Gamepad:** left stick or d-pad, and any face button.

## Add the faces

1. Put one photo per player in `players/`. The file name becomes the name:
   `ana.png` is Ana, `joao-the-bard.png` is Joao The Bard.
2. Put one photo of the person scheduling the session in `catcher/`.
   Reactions are optional: `ari-happy.png` shows when they catch someone, and
   `ari-catches-tharak.png` shows instead when that someone is `tharak.png`.
3. Commit and push, or use **Add file > Upload files** on GitHub.

That's all. GitHub Pages lists the folders by itself (`folders.json`) and the
site updates in a minute or so. Without photos the game uses drawn stand-ins.

A PNG or WebP with the background removed is used whole, as a cut-out. A photo
that still has its background becomes a round portrait. HEIC does not work.

## Change the jokes

Excuses, per-player excuses and difficulty are in `config.js`.

## Run it locally

    python3 -m http.server

Then open http://localhost:8000.
