import fs from "node:fs";
import path from "node:path";
import { parse } from "yaml";

const root = process.cwd();

const collections = [
  "articles",
  "case-studies",
  "certifications",
  "experience",
  "expertise",
  "projects",
  "technologies",
  "topics",
];

let failures = 0;
let filesChecked = 0;

function fail(message) {
  console.error(`FAIL: ${message}`);
  failures++;
}

function pass(message) {
  console.log(`PASS: ${message}`);
}

function getMarkdownFiles(directory) {
  if (!fs.existsSync(directory)) {
    return [];
  }

  return fs
    .readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".md"))
    .map((entry) => path.join(directory, entry.name));
}

function readFrontmatter(filePath) {
  const content = fs.readFileSync(filePath, "utf8").replace(/^\uFEFF/, "");

  const lines = content.split(/\r?\n/);

  if (lines[0].trim() !== "---") {
    fail(`${path.relative(root, filePath)} is missing YAML frontmatter.`);
    return null;
  }

  const closingIndex = lines.findIndex(
    (line, index) => index > 0 && line.trim() === "---"
  );

  if (closingIndex === -1) {
    fail(`${path.relative(root, filePath)} has an unterminated frontmatter block.`);
    return null;
  }

  const raw = lines.slice(1, closingIndex).join("\n");

  try {
    return parse(raw) ?? {};
  } catch (error) {
    fail(
      `${path.relative(root, filePath)} has invalid YAML: ${error.message}`
    );
    return null;
  }
}

const required = {
  articles: [
    "title",
    "slug",
    "description",
    "publishedDate",
    "category",
    "topics",
    "technologies",
    "expertise",
    "author",
  ],

  "case-studies": [
    "title",
    "slug",
    "summary",
    "project",
    "context",
    "problem",
    "approach",
    "implementation",
    "outcome",
    "technologies",
    "expertise",
  ],

  certifications: [
    "name",
    "issuer",
  ],

  experience: [
    "organization",
    "role",
    "type",
    "description",
  ],

  expertise: [
    "title",
    "slug",
    "summary",
    "description",
  ],

  projects: [
    "title",
    "slug",
    "summary",
    "description",
    "category",
    "status",
  ],

  technologies: [
    "name",
    "slug",
    "category",
    "description",
  ],

  topics: [
    "name",
    "slug",
    "description",
    "category",
  ],
};

function validateRequiredFields(collection, data, filePath) {
  for (const field of required[collection]) {
    const value = data[field];

    if (
      value === undefined ||
      value === null ||
      value === "" ||
      (Array.isArray(value) && value.length === 0 && ["topics", "technologies", "expertise"].includes(field))
    ) {
      fail(
        `${path.relative(root, filePath)} is missing required field: ${field}`
      );
    }
  }
}

const sluggedCollections = new Set([
  "articles",
  "case-studies",
  "expertise",
  "projects",
  "technologies",
  "topics",
]);

const unsluggedCollections = new Set([
  "certifications",
  "experience",
]);

const arrayRelationshipFields = [
  "responsibilities",
  "skills",
  "expertise",
  "technologies",
  "projects",
  "topics",
];

const slugRegistry = new Map();

for (const collection of collections) {
  const directory = path.join(root, "src", "content", collection);
  const files = getMarkdownFiles(directory);

  console.log("");
  console.log(`=== ${collection.toUpperCase()} ===`);

  for (const filePath of files) {
    filesChecked++;

    const data = readFrontmatter(filePath);

    if (!data) {
      continue;
    }

    validateRequiredFields(collection, data, filePath);

    const fileId = path.basename(filePath, ".md");

    if (unsluggedCollections.has(collection)) {
      if (!/^[a-z0-9-]+$/.test(fileId)) {
        fail(
          `Invalid filename ID in ${collection}: file "${fileId}.md" (${path.relative(root, filePath)}) must use lowercase kebab-case matching /^[a-z0-9-]+$/.`
        );
      }

      if (data.slug !== undefined && data.slug !== null && data.slug !== "") {
        fail(
          `Unexpected frontmatter.slug in un-slugged collection ${collection} (${path.relative(root, filePath)}): routes use the filename "${fileId}".`
        );
      }
    }

    for (const field of arrayRelationshipFields) {
      if (data[field] !== undefined && !Array.isArray(data[field])) {
        fail(
          `Invalid field type in ${collection} (${path.relative(root, filePath)}): "${field}" must be an array.`
        );
      }
    }

    if (
      sluggedCollections.has(collection) &&
      data.slug !== undefined &&
      data.slug !== null &&
      data.slug !== ""
    ) {
      const slug = String(data.slug);

      if (!/^[a-z0-9-]+$/.test(slug)) {
        fail(
          `Invalid slug format in ${collection}: file "${fileId}.md" (${path.relative(root, filePath)}) has frontmatter.slug "${slug}" (expected lowercase kebab-case matching /^[a-z0-9-]+$/).`
        );
      }

      if (fileId !== slug) {
        fail(
          `Filename/slug mismatch in ${collection}: file "${fileId}.md" (${path.relative(root, filePath)}) does not match frontmatter.slug "${slug}".`
        );
      }
    }

    if (
      typeof data.seoTitle === "string" &&
      /\|\s*professional knowledge platform/i.test(data.seoTitle)
    ) {
      fail(
        `Duplicate brand suffix in seoTitle for ${collection} (${path.relative(root, filePath)}): "${data.seoTitle}" should not include "| Professional Knowledge Platform".`
      );
    }

    if (data.slug) {
      const key = String(data.slug).toLowerCase();

      if (!slugRegistry.has(collection)) {
        slugRegistry.set(collection, new Map());
      }

      const registry = slugRegistry.get(collection);

      if (registry.has(key)) {
        fail(
          `Duplicate slug "${data.slug}" in ${collection}: ` +
          `${path.relative(root, registry.get(key))} and ` +
          `${path.relative(root, filePath)}`
        );
      } else {
        registry.set(key, filePath);
      }
    }

    pass(path.relative(root, filePath));
  }
}

console.log("");
console.log("=== CONTENT VALIDATION SUMMARY ===");
console.log(`Files checked: ${filesChecked}`);

if (failures > 0) {
  console.error(`Content validation failed with ${failures} error(s).`);
  process.exit(1);
}

console.log("CONTENT VALIDATION PASSED");