import { QueryCtx, MutationCtx } from "./_generated/server";
import { Doc, Id } from "./_generated/dataModel";
import { ConvexError } from "convex/values";

export const SESSION_DAYS = 60;

export async function sha256(s: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Normalise a phone number to digits in international format. Local Sierra Leone numbers (0XX XXX XXX) get the 232 prefix. */
export function normalisePhone(raw: string): string {
  let d = raw.replace(/[^\d+]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  else if (d.startsWith("00")) d = d.slice(2);
  else if (d.startsWith("0") && d.length === 9) d = "232" + d.slice(1);
  if (!/^\d{8,15}$/.test(d)) throw new ConvexError("Enter a valid WhatsApp number, e.g. 076 123 456 or +232 76 123 456");
  return d;
}

/** The signed-in user for a session token, or null. */
export async function userFromToken(ctx: QueryCtx, token: string | undefined | null): Promise<Doc<"users"> | null> {
  if (!token) return null;
  const hash = await sha256(token);
  const session = await ctx.db.query("sessions").withIndex("by_token", (q) => q.eq("tokenHash", hash)).unique();
  if (!session || session.expiresAt < Date.now()) return null;
  const user = await ctx.db.get(session.userId);
  if (!user || user.disabled) return null;
  return user;
}

export async function requireUser(ctx: QueryCtx, token: string, roles?: Doc<"users">["role"][]) {
  const user = await userFromToken(ctx, token);
  if (!user) throw new ConvexError("Please sign in again.");
  if (roles && !roles.includes(user.role)) throw new ConvexError("Your account can't do that.");
  return user;
}

export async function log(ctx: MutationCtx, userId: Id<"users"> | undefined, action: string, detail?: string) {
  await ctx.db.insert("activity", { userId, action, detail, at: Date.now() });
}
