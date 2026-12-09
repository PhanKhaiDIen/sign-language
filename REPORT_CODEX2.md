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


## F10 — Voice coaching

- Added optional browser speech synthesis for bilingual lesson prompts, praise, and letter-specific handshape hints. Lessons and practice show a gentle nudge after 20 seconds without a detected hand, once per absence.
- Added a signed-in streak and goal reminder in the navbar. It uses the same Vietnam calendar day as the daily goal, with a localStorage record per account. Speech can wait for the first browser interaction.
- Progress has a default-off automatic voice setting and a speech-rate slider. Coach replies and Predictor text can still be read on demand. Speech follows the UI language, with browser fallback if a matching voice is missing. The shared helper cancels speech on navigation and unmount, and speech controls are hidden when unavailable. All speech has corresponding visible text.
- Verified 11 tests with `NODE_OPTIONS=--test-isolation=none` and `npm test`, the production build with `npm run build -- --configLoader native`, and `npm run lint`. The default test and build commands hit `spawn EPERM` in the Windows sandbox. Live webcam and browser audio playback were not tested interactively.
- Git staging could not create the linked worktree index lock. F10 remains in the worktree.

## Round 2

- Rebuilt Learn as a winding Edition path with unit ranges and progress, 68 px lesson nodes, a gold track, and bilingual lesson cards. The path uses the existing curriculum and gamification data, including zero-star completions. Smart review and lesson routes remain available.
- The current step scrolls into view after navigation and gets a gold ring and Start cue. Reduced-motion preferences remove the pulse and animated scrolling. Buttons announce their state and support keyboard navigation. Lesson cards close with Escape, focus leaving the step, or an outside click.
- The English motion-letter copy is now `{l}: motion letter, shown in the Guide only.`
- All 11 frontend tests passed with `NODE_OPTIONS=--test-isolation=none`. The production build passed with `npm run build -- --configLoader native`. The default invocations hit Windows `spawn EPERM`. Lint and `git diff --check` passed.
- Reviewed the 320 px layout in source and calculated contrast for the lesson cards and nodes. Muted text on the card is 6.6:1, gold on the card is 7.9:1, and dark text on gold is 7.6:1. Windows denied headless Chrome startup, so the 320 px layout and keyboard interactions still need browser verification.
- Git staging could not create the linked worktree's index lock. Round 2 remains in the worktree.
