import { test } from "node:test";
import assert from "node:assert/strict";
import { SCHEMAS, cleanDoi, slugify } from "../netlify/lib/schema.mjs";
import pubs from "../public/content/publications.json" with { type: "json" };
import articles from "../public/content/articles.json" with { type: "json" };

const pub = SCHEMAS.publications.clean;
const art = SCHEMAS.articles.clean;

test("seed content passes validation", () => {
  pubs.forEach((p) => pub(p));
  articles.forEach((a) => art(a));
});

test("publications need a title and a sensible year", () => {
  assert.throws(() => pub({ year: 2024 }), /Title is required/);
  assert.throws(() => pub({ title: "x", year: "soon" }), /year like 2025/);
  assert.equal(pub({ title: "x", year: "2025" }).year, 2025);
});

test("kind defaults to publication and picks a matching type", () => {
  const p = pub({ title: "x", year: 2025 });
  assert.equal(p.kind, "publication");
  assert.equal(p.type, "Journal article");
  assert.equal(pub({ title: "x", year: 2025, kind: "talk" }).type, "Talk");
  assert.throws(() => pub({ title: "x", year: 2025, kind: "poem" }), /Kind must be one of/);
});

test("links only allow safe schemes", () => {
  assert.throws(() => pub({ title: "x", year: 2025, url: "javascript:alert(1)" }), /must start with/);
  assert.equal(pub({ title: "x", year: 2025, url: "https://doi.org/10.1/x" }).url, "https://doi.org/10.1/x");
});

test("DOIs are trimmed from links and checked", () => {
  assert.equal(cleanDoi("https://doi.org/10.1017/S0021855324000251"), "10.1017/S0021855324000251");
  assert.equal(cleanDoi("doi: 10.1590/2317-6172202433"), "10.1590/2317-6172202433");
  assert.throws(() => cleanDoi("not-a-doi"), /DOI should look like/);
});

test("articles get a slug, a category and a valid date", () => {
  const a = art({ title: "PluriCarb: first results & next steps" });
  assert.equal(a.slug, "pluricarb-first-results-and-next-steps");
  assert.equal(a.category, "Announcement");
  assert.equal(a.status, "draft");
  assert.throws(() => art({ title: "x", date: "17/03/2026" }), /date like/);
  assert.throws(() => art({ title: "x", category: "Gossip" }), /Category must be one of/);
  assert.deepEqual(art({ title: "x", tags: ["a", " ", "b"] }).tags, ["a", "b"]);
});

test("images must be site, uploaded or https", () => {
  assert.throws(() => art({ title: "x", image: "http://evil.example/x.jpg" }), /uploaded image/);
  assert.equal(art({ title: "x", image: "/media/2026-12/x.jpg" }).image, "/media/2026-12/x.jpg");
});

test("slugify handles accents", () => {
  assert.equal(slugify("Café Law & Société"), "cafe-law-and-societe");
});
