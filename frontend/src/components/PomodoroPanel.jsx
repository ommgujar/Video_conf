import React, { useState } from 'react';
import { Box, Button, IconButton, TextField, Typography } from '@mui/material';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import PauseIcon from '@mui/icons-material/Pause';
import StopIcon from '@mui/icons-material/Stop';

const formatTime = (seconds) => {
    const m = Math.floor(seconds / 60).toString().padStart(2, "0");
    const s = (seconds % 60).toString().padStart(2, "0");
    return `${m}:${s}`;
};

export default function PomodoroPanel({ socketRef, pomodoroState }) {
    const [focusMin, setFocusMin] = useState(25);
    const [breakMin, setBreakMin] = useState(5);

    const handleStart = () => {
        socketRef.current?.emit("pomodoro-start", { focusMinutes: focusMin, breakMinutes: breakMin });
    };

    const handlePause = () => {
        socketRef.current?.emit("pomodoro-pause");
    };

    const handleStop = () => {
        socketRef.current?.emit("pomodoro-stop");
    };

    const isActive = pomodoroState !== null;
    const phase = pomodoroState?.phase || "focus";
    const remaining = pomodoroState?.remaining ?? 0;
    const running = pomodoroState?.running ?? false;

    const progressPct = isActive
        ? phase === "focus"
            ? ((pomodoroState.focusDuration - remaining) / pomodoroState.focusDuration) * 100
            : ((pomodoroState.breakDuration - remaining) / pomodoroState.breakDuration) * 100
        : 0;

    return (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 2, flex: 1, overflowY: "auto", p: 2 }}>
            {!isActive ? (
                <>
                    <Typography variant="subtitle2" fontWeight={700} color="text.primary">
                        Start a Shared Focus Session
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                        Everyone in the room will see the same synced timer. Perfect for study groups and co-working.
                    </Typography>

                    <Box sx={{ display: "flex", gap: 2 }}>
                        <TextField
                            label="Focus (min)"
                            type="number"
                            value={focusMin}
                            onChange={(e) => setFocusMin(Math.max(1, Math.min(120, parseInt(e.target.value) || 1)))}
                            size="small"
                            inputProps={{ min: 1, max: 120 }}
                            fullWidth
                        />
                        <TextField
                            label="Break (min)"
                            type="number"
                            value={breakMin}
                            onChange={(e) => setBreakMin(Math.max(1, Math.min(30, parseInt(e.target.value) || 1)))}
                            size="small"
                            inputProps={{ min: 1, max: 30 }}
                            fullWidth
                        />
                    </Box>

                    <Button variant="contained" startIcon={<PlayArrowIcon />} onClick={handleStart} fullWidth>
                        Start Focus Timer
                    </Button>
                </>
            ) : (
                <>
                    <Box
                        sx={{
                            textAlign: "center",
                            bgcolor: phase === "focus" ? "#fef3c7" : "#d1fae5",
                            border: `2px solid ${phase === "focus" ? "#f59e0b" : "#10b981"}`,
                            borderRadius: 3,
                            py: 3,
                            px: 2
                        }}
                    >
                        <Typography variant="overline" fontWeight={700} color={phase === "focus" ? "#92400e" : "#065f46"}>
                            {phase === "focus" ? "🎯 FOCUS TIME" : "☕ BREAK TIME"}
                        </Typography>

                        <Typography
                            variant="h2"
                            fontWeight={800}
                            sx={{
                                fontFamily: "monospace",
                                color: phase === "focus" ? "#92400e" : "#065f46",
                                lineHeight: 1.2
                            }}
                        >
                            {formatTime(remaining)}
                        </Typography>

                        {!running && (
                            <Typography variant="caption" color="text.secondary">
                                PAUSED
                            </Typography>
                        )}

                        <Box sx={{ mt: 1.5, mx: "auto", width: "80%", height: 6, bgcolor: "#e5e7eb", borderRadius: 3, overflow: "hidden" }}>
                            <Box sx={{
                                width: `${Math.min(100, progressPct)}%`,
                                height: "100%",
                                bgcolor: phase === "focus" ? "#f59e0b" : "#10b981",
                                borderRadius: 3,
                                transition: "width 1s linear"
                            }} />
                        </Box>
                    </Box>

                    <Box sx={{ display: "flex", justifyContent: "center", gap: 2 }}>
                        <IconButton
                            onClick={handlePause}
                            sx={{
                                bgcolor: "rgba(0,0,0,0.06)",
                                "&:hover": { bgcolor: "rgba(0,0,0,0.12)" }
                            }}
                            title={running ? "Pause" : "Resume"}
                        >
                            {running ? <PauseIcon /> : <PlayArrowIcon />}
                        </IconButton>

                        <IconButton
                            onClick={handleStop}
                            color="error"
                            sx={{
                                bgcolor: "rgba(220,38,38,0.08)",
                                "&:hover": { bgcolor: "rgba(220,38,38,0.16)" }
                            }}
                            title="Stop Timer"
                        >
                            <StopIcon />
                        </IconButton>
                    </Box>
                </>
            )}
        </Box>
    );
}
