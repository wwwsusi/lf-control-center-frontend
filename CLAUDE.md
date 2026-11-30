# CLAUDE.md: lf-control-center-frontend

Public source of the Lady Fitness Control Center (CRM) screens. Reply to the owner in Slovak. Read this first; do not explore the whole repo.

## Read first
- Rules and specs live in `wwwsusi/lady-fitness-core` (start at `MD files-management/00_START_HERE.md`; `22_CRM.md`, `23_CRM_GDPR_RECORD.md`).
- Business meaning (status, lifecycle, categories, prices) comes from the backend DTO and Supabase. This code is not a business master.
- Browser talks only to the same-origin backend (`/api/*`). No privileged keys, tokens or database credentials belong here.

## Commands
- `npm run check` (syntax check plus unit tests), `npm run build`, `npm run qa:ux` (Playwright browser QA). Node 22+.
- This repo is public: never commit real client data, private business payloads, QA fixtures with real data, keys or tokens. Use synthetic data in tests and screenshots.

## How a change reaches production
- The backend (`wwwsusi/lf-control-center-backend`) serves this source pinned by checksum in `service/frontend-pin.json`. Merging here does not change what is live.
- A front-end change needs: a PR here, then a pin update in the backend (by the backend workflow "Frontend pin — propose tested update", or inside the backend PR that needs the new screens). Do not hand-edit the pin automation branch.
- If a screen needs a server or database part, name the backend PR in this PR's description and the other way round. Database scripts are applied only after backup and the owner's approval, so new screens must work (or stay hidden) when the server rule is off.

## Approvals (owner must say yes in chat each time)
- Merge to `main`, deleting a branch, approving workflow runs, anything published or sent.

## Working rules
- Check content, not titles: PRs are squash-merged and branches kept, so "ahead of main" does not mean unmerged. Compare files with `main`.
- Wording on screens is for reception staff: everyday Slovak, no technical words such as "draft".
- One topic per branch and PR. Tell the owner what is done, what is open and what is needed from them.
- Files saved on the owner's Mac go to `~/Downloads/LF/`; in a cloud session send files with the file tool.
