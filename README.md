# Pixel pets

A pixel-art pet game for phones. Play it at **https://xdnido.github.io/step-pets/**

- Every account hatches one random pet out of ten.
- The pet grows only from feeding, petting and minigames, and looks different at every level up to 10.
- Players see each other's pets, can pet them and leave a berry once a day, and share high scores. Everybody with an account counts as a friend.
- A new egg costs 200 coins, and a player can have up to four pets at a time. The server picks an animal that nobody else has, as long as there are any left. All the pets need care at the same time.
- One egg in 50 holds one of six legends (animals 20 to 25). The server decides.
- At level 10 a player can get an egg with a new animal; the old pet moves to the album.
- There is a kitchen, a bathroom and a bedroom, and six minigames.
- If its belly is empty it gets sleepy and stops growing, but it never dies or loses levels.

## Files

- `index.html` is the whole game. To make it faster or slower, change the numbers under "how fast everything goes".
- `setup.sql` creates the player database in Supabase. It has already been run.

The key in `index.html` is Supabase's publishable key, which is meant to be public. Never put the secret or service_role key in this repository.

## Good to know

- Supabase's free plan pauses a project after about a week without use. Restart it from the Supabase dashboard.
- "Forgot password" emails only reach players after an email service (custom SMTP) is connected in Supabase.

## Home Screen widget

The `widget` folder holds the widget for the Scriptable app: `pet.js` and its pictures. Each player copies a short script from the game (How your pet grows, Home Screen widget). That script loads `widget/pet.js`, so changes here reach every phone. The growth rules are written both in `index.html` and in `widget/pet.js`: change both.

## Pictures

The `art` folder holds the places and rooms (four frames each, 195 by 620 pixels, the ground on row 400) and `atlas.png` with eggs, icons and decorations. `version.txt` tells open games that there is a new version: it must hold the same number as `VERSION` in `index.html`.
