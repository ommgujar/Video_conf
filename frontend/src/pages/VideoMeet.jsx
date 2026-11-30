import React, { useEffect, useRef, useState } from 'react'
import io from "socket.io-client";
import axios from "axios";
import { Alert, Badge, Button, CircularProgress, Divider, IconButton, Snackbar, TextField, Tooltip } from '@mui/material';
import VideocamIcon from '@mui/icons-material/Videocam';
import VideocamOffIcon from '@mui/icons-material/VideocamOff'
import styles from "../styles/videoComponent.module.css";
import CallEndIcon from '@mui/icons-material/CallEnd'
import MicIcon from '@mui/icons-material/Mic'
import MicOffIcon from '@mui/icons-material/MicOff'
import ScreenShareIcon from '@mui/icons-material/ScreenShare';
import StopScreenShareIcon from '@mui/icons-material/StopScreenShare'
import ChatIcon from '@mui/icons-material/Chat'
import PeopleIcon from '@mui/icons-material/People';
import PanToolIcon from '@mui/icons-material/PanTool';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import CloseIcon from '@mui/icons-material/Close';
import SendIcon from '@mui/icons-material/Send';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import ClosedCaptionIcon from '@mui/icons-material/ClosedCaption';
import PollIcon from '@mui/icons-material/Poll';
import TimerIcon from '@mui/icons-material/Timer';
import MusicNoteIcon from '@mui/icons-material/MusicNote';
import { useParams } from 'react-router-dom';
import server from '../environment';
import MeetingSummaryView from '../components/MeetingSummaryView';
import LivePollsPanel from '../components/LivePollsPanel';
import PomodoroPanel from '../components/PomodoroPanel';
import SoundboardPanel, { playSfx } from '../components/SoundboardPanel';

const server_url = server;

var connections = {};

const peerConfigConnections = {
    "iceServers": [
        { "urls": "stun:stun.l.google.com:19302" }
    ]
}

const REACTIONS = ["👍", "👏", "❤️", "😂", "🎉"];

