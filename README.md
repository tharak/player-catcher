# Save the Date

A joke about scheduling an RPG session. You are the one with the net, the
butterflies are your players, and every one of them has an excuse. Get them all
to confirm the same Saturday before the year runs out.

## Add the faces

1. Put one photo per player in `players/`. The file name becomes the name:
   `ana.jpg` is Ana, `joao-the-bard.png` is Joao The Bard.
2. Put one photo of the person scheduling the session in `catcher/`.
   Reactions are optional: `ari-happy.jpg` shows when they catch someone, and
   `ari-catches-santa.jpg` shows instead when that someone is `santa.jpg`.
3. Commit and push, or use **Add file > Upload files** on GitHub.

That's all. GitHub Pages lists the folders by itself (`folders.json`) and the
site updates in a minute or so. Without photos the game uses drawn stand-ins.

JPG, PNG, WebP, GIF and AVIF work, HEIC does not. Close crops look best, and a
PNG with a transparent background becomes a cut-out head.

## Change the jokes

Excuses, per-player excuses and difficulty are in `config.js`.

## Run it locally

    python3 -m http.server

Then open http://localhost:8000.
