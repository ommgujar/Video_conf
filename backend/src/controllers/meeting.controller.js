import httpStatus from "http-status";
import { Meeting } from "../models/meeting.model.js";
import { User } from "../models/user.model.js";

const buildLocalSummary = (entries) => {
    if (!entries.length) {
        return {
            tldr: "No spoken transcript or chat messages were recorded in this meeting yet.",
            topics: [],
            decisions: [],
            actionItems: [],
            openQuestions: [],
            provider: "local-fallback",
            generatedAt: new Date()
        };
    }

    const speakers = [...new Set(entries.map((e) => e.speaker).filter(Boolean))];
    const topics = [];
    const decisions = [];
    const actionItems = [];
    const openQuestions = [];

    const decisionPattern = /\b(decided|agreed|finalized|approved|confirmed|let'?s go with|we will use|plan is)\b/i;
    const actionPattern = /\b(will|need to|needs to|should|must|todo|to-do|action item|assign|handle|send|create|fix|update|review)\b/i;

    for (const entry of entries) {
        const text = (entry.text || "").trim();
        if (!text) continue;

        if (text.includes("?")) {
            openQuestions.push(`${entry.speaker}: ${text}`);
        } else if (decisionPattern.test(text)) {
            decisions.push(`${entry.speaker}: ${text}`);
        } else if (actionPattern.test(text)) {
            actionItems.push({ owner: entry.speaker || "Team", task: text });
        }

        if (topics.length < 6 && text.length > 12) {
            topics.push(`${entry.speaker}: ${text}`);
        }
    }

    const tldr = `${speakers.length} participant(s) (${speakers.join(", ")}) contributed ${entries.length} message(s)/statement(s). ` +
        (decisions.length ? `${decisions.length} decision(s) and ` : "") +
        `${actionItems.length} potential action item(s) were identified.`;

    return {
        tldr,
        topics: topics.slice(0, 6),
        decisions: decisions.slice(0, 6),
        actionItems: actionItems.slice(0, 8),
        openQuestions: openQuestions.slice(0, 6),
        provider: "local-fallback",
        generatedAt: new Date()
    };
};

const summarizeWithGemini = async (entries, apiKey) => {
    const formattedLog = entries
        .map((e) => `[${e.source}] ${e.speaker}: ${e.text}`)
        .join("\n");

    const prompt = `You are an expert AI meeting assistant. Analyze the following meeting transcript and chat log, and return a clear, structured JSON summary so someone who missed the meeting can understand everything that happened.

Return ONLY valid JSON matching this exact schema:
{
  "tldr": "2-3 sentence executive summary of the meeting",
  "topics": ["Key topic or point discussed"],
  "decisions": ["Concrete decision or agreement reached"],
  "actionItems": [{ "owner": "Person name or Team", "task": "Specific task to do" }],
  "openQuestions": ["Unresolved question or blocker raised"]
}

Rules:
- Keep every bullet concise and factual.
- Do not invent facts not present in the log.
- If a section has nothing relevant, return an empty array [].

Meeting Log:
${formattedLog}`;

    const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
        {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                contents: [{ parts: [{ text: prompt }] }],
                generationConfig: {
                    responseMimeType: "application/json",
                    temperature: 0.2
                }
            })
        }
    );

    if (!response.ok) {
        const errText = await response.text();
        throw new Error(`Gemini API error (${response.status}): ${errText}`);
    }

    const result = await response.json();
    const rawText = result?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
        throw new Error("Empty response from Gemini API");
    }

    const parsed = JSON.parse(rawText);
    return {
        tldr: typeof parsed.tldr === "string" ? parsed.tldr : "",
        topics: Array.isArray(parsed.topics) ? parsed.topics : [],
        decisions: Array.isArray(parsed.decisions) ? parsed.decisions : [],
        actionItems: Array.isArray(parsed.actionItems)
            ? parsed.actionItems.map((item) => ({
                owner: item?.owner || "Team",
                task: item?.task || String(item)
            }))
            : [],
        openQuestions: Array.isArray(parsed.openQuestions) ? parsed.openQuestions : [],
        provider: "gemini-ai",
        generatedAt: new Date()
    };
};

