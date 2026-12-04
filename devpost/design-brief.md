---
status: approved
---

# Design brief: Christmas Tree Decorator

<!-- Filled in by plan-lens from the learner's interview. Use the learner's words. Mark any value they didn't choose as (default). -->

## The one spatial moment
Stepping back after placing the final decoration on a bare evergreen tree, lit with warm fairy lights and topped with a glowing crystal star, and triggering a festive finale: the tree lights pulse brighter, gentle snow begins falling around the room, a warm burst of golden sparkles radiates out from the star, and a "Season's Greetings" banner floats into place to frame the final shot.

## Why it belongs on glasses
- Uses: draws in the world, leaves your body free
- Why it's better than the phone or laptop version: the tree stands in your own room at real size, you reach out and hang each ornament with your own hands, and the snowfall and golden burst fill the space around you instead of a flat screen.

## Product or overlay
- Type: product: the virtual tree, decorations, and finale are the experience
- What the real version would sense: a real table/desk surface or open floor to place the tree on
- Stand-in for the preview: a virtual table (about 75 cm high (default)) and the virtual floor of the preview room. Tabletop size snaps to the virtual table; S, M, and L sizes stand on the virtual floor.

## Where things live
- Where the user is looking during the main task: at the branch they are decorating, at arm's length, a little below eye level.
- Size selector: shown at start, about 60 cm (default) in front of the user, a little below eye level. Four big tiles: Tabletop / S / M / L.
- Tree: a bare evergreen with warm fairy lights and a glowing crystal star on top.
  - Tabletop: ~50 cm tall, on the virtual table at comfortable arm's reach (about 60–70 cm away (default)).
  - Small: ~1.2 m compact corner tree, on the floor.
  - Medium: ~1.65 m (default), on the floor.
  - Large: ~2.1 m grand floor tree, on the floor.
  - Floor trees are placed about 1 m (default) in front of the user, with lower and middle branches easy to reach.
- Decoration palette: floats beside the tree and follows the user as they walk around it, staying about 45 cm (default) away, slightly below eye level and off to the side (default) so it never blocks the branch being decorated. It moves smoothly, with a short lag (default), so it doesn't feel like it's chasing you.
  - Items: shiny ornaments, candy canes, white doves, poinsettias, pinecones, tinsel.
  - Ornament customization tiles: large, easy-to-pinch preset tiles for colors (red, gold, silver, green), plus an optional stamp: a single-letter initial (A–Z) or a festive emoji/symbol.
  - "Light the Tree" button: large and glowing, right at the bottom of the palette.
- "Edit Tree" button: small and subtle, tucked low near the base of the tree, with a generous invisible hit area so it is still easy to pinch.
- "Season's Greetings" banner: in a warm, festive serif font.
  - Tabletop, S, M: just above the glowing star.
  - L: lower, around upper-chest/eye level in front of the branches, so it stays comfortably in frame.

## Hands and input
- Choose size: pinch a Tabletop / S / M / L tile.
- Customize an ornament: pinch an ornament in the palette, pinch a color tile, then optionally pinch a letter or emoji tile. The ornament preview updates right away.
- Hang a decoration: grab an item from the palette and drag it to the tree. On release near the tree it snaps onto the nearest branch, roughly where it was released.
- Drop in mid-air (away from the tree): the item smoothly floats back to the palette (default).
- Start the finale: pinch "Light the Tree."
- Bring the palette back: pinch "Edit Tree."
- Targets are big and highlight when aimed at.
- Voice: none.

## When things show
- Size selector: shows at start, hides once a size is chosen and the tree spawns.
- Decoration palette: shows once the tree is placed, follows the user while decorating, smoothly fades out when "Light the Tree" is pinched, and returns when "Edit Tree" is pinched.
- Ornament preview: shows while an ornament is selected and being customized, hides once it's hung.
- "Edit Tree" button: shows after the finale starts, while the palette is hidden (default).
- Finale: when "Light the Tree" is pinched, the tree lights pulse brighter, gentle snow falls around the room, and a golden sparkle burst radiates from the star.
- Banner: gently fades and floats into place as the finale burst kicks off, and stays up for the final shot.
- If something needs attention out of view: none needed; the palette follows the user.

