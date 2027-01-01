// Left-hand menu. Posts are listed by date, so the next one to approve is at
// the top of "Coming up". In the lists, a yellow circle means waiting for
// approval and a green one means approved.
const posts = (S, title, filter, direction) =>
  S.documentList()
    .title(title)
    .schemaType("post")
    .filter(filter)
    .params({ now: new Date().toISOString() })
    .apiVersion("2025-05-01")
    .defaultOrdering([{ field: "publishedAt", direction }]);

export const structure = (S) =>
  S.list()
    .title("Content")
    .items([
      S.listItem().id("coming-up").title("Coming up (next one first)")
        .child(posts(S, "Coming up", '_type == "post" && (!defined(publishedAt) || publishedAt > $now)', "asc")),
      S.listItem().id("on-the-blog").title("On the blog (newest first)")
        .child(posts(S, "On the blog", '_type == "post" && publishedAt <= $now', "desc")),
      S.listItem().id("post").title("All posts").schemaType("post")
        .child(
          S.documentTypeList("post").title("All posts")
            .defaultOrdering([{ field: "publishedAt", direction: "desc" }])
        ),
      S.divider(),
      S.documentTypeListItem("author"),
      S.documentTypeListItem("scheduleSlot"),
    ]);
