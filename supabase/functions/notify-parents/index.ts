// notify-parents: called by a database trigger (pg_net) when a task instance
// becomes 'pending'. Sends "⭐ <child> har gjort: <task>" to every parent's
// devices, with the number of tasks waiting for review as the app badge.
//
// The endpoint needs no key: it only acts on an instance that is pending and
// has not been notified since it was completed (notified_at), so calling it
// again never sends twice. Expired subscriptions (404/410) are removed.
//
// web-push is used only to encrypt the message (VAPID, aes128gcm); the request
// is sent with fetch.
import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";
import webpush from "web-push";
import { z } from "zod";
import { type AdminClient, errorResponse } from "../_shared/kid.ts";

const Body = z.object({ instance_id: z.uuid() });

interface InstanceRow {
  id: string;
  household_id: string;
  status: string;
  completed_at: string | null;
  notified_at: string | null;
  task: { title: string; emoji: string | null } | null;
  member: { display_name: string } | null;
}

export default {
  fetch: withSupabase({ auth: "none" }, async (req, ctx) => {
    if (req.method !== "POST") return errorResponse(405, "method_not_allowed");
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return errorResponse(400, "invalid_input");

    const publicKey = Deno.env.get("VAPID_PUBLIC_KEY");
    const privateKey = Deno.env.get("VAPID_PRIVATE_KEY");
    const subject = Deno.env.get("VAPID_SUBJECT");
    if (!publicKey || !privateKey || !subject) {
      console.error("VAPID secrets are missing");
      return errorResponse(500, "not_configured");
    }

    const admin = ctx.supabaseAdmin as AdminClient;
    try {
      const { data, error } = await admin
        .from("task_instances")
        .select(
          "id, household_id, status, completed_at, notified_at, task:tasks(title, emoji), member:members!task_instances_member_id_fkey(display_name)",
        )
        .eq("id", parsed.data.instance_id)
        .maybeSingle();
      if (error) throw error;
      const instance = data as unknown as InstanceRow | null;
      if (!instance || instance.status !== "pending" || !instance.completed_at) {
        return Response.json({ skipped: "not_pending" });
      }

      // Claim the notification so concurrent or repeated calls send only once.
      const { data: claimed, error: claimError } = await admin
        .from("task_instances")
        .update({ notified_at: new Date().toISOString() })
        .eq("id", instance.id)
        .eq("status", "pending")
        .or(`notified_at.is.null,notified_at.lt."${instance.completed_at}"`)
        .select("id");
      if (claimError) throw claimError;
      if (!claimed?.length) return Response.json({ skipped: "already_notified" });

      const { data: parents, error: parentsError } = await admin
        .from("members")
        .select("id")
        .eq("household_id", instance.household_id)
        .eq("role", "parent");
      if (parentsError) throw parentsError;

      const { data: subscriptions, error: subsError } = await admin
        .from("push_subscriptions")
        .select("id, endpoint, p256dh, auth")
        .in("member_id", (parents ?? []).map((p) => p.id));
      if (subsError) throw subsError;

      const { count } = await admin
        .from("task_instances")
        .select("id", { count: "exact", head: true })
        .eq("household_id", instance.household_id)
        .eq("status", "pending");

      const payload = JSON.stringify({
        title: "Fammis",
        body: `⭐ ${instance.member?.display_name ?? "Ett barn"} har gjort: ${instance.task?.title ?? "en uppgift"}`,
        badge: count ?? 0,
        url: "./#/uppgifter",
        tag: `task-${instance.id}`,
      });

      let sent = 0;
      let removed = 0;
      for (const sub of subscriptions ?? []) {
        try {
          const details = webpush.generateRequestDetails(
            { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
            payload,
            { vapidDetails: { subject, publicKey, privateKey }, TTL: 24 * 60 * 60, urgency: "normal" },
          );
          const headers = { ...details.headers } as Record<string, string>;
          delete headers["Content-Length"]; // fetch sets it itself
          const response = await fetch(details.endpoint, {
            method: details.method,
            headers,
            body: new Uint8Array(details.body as Uint8Array),
          });
          if (response.status === 404 || response.status === 410) {
            await admin.from("push_subscriptions").delete().eq("id", sub.id);
            removed++;
          } else if (!response.ok) {
            console.error("Push failed", response.status, await response.text());
          } else {
            sent++;
          }
        } catch (error) {
          console.error("Push error", error);
        }
      }

      return Response.json({ sent, removed });
    } catch (error) {
      console.error("notify-parents failed", error);
      return errorResponse(500, "server_error");
    }
  }),
};