## Done criteria
Each one can be checked in Lens Studio's preview.
1. Tree placement & sizing: selecting Tabletop, S, M, or L visibly spawns and scales the bare evergreen tree with warm fairy lights and the glowing star, on the virtual table (Tabletop) or the floor (S, M, L).
2. Ornament customization: pinching a color tile and an initial or emoji tile updates the ornament preview, and releasing it near a branch snaps that customized ornament onto the tree.
3. Variety of decorations & safe return: pinching and placing a candy cane, white dove, or poinsettia attaches it to the nearest branch, while dropping any item in mid-air smoothly returns it to the palette.
4. Finale sequence: pinching the "Light the Tree" button fades out the decoration palette, triggers falling snow and a golden light burst from the star, and reveals the "Season's Greetings" banner cleanly in view.

## Out of scope
- The 3D Christmas card, custom typed messages, and sending anything.
- Detecting a real table or measuring the real room (virtual table and floor stand in).
- Taking a photo on the device; the demo video recording of the preview serves as the photo.
- Saving the decorated tree between sessions.
- Sharing the tree with another person.

## Risks and open questions
- 26 letter tiles plus emoji tiles is a lot of targets in a palette you pinch. Kept by the learner; tiles must stay big (consider pages or a scroll so each tile stays large).
- Floor trees (especially L at ~2.1 m) don't fit inside the glasses' narrow view all at once; decorating will mostly happen in the lower and middle branches.
- Additive display: a dark green tree will look faint or partly see-through on real glasses; the fairy lights, star, and ornaments carry the look. Feel unproven.
- Snapping to "the nearest branch" depends on how the tree model's branches are defined; attach points may be approximate.
- Comfort of reaching into a floor tree over time and real hand tracking: feel unproven.

## Build notes for CLAD
- Build for SPECS so it runs and can be demonstrated in Lens Studio's preview. No SPECS device is available.
- Use Spectacles Interaction Kit (SIK) and UI Kit for all interactions, so they work with the mouse in Interactive Preview and with LEAF.
- Build any stand-in exactly as described above, and keep it obvious in the scene.
- Use real-world scale in centimeters. Keep content inside the user's view during the main task.
- The display is additive: black renders as transparent. Don't rely on black or very dark content to be seen; keep text light and readable from where the user stands.
- Get the basic flow working first, then add detail.
- Write LEAF scenarios for each done criterion, run them in preview, and report which pass. Say which criteria have no test.
- Don't record, identify, or follow people.

## After the build: judge it
This part is for you, after CLAD finishes.

1. **Does it work?** Ask your agent which LEAF tests passed and which done criteria have no test.
2. **Walk around it.** Open the preview in Interactive Preview. Use WASD to move, Q and E to go down and up, and right-drag (or hold Shift) to look around. Clicking acts as a pinch. Stand where a user would and look at the task.
3. **Ask the three questions.**
   - Does it use what I'm looking at?
   - Does it put something in my space, where it belongs?
   - Does it free my hands or let me keep my eyes up?
   - Would it be just as good on a phone? If so, what would make it need the glasses?
4. **Check comfort.**
   - Everything I need is in view while I do the task. Nothing sits at the edges, behind me, or stuck to my face.
   - Every control is within reach of someone standing there.
   - Text reads easily from where I stand. No dark UI disappearing.
   - Things show when needed and get out of the way.
5. **Label what you know.** Write "logic proven" next to anything the tests and preview show working, and "feel unproven" next to anything only real glasses could tell you (comfort over time, real hand tracking, real recognition).
6. **Fix with design notes, not code.** Tell your agent what to change in design terms, for example: "Move the step card 15 cm lower and next to the pan. Make the Next button twice as big. Re-run the tests." If a fix takes under a minute, like nudging a panel, do it yourself in the scene.
7. **Submit.** Record a video under 3 minutes of your Lens in the preview, public on YouTube. Make your repo public with your Lens Studio project and this `devpost/` folder. Details are on the hackathon site: https://learn-specs.devpost.com/resources
