import { action, internalMutation, mutation, query } from "./_generated/server";
import { internal } from "./_generated/api";
import { v, ConvexError } from "convex/values";
import { normalisePhone, sha256, userFromToken, requireUser, log, SESSION_DAYS } from "./lib";

const CODE_MINUTES = 10;
const MAX_ATTEMPTS = 5;
const RESEND_SECONDS = 60;
const MAX_CODES_PER_HOUR = 5;

function randomDigits(n: number) {
  const a = new Uint32Array(n);
  crypto.getRandomValues(a);
  return Array.from(a, (x) => String(x % 10)).join("");
}
function randomToken() {
  const a = new Uint8Array(32);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Step 1: send a 6-digit code to the number on WhatsApp. */
export const requestCode = action({
  args: { phone: v.string() },
  handler: async (ctx, { phone: raw }) => {
    const phone = normalisePhone(raw);
    const code = randomDigits(6);
    await ctx.runMutation(internal.auth.storeCode, { phone, codeHash: await sha256(phone + ":" + code) });
    const text = `${code} is your WakaWaka SL sign-in code. It expires in ${CODE_MINUTES} minutes. Don't share it with anyone.`;
    const token = process.env.WHAPI_TOKEN;
    if (!token) {
      // Local testing only: with DEV_OTP_LOG=1 the code goes to the Convex logs instead of WhatsApp.
      if (process.env.DEV_OTP_LOG === "1") { console.log(`[dev] code for ${phone}: ${code}`); return { phone, sent: true }; }
      throw new ConvexError("WhatsApp sign-in isn't set up yet.");
    }
    const res = await fetch((process.env.WHAPI_URL || "https://gate.whapi.cloud") + "/messages/text", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ to: phone, body: text }),
    });
    if (!res.ok) {
      console.error("Whapi send failed", res.status, await res.text());
      throw new ConvexError("We couldn't send the WhatsApp code. Check the number has WhatsApp and try again.");
    }
    return { phone, sent: true };
  },
});

export const storeCode = internalMutation({
  args: { phone: v.string(), codeHash: v.string() },
  handler: async (ctx, { phone, codeHash }) => {
    const now = Date.now();
    const recent = await ctx.db.query("otps").withIndex("by_phone", (q) => q.eq("phone", phone)).collect();
    const lastHour = recent.filter((o) => o.createdAt > now - 3600_000);
    if (lastHour.some((o) => o.createdAt > now - RESEND_SECONDS * 1000)) throw new ConvexError(`Wait a minute before asking for another code.`);
    if (lastHour.length >= MAX_CODES_PER_HOUR) throw new ConvexError("Too many codes requested. Try again in an hour.");
    // Only the newest code is valid. Older rows stay (marked used) so the hourly limit still counts them.
    for (const o of recent) if (o.codeHash !== "used") await ctx.db.patch(o._id, { codeHash: "used", expiresAt: 0 });
    await ctx.db.insert("otps", { phone, codeHash, expiresAt: now + CODE_MINUTES * 60_000, attempts: 0, createdAt: now });
  },
});

/** Step 2: check the code and sign in (creating the account on first sign-in). Returns a session token for the browser to keep. */
export const verifyCode = action({
  args: { phone: v.string(), code: v.string() },
  handler: async (ctx, { phone: raw, code }): Promise<{ token: string; needsProfile: boolean }> => {
    const phone = normalisePhone(raw);
    const token = randomToken();
    const r: { needsProfile: boolean } = await ctx.runMutation(internal.auth.consumeCode, {
      phone, codeHash: await sha256(phone + ":" + code.replace(/\D/g, "")), tokenHash: await sha256(token),
    });
    return { token, needsProfile: r.needsProfile };
  },
});

