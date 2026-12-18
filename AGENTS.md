# Rabbithole docs — agent instructions

This is the Mintlify documentation site for Rabbithole (app.rabbithole.gg) and the campaign product behind it. `AGENTS.md` is the single source of repo guidance; `CLAUDE.md` is not used here.

## Layout

- `docs.json` — site config and navigation. Four tabs: **Rabbithole** (end users), **Campaigns** (protocols running a campaign), **Developers** (SDK and integration guides), **API Reference** (generated from the live OpenAPI spec at `https://api-tbi.boost.xyz/v1/openapi.json`; do not hand-write endpoint pages).
- `rabbithole/` — user-facing pages about the app: earning, tiers, raffle, referrals, FAQ.
- `campaigns/` — the product concepts (reward model, lifecycle, modes, activation), pricing, partner referrals, launch process, glossary.
- `developers/` — the Developers tab. `quickstart`, `concepts`, `glossary` and everything in `developers/recipes/` are generated from the SDK's docs (see [SDK Docs](#sdk-docs-generated-pages)). `overview`, `contracts`, `errors` and `mcp/` are written here.
- `build-with-ai.mdx` — Building With AI, in the Rabbithole tab's Start Here group: the agent prompt and every way to give an agent these docs.
- `snippets/agent-prompt.mdx` — the coding-agent setup prompt, shown on the home page, Building With AI, and the Developer Overview. It names the Quickstart, Glossary and Recipes overview pages and each recipe's "Check It Worked" section, so update it if those change in the SDK's docs.
- `images/rabbithole/` — app screenshots. `logo/` — wordmark (light/dark) and glyph.
- `.claude/preview-open-questions.md` — unresolved review flags inherited from the draft developer pages. Resolve or remove before publishing the page they belong to.

## Terminology

- The product is **Rabbithole**. The reward mechanism is a **campaign**. Use "campaign" in user- and protocol-facing pages.
- **Time-Based Incentives (TBI)** is the internal and SDK name. Mention it once in the Campaigns introduction and use it freely in developer pages where it matches the SDK, API, and contract names (`@boostxyz/tbi-sdk`, `api-tbi.boost.xyz`, TBI Manager).
- **Hold to Earn** is the in-app name for the campaign list.
- **Do not use "Boost" in prose.** Say Rabbithole, "the Rabbithole team", or "the team". Boost only appears inside identifiers that would break if renamed: `@boostxyz/tbi-sdk`, `api-tbi.boost.xyz`, `boostApyBps`, the `x-boost-ref-id` header, the signed `"Boost TBI Referrals"` EIP-712 domain, and external `boost.xyz` URLs. The Forwarder contract is "the Rabbithole Forwarder".
- Tiers are Bronze, Silver, Gold, Platinum, Diamond. Raffle **entries**, not tickets, in prose.
- Support and contact go through Discord (`https://discord.gg/JTCqaekdm`), not email.

## Style

- Title Case for page titles and H2/H3 headings (matches the bulk of the existing content).
- Active voice, second person for user-facing pages.
- Mintlify components: `<Note>`, `<Warning>`, `<Tip>`, `<Steps>`, `<CardGroup>`, `<Frame>`, `<AccordionGroup>`, `<CodeGroup>`.
- Screenshots go in `<Frame>` with a descriptive `alt`.
- Escape `<`, `{`, and `}` in prose; MDX treats them as JSX.

## Current Product Rules

- **Raffle and tier rules** were rebuilt in September 2026 (four-week raffle, claim-based weekly tiers, weekly USDC pool). Every monthly raffle awards three fixed prizes: 3,000 USDC, 1,500 USDC, and 500 USDC. Prize amounts are not committed on-chain. Tier thresholds, multipliers, and the 500 USDC weekly pool are current configuration.
- **Pricing** on `campaigns/pricing.mdx` is a proposal under review.
- Other numbers observed in the live app (tier entry counts and cut-offs) are examples of the current configuration, not commitments.

## Animated components (snippets)

Interactive pieces ported from the landing site live in `snippets/*.mdx` and are styled by `style.css` (scoped under `.rh-anim`, with dark-mode tokens under `html.dark`). The Mintlify snippet compiler is strict; every one of these was learned the hard way:

- Use `.mdx` files, not `.jsx`. The local CLI never resolves `.jsx` snippets.
- One self-contained `export const Component = () => { ... }` per concern. Helpers, constants, and data must live **inside** the component body. Sibling exports in the same file are not in scope at runtime.
- No blank lines inside an `export` block. MDX ends the block at the first blank line and the rest becomes prose.
- No grouping parentheses in expressions: `(a + b) * c`, `!(x in y)`, `(v / t).toFixed()` all crash the code printer. Hoist into named constants and reorder arithmetic instead.
- No `//` comments outside an export block. They render as text.
- Hooks (`useState`, `useEffect`, `useRef`) are injected. No imports, no npm packages, no `useLayoutEffect` or `useId`.
- Import into a page with `import { X } from "/snippets/x.mdx"` directly under the frontmatter.
- The local CLI must be current: `pnpm add -g mint@latest --config.node-linker=hoisted && mint update`. The hoisted flag is required with pnpm 11: `@mintlify/link-rot` imports `react` without declaring it, so the default isolated layout crashes on launch with `ERR_MODULE_NOT_FOUND`. Kill dev servers by PID; `mint dev` restarts otherwise stack on new ports.

## SDK Docs (Generated Pages)

The quickstart, concepts, glossary and recipes come from the docs `@boostxyz/tbi-sdk` ships in its npm package (written in the internal backend repo, `packages/sdk/docs`). Never edit those pages here: change the SDK's docs and release the SDK.

`.github/workflows/sync-sdk-docs.yml` publishes them: once a day (06:17 UTC, or by hand from the Actions tab) it syncs from the latest npm release, runs `mint broken-links`, and pushes any change to `main`, which deploys the site. A failed sync or link check pushes nothing and fails the run. To sync by hand:

```bash
node scripts/sync-sdk-docs.mjs 0.5.3                       # a release from npm
node scripts/sync-sdk-docs.mjs ../time-based-incentives-backend/packages/sdk   # preview an unpublished checkout
```

- The site follows npm releases, not the SDK's `main`, so it matches what partners install. Each generated page names the package version it came from.
- It writes `developers/quickstart.mdx`, `developers/concepts.mdx`, `developers/glossary.mdx` and every page in `developers/recipes/` (deleting the folder first, so a removed recipe disappears). The recipes index becomes `developers/recipes/overview`.
- It turns each page's title into frontmatter (and its one-sentence opening into the description), rewrites links between the docs to site paths, escapes `{`, `}` and `<` in prose, and keeps links into the package's `docs/reference/` as plain text, since the API reference isn't on this site.
- It sets the Recipes group in `docs.json` to the order of the SDK's recipes index, so a new recipe needs no change here. The quickstart, concepts and glossary must stay in the Developers navigation; it fails without them.
- It fails, writing nothing, on a heading with an apostrophe: Mintlify keeps it, as a curly quote, in the heading's anchor, so links to it break.
- The SDK's docs follow this site's terminology (Rabbithole in prose) and Title Case headings; that rule lives in the SDK's `CLAUDE.md`.
- Don't add a custom `llms.txt` or `llms-full.txt`: Mintlify generates both for the whole site, and a custom file would replace them for every tab.

## Validation

```bash
mint dev            # local preview at http://localhost:3000
mint broken-links   # every internal link and image must resolve
mint openapi-check https://api-tbi.boost.xyz/v1/openapi.json
```

Run `mint broken-links` before opening a PR.
