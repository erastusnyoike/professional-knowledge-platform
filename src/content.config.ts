import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

const optionalDate = z.preprocess(
  (value) => (value === null || value === "" ? undefined : value),
  z.coerce.date().optional()
);

const projects = defineCollection({
  loader: glob({
    base: "./src/content/projects",
    pattern: "**/*.md",
  }),
  schema: z.object({
    title: z.string(),
    slug: z.string(),
    summary: z.string(),
    description: z.string(),
    category: z.string(),
    status: z.enum([
      "Active",
      "Completed",
      "In Development",
      "Research",
      "Archived",
    ]),
    featured: z.boolean().default(false),
    startDate: optionalDate,
    endDate: optionalDate,
    technologies: z.array(z.string()).default([]),
    expertise: z.array(z.string()).default([]),
    problem: z.string().optional(),
    solution: z.string().optional(),
    results: z.array(z.string()).default([]),
    challenges: z.array(z.string()).default([]),
    lessons: z.array(z.string()).default([]),
    links: z
      .array(
        z.object({
          label: z.string(),
          url: z.string(),
        })
      )
      .default([]),
  }),
});

const expertise = defineCollection({
  loader: glob({
    base: "./src/content/expertise",
    pattern: "**/*.md",
  }),
  schema: z.object({
    title: z.string(),
    slug: z.string(),
    summary: z.string(),
    description: z.string(),
    skills: z.array(z.string()).default([]),
    technologies: z.array(z.string()).default([]),
    projects: z.array(z.string()).default([]),
    featured: z.boolean().default(false),
  }),
});

const experience = defineCollection({
  loader: glob({
    base: "./src/content/experience",
    pattern: "**/*.md",
  }),
  schema: z.object({
    organization: z.string(),
    role: z.string(),
    type: z.string(),
    seoTitle: z.string().optional(),
    seoDescription: z.string().optional(),
    startDate: optionalDate,
    endDate: optionalDate,
    location: z.string().optional(),
    description: z.string(),
    responsibilities: z.array(z.string()).default([]),
    skills: z.array(z.string()).default([]),
    expertise: z.array(z.string()).default([]),
    technologies: z.array(z.string()).default([]),
    projects: z.array(z.string()).default([]),
  }),
});

const certifications = defineCollection({
  loader: glob({
    base: "./src/content/certifications",
    pattern: "**/*.md",
  }),
  schema: z.object({
    name: z.string(),
    issuer: z.string(),
    seoTitle: z.string().optional(),
    seoDescription: z.string().optional(),
    date: optionalDate,
    credential: z.string().optional(),
    skills: z.array(z.string()).default([]),
    expertise: z.array(z.string()).default([]),
    technologies: z.array(z.string()).default([]),
    projects: z.array(z.string()).default([]),
    topics: z.array(z.string()).default([]),
    verificationUrl: z.string().optional(),
  }),
});

const technologies = defineCollection({
  loader: glob({
    base: "./src/content/technologies",
    pattern: "**/*.md",
  }),
  schema: z.object({
    name: z.string(),
    slug: z.string(),
    category: z.string(),
    description: z.string(),
    projects: z.array(z.string()).default([]),
    expertise: z.array(z.string()).default([]),
  }),
});

const caseStudies = defineCollection({
  loader: glob({
    base: "./src/content/case-studies",
    pattern: "**/*.md",
  }),
  schema: z.object({
    title: z.string(),
    slug: z.string(),
    summary: z.string(),
    seoTitle: z.string().optional(),
    seoDescription: z.string().optional(),
    project: z.string(),
    context: z.string(),
    problem: z.string(),
    approach: z.string(),
    implementation: z.string(),
    outcome: z.string(),
    evidence: z.array(z.string()).default([]),
    lessons: z.array(z.string()).default([]),
    technologies: z.array(z.string()).default([]),
    expertise: z.array(z.string()).default([]),
    relatedProjects: z.array(z.string()).default([]),
    featured: z.boolean().default(false),
  }),
});

const topics = defineCollection({
  loader: glob({
    base: "./src/content/topics",
    pattern: "**/*.md",
  }),
  schema: z.object({
    name: z.string(),
    slug: z.string(),
    description: z.string(),
    seoDescription: z.string().optional(),
    category: z.string(),
    featured: z.boolean().default(false),
  }),
});
const articles = defineCollection({
  loader: glob({
    base: "./src/content/articles",
    pattern: "**/*.md",
  }),
  schema: z.object({
    title: z.string(),
    slug: z.string(),
    description: z.string(),
    seoTitle: z.string().optional(),
    seoDescription: z.string().optional(),
    publishedDate: z.coerce.date(),
    updatedDate: optionalDate,
    category: z.string(),
    tags: z.array(z.string()).default([]),
    topics: z.array(z.string()).default([]),
    technologies: z.array(z.string()).default([]),
    expertise: z.array(z.string()).default([]),
    relatedProjects: z.array(z.string()).default([]),
    relatedCaseStudies: z.array(z.string()).default([]),
    author: z.string().default("Professional Knowledge Platform"),
    readingTime: z.string().optional(),
    canonicalUrl: z.string().optional(),
    featured: z.boolean().default(false),
  }),
});

export const collections = {
  projects,
  expertise,
  experience,
  certifications,
  technologies,
  caseStudies,
  articles,
  topics,
};
