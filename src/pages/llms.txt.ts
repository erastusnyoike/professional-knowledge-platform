import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import { siteConfig } from "../config";

export const GET: APIRoute = async ({ site }) => {
  const origin = (site ?? new URL(siteConfig.origin))
    .toString()
    .replace(/\/+$/, "");

  const [
    projects,
    expertise,
    experience,
    caseStudies,
    technologies,
    articles,
    topics,
    certifications,
  ] = await Promise.all([
    getCollection("projects"),
    getCollection("expertise"),
    getCollection("experience"),
    getCollection("caseStudies"),
    getCollection("technologies"),
    getCollection("articles"),
    getCollection("topics"),
    getCollection("certifications"),
  ]);

  const sortedArticles = [...articles].sort(
    (a, b) => b.data.publishedDate.getTime() - a.data.publishedDate.getTime(),
  );
  const sortedTechnologies = [...technologies].sort((a, b) =>
    a.data.name.localeCompare(b.data.name),
  );
  const sortedTopics = [...topics].sort((a, b) =>
    a.data.name.localeCompare(b.data.name),
  );

  const lines: string[] = [
    `# ${siteConfig.name}`,
    "",
    `> ${siteConfig.description}`,
    "",
    `Canonical origin: ${origin}`,
    "",
    "## Machine-Readable Endpoints",
    "",
    `- [Search Index](${origin}/search-index.json): JSON index of ${projects.length + expertise.length + experience.length + caseStudies.length + technologies.length + articles.length + topics.length + certifications.length} records across all 8 collections.`,
    `- [Sitemap Index](${origin}/sitemap-index.xml): XML sitemap covering all canonical routes.`,
    `- [Robots Policy](${origin}/robots.txt): Crawler and sitemap discovery directives.`,
    "",
    "## Primary Sections",
    "",
    `- [Projects](${origin}/projects/): Applied software, quantitative, financial, analytics, and research works.`,
    `- [Expertise](${origin}/expertise/): Structured professional and technical capability domains.`,
    `- [Experience](${origin}/experience/): Organizational roles, responsibilities, and applied professional records.`,
    `- [Case Studies](${origin}/case-studies/): Detailed examinations of context, problems, approaches, outcomes, and evidence.`,
    `- [Technologies](${origin}/technologies/): Programming languages, analytical software, and engineering tools.`,
    `- [Knowledge](${origin}/knowledge/): Technical articles, research notes, and analytical perspectives.`,
    `- [Knowledge Topics](${origin}/knowledge/topics/): Domain taxonomy organizing published knowledge articles.`,
    `- [Certifications](${origin}/certifications/): Verified credentials and applied learning records.`,
    `- [Search](${origin}/search/): Client-side search across the platform knowledge graph.`,
    "",
    "## Projects",
    "",
    ...projects.map(
      (item) =>
        `- [${item.data.title}](${origin}/projects/${item.data.slug}/): ${item.data.summary}`,
    ),
    "",
    "## Expertise",
    "",
    ...expertise.map(
      (item) =>
        `- [${item.data.title}](${origin}/expertise/${item.data.slug}/): ${item.data.summary}`,
    ),
    "",
    "## Case Studies",
    "",
    ...caseStudies.map(
      (item) =>
        `- [${item.data.title}](${origin}/case-studies/${item.data.slug}/): ${item.data.summary}`,
    ),
    "",
    "## Experience",
    "",
    ...experience.map(
      (item) =>
        `- [${item.data.role} — ${item.data.organization}](${origin}/experience/${item.id}/): ${item.data.seoDescription ?? item.data.description}`,
    ),
    "",
    "## Certifications",
    "",
    ...certifications.map(
      (item) =>
        `- [${item.data.name}](${origin}/certifications/${item.id}/): ${item.data.seoDescription ?? `${item.data.name} — ${item.data.issuer}`}`,
    ),
    "",
    "## Knowledge Topics",
    "",
    ...sortedTopics.map(
      (item) =>
        `- [${item.data.name}](${origin}/knowledge/topics/${item.data.slug}/): ${item.data.description}`,
    ),
    "",
    "## Knowledge Articles",
    "",
    ...sortedArticles.map(
      (item) =>
        `- [${item.data.title}](${origin}/knowledge/${item.id}/): ${item.data.description}`,
    ),
    "",
    "## Technologies",
    "",
    ...sortedTechnologies.map(
      (item) =>
        `- [${item.data.name}](${origin}/technologies/${item.data.slug}/): ${item.data.description}`,
    ),
    "",
  ];

  return new Response(lines.join("\n"), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
};
