# Christmas Bingo

The secret Christmas bingo card from tinyprinter, on a page of its own: falling snow, fairy lights, candy-cane grid, stamps and a BINGO! burst with confetti.

**Play it:** https://albybarber.github.io/ai-play-projects/christmas-bingo/

## How it works

- Tap a square when it happens. A full row, column or diagonal is a bingo; all of them is a full house.
- **New card** (tap twice) shuffles the squares and clears the stamps.
- Everything stays in your own browser (`localStorage`), so your card and stamps are still there when you come back. Each person plays their own card: nothing is sent anywhere.

## Make it yours (the sliders icon, top left)

- Title, subtitle and the line at the bottom
- Card size: 3 × 3, 4 × 4 or 5 × 5
- Squares: edit, add or remove them (an emoji and a few words each). If you have more than the card needs, each new card picks a random set
- The emoji row above the columns
- Colours: Christmas, Frosty, Candy cane, Midnight, Gingerbread
- Effects: falling snow, fairy lights, buzz on a bingo
- **Share my card**: a link carrying your title, squares and colours, so friends get the same card on their own phones (stamps aren't shared)
- **Reset to the original**

## Files

- `index.html`: the markup
- `style.css`: the styles, copied from tinyprinter's card, plus the settings sheet
- `app.js`: the game, settings and share links (no build step, no dependencies)
