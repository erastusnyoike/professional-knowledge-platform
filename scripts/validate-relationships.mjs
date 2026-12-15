import fs from "node:fs";
import path from "node:path";
import { parse } from "yaml";

const root = process.cwd();

const collectionDirectories = {
  articles: "articles",
  caseStudies: "case-studies",
  expertise: "expertise",
  experience: "experience",
  projects: "projects",
  technologies: "technologies",
  topics: "topics",
};

const collections = {};

let failures = 0;

function fail(message) {
  console.error(`FAIL: ${message}`);
  failures++;
}

function pass(message) {
  console.log(`PASS: ${message}`);
}

function readCollection(collection, directoryName) {
  const directory = path.join(root, "src", "content", directoryName);

  if (!fs.existsSync(directory)) {
    return [];
  }

  return fs
    .readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".md"))
    .map((entry) => {
      const filePath = path.join(directory, entry.name);
      const content = fs
        .readFileSync(filePath, "utf8")
        .replace(/^\uFEFF/, "");

      const lines = content.split(/\r?\n/);

      if (lines[0].trim() !== "---") {
        fail(`${path.relative(root, filePath)} has invalid frontmatter.`);
        return null;
      }

      const closingIndex = lines.findIndex(
        (line, index) => index > 0 && line.trim() === "---"
      );

      if (closingIndex === -1) {
        fail(`${path.relative(root, filePath)} has invalid frontmatter.`);
        return null;
      }

      try {
        const data = parse(
          lines.slice(1, closingIndex).join("\n")
        ) ?? {};

        return {
          filePath,
          data,
        };
      } catch (error) {
        fail(
          `${path.relative(root, filePath)} has invalid YAML: ${error.message}`
        );
        return null;
      }
    })
    .filter(Boolean);
}

for (const [collection, directory] of Object.entries(collectionDirectories)) {
  collections[collection] = readCollection(collection, directory);
}

function values(collection, field) {
  return new Set(
    collections[collection]
      .map((item) => item.data[field])
      .filter(Boolean)
      .map((value) => String(value).toLowerCase())
  );
}

function checkArrayReferences(
  sourceCollection,
  sourceField,
  targetCollection,
  targetField,
) {
  const validValues = values(targetCollection, targetField);

  for (const item of collections[sourceCollection]) {
    const source = item.data[sourceField];

    if (!Array.isArray(source)) {
      continue;
    }

    for (const reference of source) {
      const key = String(reference).toLowerCase();

      if (!validValues.has(key)) {
        fail(
          `${path.relative(root, item.filePath)} -> ${sourceField}: ` +
          `"${reference}" does not exist in ${targetCollection}.${targetField}`
        );
      }
    }
  }
}

function checkScalarReferences(
  sourceCollection,
  sourceField,
  targetCollection,
  targetField,
) {
  const validValues = values(targetCollection, targetField);

  for (const item of collections[sourceCollection]) {
    const source = item.data[sourceField];

    if (source === undefined || source === null || source === "") {
      continue;
    }

    const key = String(source).toLowerCase();

    if (!validValues.has(key)) {
      fail(
        `${path.relative(root, item.filePath)} -> ${sourceField}: ` +
        `"${source}" does not exist in ${targetCollection}.${targetField}`
      );
    }
  }
}

console.log("");
console.log("==================================================");
console.log(" KNOWLEDGE RELATIONSHIP VALIDATION ");
console.log("==================================================");

/*
 * Articles
 */
checkArrayReferences(
  "articles",
  "topics",
  "topics",
  "name",
);

checkArrayReferences(
  "articles",
  "technologies",
  "technologies",
  "name",
);

checkArrayReferences(
  "articles",
  "expertise",
  "expertise",
  "title",
);

/*
 * Articles intentionally reference projects/case studies
 * using their slugs.
 */
checkArrayReferences(
  "articles",
  "relatedProjects",
  "projects",
  "slug",
);

checkArrayReferences(
  "articles",
  "relatedCaseStudies",
  "caseStudies",
  "slug",
);

/*
 * Expertise
 *
 * Existing expertise files use project slugs.
 * Technology references use expertise titles.
 */
checkArrayReferences(
  "expertise",
  "projects",
  "projects",
  "slug",
);

checkArrayReferences(
  "expertise",
  "technologies",
  "technologies",
  "name",
);

/*
 * Technologies
 */
checkArrayReferences(
  "technologies",
  "projects",
  "projects",
  "slug",
);

checkArrayReferences(
  "technologies",
  "expertise",
  "expertise",
  "title",
);

/*
 * Projects
 *
 * Existing project expertise references use expertise titles.
 */
checkArrayReferences(
  "projects",
  "expertise",
  "expertise",
  "title",
);

/*
 * Case studies
 *
 * `project` uses the project title.
 * `relatedProjects` uses the project slug.
 * `expertise` uses expertise titles.
 */
checkScalarReferences(
  "caseStudies",
  "project",
  "projects",
  "title",
);

checkArrayReferences(
  "caseStudies",
  "expertise",
  "expertise",
  "title",
);

checkArrayReferences(
  "caseStudies",
  "relatedProjects",
  "projects",
  "slug",
);

/*
 * Experience
 *
 * Experience records connect professional work to
 * expertise, technologies, and projects.
 */
checkArrayReferences(
  "experience",
  "expertise",
  "expertise",
  "title",
);

checkArrayReferences(
  "experience",
  "technologies",
  "technologies",
  "name",
);

checkArrayReferences(
  "experience",
  "projects",
  "projects",
  "slug",
);

console.log("");
console.log("=== RELATIONSHIP VALIDATION SUMMARY ===");
console.log(`Articles: ${collections.articles.length}`);
console.log(`Topics: ${collections.topics.length}`);
console.log(`Technologies: ${collections.technologies.length}`);
console.log(`Projects: ${collections.projects.length}`);
console.log(`Expertise: ${collections.expertise.length}`);
console.log(`Experience: ${collections.experience.length}`);
console.log(`Case Studies: ${collections.caseStudies.length}`);

if (failures > 0) {
  console.error(
    `Relationship validation failed with ${failures} error(s).`
  );
  process.exit(1);
}

console.log("RELATIONSHIP VALIDATION PASSED");