import mongoose, { Schema } from "mongoose";

const actionItemSchema = new Schema(
    {
        owner: { type: String, default: "Team" },
        task: { type: String, required: true }
    },
    { _id: false }
);

const summarySchema = new Schema(
    {
        tldr: { type: String, default: "" },
        topics: [{ type: String }],
        decisions: [{ type: String }],
        actionItems: [actionItemSchema],
        openQuestions: [{ type: String }],
        provider: { type: String, default: "local-fallback" },
        generatedAt: { type: Date, default: Date.now }
    },
    { _id: false }
);

const transcriptLineSchema = new Schema(
    {
        speaker: { type: String, default: "Guest" },
        text: { type: String, required: true },
        timestamp: { type: String }
    },
    { _id: false }
);

const meetingSchema = new Schema(
    {
        user_id: { type: String },
        meetingCode: { type: String, required: true },
        date: { type: Date, default: Date.now, required: true },
        summary: { type: summarySchema, default: null },
        transcript: [transcriptLineSchema]
    }
);

const Meeting = mongoose.model("Meeting", meetingSchema);

export { Meeting };
