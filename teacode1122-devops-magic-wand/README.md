# TeaCode1122 — DevOps Magic Wand

A Vite + React + Three.js + MediaPipe browser experience. The current app is a **simulation**: it does not provision AWS resources or execute shell commands.

## Requirements
- Node.js 18.18+ (Node 20 LTS recommended)
- npm
- A modern browser with WebGL support
- Camera permission for hand tracking

## Run locally
```bash
npm install
npm run dev
```
Open the local URL printed by Vite. Camera access works on `localhost` or HTTPS.

## Deploy to Vercel
1. Create a GitHub repository and upload the contents of this folder.
2. In Vercel, choose **Add New → Project** and import that repository.
3. Framework preset: **Vite**.
4. Build command: `npm run build`
5. Output directory: `dist`
6. Deploy. No environment variables are required.

You can also install the Vercel CLI and run:
```bash
npm install
npm run build
npx vercel
```

## Gestures
- Point: move the wand cursor.
- Pinch: summon the currently selected resource.
- Open palm: reveal the monitoring overlay.
- Swipe right: simulate deployment.
- Swipe left: simulate rollback.
- Fist: pause gesture actions.

Use the resource palette or click/tap the 3D stage as a no-camera fallback.

## Privacy and safety
- Camera access starts only after the user presses **Start camera**.
- Hand landmarks are processed in the browser using MediaPipe.
- The app does not upload or record camera video.
- Deployment, rollback, metrics and terminal messages are simulated locally.
- No AWS credentials are requested or stored.

## Customize
- Edit resource definitions and gesture behaviour in `src/main.jsx`.
- Adjust visual styling in `src/styles.css`.
- Replace the TeaCode1122 wordmark with your own logo in `src/main.jsx`.
