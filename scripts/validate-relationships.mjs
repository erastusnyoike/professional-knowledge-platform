import fs from "node:fs";
import path from "node:path";
import { parse } from "yaml";

const root = process.cwd();

const collectionDirectories = {
  articles: "articles",
  caseStudies: "case-studies",
  certifications: "certifications",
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

    if (source === undefined || source === null) {
      continue;
    }

    if (!Array.isArray(source)) {
      fail(
        `${path.relative(root, item.filePath)} -> ${sourceField}: ` +
        `expected an array referencing ${targetCollection}.${targetField}`
      );
      continue;
    }

    for (const reference of source) {
      if (typeof reference !== "string" || !reference.trim()) {
        fail(
          `${path.relative(root, item.filePath)} -> ${sourceField}: ` +
          `contains empty or non-string reference`
        );
        continue;
      }

      const key = reference.trim().toLowerCase();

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

    if (typeof source !== "string") {
      fail(
        `${path.relative(root, item.filePath)} -> ${sourceField}: ` +
        `expected a string referencing ${targetCollection}.${targetField}`
      );
      continue;
    }

    const key = source.trim().toLowerCase();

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

checkArrayReferences(
  "projects",
  "technologies",
  "technologies",
  "name",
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
  "technologies",
  "technologies",
  "name",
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

/*
 * Certifications
 *
 * Certification records connect credentials to
 * expertise, technologies, projects, and topics.
 */
checkArrayReferences(
  "certifications",
  "expertise",
  "expertise",
  "title",
);

checkArrayReferences(
  "certifications",
  "technologies",
  "technologies",
  "name",
);

checkArrayReferences(
  "certifications",
  "projects",
  "projects",
  "slug",
);

checkArrayReferences(
  "certifications",
  "topics",
  "topics",
  "name",
);

function checkBidirectionalArrayRelationship(
  leftCollection,
  leftField,
  leftKeyField,
  rightCollection,
  rightField,
  rightKeyField,
) {
  const leftItems = collections[leftCollection];
  const rightItems = collections[rightCollection];

  const rightByKey = new Map(
    rightItems.map((item) => [
      String(item.data[rightKeyField]).toLowerCase(),
      item,
    ])
  );

  for (const leftItem of leftItems) {
    const leftReferences = leftItem.data[leftField];

    if (!Array.isArray(leftReferences)) {
      continue;
    }

    const leftKey = String(
      leftItem.data[leftKeyField]
    ).toLowerCase();

    for (const reference of leftReferences) {
      const rightKey = String(reference).toLowerCase();
      const rightItem = rightByKey.get(rightKey);

      if (!rightItem) {
        fail(
          `${leftCollection} "${leftItem.data[leftKeyField] ?? path.relative(root, leftItem.filePath)}" (${path.relative(root, leftItem.filePath)}) -> ${leftField}: ` +
          `referenced value "${reference}" not found in ${rightCollection}.${rightKeyField}`
        );
        continue;
      }

      const reciprocalReferences = rightItem.data[rightField];

      if (!Array.isArray(reciprocalReferences)) {
        fail(
          `${path.relative(root, rightItem.filePath)} -> ${rightField}: ` +
          `missing reciprocal array for ${leftCollection} "${leftKey}"`
        );
        continue;
      }

      const reciprocalValues = reciprocalReferences.map(
        (value) => String(value).toLowerCase()
      );

      if (!reciprocalValues.includes(leftKey)) {
        fail(
          `${path.relative(root, leftItem.filePath)} -> ${leftField}: ` +
          `"${reference}" does not reciprocally reference ` +
          `${leftCollection} "${leftKey}"`
        );
      }
    }
  }
}

console.log("");
console.log("=== BIDIRECTIONAL RELATIONSHIP AUDIT ===");

/*
 * Projects <-> Technologies
 *
 * Project technology references use technology names.
 * Technology project references use project slugs.
 */
checkBidirectionalArrayRelationship(
  "projects",
  "technologies",
  "slug",
  "technologies",
  "projects",
  "name",
);

checkBidirectionalArrayRelationship(
  "technologies",
  "projects",
  "name",
  "projects",
  "technologies",
  "slug",
);

/*
 * Projects <-> Expertise
 *
 * Project expertise references use expertise titles.
 * Expertise project references use project slugs.
 */
checkBidirectionalArrayRelationship(
  "projects",
  "expertise",
  "slug",
  "expertise",
  "projects",
  "title",
);

checkBidirectionalArrayRelationship(
  "expertise",
  "projects",
  "title",
  "projects",
  "expertise",
  "slug",
);

/*
 * Expertise <-> Technologies
 *
 * Expertise.technologies contains technology NAMES.
 * Technology.expertise contains expertise TITLES.
 *
 * Therefore:
 *   Expertise -> Technology
 *     left key  = expertise title
 *     right key = technology name
 *
 *   Technology -> Expertise
 *     left key  = technology name
 *     right key = expertise title
 */
checkBidirectionalArrayRelationship(
  "expertise",
  "technologies",
  "title",
  "technologies",
  "expertise",
  "name",
);

checkBidirectionalArrayRelationship(
  "technologies",
  "expertise",
  "name",
  "expertise",
  "technologies",
  "title",
);

if (failures === 0) {
  console.log("BIDIRECTIONAL RELATIONSHIP AUDIT PASSED");
} else {
  console.log("BIDIRECTIONAL RELATIONSHIP AUDIT FOUND FAILURES");
}
console.log("");
console.log("=== RELATIONSHIP VALIDATION SUMMARY ===");
console.log(`Articles: ${collections.articles.length}`);
console.log(`Topics: ${collections.topics.length}`);
console.log(`Technologies: ${collections.technologies.length}`);
console.log(`Projects: ${collections.projects.length}`);
console.log(`Expertise: ${collections.expertise.length}`);
console.log(`Experience: ${collections.experience.length}`);
console.log(`Certifications: ${collections.certifications.length}`);
console.log(`Case Studies: ${collections.caseStudies.length}`);

if (failures > 0) {
  console.error(
    `Relationship validation failed with ${failures} error(s).`
  );
  process.exit(1);
}

console.log("RELATIONSHIP VALIDATION PASSED");