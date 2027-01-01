import { defineConfig } from "sanity";
import { structureTool } from "sanity/structure";
import { structure } from "./structure";
import { schemaTypes } from "./schemaTypes";
import { ReschedulePostAction, SchedulePostAction, withPostPublish } from "./actions/postActions";

// Hosted at https://cancercoachusa.sanity.studio/ (the website footer's "Admin" link).
// Sign-in is limited to Google. Access is still controlled by project membership:
// only people added in the Sanity project's member settings can see or edit content.
export default defineConfig({
  name: "default",
  title: "Cancer Coach USA",
  projectId: "s3bcwpk0",
  dataset: "production",
  plugins: [structureTool({ structure })],
  schema: { types: schemaTypes },
  document: {
    // Blog posts: "Approve & schedule" is the main button. See actions/postActions.jsx.
    actions: (prev, context) =>
      context.schemaType === "post"
        ? [
            SchedulePostAction,
            ...prev.flatMap((action) =>
              action.action === "publish" ? [withPostPublish(action), ReschedulePostAction] : [action]
            ),
          ]
        : prev,
  },
  auth: {
    redirectOnSingle: false,
    providers: [
      {
        name: "google",
        title: "Google",
        url: "https://api.sanity.io/v1/auth/login/google",
      },
    ],
  },
});
