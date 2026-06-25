# Deployment Note

## Preferred path

This app is ready to deploy to a basic Node host such as Render, Railway, Fly.io, or an internal VM because it only needs:

- Node.js 20+
- `npm start`
- A writable filesystem for `data/store.json` and `data/uploads`

## Example deployment steps

1. Push the repository to GitHub
2. Create a new Node web service in Render or Railway
3. Set the start command to `npm start`
4. Use Node 20 or newer
5. Ensure the instance has a persistent writable disk mounted for the `data` directory

## Constraint in this workspace

I could not create a live public deployment from this environment because external networked deployment access was unavailable here. The codebase and docs are prepared for deployment, but publishing the live URL must happen from a machine or CI environment with provider access.
