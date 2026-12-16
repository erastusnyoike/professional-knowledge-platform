import { siteConfig } from "../config";

const SITE_ORIGIN = siteConfig.origin.replace(/\/+$/, "");

export type StructuredData = Record<string, unknown>;

export function absoluteUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) {
    return path;
  }

  const normalizedPath = path.startsWith("/") ? path : `/${path}`;

  return `${SITE_ORIGIN}${normalizedPath}`;
}

export function entityId(
  path: string,
  fragment: string,
): string {
  return `${absoluteUrl(path)}#${fragment}`;
}

export function breadcrumbList(
  items: Array<{
    name: string;
    path: string;
  }>,
): StructuredData {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}

export function organization(): StructuredData {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": entityId("/", "organization"),
    name: siteConfig.name,
    description: siteConfig.description,
    url: SITE_ORIGIN,
  };
}

export function webSite(): StructuredData {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": entityId("/", "website"),
    name: siteConfig.name,
    description: siteConfig.description,
    url: SITE_ORIGIN,
    publisher: {
      "@id": entityId("/", "organization"),
    },
  };
}

export function webPage(
  name: string,
  description: string,
  path: string,
  mainEntity?: string,
): StructuredData {
  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": entityId(path, "webpage"),
    name,
    description,
    url: absoluteUrl(path),
    isPartOf: {
      "@id": entityId("/", "website"),
    },
    ...(mainEntity
      ? {
          mainEntity: {
            "@id": mainEntity,
          },
        }
      : {}),
  };
}

export function definedTerm(
  name: string,
  description: string,
  path: string,
  fragment: string,
): StructuredData {
  const id = entityId(path, fragment);

  return {
    "@context": "https://schema.org",
    "@type": "DefinedTerm",
    "@id": id,
    name,
    description,
    url: absoluteUrl(path),
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": entityId(path, "webpage"),
    },
  };
}

export function creativeWork(
  name: string,
  description: string,
  path: string,
  fragment: string,
): StructuredData {
  const id = entityId(path, fragment);

  return {
    "@context": "https://schema.org",
    "@type": "CreativeWork",
    "@id": id,
    name,
    description,
    url: absoluteUrl(path),
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": entityId(path, "webpage"),
    },
  };
}

export function organizationRole(
  roleName: string,
  organizationName: string,
  description: string,
  path: string,
  fragment: string,
  startDate?: string,
  endDate?: string,
  location?: string,
  options?: {
    subjectOfIds?: string[];
  },
): StructuredData {
  const id = entityId(path, fragment);
  const subjectOf = options?.subjectOfIds?.filter(Boolean) ?? [];

  return {
    "@context": "https://schema.org",
    "@type": "OrganizationRole",
    "@id": id,
    name: `${roleName} — ${organizationName}`,
    roleName,
    description,
    url: absoluteUrl(path),
    memberOf: {
      "@type": "Organization",
      name: organizationName,
    },
    ...(startDate ? { startDate } : {}),
    ...(endDate ? { endDate } : {}),
    ...(location
      ? {
          location: {
            "@type": "Place",
            name: location,
          },
        }
      : {}),
    ...(subjectOf.length > 0
      ? {
          subjectOf: subjectOf.map((targetId) => ({
            "@id": targetId,
          })),
        }
      : {}),
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": entityId(path, "webpage"),
    },
  };
}
export function article(
  headline: string,
  description: string,
  path: string,
  datePublished: string,
  authorName: string,
  category: string,
  keywords: string[],
  dateModified?: string,
): StructuredData {
  const id = entityId(path, "article");
  const resolvedAuthor =
    !authorName || /erastus|nyoike/i.test(authorName)
      ? siteConfig.name
      : authorName;

  return {
    "@context": "https://schema.org",
    "@type": "Article",
    "@id": id,
    headline,
    description,
    datePublished,
    ...(dateModified ? { dateModified } : {}),
    author: {
      "@type": "Organization",
      ...(resolvedAuthor === siteConfig.name
        ? { "@id": entityId("/", "organization") }
        : {}),
      name: resolvedAuthor,
    },
    publisher: {
      "@type": "Organization",
      "@id": entityId("/", "organization"),
      name: siteConfig.name,
    },
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": entityId(path, "webpage"),
    },
    url: absoluteUrl(path),
    articleSection: category,
    keywords,
  };
}

export function educationalOccupationalCredential(
  name: string,
  description: string,
  path: string,
  credentialCategory: string,
  recognizedBy: string,
  verificationUrl?: string,
  options?: {
    datePublished?: string;
    keywords?: string[];
    aboutIds?: string[];
  },
): StructuredData {
  const id = entityId(path, "credential");
  const keywords = options?.keywords?.filter(Boolean) ?? [];
  const aboutIds = options?.aboutIds?.filter(Boolean) ?? [];

  return {
    "@context": "https://schema.org",
    "@type": "EducationalOccupationalCredential",
    "@id": id,
    name,
    description,
    credentialCategory,
    recognizedBy: {
      "@type": "Organization",
      name: recognizedBy,
    },
    url: absoluteUrl(path),
    ...(options?.datePublished ? { datePublished: options.datePublished } : {}),
    ...(keywords.length > 0 ? { keywords } : {}),
    ...(aboutIds.length > 0
      ? {
          about: aboutIds.map((targetId) => ({
            "@id": targetId,
          })),
        }
      : {}),
    ...(verificationUrl ? { sameAs: [verificationUrl] } : {}),
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": entityId(path, "webpage"),
    },
  };
}
export function collectionPage(
  name: string,
  description: string,
  path: string,
): StructuredData {
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": entityId(path, "collection"),
    name,
    description,
    url: absoluteUrl(path),
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": entityId(path, "webpage"),
    },
  };
}

export function topicCollectionPage(
  name: string,
  description: string,
  path: string,
): StructuredData {
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": entityId(path, "topic"),
    name,
    description,
    url: absoluteUrl(path),
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": entityId(path, "webpage"),
    },
  };
}

export function jsonLd(value: StructuredData): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}