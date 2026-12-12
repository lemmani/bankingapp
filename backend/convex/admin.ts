import { internalMutation, mutation, query } from "./_generated/server";
import { v, ConvexError } from "convex/values";
import { requireUser, log, normalisePhone } from "./lib";
import { eventStatus, role } from "./schema";

/** Run once from the CLI to make the first admin:  npx convex run admin:makeAdmin '{"phone":"+232..."}'  (the number must have signed in once). */
export const makeAdmin = internalMutation({
  args: { phone: v.string() },
  handler: async (ctx, { phone }) => {
    const p = normalisePhone(phone);
    const u = await ctx.db.query("users").withIndex("by_phone", (q) => q.eq("phone", p)).unique();
    if (!u) throw new ConvexError("No account with that number yet: sign in on the site first.");
    await ctx.db.patch(u._id, { role: "admin", name: u.name ?? "Admin" });
    await log(ctx, u._id, "admin.granted", "from CLI");
  },
});

export const overview = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    await requireUser(ctx, token, ["admin"]);
    const users = await ctx.db.query("users").collect(), events = await ctx.db.query("events").collect();
    const count = <T,>(xs: T[], k: (x: T) => string | undefined) => xs.reduce((m, x) => { const key = k(x) ?? "unset"; m[key] = (m[key] ?? 0) + 1; return m; }, {} as Record<string, number>);
    const personas = count(users.filter((u) => u.role === "visitor"), (u) => u.persona);
    return { users: count(users, (u) => u.role), events: count(events, (e) => e.status), personas, total: users.length };
  },
});

export const events = query({
  args: { token: v.string(), status: v.optional(eventStatus) },
  handler: async (ctx, { token, status }) => {
    await requireUser(ctx, token, ["admin"]);
    const rows = status
      ? await ctx.db.query("events").withIndex("by_status", (q) => q.eq("status", status)).collect()
      : await ctx.db.query("events").order("desc").take(300);
    return Promise.all(rows.map(async (e) => {
      const org = await ctx.db.get(e.organizerId);
      return { ...e, flyerUrl: e.flyer ? await ctx.storage.getUrl(e.flyer) : null, organizer: org ? { name: org.name, orgName: org.orgName, phone: org.phone } : null };
    }));
  },
});

/** Approve or reject an organiser's event. On approval the admin can attach it to an existing map pin. */
export const review = mutation({
  args: { token: v.string(), id: v.id("events"), decision: v.union(v.literal("approved"), v.literal("rejected")), note: v.optional(v.string()), placeId: v.optional(v.string()) },
  handler: async (ctx, { token, id, decision, note, placeId }) => {
    const admin = await requireUser(ctx, token, ["admin"]);
    const e = await ctx.db.get(id);
    if (!e) throw new ConvexError("Event not found.");
    if (decision === "rejected" && !note?.trim()) throw new ConvexError("Tell the organiser why it was rejected.");
    await ctx.db.patch(id, { status: decision, reviewNote: note?.trim().slice(0, 500) || undefined, reviewedBy: admin._id, reviewedAt: Date.now(),
      ...(placeId !== undefined ? { placeId: placeId.trim() || undefined } : {}) });
    await log(ctx, admin._id, "event." + decision, e.name);
  },
});

export const users = query({
  args: { token: v.string(), role: v.optional(role) },
  handler: async (ctx, { token, role }) => {
    await requireUser(ctx, token, ["admin"]);
    const rows = role ? await ctx.db.query("users").withIndex("by_role", (q) => q.eq("role", role)).collect() : await ctx.db.query("users").order("desc").take(500);
    return rows.map((u) => ({ id: u._id, phone: u.phone, name: u.name ?? null, role: u.role ?? null, persona: u.persona ?? null, orgName: u.orgName ?? null,
      disabled: !!u.disabled, createdAt: u.createdAt, lastSeenAt: u.lastSeenAt ?? null }));
  },
});

export const setRole = mutation({
  args: { token: v.string(), userId: v.id("users"), role },
  handler: async (ctx, { token, userId, role }) => {
    const admin = await requireUser(ctx, token, ["admin"]);
    if (userId === admin._id && role !== "admin") throw new ConvexError("You can't remove your own admin access.");
    const u = await ctx.db.get(userId);
    if (!u) throw new ConvexError("User not found.");
    await ctx.db.patch(userId, { role });
    await log(ctx, admin._id, "user.role", `${u.name ?? u.phone} → ${role}`);
  },
});

/** Suspend or restore an account. Suspending also signs it out everywhere. */
export const setDisabled = mutation({
  args: { token: v.string(), userId: v.id("users"), disabled: v.boolean() },
  handler: async (ctx, { token, userId, disabled }) => {
    const admin = await requireUser(ctx, token, ["admin"]);
    if (userId === admin._id) throw new ConvexError("You can't suspend yourself.");
    const u = await ctx.db.get(userId);
    if (!u) throw new ConvexError("User not found.");
    await ctx.db.patch(userId, { disabled });
    if (disabled) for (const s of await ctx.db.query("sessions").withIndex("by_user", (q) => q.eq("userId", userId)).collect()) await ctx.db.delete(s._id);
    await log(ctx, admin._id, disabled ? "user.suspend" : "user.restore", u.name ?? u.phone);
  },
});

export const activity = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    await requireUser(ctx, token, ["admin"]);
    const rows = await ctx.db.query("activity").withIndex("by_at").order("desc").take(200);
    return Promise.all(rows.map(async (a) => { const u = a.userId ? await ctx.db.get(a.userId) : null; return { ...a, who: u ? (u.name ?? u.phone) : null }; }));
  },
});
