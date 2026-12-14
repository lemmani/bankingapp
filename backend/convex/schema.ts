import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const role = v.union(v.literal("visitor"), v.literal("organizer"), v.literal("admin"));
export const category = v.union(v.literal("party"), v.literal("fest"), v.literal("culture"), v.literal("sport"), v.literal("trip"));
export const eventStatus = v.union(v.literal("pending"), v.literal("approved"), v.literal("rejected"), v.literal("withdrawn"));

export default defineSchema({
  // One account per WhatsApp number. Role is chosen at sign-up (visitor or organizer); admins are set from the CLI only.
  users: defineTable({
    phone: v.string(),                 // digits only, international format, e.g. 23276123456
    name: v.optional(v.string()),
    role: v.optional(role),            // unset until the profile step is done
    persona: v.optional(v.string()),   // visitor avatar id, e.g. gen-z-female
    personaChangedAt: v.optional(v.number()), // when the persona was last set; it can change once per PERSONA_COOLDOWN_DAYS
    orgName: v.optional(v.string()),   // organisers: brand or company name
    disabled: v.optional(v.boolean()),
    createdAt: v.number(),
    lastSeenAt: v.optional(v.number()),
  }).index("by_phone", ["phone"]).index("by_role", ["role"]),

  // One-time WhatsApp codes. Only a SHA-256 hash of the code is stored.
  otps: defineTable({
    phone: v.string(),
    codeHash: v.string(),
    expiresAt: v.number(),
    attempts: v.number(),
    createdAt: v.number(),
  }).index("by_phone", ["phone"]),

  // Sign-in sessions. The browser keeps the raw token; only its hash is stored.
  sessions: defineTable({
    userId: v.id("users"),
    tokenHash: v.string(),
    expiresAt: v.number(),
    createdAt: v.number(),
  }).index("by_token", ["tokenHash"]).index("by_user", ["userId"]),

  // Events submitted by organisers. They appear on the map only once an admin approves them.
  events: defineTable({
    organizerId: v.id("users"),
    name: v.string(),
    date: v.string(),                  // YYYY-MM-DD
    endDate: v.optional(v.string()),
    time: v.optional(v.string()),      // free text as on the flyer, e.g. "8 PM"
    category,
    placeId: v.optional(v.string()),   // id of an existing map pin (PLACES in index.html)
    venueName: v.optional(v.string()), // when the venue has no pin yet; the admin can assign one
    price: v.optional(v.string()),
    description: v.string(),
    url: v.optional(v.string()),
    flyer: v.optional(v.id("_storage")),
    status: eventStatus,
    reviewNote: v.optional(v.string()),
    reviewedBy: v.optional(v.id("users")),
    reviewedAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_status", ["status", "date"]).index("by_organizer", ["organizerId"]),

  // What happened, for the admin's activity feed.
  activity: defineTable({
    userId: v.optional(v.id("users")),
    action: v.string(),
    detail: v.optional(v.string()),
    at: v.number(),
  }).index("by_at", ["at"]),
});
