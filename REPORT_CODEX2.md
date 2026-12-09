# Codex 2 — Frontend/UX

## Changes on `v2/frontend`

- Reviewed `cd26362` and supplied the missing lesson player, styles, and English/Vietnamese translations. The path unlocks lessons in order, preserves best stars, and includes eight-prompt camera lessons and smart review. Smart review uses practice accuracy and last-seen data. The player uses the existing camera, handshape, and KNN components.
- Added the signed-in XP, level, streak, and daily goal HUD. Progress shows locked and unlocked badges and the weekly leaderboard. Level-up and badge toasts use a live region and display without animation. Goal onboarding defaults to 20 XP.
- Coach gives guests a bilingual sign-in prompt and sends chat only with a session. Signed-in chat includes page, locale, and weak letters and handles unavailability, invalid messages, daily quota, and short-term rate limits.
- Completed the mock endpoints and local persistence for settings, lessons, XP, streaks, badges, weekly rankings, and chat quotas. A 0/0 lesson grants 20 XP and zero stars. Mock Coach uses bilingual FAQ replies. Set `VITE_MOCK_CHAT_UNAVAILABLE=true` in the mock environment to exercise the 503 state.
- Fixed invalid practice letter links, delayed 401s clearing newer sessions, stale card animations and save messages, and the progress numerator. Existing mock practice history remains readable. The learned count covers the same static letters as its denominator.
- Reviewed narrow layout rules in source and adjusted nav wrapping, camera grids, progress rows, touch targets, and practice tiles for 320 px.

## Verification

- `npm test` passed all 9 tests with `NODE_OPTIONS=--test-isolation=none`. The default Node runner's child process failed with `spawn EPERM` in this Windows sandbox.
- The production build passed with `npm run build -- --configLoader native`. A mock-mode build also passed with the native config loader. The default Vite config bundler hit `spawn EPERM` through the linked dependencies.
- `npm run lint` and `git diff --check` passed.

## Pending and cross-team requests

- Per-feature commits and the report commit are blocked. Git cannot create the linked worktree's `index.lock`, and automatic approval returned `Rejected("approval request failed")` for the Git staging command. The changes are present in the worktree.
- Chrome headless could not launch because Windows denied access during startup. The approval request for a browser retry also failed. Verify at 320 px in both locales during integration, including keyboard navigation, Coach, the mobile HUD menu, practice, and progress. Live webcam scoring and permission handling need an interactive pass.
- Integrate Dot's camera cleanup and tracker fixes, then run the lesson and practice camera scenarios on the merged branch.

