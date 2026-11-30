import React, { useEffect, useRef, useState } from 'react';
import { Box, Button, IconButton, Slider, Tooltip, Typography } from '@mui/material';
import VolumeUpIcon from '@mui/icons-material/VolumeUp';
import VolumeOffIcon from '@mui/icons-material/VolumeOff';

const AMBIENT_SOUNDS = [
    { id: "rain", label: "🌧️ Rain", freq: "brown" },
    { id: "campfire", label: "🔥 Campfire", freq: "pink" },
    { id: "ocean", label: "🌊 Ocean Waves", freq: "brown-wave" },
    { id: "lofi", label: "🎵 Lo-fi Beats", freq: "lofi" },
    { id: "white-noise", label: "📻 White Noise", freq: "white" },
    { id: "forest", label: "🌲 Forest", freq: "forest" }
];

const SOUNDBOARD_EFFECTS = [
    { id: "applause", label: "👏 Applause", emoji: "👏" },
    { id: "drumroll", label: "🥁 Drumroll", emoji: "🥁" },
    { id: "tada", label: "🎉 Tada!", emoji: "🎉" },
    { id: "crickets", label: "🦗 Crickets", emoji: "🦗" },
    { id: "airhorn", label: "📯 Air Horn", emoji: "📯" },
    { id: "boing", label: "🤪 Boing", emoji: "🤪" }
];

const createNoiseNode = (ctx, type) => {
    const bufferSize = 2 * ctx.sampleRate;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    if (type === "white") {
        for (let i = 0; i < bufferSize; i++) {
            data[i] = Math.random() * 2 - 1;
        }
    } else if (type === "brown" || type === "brown-wave") {
        let last = 0;
        for (let i = 0; i < bufferSize; i++) {
            const white = Math.random() * 2 - 1;
            data[i] = (last + 0.02 * white) / 1.02;
            last = data[i];
            data[i] *= 3.5;
            if (type === "brown-wave") {
                data[i] *= 0.5 + 0.5 * Math.sin(i / (ctx.sampleRate * 4));
            }
        }
    } else if (type === "pink" || type === "forest") {
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < bufferSize; i++) {
            const white = Math.random() * 2 - 1;
            b0 = 0.99886 * b0 + white * 0.0555179;
            b1 = 0.99332 * b1 + white * 0.0750759;
            b2 = 0.96900 * b2 + white * 0.1538520;
            b3 = 0.86650 * b3 + white * 0.3104856;
            b4 = 0.55000 * b4 + white * 0.5329522;
            b5 = -0.7616 * b5 - white * 0.0168980;
            data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
            b6 = white * 0.115926;
            if (type === "forest") {
                data[i] *= 0.6 + 0.4 * Math.sin(i / (ctx.sampleRate * 6));
            }
        }
    } else if (type === "lofi") {
        const noteFreqs = [261.63, 329.63, 392, 440, 523.25, 392, 329.63, 293.66];
        const beatLen = Math.floor(ctx.sampleRate * 0.5);
        for (let i = 0; i < bufferSize; i++) {
            const beatIdx = Math.floor(i / beatLen) % noteFreqs.length;
            const freq = noteFreqs[beatIdx];
            const env = Math.max(0, 1 - (i % beatLen) / beatLen);
            data[i] = Math.sin(2 * Math.PI * freq * i / ctx.sampleRate) * env * 0.3;
            data[i] += (Math.random() * 2 - 1) * 0.02;
        }
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    return source;
};

const playSfx = (type) => {
    try {
        const ctx = new AudioContext();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        gain.gain.value = 0.3;

        const sfxConfigs = {
            applause: () => {
                const bufSize = ctx.sampleRate * 1.5;
                const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
                const d = buf.getChannelData(0);
                for (let i = 0; i < bufSize; i++) {
                    const env = 1 - i / bufSize;
                    d[i] = (Math.random() * 2 - 1) * env * 0.6;
                }
                const src = ctx.createBufferSource();
                src.buffer = buf;
                src.connect(ctx.destination);
                src.start();
                setTimeout(() => ctx.close(), 2000);
                return true;
            },
            drumroll: () => {
                osc.type = "triangle";
                osc.frequency.value = 150;
                gain.gain.setValueAtTime(0.4, ctx.currentTime);
                gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 1.5);
                osc.start();
                osc.stop(ctx.currentTime + 1.5);
                setTimeout(() => ctx.close(), 2000);
                return true;
            },
            tada: () => {
                osc.type = "square";
                osc.frequency.setValueAtTime(523, ctx.currentTime);
                osc.frequency.setValueAtTime(659, ctx.currentTime + 0.15);
                osc.frequency.setValueAtTime(784, ctx.currentTime + 0.3);
                gain.gain.setValueAtTime(0.3, ctx.currentTime);
                gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.8);
                osc.start();
                osc.stop(ctx.currentTime + 0.8);
                setTimeout(() => ctx.close(), 1500);
                return true;
            },
            crickets: () => {
                osc.type = "sine";
                const now = ctx.currentTime;
                for (let i = 0; i < 8; i++) {
                    osc.frequency.setValueAtTime(4000 + Math.random() * 1000, now + i * 0.2);
                    gain.gain.setValueAtTime(0.15, now + i * 0.2);
                    gain.gain.setValueAtTime(0, now + i * 0.2 + 0.08);
                }
                osc.start();
                osc.stop(now + 1.8);
                setTimeout(() => ctx.close(), 2500);
                return true;
            },
            airhorn: () => {
                osc.type = "sawtooth";
                osc.frequency.value = 400;
                gain.gain.setValueAtTime(0.5, ctx.currentTime);
                gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 1);
                osc.start();
                osc.stop(ctx.currentTime + 1);
                setTimeout(() => ctx.close(), 1500);
                return true;
            },
            boing: () => {
                osc.type = "sine";
                osc.frequency.setValueAtTime(300, ctx.currentTime);
                osc.frequency.exponentialRampToValueAtTime(900, ctx.currentTime + 0.15);
                osc.frequency.exponentialRampToValueAtTime(300, ctx.currentTime + 0.3);
                gain.gain.setValueAtTime(0.4, ctx.currentTime);
                gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.6);
                osc.start();
                osc.stop(ctx.currentTime + 0.6);
                setTimeout(() => ctx.close(), 1000);
                return true;
            }
        };

        if (sfxConfigs[type]) {
            sfxConfigs[type]();
        } else {
            ctx.close();
        }
    } catch (e) {
        console.log("SFX error:", e);
    }
};

