import { easternLabel } from "../actions/easternTime";

export default {
  name: "post",
  title: "Blog Post",
  type: "document",
  fields: [
    {
      name: "title",
      title: "Title",
      type: "string",
      validation: (Rule) => Rule.required(),
    },
    {
      name: "slug",
      title: "Slug",
      type: "slug",
      options: { source: "title", maxLength: 96 },
      validation: (Rule) => Rule.required(),
    },
    {
      name: "excerpt",
      title: "Excerpt",
      type: "text",
      rows: 3,
    },
    {
      name: "publishedAt",
      title: "Published at",
      type: "datetime",
      description: "Set a future date and time to schedule this post. It stays hidden on the site until then.",
      validation: (Rule) => Rule.required(),
    },
    {
      name: "category",
      title: "Category",
      type: "string",
      options: {
        list: ["Inspiration", "Symptom Care", "Survivorship", "Nutrition", "Research", "Resources"],
      },
    },
    {
      name: "author",
      title: "Author",
      type: "reference",
      to: [{ type: "author" }],
    },
    {
      name: "mainImage",
      title: "Featured image",
      type: "image",
      options: { hotspot: true },
      fields: [
        { name: "alt", title: "Alternative text", type: "string" },
        { name: "caption", title: "Caption", type: "string" },
      ],
    },
    {
      name: "body",
      title: "Body",
      type: "array",
      of: [
        {
          type: "block",
          styles: [
            { title: "Normal", value: "normal" },
            { title: "Heading 2", value: "h2" },
            { title: "Heading 3", value: "h3" },
            { title: "Quote", value: "blockquote" },
          ],
          marks: {
            decorators: [
              { title: "Strong", value: "strong" },
              { title: "Emphasis", value: "em" },
              { title: "Code", value: "code" },
            ],
            annotations: [
              {
                name: "link",
                title: "Link",
                type: "object",
                fields: [{ name: "href", title: "URL", type: "url" }],
              },
            ],
          },
        },
        {
          type: "image",
          title: "Inline image",
          options: { hotspot: true },
          fields: [
            { name: "alt", title: "Alternative text", type: "string" },
            { name: "caption", title: "Caption", type: "string" },
          ],
        },
        {
          type: "file",
          title: "Downloadable file",
          fields: [{ name: "title", title: "Link title", type: "string" }],
        },
      ],
    },
  ],
  orderings: [
    { name: "dateAsc", title: "Date, soonest first", by: [{ field: "publishedAt", direction: "asc" }] },
    { name: "dateDesc", title: "Date, newest first", by: [{ field: "publishedAt", direction: "desc" }] },
  ],
  preview: {
    select: {
      title: "title",
      category: "category",
      publishedAt: "publishedAt",
      media: "mainImage",
    },
    prepare: ({ title, category, publishedAt, media }) => ({
      title,
      media,
      subtitle: [publishedAt ? easternLabel(publishedAt) : "No date yet", category].filter(Boolean).join(" | "),
    }),
  },
};
