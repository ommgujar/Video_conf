import React, { useState } from 'react';
import { Box, Button, Chip, IconButton, LinearProgress, Radio, TextField, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import LockIcon from '@mui/icons-material/Lock';

export default function LivePollsPanel({ socketRef, polls, mySocketId }) {
    const [showCreate, setShowCreate] = useState(false);
    const [question, setQuestion] = useState("");
    const [options, setOptions] = useState(["", ""]);
    const [isQuiz, setIsQuiz] = useState(false);
    const [correctIndex, setCorrectIndex] = useState(0);

    const handleAddOption = () => {
        if (options.length < 6) setOptions([...options, ""]);
    };

    const handleRemoveOption = (idx) => {
        if (options.length > 2) {
            const next = options.filter((_, i) => i !== idx);
            setOptions(next);
            if (correctIndex >= next.length) setCorrectIndex(0);
        }
    };

    const handleCreatePoll = () => {
        const trimmed = question.trim();
        const validOptions = options.map(o => o.trim()).filter(Boolean);
        if (!trimmed || validOptions.length < 2) return;

        socketRef.current?.emit("poll-create", {
            question: trimmed,
            options: validOptions,
            isQuiz,
            correctIndex: isQuiz ? correctIndex : null
        });

        setQuestion("");
        setOptions(["", ""]);
        setIsQuiz(false);
        setCorrectIndex(0);
        setShowCreate(false);
    };

    const handleVote = (pollId, optionIndex) => {
        socketRef.current?.emit("poll-vote", { pollId, optionIndex });
    };

    const handleClose = (pollId) => {
        socketRef.current?.emit("poll-close", pollId);
    };

    return (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 2, flex: 1, overflowY: "auto", p: 2 }}>
            <Button
                variant={showCreate ? "outlined" : "contained"}
                startIcon={<AddIcon />}
                onClick={() => setShowCreate(!showCreate)}
                size="small"
                fullWidth
            >
                {showCreate ? "Cancel" : "Create Poll / Quiz"}
            </Button>

            {showCreate && (
                <Box sx={{ bgcolor: "#f9fafb", p: 2, borderRadius: 2, border: "1px solid #e5e7eb", display: "flex", flexDirection: "column", gap: 1.5 }}>
                    <TextField
                        label="Question"
                        value={question}
                        onChange={(e) => setQuestion(e.target.value)}
                        size="small"
                        fullWidth
                    />

                    {options.map((opt, idx) => (
                        <Box key={idx} sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                            {isQuiz && (
                                <Radio
                                    size="small"
                                    checked={correctIndex === idx}
                                    onChange={() => setCorrectIndex(idx)}
                                    title="Mark as correct answer"
                                />
                            )}
                            <TextField
                                label={`Option ${idx + 1}`}
                                value={opt}
                                onChange={(e) => {
                                    const next = [...options];
                                    next[idx] = e.target.value;
                                    setOptions(next);
                                }}
                                size="small"
                                fullWidth
                            />
                            {options.length > 2 && (
                                <IconButton size="small" onClick={() => handleRemoveOption(idx)}>
                                    <DeleteIcon fontSize="small" />
                                </IconButton>
                            )}
                        </Box>
                    ))}

                    <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
                        {options.length < 6 && (
                            <Button size="small" onClick={handleAddOption} startIcon={<AddIcon />}>
                                Add Option
                            </Button>
                        )}
                        <Button
                            size="small"
                            variant={isQuiz ? "contained" : "outlined"}
                            color={isQuiz ? "success" : "inherit"}
                            onClick={() => setIsQuiz(!isQuiz)}
                        >
                            {isQuiz ? "✓ Quiz Mode" : "Quiz Mode"}
                        </Button>
                    </Box>

                    <Button variant="contained" onClick={handleCreatePoll} disabled={!question.trim() || options.filter(o => o.trim()).length < 2}>
                        Launch {isQuiz ? "Quiz" : "Poll"}
                    </Button>
                </Box>
            )}

            {polls.length === 0 && !showCreate && (
                <Typography variant="body2" color="text.secondary" sx={{ textAlign: "center", mt: 2 }}>
                    No polls yet. Create one to engage the room!
                </Typography>
            )}

            {[...polls].reverse().map((poll) => {
                const totalVotes = poll.options.reduce((s, o) => s + o.votes, 0);
                const myVote = poll.voters?.[mySocketId];
                const hasVoted = myVote !== undefined;

                return (
                    <Box key={poll.id} sx={{ bgcolor: "#fff", p: 2, borderRadius: 2, border: "1px solid #e5e7eb", display: "flex", flexDirection: "column", gap: 1 }}>
                        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                            <Typography variant="subtitle2" fontWeight={700}>
                                {poll.question}
                            </Typography>
                            <Box sx={{ display: "flex", gap: 0.5 }}>
                                {poll.isQuiz && <Chip size="small" label="Quiz" color="success" variant="outlined" />}
                                {poll.closed && <Chip size="small" label="Closed" icon={<LockIcon />} />}
                            </Box>
                        </Box>

                        <Typography variant="caption" color="text.secondary">
                            by {poll.createdBy} · {totalVotes} vote{totalVotes !== 1 ? "s" : ""}
                        </Typography>

                        {poll.options.map((opt, idx) => {
                            const pct = totalVotes > 0 ? Math.round((opt.votes / totalVotes) * 100) : 0;
                            const isCorrect = poll.isQuiz && poll.correctIndex === idx;
                            const isMyVote = myVote === idx;
                            const showResults = hasVoted || poll.closed;

                            return (
                                <Box key={idx} sx={{ display: "flex", flexDirection: "column", gap: 0.3 }}>
                                    <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                                        {!hasVoted && !poll.closed ? (
                                            <Button
                                                size="small"
                                                variant="outlined"
                                                onClick={() => handleVote(poll.id, idx)}
                                                fullWidth
                                                sx={{ justifyContent: "flex-start", textTransform: "none" }}
                                            >
                                                {opt.text}
                                            </Button>
                                        ) : (
                                            <Box sx={{ flex: 1 }}>
                                                <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                                                    <Typography variant="body2" sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                                                        {opt.text}
                                                        {isMyVote && <Chip size="small" label="You" color="primary" sx={{ height: 18, fontSize: "0.65rem" }} />}
                                                        {showResults && isCorrect && <CheckCircleIcon sx={{ fontSize: 16, color: "#16a34a" }} />}
                                                    </Typography>
                                                    <Typography variant="caption" fontWeight={600}>{pct}%</Typography>
                                                </Box>
                                                <LinearProgress
                                                    variant="determinate"
                                                    value={pct}
                                                    sx={{
                                                        height: 8,
                                                        borderRadius: 4,
                                                        bgcolor: "#f3f4f6",
                                                        "& .MuiLinearProgress-bar": {
                                                            bgcolor: isCorrect && poll.isQuiz && showResults ? "#16a34a" : "#3b82f6",
                                                            borderRadius: 4
                                                        }
                                                    }}
                                                />
                                            </Box>
                                        )}
                                    </Box>
                                </Box>
                            );
                        })}

                        {!poll.closed && (
                            <Button size="small" color="error" onClick={() => handleClose(poll.id)}>
                                Close Poll
                            </Button>
                        )}
                    </Box>
                );
            })}
        </Box>
    );
}
