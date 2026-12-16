import type { APIRoute } from "astro";
import { getCollection } from "astro:content";

interface SearchRecord {
  type: string;
  title: string;
  description: string;
  url: string;
  keywords: string[];
}

const unique = (values: string[]) =>
  [...new Set(values.map((value) => value.trim()).filter(Boolean))];

export const GET: APIRoute = async () => {
  const [
    articles,
    topics,
    projects,
    expertise,
    technologies,
    caseStudies,
    experience,
    certifications,
  ] = await Promise.all([
    getCollection("articles"),
    getCollection("topics"),
    getCollection("projects"),
    getCollection("expertise"),
    getCollection("technologies"),
    getCollection("caseStudies"),
    getCollection("experience"),
    getCollection("certifications"),
  ]);

  const records: SearchRecord[] = [
    ...articles.map((article) => ({
      type: "Article",
      title: article.data.title,
      description: article.data.description,
      url: "/knowledge/" + article.id + "/",
      keywords: unique([
        article.data.category,
        ...article.data.tags,
        ...article.data.topics,
        ...article.data.technologies,
        ...article.data.expertise,
        ...article.data.relatedProjects,
        ...article.data.relatedCaseStudies,
      ]),
    })),

    ...topics.map((topic) => ({
      type: "Topic",
      title: topic.data.name,
      description: topic.data.description,
      url: "/knowledge/topics/" + topic.data.slug + "/",
      keywords: unique([
        topic.data.category,
        topic.data.name,
      ]),
    })),

    ...projects.map((project) => ({
      type: "Project",
      title: project.data.title,
      description: project.data.summary,
      url: "/projects/" + project.id + "/",
      keywords: unique([
        project.data.category,
        project.data.status,
        ...project.data.technologies,
        ...project.data.expertise,
      ]),
    })),

    ...expertise.map((item) => ({
      type: "Expertise",
      title: item.data.title,
      description: item.data.summary,
      url: "/expertise/" + item.data.slug + "/",
      keywords: unique([
        ...item.data.skills,
        ...item.data.technologies,
        ...item.data.projects,
      ]),
    })),

    ...technologies.map((technology) => ({
      type: "Technology",
      title: technology.data.name,
      description: technology.data.description,
      url: "/technologies/" + technology.data.slug + "/",
      keywords: unique([
        technology.data.category,
        ...technology.data.projects,
        ...technology.data.expertise,
      ]),
    })),

    ...caseStudies.map((caseStudy) => ({
      type: "Case Study",
      title: caseStudy.data.title,
      description: caseStudy.data.summary,
      url: "/case-studies/" + caseStudy.id + "/",
      keywords: unique([
        caseStudy.data.project,
        ...caseStudy.data.technologies,
        ...caseStudy.data.expertise,
        ...caseStudy.data.relatedProjects,
      ]),
    })),

    ...experience.map((item) => ({
      type: "Experience",
      title: `${item.data.role} — ${item.data.organization}`,
      description: item.data.seoDescription ?? item.data.description,
      url: "/experience/" + item.id + "/",
      keywords: unique([
        item.data.type,
        item.data.organization,
        ...(item.data.location ? [item.data.location] : []),
        ...item.data.skills,
        ...item.data.expertise,
        ...item.data.technologies,
        ...item.data.projects,
      ]),
    })),

    ...certifications.map((item) => ({
      type: "Certification",
      title: item.data.name,
      description:
        item.data.seoDescription ?? `${item.data.name} — ${item.data.issuer}`,
      url: "/certifications/" + item.id + "/",
      keywords: unique([
        item.data.issuer,
        ...(item.data.credential ? [item.data.credential] : []),
        ...item.data.skills,
        ...item.data.expertise,
        ...item.data.technologies,
        ...item.data.projects,
        ...item.data.topics,
      ]),
    })),
  ];

  records.sort((a, b) => a.title.localeCompare(b.title));

  return new Response(
    JSON.stringify({
      version: 1,
      generatedAt: new Date().toISOString(),
      count: records.length,
      records,
    }),
    {
      headers: {
        "Content-Type": "application/json; charset=UTF-8",
        "Cache-Control": "public, max-age=3600",
      },
    }
  );
};