const summarizeMeeting = async (req, res) => {
    const { meetingCode, transcript = [], messages = [], token } = req.body;

    try {
        const normalizedTranscript = (Array.isArray(transcript) ? transcript : [])
            .filter((item) => item?.text?.trim())
            .map((item) => ({
                source: "Speech",
                speaker: item.speaker || "Guest",
                text: item.text.trim(),
                timestamp: item.timestamp || new Date().toISOString()
            }));

        const normalizedChat = (Array.isArray(messages) ? messages : [])
            .filter((item) => item?.data?.trim())
            .map((item) => ({
                source: "Chat",
                speaker: item.sender || "Guest",
                text: item.data.trim(),
                timestamp: item.timestamp || new Date().toISOString()
            }));

        const combined = [...normalizedTranscript, ...normalizedChat].sort((a, b) =>
            new Date(a.timestamp) - new Date(b.timestamp)
        );

        let summary;
        const apiKey = process.env.GEMINI_API_KEY;

        if (apiKey && combined.length > 0) {
            try {
                summary = await summarizeWithGemini(combined, apiKey);
            } catch (aiErr) {
                console.error("Gemini summarization failed, using local fallback:", aiErr.message);
                summary = buildLocalSummary(combined);
            }
        } else {
            summary = buildLocalSummary(combined);
        }

        if (token && meetingCode) {
            const user = await User.findOne({ token });
            if (user) {
                await Meeting.findOneAndUpdate(
                    { user_id: user.username, meetingCode },
                    {
                        $set: {
                            summary,
                            transcript: normalizedTranscript.map(({ speaker, text, timestamp }) => ({
                                speaker,
                                text,
                                timestamp
                            }))
                        }
                    },
                    { sort: { date: -1 }, upsert: true, new: true }
                );
            }
        }

        return res.status(httpStatus.OK).json({ summary });
    } catch (e) {
        return res.status(500).json({ message: `Failed to summarize meeting: ${e.message}` });
    }
};

const getMeetingSummary = async (req, res) => {
    const { meetingCode } = req.params;
    const { token } = req.query;

    try {
        if (!token) {
            return res.status(httpStatus.UNAUTHORIZED).json({ message: "Token required" });
        }
        const user = await User.findOne({ token });
        if (!user) {
            return res.status(httpStatus.NOT_FOUND).json({ message: "User not found" });
        }

        const meeting = await Meeting.findOne({ user_id: user.username, meetingCode }).sort({ date: -1 });
        return res.status(httpStatus.OK).json({
            summary: meeting?.summary || null,
            transcript: meeting?.transcript || []
        });
    } catch (e) {
        return res.status(500).json({ message: `Failed to fetch summary: ${e.message}` });
    }
};

const transcribeAudio = async (req, res) => {
    const { audioBase64, mimeType = "audio/webm", speaker = "Guest" } = req.body;

    try {
        if (!audioBase64) {
            return res.status(httpStatus.BAD_REQUEST).json({ message: "Audio data is required." });
        }

        const apiKey = process.env.GEMINI_API_KEY;
        if (!apiKey) {
            return res.status(httpStatus.BAD_REQUEST).json({
                message: "GEMINI_API_KEY is not set in backend .env. Add it to enable audio transcription."
            });
        }

        const response = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
            {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    contents: [
                        {
                            parts: [
                                {
                                    text: "Transcribe the spoken words in this audio accurately as plain text. Return only the spoken words, or an empty string if there is no speech."
                                },
                                {
                                    inlineData: {
                                        mimeType,
                                        data: audioBase64
                                    }
                                }
                            ]
                        }
                    ],
                    generationConfig: { temperature: 0.1 }
                })
            }
        );

        if (!response.ok) {
            const errText = await response.text();
            throw new Error(`Gemini API error (${response.status}): ${errText}`);
        }

        const result = await response.json();
        const text = (result?.candidates?.[0]?.content?.parts?.[0]?.text || "").trim();

        return res.status(httpStatus.OK).json({
            speaker,
            text,
            timestamp: new Date().toISOString()
        });
    } catch (e) {
        return res.status(500).json({ message: `Failed to transcribe audio: ${e.message}` });
    }
};

export { summarizeMeeting, getMeetingSummary, transcribeAudio };
