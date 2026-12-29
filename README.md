# Hard Vacuum

A 3D space battle game. Play against the AI, or against a friend online with **Play a friend online** on the menu.

- `index.html`, `style.css`, `js/`: the game
- `js/net/`: online play. Both browsers run the same battle and a small relay passes the orders between them
- The relay's address is `RELAY` in `js/net/versus.js`
- After changing anything in the battle code, change `VERSION` in the same file, so old and new copies never meet

To run it on your own computer, use a small web server such as `npx serve`. Opening `index.html` directly does not work.

Uses [three.js](https://threejs.org) (MIT, see the license file).