export { playSfx };

export default function SoundboardPanel({ socketRef, onSfxReceived }) {
    const [activeAmbient, setActiveAmbient] = useState(null);
    const [volume, setVolume] = useState(30);
    const audioCtxRef = useRef(null);
    const sourceRef = useRef(null);
    const gainRef = useRef(null);

    useEffect(() => {
        return () => {
            stopAmbient();
        };
    }, []);

    useEffect(() => {
        if (gainRef.current) {
            gainRef.current.gain.value = volume / 100;
        }
    }, [volume]);

    const startAmbient = (sound) => {
        stopAmbient();
        try {
            const ctx = new AudioContext();
            const gain = ctx.createGain();
            gain.gain.value = volume / 100;
            gain.connect(ctx.destination);

            const source = createNoiseNode(ctx, sound.freq);
            source.connect(gain);
            source.start();

            audioCtxRef.current = ctx;
            sourceRef.current = source;
            gainRef.current = gain;
            setActiveAmbient(sound.id);
        } catch (e) {
            console.log("Ambient error:", e);
        }
    };

    const stopAmbient = () => {
        try {
            sourceRef.current?.stop();
        } catch (e) { }
        try {
            audioCtxRef.current?.close();
        } catch (e) { }
        audioCtxRef.current = null;
        sourceRef.current = null;
        gainRef.current = null;
        setActiveAmbient(null);
    };

    const handleToggleAmbient = (sound) => {
        if (activeAmbient === sound.id) {
            stopAmbient();
        } else {
            startAmbient(sound);
        }
    };

    const handlePlaySfx = (effect) => {
        playSfx(effect.id);
        socketRef.current?.emit("soundboard-play", effect.id);
    };

    return (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 2, flex: 1, overflowY: "auto", p: 2 }}>
            {/* Ambient Background Sounds */}
            <Typography variant="subtitle2" fontWeight={700} color="text.primary">
                🎧 Ambient Background
            </Typography>
            <Typography variant="caption" color="text.secondary">
                Plays locally for you. Great for focus sessions!
            </Typography>

            <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 1 }}>
                {AMBIENT_SOUNDS.map((sound) => (
                    <Button
                        key={sound.id}
                        variant={activeAmbient === sound.id ? "contained" : "outlined"}
                        color={activeAmbient === sound.id ? "success" : "inherit"}
                        size="small"
                        onClick={() => handleToggleAmbient(sound)}
                        sx={{ textTransform: "none", fontSize: "0.82rem" }}
                    >
                        {sound.label}
                    </Button>
                ))}
            </Box>

            {activeAmbient && (
                <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                    <Tooltip title={volume === 0 ? "Unmute" : "Mute"}>
                        <IconButton size="small" onClick={() => setVolume(volume === 0 ? 30 : 0)}>
                            {volume === 0 ? <VolumeOffIcon fontSize="small" /> : <VolumeUpIcon fontSize="small" />}
                        </IconButton>
                    </Tooltip>
                    <Slider
                        value={volume}
                        onChange={(_, v) => setVolume(v)}
                        min={0}
                        max={100}
                        size="small"
                        sx={{ flex: 1 }}
                    />
                    <Typography variant="caption" sx={{ width: 32, textAlign: "right" }}>{volume}%</Typography>
                </Box>
            )}

            {/* Soundboard Effects */}
            <Box sx={{ mt: 1 }}>
                <Typography variant="subtitle2" fontWeight={700} color="text.primary">
                    🔊 Soundboard Effects
                </Typography>
                <Typography variant="caption" color="text.secondary">
                    Everyone in the call hears these!
                </Typography>
            </Box>

            <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 1 }}>
                {SOUNDBOARD_EFFECTS.map((effect) => (
                    <Button
                        key={effect.id}
                        variant="outlined"
                        size="small"
                        onClick={() => handlePlaySfx(effect)}
                        sx={{ textTransform: "none", fontSize: "0.8rem", minHeight: 48 }}
                    >
                        <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                            <span style={{ fontSize: "1.3rem" }}>{effect.emoji}</span>
                            <span>{effect.label.split(" ").slice(1).join(" ")}</span>
                        </Box>
                    </Button>
                ))}
            </Box>
        </Box>
    );
}