export default function VideoMeetComponent() {

    const { url: roomCode } = useParams();

    var socketRef = useRef();
    let socketIdRef = useRef();
    let localVideoref = useRef();
    let chatEndRef = useRef();

    let [videoAvailable, setVideoAvailable] = useState(true);
    let [audioAvailable, setAudioAvailable] = useState(true);

    let [video, setVideo] = useState();
    let [audio, setAudio] = useState();
    let [screen, setScreen] = useState();

    let [activePanel, setActivePanel] = useState(null); // null | "chat" | "participants" | "ai" | "polls" | "timer" | "soundboard"
    let [screenAvailable, setScreenAvailable] = useState(false);

    let [messages, setMessages] = useState([]);
    let [message, setMessage] = useState("");
    let [newMessages, setNewMessages] = useState(0);

    let [askForUsername, setAskForUsername] = useState(true);
    let [username, setUsername] = useState("");
    let [usernameError, setUsernameError] = useState("");

    const videoRef = useRef([]);
    let [videos, setVideos] = useState([]);

    let [participants, setParticipants] = useState({});
    let [handRaised, setHandRaised] = useState(false);
    let [floatingReactions, setFloatingReactions] = useState([]);
    let [callSeconds, setCallSeconds] = useState(0);
    let [snackbarMsg, setSnackbarMsg] = useState("");

    let [transcript, setTranscript] = useState([]);
    let [captionsEnabled, setCaptionsEnabled] = useState(true);
    let [liveCaption, setLiveCaption] = useState("");
    let [speechStatus, setSpeechStatus] = useState("idle");
    let [micLevel, setMicLevel] = useState(0);
    let [streamVersion, setStreamVersion] = useState(0);
    let [aiSummary, setAiSummary] = useState(null);
    let [isSummarizing, setIsSummarizing] = useState(false);
    let [isRecordingAudio, setIsRecordingAudio] = useState(false);
    let [isTranscribingAudio, setIsTranscribingAudio] = useState(false);
    let [manualNote, setManualNote] = useState("");
    const recognitionRef = useRef(null);
    const mediaRecorderRef = useRef(null);
    const audioChunksRef = useRef([]);
    const captionTimeoutRef = useRef(null);
    const speechSupported = typeof window !== "undefined" && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

    let [roomPolls, setRoomPolls] = useState([]);
    let [pomodoroState, setPomodoroState] = useState(null);

    useEffect(() => {
        getPermissions();
    }, []);

    useEffect(() => {
        if (askForUsername) return;
        const timer = setInterval(() => {
            setCallSeconds((prev) => prev + 1);
        }, 1000);
        return () => clearInterval(timer);
    }, [askForUsername]);

    useEffect(() => {
        if (activePanel === "chat" && chatEndRef.current) {
            chatEndRef.current.scrollIntoView({ behavior: "smooth" });
        }
    }, [messages, activePanel]);

    useEffect(() => {
        if (askForUsername) return;
        if (!speechSupported) {
            setSpeechStatus("unsupported");
            return;
        }
        if (!captionsEnabled || !audio) {
            setSpeechStatus(!audio ? "muted" : "paused");
            if (recognitionRef.current) {
                try { recognitionRef.current.stop(); } catch (e) { }
                recognitionRef.current = null;
            }
            return;
        }

        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        const recognition = new SpeechRecognition();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = "en-US";

        let shouldRestart = true;
        let restartTimer = null;

        recognition.onstart = () => {
            setSpeechStatus("listening");
        };

        recognition.onsoundstart = () => {
            setSpeechStatus("hearing-sound");
        };

        recognition.onspeechstart = () => {
            setSpeechStatus("hearing-speech");
        };

        recognition.onresult = (event) => {
            let interimText = "";
            for (let i = event.resultIndex; i < event.results.length; i++) {
                const text = event.results[i][0].transcript.trim();
                if (event.results[i].isFinal) {
                    if (text) {
                        const entry = {
                            speaker: username.trim() || "Guest",
                            text,
                            timestamp: new Date().toISOString()
                        };
                        if (socketRef.current?.connected) {
                            socketRef.current.emit("transcript-line", entry);
                        } else {
                            setTranscript((prev) => [...prev, entry]);
                        }
                        setLiveCaption(`${entry.speaker}: ${text}`);
                        clearTimeout(captionTimeoutRef.current);
                        captionTimeoutRef.current = setTimeout(() => setLiveCaption(""), 3500);
                    }
                } else {
                    interimText += text + " ";
                }
            }
            if (interimText.trim()) {
                clearTimeout(captionTimeoutRef.current);
                setLiveCaption(`${username.trim() || "You"}: ${interimText.trim()}`);
            }
        };

        recognition.onerror = (e) => {
            console.log("SpeechRecognition error:", e.error);
            if (e.error === "not-allowed" || e.error === "service-not-allowed") {
                shouldRestart = false;
                setSpeechStatus("blocked");
            } else if (e.error === "network") {
                setSpeechStatus("network-error");
            } else if (e.error !== "no-speech" && e.error !== "aborted") {
                setSpeechStatus(`error:${e.error}`);
            }
        };

        recognition.onend = () => {
            if (shouldRestart && captionsEnabled && audio && !askForUsername) {
                restartTimer = setTimeout(() => {
                    try {
                        recognition.start();
                    } catch (e) {
                        console.log("Speech recognition restart error:", e);
                    }
                }, 300);
            }
        };

        try {
            recognition.start();
            recognitionRef.current = recognition;
        } catch (e) {
            console.log("Speech recognition start error:", e);
        }

        return () => {
            shouldRestart = false;
            clearTimeout(restartTimer);
            try { recognition.stop(); } catch (e) { }
            recognitionRef.current = null;
        };
    }, [askForUsername, captionsEnabled, audio, speechSupported, username]);

    useEffect(() => {
        if (askForUsername || !audio || !window.localStream) {
            setMicLevel(0);
            return;
        }
        const audioTracks = window.localStream.getAudioTracks();
        if (!audioTracks.length) {
            setMicLevel(0);
            return;
        }

        let ctx;
        let rafId;
        try {
            ctx = new AudioContext();
            if (ctx.state === "suspended") {
                ctx.resume().catch(() => { });
            }
            const source = ctx.createMediaStreamSource(new MediaStream([audioTracks[0]]));
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 256;
            source.connect(analyser);
            const dataArray = new Uint8Array(analyser.fftSize);

            const updateLevel = () => {
                analyser.getByteTimeDomainData(dataArray);
                let sumSquares = 0;
                for (let i = 0; i < dataArray.length; i++) {
                    const norm = (dataArray[i] - 128) / 128;
                    sumSquares += norm * norm;
                }
                const rms = Math.sqrt(sumSquares / dataArray.length);
                setMicLevel(Math.min(100, Math.round(rms * 400)));
                rafId = requestAnimationFrame(updateLevel);
            };
            updateLevel();
        } catch (e) {
            console.log("Mic level meter error:", e);
        }

        return () => {
            if (rafId) cancelAnimationFrame(rafId);
            if (ctx) ctx.close().catch(() => { });
        };
    }, [askForUsername, audio, streamVersion]);

    const formatTimer = (totalSeconds) => {
        const mins = Math.floor(totalSeconds / 60).toString().padStart(2, "0");
        const secs = (totalSeconds % 60).toString().padStart(2, "0");
        return `${mins}:${secs}`;
    };

    const formatTime = (isoString) => {
        if (!isoString) return "";
        const date = new Date(isoString);
        return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    };

    let getDislayMedia = () => {
        if (screen) {
            if (navigator.mediaDevices.getDisplayMedia) {
                navigator.mediaDevices.getDisplayMedia({ video: true, audio: true })
                    .then(getDislayMediaSuccess)
                    .catch((e) => {
                        console.log(e);
                        setScreen(false);
                    });
            }
        }
    }

    const getPermissions = async () => {
        try {
            let hasVideo = false;
            let hasAudio = false;

            try {
                const videoPermission = await navigator.mediaDevices.getUserMedia({ video: true });
                if (videoPermission) {
                    hasVideo = true;
                    videoPermission.getTracks().forEach(t => t.stop());
                }
            } catch {
                hasVideo = false;
            }
            setVideoAvailable(hasVideo);

            try {
                const audioPermission = await navigator.mediaDevices.getUserMedia({ audio: true });
                if (audioPermission) {
                    hasAudio = true;
                    audioPermission.getTracks().forEach(t => t.stop());
                }
            } catch {
                hasAudio = false;
            }
            setAudioAvailable(hasAudio);

            setScreenAvailable(Boolean(navigator.mediaDevices?.getDisplayMedia));

            if (hasVideo || hasAudio) {
                const userMediaStream = await navigator.mediaDevices.getUserMedia({ video: hasVideo, audio: hasAudio });
                if (userMediaStream) {
                    window.localStream = userMediaStream;
                    setStreamVersion((v) => v + 1);
                    if (localVideoref.current) {
                        localVideoref.current.srcObject = userMediaStream;
                    }
                }
            }
        } catch (error) {
            console.log(error);
        }
    };

    useEffect(() => {
        if (video !== undefined && audio !== undefined) {
            getUserMedia();
        }
    }, [video, audio]);

    let getMedia = () => {
        setVideo(videoAvailable);
        setAudio(audioAvailable);
        connectToSocketServer();
    }

    let getUserMediaSuccess = (stream) => {
        try {
            window.localStream.getTracks().forEach(track => track.stop())
        } catch (e) { console.log(e) }

        window.localStream = stream
        setStreamVersion((v) => v + 1);
        if (localVideoref.current) {
            localVideoref.current.srcObject = stream
        }

        for (let id in connections) {
            if (id === socketIdRef.current) continue

            connections[id].addStream(window.localStream)

            connections[id].createOffer().then((description) => {
                connections[id].setLocalDescription(description)
                    .then(() => {
                        socketRef.current.emit('signal', id, JSON.stringify({ 'sdp': connections[id].localDescription }))
                    })
                    .catch(e => console.log(e))
            })
        }

        stream.getTracks().forEach(track => track.onended = () => {
            setVideo(false);
            setAudio(false);

            try {
                let tracks = localVideoref.current.srcObject.getTracks()
                tracks.forEach(track => track.stop())
            } catch (e) { console.log(e) }

            let blackSilence = (...args) => new MediaStream([black(...args), silence()])
            window.localStream = blackSilence()
            if (localVideoref.current) {
                localVideoref.current.srcObject = window.localStream
            }

            for (let id in connections) {
                connections[id].addStream(window.localStream)

                connections[id].createOffer().then((description) => {
                    connections[id].setLocalDescription(description)
                        .then(() => {
                            socketRef.current.emit('signal', id, JSON.stringify({ 'sdp': connections[id].localDescription }))
                        })
                        .catch(e => console.log(e))
                })
            }
        })
    }

    let getUserMedia = () => {
        if ((video && videoAvailable) || (audio && audioAvailable)) {
            navigator.mediaDevices.getUserMedia({ video: video && videoAvailable, audio: audio && audioAvailable })
                .then(getUserMediaSuccess)
                .catch((e) => console.log(e))
        } else {
            try {
                let tracks = localVideoref.current?.srcObject?.getTracks() || []
                tracks.forEach(track => track.stop())
            } catch (e) { }
            let blackSilence = (...args) => new MediaStream([black(...args), silence()]);
            window.localStream = blackSilence();
            if (localVideoref.current) {
                localVideoref.current.srcObject = window.localStream;
            }
            for (let id in connections) {
                if (id === socketIdRef.current) continue;
                connections[id].addStream(window.localStream);
                connections[id].createOffer().then((description) => {
                    connections[id].setLocalDescription(description)
                        .then(() => {
                            socketRef.current.emit('signal', id, JSON.stringify({ 'sdp': connections[id].localDescription }))
                        })
                        .catch(e => console.log(e));
                });
            }
        }
    }

    let getDislayMediaSuccess = (stream) => {
        try {
            window.localStream.getTracks().forEach(track => track.stop())
        } catch (e) { console.log(e) }

        window.localStream = stream
        setStreamVersion((v) => v + 1);
        if (localVideoref.current) {
            localVideoref.current.srcObject = stream
        }

        for (let id in connections) {
            if (id === socketIdRef.current) continue

            connections[id].addStream(window.localStream)

            connections[id].createOffer().then((description) => {
                connections[id].setLocalDescription(description)
                    .then(() => {
                        socketRef.current.emit('signal', id, JSON.stringify({ 'sdp': connections[id].localDescription }))
                    })
                    .catch(e => console.log(e))
            })
        }

        stream.getTracks().forEach(track => track.onended = () => {
            setScreen(false)

            try {
                let tracks = localVideoref.current.srcObject.getTracks()
                tracks.forEach(track => track.stop())
            } catch (e) { console.log(e) }

            let blackSilence = (...args) => new MediaStream([black(...args), silence()])
            window.localStream = blackSilence()
            if (localVideoref.current) {
                localVideoref.current.srcObject = window.localStream
            }

            getUserMedia()
        })
    }

    let gotMessageFromServer = (fromId, message) => {
        var signal = JSON.parse(message)

        if (fromId !== socketIdRef.current && connections[fromId]) {
            if (signal.sdp) {
                connections[fromId].setRemoteDescription(new RTCSessionDescription(signal.sdp)).then(() => {
                    if (signal.sdp.type === 'offer') {
                        connections[fromId].createAnswer().then((description) => {
                            connections[fromId].setLocalDescription(description).then(() => {
                                socketRef.current.emit('signal', fromId, JSON.stringify({ 'sdp': connections[fromId].localDescription }))
                            }).catch(e => console.log(e))
                        }).catch(e => console.log(e))
                    }
                }).catch(e => console.log(e))
            }

            if (signal.ice) {
                connections[fromId].addIceCandidate(new RTCIceCandidate(signal.ice)).catch(e => console.log(e))
            }
        }
    }

    let connectToSocketServer = () => {
        socketRef.current = io.connect(server_url, { secure: false })

        socketRef.current.on('signal', gotMessageFromServer)

        socketRef.current.on('connect', () => {
            socketRef.current.emit('join-call', window.location.href, username.trim())
            socketIdRef.current = socketRef.current.id

            socketRef.current.on('chat-message', addMessage)

            socketRef.current.on('transcript-history', (history) => {
                if (Array.isArray(history)) {
                    setTranscript(history);
                }
            })

            socketRef.current.on('transcript-line', (entry) => {
                if (entry?.text) {
                    setTranscript((prev) => [...prev, entry]);
                    if (entry.speaker !== (username.trim() || "Guest")) {
                        setLiveCaption(`${entry.speaker}: ${entry.text}`);
                        clearTimeout(captionTimeoutRef.current);
                        captionTimeoutRef.current = setTimeout(() => setLiveCaption(""), 3500);
                    }
                }
            })

            socketRef.current.on('participants-updated', (updatedParticipants) => {
                setParticipants(updatedParticipants || {});
            })

            socketRef.current.on('reaction', (emoji, sender) => {
                const id = `${Date.now()}-${Math.random()}`;
                setFloatingReactions((prev) => [...prev, { id, emoji, sender }]);
                setTimeout(() => {
                    setFloatingReactions((prev) => prev.filter((item) => item.id !== id));
                }, 3000);
            })

            // ── Polls ──
            socketRef.current.on('poll-created', (poll) => {
                setRoomPolls((prev) => [...prev, poll]);
                setSnackbarMsg(`📊 New ${poll.isQuiz ? "Quiz" : "Poll"}: ${poll.question}`);
            })
            socketRef.current.on('poll-updated', (updatedPoll) => {
                setRoomPolls((prev) => prev.map((p) => p.id === updatedPoll.id ? updatedPoll : p));
            })

            // ── Pomodoro ──
            socketRef.current.on('pomodoro-tick', (state) => {
                setPomodoroState((prev) => ({
                    ...prev,
                    ...state,
                    focusDuration: prev?.focusDuration || state.remaining,
                    breakDuration: prev?.breakDuration || 300
                }));
            })
            socketRef.current.on('pomodoro-phase-change', ({ phase }) => {
                const msg = phase === "focus" ? "🎯 Focus time! Back to work." : "☕ Break time! Rest for a bit.";
                setSnackbarMsg(msg);
            })
            socketRef.current.on('pomodoro-stopped', () => {
                setPomodoroState(null);
                setSnackbarMsg("⏱️ Timer stopped.");
            })

            // ── Soundboard ──
            socketRef.current.on('soundboard-play', (soundId, sender) => {
                playSfx(soundId);
                setSnackbarMsg(`${sender} played a sound effect!`);
            })

            socketRef.current.on('user-left', (id) => {
                if (connections[id]) {
                    connections[id].close();
                    delete connections[id];
                }
                setVideos((videos) => {
                    const updated = videos.filter((video) => video.socketId !== id);
                    videoRef.current = updated;
                    return updated;
                });
            })

            socketRef.current.on('user-joined', (id, clients, roomParticipants) => {
                if (roomParticipants) {
                    setParticipants(roomParticipants);
                }

                clients.forEach((socketListId) => {
                    if (socketListId === socketIdRef.current) return;
                    if (!connections[socketListId]) {
                        connections[socketListId] = new RTCPeerConnection(peerConfigConnections)

                        connections[socketListId].onicecandidate = function (event) {
                            if (event.candidate != null) {
                                socketRef.current.emit('signal', socketListId, JSON.stringify({ 'ice': event.candidate }))
                            }
                        }

                        connections[socketListId].onaddstream = (event) => {
                            let videoExists = videoRef.current.find(video => video.socketId === socketListId);

                            if (videoExists) {
                                setVideos(videos => {
                                    const updatedVideos = videos.map(video =>
                                        video.socketId === socketListId ? { ...video, stream: event.stream } : video
                                    );
                                    videoRef.current = updatedVideos;
                                    return updatedVideos;
                                });
                            } else {
                                let newVideo = {
                                    socketId: socketListId,
                                    stream: event.stream,
                                    autoplay: true,
                                    playsinline: true
                                };

                                setVideos(videos => {
                                    const updatedVideos = [...videos, newVideo];
                                    videoRef.current = updatedVideos;
                                    return updatedVideos;
                                });
                            }
                        };

                        if (window.localStream !== undefined && window.localStream !== null) {
                            connections[socketListId].addStream(window.localStream)
                        } else {
                            let blackSilence = (...args) => new MediaStream([black(...args), silence()])
                            window.localStream = blackSilence()
                            connections[socketListId].addStream(window.localStream)
                        }
                    }
                })

                if (id === socketIdRef.current) {
                    for (let id2 in connections) {
                        if (id2 === socketIdRef.current) continue

                        try {
                            connections[id2].addStream(window.localStream)
                        } catch (e) { }

                        connections[id2].createOffer().then((description) => {
                            connections[id2].setLocalDescription(description)
                                .then(() => {
                                    socketRef.current.emit('signal', id2, JSON.stringify({ 'sdp': connections[id2].localDescription }))
                                })
                                .catch(e => console.log(e))
                        })
                    }
                }
            })
        })
    }

    let silence = () => {
        let ctx = new AudioContext()
        let oscillator = ctx.createOscillator()
        let dst = oscillator.connect(ctx.createMediaStreamDestination())
        oscillator.start()
        ctx.resume()
        return Object.assign(dst.stream.getAudioTracks()[0], { enabled: false })
    }

    let black = ({ width = 640, height = 480 } = {}) => {
        let canvas = Object.assign(document.createElement("canvas"), { width, height })
        canvas.getContext('2d').fillRect(0, 0, width, height)
        let stream = canvas.captureStream()
        return Object.assign(stream.getVideoTracks()[0], { enabled: false })
    }

    let handleVideo = () => {
        setVideo(!video);
    }

    let handleAudio = () => {
        setAudio(!audio);
    }

    useEffect(() => {
        if (screen !== undefined) {
            getDislayMedia();
        }
    }, [screen]);

    let handleScreen = () => {
        setScreen(!screen);
    }

    let handleEndCall = () => {
        try {
            let tracks = localVideoref.current.srcObject.getTracks()
            tracks.forEach(track => track.stop())
        } catch (e) { }
        try {
            Object.values(connections).forEach(conn => conn.close());
            connections = {};
            socketRef.current?.disconnect();
        } catch (e) { }
        window.location.href = localStorage.getItem("token") ? "/home" : "/";
    }

    let toggleChatPanel = () => {
        setActivePanel((prev) => {
            const next = prev === "chat" ? null : "chat";
            if (next === "chat") {
                setNewMessages(0);
            }
            return next;
        });
    }

    let toggleParticipantsPanel = () => {
        setActivePanel((prev) => (prev === "participants" ? null : "participants"));
    }

    let toggleAiPanel = () => {
        setActivePanel((prev) => (prev === "ai" ? null : "ai"));
    }

    let togglePollsPanel = () => {
        setActivePanel((prev) => (prev === "polls" ? null : "polls"));
    }

    let toggleTimerPanel = () => {
        setActivePanel((prev) => (prev === "timer" ? null : "timer"));
    }

    let toggleSoundboardPanel = () => {
        setActivePanel((prev) => (prev === "soundboard" ? null : "soundboard"));
    }

    const handleGenerateSummary = async () => {
        setIsSummarizing(true);
        try {
            const response = await axios.post(`${server_url}/api/v1/meetings/summarize`, {
                meetingCode: roomCode,
                transcript,
                messages,
                token: localStorage.getItem("token")
            });
            setAiSummary(response.data.summary);
        } catch (e) {
            setSnackbarMsg("Failed to generate AI summary.");
        } finally {
            setIsSummarizing(false);
        }
    };

    const handleAddManualNote = () => {
        const trimmed = manualNote.trim();
        if (!trimmed || !socketRef.current) return;
        socketRef.current.emit("transcript-line", {
            speaker: username.trim() || "Guest",
            text: trimmed,
            timestamp: new Date().toISOString()
        });
        setManualNote("");
    };

    const handleToggleAudioCapture = () => {
        if (isRecordingAudio) {
            mediaRecorderRef.current?.stop();
            setIsRecordingAudio(false);
            return;
        }

        const audioTracks = window.localStream?.getAudioTracks() || [];
        if (!audioTracks.length || !audio) {
            setSnackbarMsg("Please unmute your microphone first.");
            return;
        }

        try {
            const audioStream = new MediaStream([audioTracks[0]]);
            const recorder = new MediaRecorder(audioStream);
            audioChunksRef.current = [];

            recorder.ondataavailable = (e) => {
                if (e.data.size > 0) {
                    audioChunksRef.current.push(e.data);
                }
            };

            recorder.onstop = async () => {
                const mimeType = recorder.mimeType || "audio/webm";
                const blob = new Blob(audioChunksRef.current, { type: mimeType });
                if (blob.size === 0) return;

                setIsTranscribingAudio(true);
                try {
                    const base64 = await new Promise((resolve, reject) => {
                        const reader = new FileReader();
                        reader.onloadend = () => {
                            const result = reader.result || "";
                            resolve(String(result).split(",")[1] || "");
                        };
                        reader.onerror = reject;
                        reader.readAsDataURL(blob);
                    });

                    const response = await axios.post(`${server_url}/api/v1/meetings/transcribe-audio`, {
                        audioBase64: base64,
                        mimeType: mimeType.split(";")[0],
                        speaker: username.trim() || "Guest"
                    });

                    const text = response.data?.text?.trim();
                    if (text) {
                        const entry = {
                            speaker: username.trim() || "Guest",
                            text,
                            timestamp: response.data.timestamp || new Date().toISOString()
                        };
                        if (socketRef.current?.connected) {
                            socketRef.current.emit("transcript-line", entry);
                        } else {
                            setTranscript((prev) => [...prev, entry]);
                        }
                        setLiveCaption(`${entry.speaker}: ${text}`);
                        clearTimeout(captionTimeoutRef.current);
                        captionTimeoutRef.current = setTimeout(() => setLiveCaption(""), 3500);
                    } else {
                        setSnackbarMsg("No speech detected in the recorded clip.");
                    }
                } catch (err) {
                    const msg = err?.response?.data?.message || "Audio transcription failed.";
                    setSnackbarMsg(msg);
                } finally {
                    setIsTranscribingAudio(false);
                }
            };

            recorder.start();
            mediaRecorderRef.current = recorder;
            setIsRecordingAudio(true);
        } catch (e) {
            setSnackbarMsg("Could not start audio recording in this browser.");
        }
    };

    const addMessage = (data, sender, socketIdSender, timestamp) => {
        setMessages((prevMessages) => [
            ...prevMessages,
            { sender, data, isOwn: socketIdSender === socketIdRef.current, timestamp }
        ]);
        if (socketIdSender !== socketIdRef.current) {
            setNewMessages((prevNewMessages) => prevNewMessages + 1);
        }
    };

    let sendMessage = () => {
        const trimmed = message.trim();
        if (!trimmed || !socketRef.current) return;
        socketRef.current.emit('chat-message', trimmed, username.trim());
        setMessage("");
    }

    const handleToggleHand = () => {
        const nextState = !handRaised;
        setHandRaised(nextState);
        socketRef.current?.emit("toggle-hand", nextState);
    };

    const handleSendReaction = (emoji) => {
        socketRef.current?.emit("reaction", emoji, username.trim());
    };

    const handleCopyMeetingLink = async () => {
        try {
            await navigator.clipboard.writeText(window.location.href);
            setSnackbarMsg("Meeting link copied to clipboard!");
        } catch {
            setSnackbarMsg(`Meeting code: ${roomCode}`);
        }
    };

    let connect = () => {
        if (!username.trim()) {
            setUsernameError("Please enter your name before joining.");
            return;
        }
        setUsernameError("");
        setAskForUsername(false);
        getMedia();
    }

    return (
        <div>
            {askForUsername === true ? (
                <div className={styles.lobbyContainer}>
                    <div className={styles.lobbyCard}>
                        <div className={styles.lobbyPreview}>
                            <video ref={localVideoref} autoPlay muted playsInline></video>
                            <div className={styles.lobbyPreviewControls}>
                                <IconButton
                                    size="small"
                                    onClick={() => setVideoAvailable(!videoAvailable)}
                                    style={{ color: videoAvailable ? "white" : "#ef4444" }}
                                    title="Toggle Camera"
                                >
                                    {videoAvailable ? <VideocamIcon /> : <VideocamOffIcon />}
                                </IconButton>
                                <IconButton
                                    size="small"
                                    onClick={() => setAudioAvailable(!audioAvailable)}
                                    style={{ color: audioAvailable ? "white" : "#ef4444" }}
                                    title="Toggle Microphone"
                                >
                                    {audioAvailable ? <MicIcon /> : <MicOffIcon />}
                                </IconButton>
                            </div>
                        </div>

                        <div className={styles.lobbyForm}>
                            <h2 style={{ margin: 0 }}>Ready to join?</h2>
                            <p style={{ margin: 0, opacity: 0.8, fontSize: "0.95rem" }}>
                                Meeting Code: <strong>{roomCode}</strong>
                            </p>

                            <TextField
                                label="Your Name"
                                value={username}
                                onChange={e => setUsername(e.target.value)}
                                onKeyDown={e => {
                                    if (e.key === "Enter") connect();
                                }}
                                error={Boolean(usernameError)}
                                helperText={usernameError}
                                variant="outlined"
                                fullWidth
                                InputProps={{ style: { color: "white" } }}
                                InputLabelProps={{ style: { color: "rgba(255,255,255,0.75)" } }}
                                sx={{
                                    "& .MuiOutlinedInput-root fieldset": { borderColor: "rgba(255,255,255,0.35)" },
                                    "& .MuiOutlinedInput-root:hover fieldset": { borderColor: "white" }
                                }}
                            />

                            <div style={{ display: "flex", gap: "10px" }}>
                                <Button variant="contained" size="large" fullWidth onClick={connect}>
                                    Join Call
                                </Button>
                                <Tooltip title="Copy Invite Link">
                                    <Button variant="outlined" color="inherit" onClick={handleCopyMeetingLink}>
                                        <ContentCopyIcon />
                                    </Button>
                                </Tooltip>
                            </div>
                        </div>
                    </div>
                </div>
            ) : (
                <div className={styles.meetVideoContainer}>
                    <div className={styles.topBar}>
                        <div className={styles.topBarGroup}>
                            <strong>Video Call</strong>
                            <span className={styles.meetingBadge}>{roomCode}</span>
                            <span className={styles.meetingBadge}>{formatTimer(callSeconds)}</span>
                        </div>
                        <div className={styles.topBarGroup}>
                            <Button
                                size="small"
                                variant="outlined"
                                color="inherit"
                                startIcon={<ContentCopyIcon />}
                                onClick={handleCopyMeetingLink}
                            >
                                Copy Link
                            </Button>
                        </div>
                    </div>

                    <div className={styles.mainContent}>
                        <div className={styles.conferenceView}>
                            <div className={`${styles.videoTile} ${styles.localTile}`}>
                                <video ref={localVideoref} autoPlay muted playsInline></video>
                                <div className={styles.videoLabel}>
                                    {username} (You) {audio ? "" : "🔇"}
                                </div>
                                {handRaised && <div className={styles.handBadge}>✋ Hand Raised</div>}
                            </div>

                            {videos.map((v) => {
                                const peerInfo = participants[v.socketId];
                                return (
                                    <div key={v.socketId} className={styles.videoTile}>
                                        <video
                                            data-socket={v.socketId}
                                            ref={ref => {
                                                if (ref && v.stream) {
                                                    ref.srcObject = v.stream;
                                                }
                                            }}
                                            autoPlay
                                            playsInline
                                        />
                                        <div className={styles.videoLabel}>
                                            {peerInfo?.username || "Participant"}
                                        </div>
                                        {peerInfo?.handRaised && (
                                            <div className={styles.handBadge}>✋ Hand Raised</div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>

                        {activePanel === "chat" && (
                            <div className={styles.sidePanel}>
                                <div className={styles.sidePanelHeader}>
                                    <h3>In-call Chat</h3>
                                    <IconButton size="small" onClick={() => setActivePanel(null)}>
                                        <CloseIcon />
                                    </IconButton>
                                </div>

                                <div className={styles.chattingDisplay}>
                                    {messages.length !== 0 ? messages.map((item, index) => (
                                        <div
                                            className={`${styles.chatBubble} ${item.isOwn ? styles.chatBubbleOwn : ""}`}
                                            key={index}
                                        >
                                            <div className={styles.chatMeta}>
                                                <strong>{item.isOwn ? "You" : item.sender}</strong>
                                                <span>{formatTime(item.timestamp)}</span>
                                            </div>
                                            <div>{item.data}</div>
                                        </div>
                                    )) : <p style={{ color: "#6b7280", textAlign: "center" }}>No messages yet</p>}
                                    <div ref={chatEndRef} />
                                </div>

                                <div className={styles.chattingArea}>
                                    <TextField
                                        value={message}
                                        onChange={(e) => setMessage(e.target.value)}
                                        onKeyDown={(e) => {
                                            if (e.key === "Enter") sendMessage();
                                        }}
                                        size="small"
                                        fullWidth
                                        placeholder="Type a message..."
                                        variant="outlined"
                                    />
                                    <IconButton color="primary" onClick={sendMessage}>
                                        <SendIcon />
                                    </IconButton>
                                </div>
                            </div>
                        )}

                        {activePanel === "participants" && (
                            <div className={styles.sidePanel}>
                                <div className={styles.sidePanelHeader}>
                                    <h3>Participants ({Object.keys(participants).length || 1})</h3>
                                    <IconButton size="small" onClick={() => setActivePanel(null)}>
                                        <CloseIcon />
                                    </IconButton>
                                </div>
                                <div className={styles.participantsList}>
                                    {Object.entries(participants).length > 0 ? (
                                        Object.entries(participants).map(([id, info]) => (
                                            <div key={id} className={styles.participantItem}>
                                                <span>
                                                    {info.username} {id === socketIdRef.current ? "(You)" : ""}
                                                </span>
                                                {info.handRaised && <span>✋</span>}
                                            </div>
                                        ))
                                    ) : (
                                        <div className={styles.participantItem}>
                                            <span>{username} (You)</span>
                                            {handRaised && <span>✋</span>}
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}

                        {activePanel === "ai" && (
                            <div className={styles.sidePanel}>
                                <div className={styles.sidePanelHeader}>
                                    <h3>AI Meeting Assistant</h3>
                                    <IconButton size="small" onClick={() => setActivePanel(null)}>
                                        <CloseIcon />
                                    </IconButton>
                                </div>

                                <div className={styles.aiPanelBody}>
                                    <Button
                                        variant="contained"
                                        startIcon={isSummarizing ? <CircularProgress size={16} color="inherit" /> : <AutoAwesomeIcon />}
                                        onClick={handleGenerateSummary}
                                        disabled={isSummarizing}
                                        fullWidth
                                    >
                                        {isSummarizing ? "Summarizing..." : aiSummary ? "Refresh AI Summary" : "Catch Me Up (AI Summary)"}
                                    </Button>

                                    <Button
                                        variant={isRecordingAudio ? "contained" : "outlined"}
                                        color={isRecordingAudio ? "error" : "primary"}
                                        startIcon={isTranscribingAudio ? <CircularProgress size={16} color="inherit" /> : <MicIcon />}
                                        onClick={handleToggleAudioCapture}
                                        disabled={isTranscribingAudio}
                                        fullWidth
                                    >
                                        {isTranscribingAudio
                                            ? "Transcribing Voice..."
                                            : isRecordingAudio
                                                ? "Stop & Transcribe Voice"
                                                : "Record & Transcribe Voice (AI)"}
                                    </Button>

                                    <MeetingSummaryView
                                        summary={aiSummary}
                                        meetingCode={roomCode}
                                        onCopy={(msg) => setSnackbarMsg(msg)}
                                    />

                                    <Divider />

                                    <div>
                                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                                            <strong style={{ fontSize: "0.88rem", color: "#111827" }}>
                                                Live Transcript ({transcript.length})
                                            </strong>
                                            <span style={{ fontSize: "0.75rem", color: ["listening", "hearing-sound", "hearing-speech"].includes(speechStatus) ? "#16a34a" : "#dc2626", fontWeight: 600 }}>
                                                {speechStatus === "listening" && "● Listening"}
                                                {speechStatus === "hearing-sound" && "● Hearing Sound"}
                                                {speechStatus === "hearing-speech" && "● Recognizing Speech..."}
                                                {speechStatus === "muted" && "Mic Muted"}
                                                {speechStatus === "paused" && "Captions Off"}
                                                {speechStatus === "blocked" && "Mic Permission Blocked"}
                                                {speechStatus === "network-error" && "Speech Network Error"}
                                                {speechStatus === "unsupported" && "Use Chrome/Edge for Voice"}
                                                {speechStatus.startsWith("error:") && speechStatus}
                                            </span>
                                        </div>
                                        <div style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "6px" }}>
                                            <span style={{ fontSize: "0.72rem", color: "#6b7280" }}>Mic level:</span>
                                            <div style={{ flex: 1, height: "6px", background: "#e5e7eb", borderRadius: "999px", overflow: "hidden" }}>
                                                <div style={{ width: `${micLevel}%`, height: "100%", background: micLevel > 10 ? "#16a34a" : "#9ca3af", transition: "width 0.1s" }} />
                                            </div>
                                        </div>
                                        <div className={styles.transcriptList} style={{ marginTop: "8px" }}>
                                            {transcript.length > 0 ? transcript.map((line, idx) => (
                                                <div key={idx} className={styles.transcriptLine}>
                                                    <strong>{line.speaker}:</strong> {line.text}
                                                </div>
                                            )) : (
                                                <span style={{ fontSize: "0.82rem", color: "#6b7280" }}>
                                                    {speechSupported
                                                        ? "Speak with your mic on, or add a note below."
                                                        : "Speech-to-text is best supported in Chrome/Edge. You can still add notes below."}
                                                </span>
                                            )}
                                        </div>

                                        <div style={{ display: "flex", gap: "6px", marginTop: "8px" }}>
                                            <TextField
                                                size="small"
                                                fullWidth
                                                placeholder="Add a discussion note..."
                                                value={manualNote}
                                                onChange={(e) => setManualNote(e.target.value)}
                                                onKeyDown={(e) => {
                                                    if (e.key === "Enter") handleAddManualNote();
                                                }}
                                            />
                                            <IconButton color="primary" onClick={handleAddManualNote}>
                                                <SendIcon fontSize="small" />
                                            </IconButton>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>

                    {activePanel === "polls" && (
                        <div className={styles.sidePanel}>
                            <div className={styles.sidePanelHeader}>
                                <h3>📊 Polls &amp; Quizzes</h3>
                                <IconButton size="small" onClick={() => setActivePanel(null)}><CloseIcon /></IconButton>
                            </div>
                            <LivePollsPanel socketRef={socketRef} polls={roomPolls} mySocketId={socketIdRef.current} />
                        </div>
                    )}

                    {activePanel === "timer" && (
                        <div className={styles.sidePanel}>
                            <div className={styles.sidePanelHeader}>
                                <h3>⏱️ Focus Timer</h3>
                                <IconButton size="small" onClick={() => setActivePanel(null)}><CloseIcon /></IconButton>
                            </div>
                            <PomodoroPanel socketRef={socketRef} pomodoroState={pomodoroState} />
                        </div>
                    )}

                    {activePanel === "soundboard" && (
                        <div className={styles.sidePanel}>
                            <div className={styles.sidePanelHeader}>
                                <h3>🎵 Sounds</h3>
                                <IconButton size="small" onClick={() => setActivePanel(null)}><CloseIcon /></IconButton>
                            </div>
                            <SoundboardPanel socketRef={socketRef} />
                        </div>
                    )}

                    {captionsEnabled && liveCaption && (
                        <div className={styles.captionsBar}>
                            {liveCaption}
                        </div>
                    )}

                    {floatingReactions.length > 0 && (
                        <div className={styles.reactionsOverlay}>
                            {floatingReactions.map((r) => (
                                <div key={r.id} className={styles.reactionPill}>
                                    {r.emoji} {r.sender}
                                </div>
                            ))}
                        </div>
                    )}

                    <div className={styles.buttonContainers}>
                        <Tooltip title={video ? "Turn off camera" : "Turn on camera"}>
                            <IconButton onClick={handleVideo} className={styles.controlBtn}>
                                {video === true ? <VideocamIcon /> : <VideocamOffIcon />}
                            </IconButton>
                        </Tooltip>

                        <Tooltip title={audio ? "Mute microphone" : "Unmute microphone"}>
                            <IconButton onClick={handleAudio} className={styles.controlBtn}>
                                {audio === true ? <MicIcon /> : <MicOffIcon />}
                            </IconButton>
                        </Tooltip>

                        {screenAvailable && (
                            <Tooltip title={screen ? "Stop sharing screen" : "Share screen"}>
                                <IconButton
                                    onClick={handleScreen}
                                    className={screen ? styles.controlBtnActive : styles.controlBtn}
                                >
                                    {screen ? <StopScreenShareIcon /> : <ScreenShareIcon />}
                                </IconButton>
                            </Tooltip>
                        )}

                        <Tooltip title={handRaised ? "Lower hand" : "Raise hand"}>
                            <IconButton
                                onClick={handleToggleHand}
                                className={handRaised ? styles.controlBtnActive : styles.controlBtn}
                            >
                                <PanToolIcon />
                            </IconButton>
                        </Tooltip>

                        <div className={styles.reactionBar}>
                            {REACTIONS.map((emoji) => (
                                <button
                                    key={emoji}
                                    type="button"
                                    className={styles.reactionButton}
                                    onClick={() => handleSendReaction(emoji)}
                                    title={`Send ${emoji}`}
                                >
                                    {emoji}
                                </button>
                            ))}
                        </div>

                        <Tooltip title="Participants">
                            <IconButton
                                onClick={toggleParticipantsPanel}
                                className={activePanel === "participants" ? styles.controlBtnActive : styles.controlBtn}
                            >
                                <PeopleIcon />
                            </IconButton>
                        </Tooltip>

                        <Tooltip title={captionsEnabled ? "Disable live captions" : "Enable live captions"}>
                            <IconButton
                                onClick={() => setCaptionsEnabled((prev) => !prev)}
                                className={captionsEnabled ? styles.controlBtnActive : styles.controlBtn}
                            >
                                <ClosedCaptionIcon />
                            </IconButton>
                        </Tooltip>

                        <Tooltip title="AI Meeting Assistant">
                            <IconButton
                                onClick={toggleAiPanel}
                                className={activePanel === "ai" ? styles.controlBtnActive : styles.controlBtn}
                            >
                                <AutoAwesomeIcon />
                            </IconButton>
                        </Tooltip>

                        <Tooltip title="Polls & Quizzes">
                            <Badge badgeContent={roomPolls.filter(p => !p.closed).length || null} color="error">
                                <IconButton
                                    onClick={togglePollsPanel}
                                    className={activePanel === "polls" ? styles.controlBtnActive : styles.controlBtn}
                                >
                                    <PollIcon />
                                </IconButton>
                            </Badge>
                        </Tooltip>

                        <Tooltip title={pomodoroState ? `Timer: ${pomodoroState.phase === "focus" ? "🎯 Focus" : "☕ Break"}` : "Focus Timer"}>
                            <IconButton
                                onClick={toggleTimerPanel}
                                className={pomodoroState ? styles.controlBtnActive : activePanel === "timer" ? styles.controlBtnActive : styles.controlBtn}
                            >
                                <TimerIcon />
                            </IconButton>
                        </Tooltip>

                        <Tooltip title="Soundboard & Ambience">
                            <IconButton
                                onClick={toggleSoundboardPanel}
                                className={activePanel === "soundboard" ? styles.controlBtnActive : styles.controlBtn}
                            >
                                <MusicNoteIcon />
                            </IconButton>
                        </Tooltip>

                        <Tooltip title="Chat">
                            <Badge badgeContent={newMessages} max={999} color="warning">
                                <IconButton
                                    onClick={toggleChatPanel}
                                    className={activePanel === "chat" ? styles.controlBtnActive : styles.controlBtn}
                                >
                                    <ChatIcon />
                                </IconButton>
                            </Badge>
                        </Tooltip>

                        <Tooltip title="Leave call">
                            <IconButton onClick={handleEndCall} className={styles.endCallBtn}>
                                <CallEndIcon />
                            </IconButton>
                        </Tooltip>
                    </div>
                </div>
            )}

            <Snackbar
                open={Boolean(snackbarMsg)}
                autoHideDuration={3000}
                onClose={() => setSnackbarMsg("")}
            >
                <Alert severity="success" onClose={() => setSnackbarMsg("")}>
                    {snackbarMsg}
                </Alert>
            </Snackbar>
        </div>
    )
}
