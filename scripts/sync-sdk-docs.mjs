// Publishes the @boostxyz/tbi-sdk docs as Developers pages: the quickstart,
// concepts, glossary and every recipe, converted from the markdown the SDK
// ships in its npm package. The SDK's markdown is the source; never edit the
// pages this writes.
//
//   node scripts/sync-sdk-docs.mjs <version>        a release from npm, e.g. 0.5.3
//   node scripts/sync-sdk-docs.mjs <package-dir>    an unpublished checkout, to preview
//
// .github/workflows/sync-sdk-docs.yml runs it daily with the latest release
// and publishes any change.

import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, posix } from "node:path";
import { fileURLToPath } from "node:url";

const PACKAGE = "@boostxyz/tbi-sdk";
const site = join(dirname(fileURLToPath(import.meta.url)), "..");

const arg = process.argv[2];
if (!arg) {
  console.error("Usage: node scripts/sync-sdk-docs.mjs <version | package-dir>");
  process.exit(1);
}

function fetchRelease(version) {
  const dir = mkdtempSync(join(tmpdir(), "tbi-sdk-docs-"));
  const [packed] = JSON.parse(
    execFileSync(
      "npm",
      ["pack", `${PACKAGE}@${version}`, "--pack-destination", dir, "--json"],
      { encoding: "utf8" },
    ),
  );
  execFileSync("tar", ["-xzf", join(dir, packed.filename), "-C", dir]);
  return join(dir, "package");
}

const local = existsSync(arg) && statSync(arg).isDirectory();
const pkgDir = local ? arg : fetchRelease(arg);
const pkg = JSON.parse(readFileSync(join(pkgDir, "package.json"), "utf8"));
if (pkg.name !== PACKAGE) throw new Error(`${pkgDir} is ${pkg.name}, not ${PACKAGE}`);
const source = `${PACKAGE}@${pkg.version}${local ? " (unpublished checkout)" : ""}`;

// Source file in the package → page path on the site.
const recipes = readdirSync(join(pkgDir, "docs/recipes"))
  .filter((file) => file.endsWith(".md"))
  .sort();
const pages = new Map([
  ["docs/quickstart.md", "developers/quickstart"],
  ["docs/concepts.md", "developers/concepts"],
  ["docs/glossary.md", "developers/glossary"],
  ...recipes.map((file) => [
    `docs/recipes/${file}`,
    `developers/recipes/${file === "README.md" ? "overview" : file.slice(0, -3)}`,
  ]),
]);

const navFile = join(site, "docs.json");
const navBefore = readFileSync(navFile, "utf8");
const nav = JSON.parse(navBefore);
const devTab = nav.navigation.tabs.find((tab) => tab.tab === "Developers");

// The Recipes group follows the order the recipes index lists them in, so a
// new recipe reaches the navigation with no edit here.
const recipesGroup = devTab.groups.find((group) => group.group === "Recipes");
if (!recipesGroup) throw new Error("docs.json has no Recipes group in the Developers tab");
const recipeNames = recipes.filter((file) => file !== "README.md").map((file) => file.slice(0, -3));
const indexed = readFileSync(join(pkgDir, "docs/recipes/README.md"), "utf8");
const listed = [...indexed.matchAll(/\]\(\.\/([a-z0-9-]+)\.md[#)]/g)].map((match) => match[1]);
const order = [...new Set([...listed.filter((name) => recipeNames.includes(name)), ...recipeNames])];
recipesGroup.pages = ["developers/recipes/overview", ...order.map((name) => `developers/recipes/${name}`)];

const navPages = new Set(devTab.groups.flatMap((group) => group.pages));
const missing = [...pages.values()].filter((page) => !navPages.has(page));
if (missing.length > 0) {
  throw new Error(`Add to the Developers navigation in docs.json: ${missing.join(", ")}`);
}

const plain = (text) =>
  text
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[`*]/g, "")
    .trim();

function rewriteLink(target, from) {
  if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith("#")) return target;
  const hash = target.indexOf("#");
  const path = hash === -1 ? target : target.slice(0, hash);
  const anchor = hash === -1 ? "" : target.slice(hash);
  const resolved = posix.normalize(posix.join(posix.dirname(from), path));
  if (resolved.startsWith("docs/reference/")) return null;
  const page = pages.get(resolved);
  if (!page) throw new Error(`${from}: no page for link ${target}`);
  return `/${page}${anchor}`;
}

function convertProse(text, from) {
  // Inline code passes through untouched; MDX reads `{`, `}` and `<` in
  // prose as JSX, so they're escaped everywhere else.
  return text
    .split(/(`[^`]*`)/)
    .map((part, i) => {
      if (i % 2 === 1) return part;
      return part
        .replace(/[{}<]/g, (c) => `\\${c}`)
        .replace(/\[([^\]]*)\]\(([^)\s]+)\)/g, (_, label, target) => {
          const link = rewriteLink(target, from);
          return link === null ? label : `[${label}](${link})`;
        });
    })
    .join("");
}

function convert(markdown, from) {
  const lines = markdown.trimEnd().split("\n");
  const heading = lines.shift();
  if (!heading?.startsWith("# ")) throw new Error(`${from} doesn't start with a title`);
  const title = heading.slice(2).trim();

  while (lines[0] === "") lines.shift();
  const end = lines.indexOf("");
  const first = lines.slice(0, end === -1 ? lines.length : end).join(" ");
  const short = first.length <= 260 && !/\]\(/.test(first);
  // A long opening paragraph stays on the page, and its first sentence or
  // two become the description.
  let lead = first;
  if (!short) {
    lead = "";
    for (const sentence of first.split(/(?<=\.)\s/)) {
      lead = lead ? `${lead} ${sentence}` : sentence;
      if (lead.length >= 60) break;
    }
  }
  const description = plain(lead);
  if (short) lines.splice(0, end === -1 ? lines.length : end + 1);

  let fence = false;
  const body = lines.map((line) => {
    if (line.trimStart().startsWith("```")) {
      fence = !fence;
      return line;
    }
    if (fence) return line;
    // Mintlify keeps an apostrophe, as a curly quote, in a heading's anchor,
    // so a link to that heading written the usual way doesn't resolve.
    if (/^#{1,6} .*['’]/.test(line)) {
      throw new Error(`${from}: reword the heading without an apostrophe: ${line}`);
    }
    return convertProse(line, from);
  });

  return [
    "---",
    `title: ${JSON.stringify(title)}`,
    `description: ${JSON.stringify(description)}`,
    ...(from === "docs/recipes/README.md" ? ['sidebarTitle: "Overview"'] : []),
    "---",
    "",
    `{/* Generated by scripts/sync-sdk-docs.mjs from ${source}, ${from}. Edit the SDK's docs, not this page. */}`,
    "",
    ...body,
    "",
  ].join("\n");
}

// Convert every page before writing any, so a failure leaves the site as it was.
const converted = [...pages].map(([from, page]) => [
  page,
  convert(readFileSync(join(pkgDir, from), "utf8"), from),
]);
rmSync(join(site, "developers/recipes"), { recursive: true, force: true });
mkdirSync(join(site, "developers/recipes"), { recursive: true });
for (const [page, mdx] of converted) writeFileSync(join(site, `${page}.mdx`), mdx);
const navAfter = `${JSON.stringify(nav, null, 2)}\n`;
if (navAfter !== navBefore) writeFileSync(navFile, navAfter);
console.log(`Wrote ${pages.size} pages from ${source}.`);
