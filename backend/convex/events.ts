import { mutation, query } from "./_generated/server";
import { v, ConvexError } from "convex/values";
import { Doc } from "./_generated/dataModel";
import { category } from "./schema";
import { requireUser, userFromToken, log } from "./lib";

const fields = {
  name: v.string(),
  date: v.string(),
  endDate: v.optional(v.string()),
  time: v.optional(v.string()),
  category,
  placeId: v.optional(v.string()),
  venueName: v.optional(v.string()),
  price: v.optional(v.string()),
  description: v.string(),
  url: v.optional(v.string()),
  flyer: v.optional(v.id("_storage")),
};
type Fields = { name: string; date: string; endDate?: string; time?: string; placeId?: string; venueName?: string; price?: string; description: string; url?: string };

const DATE = /^\d{4}-\d{2}-\d{2}$/;
function clean<T extends Fields>(f: T): T {
  const t = (s: string | undefined, n: number) => (s === undefined ? undefined : s.trim().slice(0, n) || undefined);
  const out = { ...f, name: f.name.trim().slice(0, 120), description: f.description.trim().slice(0, 2000),
    time: t(f.time, 40), placeId: t(f.placeId, 40), venueName: t(f.venueName, 120), price: t(f.price, 120), url: t(f.url, 300), endDate: t(f.endDate, 10) };
  if (out.name.length < 3) throw new ConvexError("Give the event a name.");
  if (!DATE.test(out.date)) throw new ConvexError("Pick the event date.");
  if (out.endDate && (!DATE.test(out.endDate) || out.endDate < out.date)) throw new ConvexError("The end date must be after the start date.");
  if (!out.placeId && !out.venueName) throw new ConvexError("Choose a venue on the map or type the venue name.");
  if (out.description.length < 10) throw new ConvexError("Add a short description.");
  if (out.url && !/^https?:\/\//i.test(out.url)) throw new ConvexError("The link must start with https://");
  return out;
}

/** What anyone can see: enough to put a pin on the map. Details need an account (see `details`). */
export const publicList = query({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query("events").withIndex("by_status", (q) => q.eq("status", "approved")).collect();
    return rows.map((e) => ({ id: e._id, name: e.name, date: e.date, endDate: e.endDate ?? null, category: e.category, placeId: e.placeId ?? null, venueName: e.venueName ?? null }));
  },
});

async function full(ctx: { storage: { getUrl: (id: Doc<"events">["flyer"] & {}) => Promise<string | null> } }, e: Doc<"events">, org?: Doc<"users"> | null) {
  return { id: e._id, name: e.name, date: e.date, endDate: e.endDate ?? null, time: e.time ?? null, category: e.category,
    placeId: e.placeId ?? null, venueName: e.venueName ?? null, price: e.price ?? null, description: e.description, url: e.url ?? null,
    flyerUrl: e.flyer ? await ctx.storage.getUrl(e.flyer) : null, flyerId: e.flyer ?? null, status: e.status, reviewNote: e.reviewNote ?? null,
    organizer: org ? (org.orgName || org.name || null) : null, createdAt: e.createdAt, updatedAt: e.updatedAt };
}

/** Every approved event with full details, for signed-in users (the map loads this once after sign-in). */
export const memberList = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const u = await userFromToken(ctx, token);
    if (!u) return null;
    const rows = await ctx.db.query("events").withIndex("by_status", (q) => q.eq("status", "approved")).collect();
    return Promise.all(rows.map(async (e) => full(ctx, e, await ctx.db.get(e.organizerId))));
  },
});

/** Full details of an approved event, for signed-in users. Organisers can also see their own unapproved events; admins see all. */
export const details = query({
  args: { token: v.optional(v.string()), id: v.id("events") },
  handler: async (ctx, { token, id }) => {
    const u = await userFromToken(ctx, token);
    if (!u) return { locked: true as const };
    const e = await ctx.db.get(id);
    if (!e) return null;
    if (e.status !== "approved" && u.role !== "admin" && e.organizerId !== u._id) return null;
    return { locked: false as const, event: await full(ctx, e, await ctx.db.get(e.organizerId)) };
  },
});

/** Organisers: a one-off URL to upload a flyer image to; pass the returned storage id as `flyer`. */
export const flyerUploadUrl = mutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => { await requireUser(ctx, token, ["organizer", "admin"]); return await ctx.storage.generateUploadUrl(); },
});

export const submit = mutation({
  args: { token: v.string(), ...fields },
  handler: async (ctx, { token, ...f }) => {
    const u = await requireUser(ctx, token, ["organizer", "admin"]);
    const now = Date.now(), c = clean(f);
    const id = await ctx.db.insert("events", { ...c, organizerId: u._id, status: u.role === "admin" ? "approved" : "pending",
      ...(u.role === "admin" ? { reviewedBy: u._id, reviewedAt: now } : {}), createdAt: now, updatedAt: now });
    await log(ctx, u._id, "event.submit", c.name);
    return id;
  },
});

/** Organisers edit their own event. An edit to an approved event sends it back for review. */
export const update = mutation({
  args: { token: v.string(), id: v.id("events"), ...fields },
  handler: async (ctx, { token, id, ...f }) => {
    const u = await requireUser(ctx, token, ["organizer", "admin"]);
    const e = await ctx.db.get(id);
    if (!e || (e.organizerId !== u._id && u.role !== "admin")) throw new ConvexError("Event not found.");
    if (e.flyer && f.flyer !== e.flyer) await ctx.storage.delete(e.flyer);
    const status = u.role === "admin" ? e.status : "pending";
    await ctx.db.patch(id, { ...clean(f), status, updatedAt: Date.now(), ...(status === "pending" ? { reviewNote: undefined } : {}) });
    await log(ctx, u._id, "event.edit", e.name);
  },
});

export const withdraw = mutation({
  args: { token: v.string(), id: v.id("events") },
  handler: async (ctx, { token, id }) => {
    const u = await requireUser(ctx, token, ["organizer", "admin"]);
    const e = await ctx.db.get(id);
    if (!e || (e.organizerId !== u._id && u.role !== "admin")) throw new ConvexError("Event not found.");
    await ctx.db.patch(id, { status: "withdrawn", updatedAt: Date.now() });
    await log(ctx, u._id, "event.withdraw", e.name);
  },
});

/** An organiser's own events, newest first, with their review status. */
export const mine = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const u = await requireUser(ctx, token, ["organizer", "admin"]);
    const rows = await ctx.db.query("events").withIndex("by_organizer", (q) => q.eq("organizerId", u._id)).order("desc").collect();
    return Promise.all(rows.map((e) => full(ctx, e, u)));
  },
});
