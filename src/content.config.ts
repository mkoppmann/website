import { rssSchema } from "@astrojs/rss";
import { z } from "astro/zod";
import { defineCollection, type SchemaContext } from "astro:content";
import { file, glob } from "astro/loaders";

const blog = defineCollection({
  loader: glob({ pattern: "*.{md,mdx}", base: "./src/content/blog" }),
  schema: rssSchema
    .extend({
      title: z.string(),
      description: z.string(),
      createdDate: z.coerce.date(),
      lastUpdated: z.coerce.date().optional(),
      metaImage: z.string().optional(),
      metaImageAlt: z.string().optional(),
    })
    .superRefine((data, context) => {
      if (data.metaImage && !data.metaImageAlt) {
        context.addIssue({
          code: "custom",
          path: ["metaImageAlt"],
          message: "metaImageAlt is required when metaImage is set.",
        });
      }
    }),
});

const entryLinkSchema = z.object({
  label: z.string(),
  href: z.string(),
});

const entrySchema = ({ image }: SchemaContext) =>
  z.object({
    id: z.string(),
    title: z.string(),
    description: z.string().trim().min(1).optional(),
    images: z
      .array(
        z.object({
          // Image paths are relative to the collection's JSON file.
          src: image(),
          alt: z.string().trim().min(1),
          caption: z.string().trim().min(1).optional(),
          copyright: z.string().trim().min(1).optional(),
        }),
      )
      .optional(),
    type: z.string(),
    venue: z.string(),
    date: z.string(),
    language: z.string(),
    links: z.array(entryLinkSchema),
  });

const talks = defineCollection({
  loader: file("./src/content/talks.json"),
  schema: entrySchema,
});

const publications = defineCollection({
  loader: file("./src/content/publications.json"),
  schema: entrySchema,
});

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const advisories = defineCollection({
  loader: file("./src/content/advisories.json"),
  schema: z
    .object({
      id: z.string(),
      product: z.string().trim().min(1),
      title: z.string().trim().min(1),
      // The public disclosure, which can be months after the identifiers’ dates.
      disclosed: isoDate,
      sbaId: z
        .string()
        .regex(/^SBA-ADV-\d{8}-\d{2}$/)
        .optional(),
      // Only the advisory’s assigned CVEs, not related ones it mentions.
      cves: z.array(z.string().regex(/^CVE-\d{4}-\d{4,}$/)),
      ghsa: z
        .string()
        .regex(/^GHSA(-[23456789cfghjmpqrvwx]{4}){3}$/)
        .optional(),
      summary: z.string().trim().min(1),
      credit: z.object({
        role: z.enum(["Finder", "Reporter"]),
        // Others credited in the original advisory, in its order.
        with: z.array(z.string().trim().min(1)).optional(),
        // How many more people the advisory credits without naming them here.
        unnamed: z.number().int().positive().optional(),
      }),
      advisory: z.object({
        publisher: z.string().trim().min(1),
        href: z.url(),
      }),
      vendorAdvisory: z.url().optional(),
    })
    .superRefine((data, context) => {
      if (!data.sbaId && !data.ghsa && data.cves.length === 0) {
        context.addIssue({
          code: "custom",
          path: ["cves"],
          message: "An advisory needs an SBA, GHSA, or CVE identifier.",
        });
      }
      const ghsaHref = data.vendorAdvisory ?? data.advisory.href;
      if (data.ghsa && !ghsaHref.endsWith(`/${data.ghsa}`)) {
        context.addIssue({
          code: "custom",
          path: ["ghsa"],
          message: "The GHSA needs a link to its advisory.",
        });
      }
    }),
});

export const collections = { blog, talks, publications, advisories };
