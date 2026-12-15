# Branzy Web + Mobile (Capacitor)

## Web (PWA)

```bash
npm install
npm run build
npm run preview
```

## Mobile wrapper via Capacitor

```bash
npm install
npm run build
npx cap sync
```

### Android

```bash
npx cap open android
```

Push prerequisites:
- place `react_app_branzy/android/app/google-services.json`
- keep package name `com.branzy.app` (or update all Firebase configs)

### iOS

```bash
npx cap open ios
```

Push prerequisites:
- add Apple Push Notifications capability in Xcode for target `App`
- add Background Modes -> Remote notifications (if needed for your flow)
- configure APNs/Firebase for iOS project and provisioning profiles

## Notification deep-link format

Backend sends `url` inside push payload, for example:

`https://branzy.app/web_app/project/<project_id>/board/task/<task_id>`

On push tap, the app navigates to the corresponding in-app route.

## Tiptap table resize check

- In `TipTapEditor`, table support is enabled with `Table.configure({ resizable: true })` plus `TableRow`, `TableHeader`, `TableCell`.
- The editor styles include `.column-resize-handle` and selected-cell styles in `src/styles/DescriptionStyles.css`.
- Result: column width resizing is supported in the editor via mouse drag on column borders.