export const consumeCode = internalMutation({
  args: { phone: v.string(), codeHash: v.string(), tokenHash: v.string() },
  handler: async (ctx, { phone, codeHash, tokenHash }) => {
    const now = Date.now();
    const otp = (await ctx.db.query("otps").withIndex("by_phone", (q) => q.eq("phone", phone)).collect())
      .find((o) => o.codeHash !== "used" && o.expiresAt > now);
    if (!otp) throw new ConvexError("That code has expired. Ask for a new one.");
    if (otp.codeHash !== codeHash) {
      if (otp.attempts + 1 >= MAX_ATTEMPTS) { await ctx.db.patch(otp._id, { codeHash: "used", expiresAt: 0 }); throw new ConvexError("Too many wrong tries. Ask for a new code."); }
      await ctx.db.patch(otp._id, { attempts: otp.attempts + 1 });
      throw new ConvexError("Wrong code. Check WhatsApp and try again.");
    }
    await ctx.db.patch(otp._id, { codeHash: "used", expiresAt: 0 });
    let user = await ctx.db.query("users").withIndex("by_phone", (q) => q.eq("phone", phone)).unique();
    if (user?.disabled) throw new ConvexError("This account has been suspended. Contact the WakaWaka team.");
    if (!user) {
      const id = await ctx.db.insert("users", { phone, createdAt: now, lastSeenAt: now });
      user = (await ctx.db.get(id))!;
      await log(ctx, id, "signup", phone.slice(0, -4).replace(/\d/g, "•") + phone.slice(-4));
    } else await ctx.db.patch(user._id, { lastSeenAt: now });
    await ctx.db.insert("sessions", { userId: user._id, tokenHash, expiresAt: now + SESSION_DAYS * 86400_000, createdAt: now });
    return { needsProfile: !user.role || !user.name };
  },
});

/** How often a visitor may change their persona (days). Change this number to relax or tighten the rule. */
export const PERSONA_COOLDOWN_DAYS = 30;
const DAY = 24 * 60 * 60 * 1000;
const personaNextAt = (u: { persona?: string; personaChangedAt?: number }) =>
  u.persona && u.personaChangedAt ? u.personaChangedAt + PERSONA_COOLDOWN_DAYS * DAY : null;
const publicUser = (u: { _id: unknown; name?: string; role?: string; persona?: string; personaChangedAt?: number; orgName?: string; phone: string }) =>
  ({ id: u._id, name: u.name ?? null, role: u.role ?? null, persona: u.persona ?? null, orgName: u.orgName ?? null, phone: u.phone,
     personaNextChange: personaNextAt(u), personaCooldownDays: PERSONA_COOLDOWN_DAYS });

/** The signed-in user, or null. */
export const me = query({
  args: { token: v.optional(v.string()) },
  handler: async (ctx, { token }) => { const u = await userFromToken(ctx, token); return u ? publicUser(u) : null; },
});

/** Step 3 (first sign-in): name, account type, and persona for visitors / brand name for organisers. Also used to edit the profile later. */
export const saveProfile = mutation({
  args: {
    token: v.string(),
    name: v.string(),
    role: v.optional(v.union(v.literal("visitor"), v.literal("organizer"))),
    persona: v.optional(v.string()),
    orgName: v.optional(v.string()),
  },
  handler: async (ctx, a) => {
    const u = await requireUser(ctx, a.token);
    const name = a.name.trim().slice(0, 60);
    if (name.length < 2) throw new ConvexError("Enter your name.");
    // The account type is picked once; after that only an admin can change it.
    const role = u.role ?? a.role;
    if (!role) throw new ConvexError("Choose an account type.");
    const patch: Record<string, unknown> = { name, role };
    if (role === "visitor" && a.persona !== undefined) {
      const persona = a.persona.slice(0, 40);
      if (persona !== u.persona) {
        const next = personaNextAt(u);
        if (next && Date.now() < next) {
          const when = new Date(next).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
          throw new ConvexError(`You can change your persona once every ${PERSONA_COOLDOWN_DAYS} days. Your next change is on ${when}.`);
        }
        patch.persona = persona;
        patch.personaChangedAt = Date.now();
      }
    }
    if (role === "organizer") {
      const org = (a.orgName ?? u.orgName ?? "").trim().slice(0, 80);
      if (org.length < 2) throw new ConvexError("Enter your brand or company name.");
      patch.orgName = org;
    }
    await ctx.db.patch(u._id, patch);
    if (!u.role) await log(ctx, u._id, "profile", `${name} joined as ${role}`);
    return publicUser({ ...u, ...patch } as typeof u);
  },
});

export const signOut = mutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const hash = await sha256(token);
    const session = await ctx.db.query("sessions").withIndex("by_token", (q) => q.eq("tokenHash", hash)).unique();
    if (session) await ctx.db.delete(session._id);
  },
});

/** Clear expired codes and sessions (run daily from crons.ts). */
export const cleanup = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    for (const o of await ctx.db.query("otps").collect()) if (o.createdAt < now - 3600_000) await ctx.db.delete(o._id);
    for (const s of await ctx.db.query("sessions").collect()) if (s.expiresAt < now) await ctx.db.delete(s._id);
  },
});
