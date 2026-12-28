# Родинне дерево

Interactive family tree (React, TypeScript, Vite).

    npm install
    npm run dev      # http://localhost:5173
    npm test
    npm run build    # static site in dist/

- `data/family.json` – all family data; private, ignored by git, so back it up yourself
- `data/family.example.json` – made-up family, used by the tests and when there is no `family.json`
- `src/model.ts` – people, relations and validation
- `src/layout.ts` – positions of cards and connecting lines
- `src/TreeImage.tsx` – saves the whole tree as a PNG
- `src/storage.ts` – browser storage, file export

With `npm run dev`, every edit is written straight to `data/family.json`.
The built site has no server: it includes a copy of that file, which anyone who can open
the site can read, and keeps further edits in the browser only.

## Deployment

Every push to `main` is built by GitHub Actions and published to
https://georgelviv.github.io/family-tree/ with the made-up example family.
Never publish a `dist` folder built on your own computer: it contains your `data/family.json`.

## License

The code is available under the [MIT License](LICENSE).
The license covers the code only, not the family data in `data/family.json`.
