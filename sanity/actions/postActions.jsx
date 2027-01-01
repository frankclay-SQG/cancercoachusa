import { useState } from "react";
import { useDocumentOperation, useValidationStatus } from "sanity";
import { CalendarIcon } from "@sanity/icons/Calendar";
import { easternLabel, easternToIso, isoToEastern, nextBlogSlot } from "./easternTime";

/*
 * Buttons for blog posts, matching the Software Quality Guru Studio:
 *
 *   Not approved yet     "Approve & schedule"
 *   Approved, waiting    "Scheduled: Fri, Jul 2, 9:00 AM ET" (click to change the date)
 *   Already on the blog  "Publish changes"
 *
 * The site shows a post once it is published AND its "Published at" time has
 * passed, so approving early is safe: the post waits for its date.
 * "Publish now" and "Reschedule" live in the small menu next to the button.
 */

const isLive = (published) => Boolean(published?.publishedAt) && new Date(published.publishedAt) <= new Date();

function useScheduleAction(props, forLivePosts) {
  const { patch, publish } = useDocumentOperation(props.id, props.type);
  const { validation, isValidating } = useValidationStatus(props.id, props.type);
  const [when, setWhen] = useState(null);

  // A live post gets "Reschedule" in the menu only, so the main button can't
  // take it off the blog by accident.
  if (props.release || isLive(props.published) !== forLivePosts) return null;

  const doc = props.draft || props.published;
  if (!doc) return null;
  const current = doc.publishedAt;
  const waiting = !forLivePosts && Boolean(props.published?.publishedAt);
  // A missing date is fine here, because this dialog sets it.
  const hasErrors = validation.some((item) => item.level === "error" && item.path?.[0] !== "publishedAt");

  let label = "Approve & schedule";
  if (forLivePosts) label = "Reschedule (takes the post down)";
  else if (waiting) label = `${props.draft ? "Save changes, scheduled" : "Scheduled"}: ${easternLabel(props.published.publishedAt)} ET`;

  const iso = when ? easternToIso(when) : null;
  const inFuture = Boolean(iso) && new Date(iso) > new Date();

  return {
    label,
    icon: CalendarIcon,
    tone: forLivePosts ? "critical" : waiting && !props.draft ? "positive" : "primary",
    disabled: hasErrors || isValidating,
    title: hasErrors ? "Fix the fields marked in red first." : "Pick when this post goes on the blog.",
    onHandle: () => setWhen(current && new Date(current) > new Date() ? isoToEastern(current) : nextBlogSlot()),
    dialog: when !== null && {
      type: "dialog",
      header: waiting || forLivePosts ? "Change when this post goes live" : "Approve and schedule this post",
      onClose: () => setWhen(null),
      content: (
        <div style={{ display: "grid", gap: 14, padding: 4 }}>
          <label style={{ display: "grid", gap: 6, fontSize: 14 }}>
            Goes live on (Eastern time)
            <input
              type="datetime-local"
              value={when}
              onChange={(event) => setWhen(event.currentTarget.value)}
              style={{ padding: 8, fontSize: 16, borderRadius: 6, border: "1px solid #8a8299" }}
            />
          </label>
          <p style={{ margin: 0, fontSize: 14 }}>
            {inFuture
              ? `The post goes on the blog ${easternLabel(iso)} Eastern. It stays hidden until then.`
              : "Pick a date and time that hasn't passed yet."}
            {forLivePosts ? " It is on the blog now, so this takes it down until then." : ""}
          </p>
          <button
            type="button"
            disabled={!inFuture}
            onClick={() => {
              patch.execute([{ set: { publishedAt: iso } }]);
              publish.execute();
              setWhen(null);
              props.onComplete();
            }}
            style={{
              padding: "12px 16px", fontSize: 15, fontWeight: 600, borderRadius: 6, border: 0,
              background: "#4b2577", color: "#fff",
              cursor: inFuture ? "pointer" : "not-allowed", opacity: inFuture ? 1 : 0.5,
            }}
          >
            Schedule post
          </button>
        </div>
      ),
    },
  };
}

/** Main button for posts that aren't on the blog yet. */
export const SchedulePostAction = (props) => useScheduleAction(props, false);
SchedulePostAction.action = "schedulePost";

/** Menu entry for a live post: take it down and schedule it again. */
export const ReschedulePostAction = (props) => useScheduleAction(props, true);
ReschedulePostAction.action = "reschedulePost";

/** Studio's own Publish button: "Publish changes" when live, else "Publish now" with a check. */
export function withPostPublish(original) {
  const PublishPostAction = (props) => {
    const { patch, publish } = useDocumentOperation(props.id, props.type);
    const [confirming, setConfirming] = useState(false);
    const result = original(props);
    if (!result || props.release) return result;
    if (isLive(props.published)) return { ...result, label: "Publish changes" };

    return {
      ...result,
      label: "Publish now",
      tone: "critical",
      // A waiting post has nothing new to publish, but can still go live early.
      disabled: props.published && !props.draft ? false : result.disabled,
      title: "Puts the post on the blog right away instead of on its date.",
      onHandle: () => setConfirming(true),
      dialog: confirming && {
        type: "confirm",
        tone: "critical",
        message:
          "Put this post on the blog right now? To have it go live on a date instead, cancel and use the schedule button.",
        onConfirm: () => {
          patch.execute([{ set: { publishedAt: new Date().toISOString() } }]);
          publish.execute();
          setConfirming(false);
          props.onComplete();
        },
        onCancel: () => setConfirming(false),
      },
    };
  };
  // Keep the Studio's identifier so this still counts as the Publish action.
  PublishPostAction.action = original.action;
  return PublishPostAction;
}
