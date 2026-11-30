import { test } from "node:test";
import assert from "node:assert/strict";
import { SCHEMAS, cleanNav, cleanMessage, slugify, safeHref } from "../netlify/lib/schema.mjs";

test("slugify makes clean web addresses", () => {
  assert.equal(slugify("Seared Beef & Cashew Salad"), "seared-beef-and-cashew-salad");
  assert.equal(slugify("  Café Crème!  "), "cafe-creme");
});

test("safeHref blocks script links", () => {
  assert.equal(safeHref("/about.html"), "/about.html");
  assert.equal(safeHref("https://example.org"), "https://example.org");
  assert.equal(safeHref("mailto:hi@example.org"), "mailto:hi@example.org");
  assert.throws(() => safeHref("javascript:alert(1)"));
  assert.throws(() => safeHref("data:text/html,x"));
  assert.throws(() => safeHref("//evil.example"));
});

test("posts need a title and get defaults", () => {
  assert.throws(() => SCHEMAS.posts.clean({}));
  const p = SCHEMAS.posts.clean({ title: "Rest Is Not a Reward", status: "published", featured: "true" });
  assert.equal(p.slug, "rest-is-not-a-reward");
  assert.equal(p.tag, "Health");
  assert.equal(p.author, "WWL Team");
  assert.equal(p.featured, true);
  assert.throws(() => SCHEMAS.posts.clean({ title: "x", tag: "Gossip" }));
  assert.throws(() => SCHEMAS.posts.clean({ title: "x", date: "next tuesday" }));
  assert.throws(() => SCHEMAS.posts.clean({ title: "x", image: "javascript:alert(1)" }));
});

test("recipes clean their lists", () => {
  const r = SCHEMAS.recipes.clean({ title: "Tea", ingredients: ["Ginger", "", "  Lemon "], method: "Boil\n\nPour", tone: "teal" });
  assert.deepEqual(r.ingredients, ["Ginger", "Lemon"]);
  assert.deepEqual(r.method, ["Boil", "Pour"]);
  assert.throws(() => SCHEMAS.recipes.clean({ title: "x", tone: "purple" }));
});

test("directory listings validate contact details", () => {
  const d = SCHEMAS.directory.clean({ name: "Calm Counselling", website: "https://calm.example", email: "hi@calm.example" });
  assert.equal(d.category, "Other");
  assert.throws(() => SCHEMAS.directory.clean({ name: "x", email: "not-an-email" }));
  assert.throws(() => SCHEMAS.directory.clean({ name: "x", website: "javascript:alert(1)" }));
});

test("nav items need a label and safe link", () => {
  const n = cleanNav([{ label: "Home", href: "/", visible: true }]);
  assert.equal(n[0].visible, true);
  assert.equal(n[0].new_tab, false);
  assert.throws(() => cleanNav([{ label: "", href: "/" }]));
  assert.throws(() => cleanNav([{ label: "x", href: "javascript:void(0)" }]));
});

test("contact messages fall back to a known topic", () => {
  const m = cleanMessage({ name: "Ana", email: "ana@example.com", message: "Hi", topic: "<script>" });
  assert.equal(m.topic, "Something else");
  assert.throws(() => cleanMessage({ name: "Ana", email: "ana@example.com", message: "" }));
});
