import React from 'react';
import { Box, Button, Chip, Divider, Typography } from '@mui/material';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';

export const formatSummaryMarkdown = (summary, meetingCode) => {
    if (!summary) return "";
    const lines = [];
    if (meetingCode) lines.push(`# Meeting Summary (${meetingCode})`);
    if (summary.tldr) {
        lines.push("", "## TL;DR", summary.tldr);
    }
    if (summary.topics?.length) {
        lines.push("", "## Key Topics Discussed", ...summary.topics.map((t) => `- ${t}`));
    }
    if (summary.decisions?.length) {
        lines.push("", "## Decisions Made", ...summary.decisions.map((d) => `- ${d}`));
    }
    if (summary.actionItems?.length) {
        lines.push(
            "",
            "## Action Items",
            ...summary.actionItems.map((a) => `- **${a.owner || "Team"}**: ${a.task}`)
        );
    }
    if (summary.openQuestions?.length) {
        lines.push("", "## Open Questions", ...summary.openQuestions.map((q) => `- ${q}`));
    }
    return lines.join("\n");
};

export default function MeetingSummaryView({ summary, meetingCode, onCopy }) {
    if (!summary) {
        return (
            <Typography variant="body2" color="text.secondary" sx={{ textAlign: "center", py: 3 }}>
                No summary generated yet. Click <strong>Generate AI Summary</strong> to get a structured breakdown of everything discussed.
            </Typography>
        );
    }

    const handleCopy = async () => {
        const md = formatSummaryMarkdown(summary, meetingCode);
        try {
            await navigator.clipboard.writeText(md);
            onCopy?.("Summary copied to clipboard!");
        } catch {
            onCopy?.("Could not copy summary.");
        }
    };

    const renderList = (title, items) => {
        if (!items?.length) return null;
        return (
            <Box sx={{ mb: 2 }}>
                <Typography variant="subtitle2" fontWeight={700} color="text.primary" gutterBottom>
                    {title}
                </Typography>
                <Box component="ul" sx={{ m: 0, pl: 2.5, display: "flex", flexDirection: "column", gap: 0.5 }}>
                    {items.map((item, idx) => (
                        <Typography component="li" variant="body2" color="text.secondary" key={idx}>
                            {item}
                        </Typography>
                    ))}
                </Box>
            </Box>
        );
    };

    return (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 1 }}>
                <Chip
                    size="small"
                    label={summary.provider === "gemini-ai" ? "Gemini AI" : "Smart Summary"}
                    color={summary.provider === "gemini-ai" ? "primary" : "default"}
                    variant="outlined"
                />
                <Button size="small" startIcon={<ContentCopyIcon />} onClick={handleCopy}>
                    Copy
                </Button>
            </Box>

            {summary.tldr && (
                <Box sx={{ bgcolor: "#f0f7ff", p: 1.5, borderRadius: 2, border: "1px solid #bfdbfe", mb: 1.5 }}>
                    <Typography variant="subtitle2" fontWeight={700} color="#1e3a8a" gutterBottom>
                        TL;DR
                    </Typography>
                    <Typography variant="body2" color="#1e293b">
                        {summary.tldr}
                    </Typography>
                </Box>
            )}

            {renderList("Key Topics Discussed", summary.topics)}
            {renderList("Decisions Made", summary.decisions)}

            {summary.actionItems?.length > 0 && (
                <Box sx={{ mb: 2 }}>
                    <Typography variant="subtitle2" fontWeight={700} color="text.primary" gutterBottom>
                        Action Items
                    </Typography>
                    <Box sx={{ display: "flex", flexDirection: "column", gap: 0.75 }}>
                        {summary.actionItems.map((item, idx) => (
                            <Box key={idx} sx={{ bgcolor: "#f9fafb", p: 1, borderRadius: 1.5, border: "1px solid #e5e7eb" }}>
                                <Typography variant="caption" fontWeight={700} color="primary.main">
                                    {item.owner || "Team"}
                                </Typography>
                                <Typography variant="body2" color="text.secondary">
                                    {item.task}
                                </Typography>
                            </Box>
                        ))}
                    </Box>
                </Box>
            )}

            {renderList("Open Questions", summary.openQuestions)}

            {summary.generatedAt && (
                <>
                    <Divider sx={{ my: 1 }} />
                    <Typography variant="caption" color="text.secondary">
                        Updated {new Date(summary.generatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </Typography>
                </>
            )}
        </Box>
    );
}
