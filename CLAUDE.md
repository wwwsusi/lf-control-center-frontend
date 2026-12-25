# CLAUDE.md: lf-control-center-frontend

Public source of the Lady Fitness Control Center (CRM) screens. Read this first; do not explore the whole repo.

<!-- LF-SHARED:START identical in all four Lady Fitness repos; master is lady-fitness-core/MD files-management/26_CLAUDE_SHARED_BLOCK.md; change it there first and then copy it to every repo -->
## Shared rules (all Lady Fitness repos)
- Reply to the owner in Slovak, plain and short: what is done, what is open, what is needed from them.
- Facts: Supabase has live facts (prices, services, packages, campaigns); `lady-fitness-core` has rules and specs; Drive `lady.fitness.he` has files. Supabase wins for facts, core for rules. Never invent prices, hours or claims; unknown stays `TBD`.
- Use only the `lady.fitness.he` Google account. Never open, list or change a Drive folder the owner marked untouchable (they are named in the private `lady-fitness-core/CLAUDE.md`, never in a public repo).
- Never commit real client data, keys or tokens. Use synthetic data in tests and screenshots.
- The owner must say yes in chat before: merge to `main`, any database change, deleting a branch, approving a workflow run, publishing or sending anything.
- Check content, not titles: PRs are squash-merged and branches kept, so "ahead of main" does not mean unmerged. Compare files with `main`.
- One topic per branch and PR; never push to `main`.
- Files saved on the owner's Mac go to `~/Downloads/LF/`; in a cloud session send files with the file tool.
- File names are the same on Drive, Mac and in repos: `<ID>__<SHORT_DESCRIPTION>__<VARIANT>.<ext>` (for example `LF-CAM-009__PLAGAT_IMPULZ__V1.png`), no date in the name; campaign files carry `LF-CAM-###__`. Full rule: `lady-fitness-core` `03_PROJECT_INSTRUCTIONS.md`, section "Entity & Drive naming contract".
- If a change alters how the CRM works (screens, rules, switches, workflows, repos, backups), update the owner's visual "Ako funguje CRM" in the same work and end with "visual updated" or "visual not needed" (`lady-fitness-core` `22_CRM.md`, chapter 20).
<!-- LF-SHARED:END -->

## This repo
- Rules and specs live in `wwwsusi/lady-fitness-core` (start at `MD files-management/00_START_HERE.md`; `22_CRM.md`, `23_CRM_GDPR_RECORD.md`). Business meaning (status, lifecycle, categories, prices) comes from the backend and Supabase; this code is not a business master.
- The browser talks only to the same-origin backend (`/api/*`). No privileged keys or database credentials belong here. This repo is public: no private business payloads or QA fixtures with real data.
- Commands: `npm run check` (syntax check plus unit tests), `npm run build`, `npm run qa:ux` (Playwright browser QA). Node 22+.
- Wording on screens is for reception staff: everyday Slovak, no technical words such as "draft".

## CRM look (reception screens)
- Full spec: `lady-fitness-core` `22_CRM.md` §19. The tokens live at the top of `web/crm.css` (`--rc-*`, `--r-*`, `--pink-fill`, `--pink-text`) and `tests/reception-type-standard.test.mjs` enforces them.
- Fonts: Oswald only for page titles and the six reception tile titles; Inter for everything else, every button included. Text is 18px or more, except labels (15px) and level-3 buttons (16px), by owner decision 2026-12-11.
- Buttons: one size, 56px high with 18px Inter 600 text; the main action differs only by colour. Only filters, report tabs and quiet links are smaller (44px, 16px). Owner request 2026-12-25. Radii 8 / 12 / 20px only. Pink means brand, main action or selected state, nothing else; status colours (green, amber, red) always come with text.
- Header stays on one row from 375px; the idle countdown and "Odhlásiť sa" are always visible (PR 173). Change the look only with a screenshot at 1440, 768 and 375px, dark and light.

## How a change reaches production
- The backend (`wwwsusi/lf-control-center-backend`) serves this source pinned by checksum in `service/frontend-pin.json`. Merging here does not change what is live.
- A front-end change needs a PR here, then a pin update in the backend (workflow "Frontend pin — propose tested update", or inside the backend PR that needs the new screens). Never hand-edit the pin automation branch.
- If a screen needs a server or database part, name the backend PR in this PR's description and the other way round. Database scripts are applied only after backup and the owner's approval, so new screens must work, or stay hidden, while the server rule is off.
