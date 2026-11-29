# Paisa desktop (prototype)

A desktop view of Paisa that reads the backup file the phone app exports. There is no server and no sync yet: the file is read in the browser and kept in that browser's storage.

```
npm install
npm run dev      # local dev server
npm run build    # one self-contained file in dist/index.html
```

- `src/data.ts` ports the phone app's rules: payday cycles, the payout pot, partly covered entries, note merging and fixed costs.
- Charts are drawn by hand with D3 helpers (`d3-scale`, `d3-shape`, `d3-sankey`) in React.
- Keys: 1 to 4 switch views, `[` and `]` move between cycles, `/` or Ctrl+K opens the command line, j and k step through the ledger, Esc clears the inspector.
