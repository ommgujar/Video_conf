import { Server } from "socket.io"


let connections = {}
let messages = {}
let timeOnline = {}
let participants = {}
let transcripts = {}
let polls = {}
let pomodoroTimers = {}

export const connectToSocket = (server, corsOptions) => {
    const io = new Server(server, {
        cors: corsOptions || {
            origin: "*",
            methods: ["GET", "POST"],
            allowedHeaders: ["*"],
            credentials: true
        }
    });


    io.on("connection", (socket) => {

        console.log("SOMETHING CONNECTED")

        socket.on("join-call", (path, username) => {

            if (connections[path] === undefined) {
                connections[path] = []
            }
            if (participants[path] === undefined) {
                participants[path] = {}
            }

            connections[path].push(socket.id)
            participants[path][socket.id] = {
                username: username || "Guest",
                handRaised: false
            }

            timeOnline[socket.id] = new Date();

            for (let a = 0; a < connections[path].length; a++) {
                io.to(connections[path][a]).emit("user-joined", socket.id, connections[path], participants[path])
            }

            if (messages[path] !== undefined) {
                for (let a = 0; a < messages[path].length; ++a) {
                    io.to(socket.id).emit("chat-message", messages[path][a]['data'],
                        messages[path][a]['sender'], messages[path][a]['socket-id-sender'], messages[path][a]['timestamp'])
                }
            }

            if (transcripts[path] !== undefined) {
                io.to(socket.id).emit("transcript-history", transcripts[path])
            }

        })

        socket.on("signal", (toId, message) => {
            io.to(toId).emit("signal", socket.id, message);
        })

        const findRoomBySocketId = (socketId) => {
            for (const [roomKey, roomValue] of Object.entries(connections)) {
                if (roomValue.includes(socketId)) {
                    return roomKey;
                }
            }
            return null;
        }

        socket.on("chat-message", (data, sender) => {
            const matchingRoom = findRoomBySocketId(socket.id);

            if (matchingRoom) {
                if (messages[matchingRoom] === undefined) {
                    messages[matchingRoom] = []
                }

                const timestamp = new Date().toISOString();
                messages[matchingRoom].push({
                    'sender': sender,
                    'data': data,
                    'socket-id-sender': socket.id,
                    'timestamp': timestamp
                })
                console.log("message", matchingRoom, ":", sender, data)

                connections[matchingRoom].forEach((elem) => {
                    io.to(elem).emit("chat-message", data, sender, socket.id, timestamp)
                })
            }

        })

        socket.on("reaction", (emoji, sender) => {
            const matchingRoom = findRoomBySocketId(socket.id);
            if (matchingRoom) {
                connections[matchingRoom].forEach((elem) => {
                    io.to(elem).emit("reaction", emoji, sender, socket.id);
                });
            }
        })

        socket.on("toggle-hand", (handRaised) => {
            const matchingRoom = findRoomBySocketId(socket.id);
            if (matchingRoom && participants[matchingRoom]?.[socket.id]) {
                participants[matchingRoom][socket.id].handRaised = Boolean(handRaised);
                connections[matchingRoom].forEach((elem) => {
                    io.to(elem).emit("participants-updated", participants[matchingRoom]);
                });
            }
        })

        socket.on("transcript-line", (line) => {
            const matchingRoom = findRoomBySocketId(socket.id);
            const text = line?.text?.trim();
            if (!matchingRoom || !text) return;

            if (transcripts[matchingRoom] === undefined) {
                transcripts[matchingRoom] = [];
            }

            const entry = {
                speaker: line?.speaker || participants[matchingRoom]?.[socket.id]?.username || "Guest",
                text,
                timestamp: line?.timestamp || new Date().toISOString()
            };

            transcripts[matchingRoom].push(entry);
            connections[matchingRoom].forEach((elem) => {
                io.to(elem).emit("transcript-line", entry);
            });
        })

        // ───── LIVE POLLS & QUIZZES ─────

        socket.on("poll-create", (poll) => {
            const matchingRoom = findRoomBySocketId(socket.id);
            if (!matchingRoom) return;

            const pollId = `poll_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
            const newPoll = {
                id: pollId,
                question: poll.question || "Untitled Poll",
                options: (poll.options || []).map((opt) => ({ text: opt, votes: 0 })),
                voters: {},
                isQuiz: Boolean(poll.isQuiz),
                correctIndex: poll.correctIndex ?? null,
                createdBy: participants[matchingRoom]?.[socket.id]?.username || "Host",
                createdAt: new Date().toISOString(),
                closed: false
            };

            if (!polls[matchingRoom]) polls[matchingRoom] = [];
            polls[matchingRoom].push(newPoll);

            connections[matchingRoom].forEach((elem) => {
                io.to(elem).emit("poll-created", newPoll);
            });
        })

        socket.on("poll-vote", ({ pollId, optionIndex }) => {
            const matchingRoom = findRoomBySocketId(socket.id);
            if (!matchingRoom || !polls[matchingRoom]) return;

            const poll = polls[matchingRoom].find((p) => p.id === pollId);
            if (!poll || poll.closed) return;
            if (poll.voters[socket.id] !== undefined) return;

            if (optionIndex >= 0 && optionIndex < poll.options.length) {
                poll.options[optionIndex].votes += 1;
                poll.voters[socket.id] = optionIndex;

                connections[matchingRoom].forEach((elem) => {
                    io.to(elem).emit("poll-updated", poll);
                });
            }
        })

        socket.on("poll-close", (pollId) => {
            const matchingRoom = findRoomBySocketId(socket.id);
            if (!matchingRoom || !polls[matchingRoom]) return;

            const poll = polls[matchingRoom].find((p) => p.id === pollId);
            if (poll) {
                poll.closed = true;
                connections[matchingRoom].forEach((elem) => {
                    io.to(elem).emit("poll-updated", poll);
                });
            }
        })

        // ───── POMODORO / FOCUS TIMER ─────

        socket.on("pomodoro-start", ({ focusMinutes, breakMinutes }) => {
            const matchingRoom = findRoomBySocketId(socket.id);
            if (!matchingRoom) return;

            if (pomodoroTimers[matchingRoom]?.intervalId) {
                clearInterval(pomodoroTimers[matchingRoom].intervalId);
            }

            const focus = Math.max(1, Math.min(120, focusMinutes || 25));
            const brk = Math.max(1, Math.min(30, breakMinutes || 5));
            const totalFocusSec = focus * 60;
            const totalBreakSec = brk * 60;

            const timer = {
                phase: "focus",
                remaining: totalFocusSec,
                focusDuration: totalFocusSec,
                breakDuration: totalBreakSec,
                running: true,
                startedBy: participants[matchingRoom]?.[socket.id]?.username || "Host",
                intervalId: null
            };

            timer.intervalId = setInterval(() => {
                if (!timer.running) return;
                timer.remaining -= 1;

                if (timer.remaining <= 0) {
                    if (timer.phase === "focus") {
                        timer.phase = "break";
                        timer.remaining = timer.breakDuration;
                    } else {
                        timer.phase = "focus";
                        timer.remaining = timer.focusDuration;
                    }
                    if (connections[matchingRoom]) {
                        connections[matchingRoom].forEach((elem) => {
                            io.to(elem).emit("pomodoro-phase-change", { phase: timer.phase, remaining: timer.remaining });
                        });
                    }
                }

                if (connections[matchingRoom]) {
                    connections[matchingRoom].forEach((elem) => {
                        io.to(elem).emit("pomodoro-tick", { phase: timer.phase, remaining: timer.remaining, running: timer.running });
                    });
                } else {
                    clearInterval(timer.intervalId);
                    delete pomodoroTimers[matchingRoom];
                }
            }, 1000);

            pomodoroTimers[matchingRoom] = timer;

            connections[matchingRoom].forEach((elem) => {
                io.to(elem).emit("pomodoro-tick", { phase: timer.phase, remaining: timer.remaining, running: timer.running });
            });
        })

        socket.on("pomodoro-pause", () => {
            const matchingRoom = findRoomBySocketId(socket.id);
            if (!matchingRoom || !pomodoroTimers[matchingRoom]) return;
            pomodoroTimers[matchingRoom].running = !pomodoroTimers[matchingRoom].running;

            connections[matchingRoom].forEach((elem) => {
                io.to(elem).emit("pomodoro-tick", {
                    phase: pomodoroTimers[matchingRoom].phase,
                    remaining: pomodoroTimers[matchingRoom].remaining,
                    running: pomodoroTimers[matchingRoom].running
                });
            });
        })

        socket.on("pomodoro-stop", () => {
            const matchingRoom = findRoomBySocketId(socket.id);
            if (!matchingRoom || !pomodoroTimers[matchingRoom]) return;
            clearInterval(pomodoroTimers[matchingRoom].intervalId);
            delete pomodoroTimers[matchingRoom];

            connections[matchingRoom].forEach((elem) => {
                io.to(elem).emit("pomodoro-stopped");
            });
        })

        // ───── SOUNDBOARD ─────

        socket.on("soundboard-play", (soundId) => {
            const matchingRoom = findRoomBySocketId(socket.id);
            if (!matchingRoom) return;
            const sender = participants[matchingRoom]?.[socket.id]?.username || "Guest";
            connections[matchingRoom].forEach((elem) => {
                io.to(elem).emit("soundboard-play", soundId, sender);
            });
        })

        socket.on("disconnect", () => {

            var diffTime = Math.abs(timeOnline[socket.id] - new Date())
            delete timeOnline[socket.id];

            for (const [k, v] of Object.entries(connections)) {
                if (v.includes(socket.id)) {
                    const key = k;

                    connections[key].forEach((elem) => {
                        io.to(elem).emit('user-left', socket.id);
                    });

                    const index = connections[key].indexOf(socket.id);
                    if (index !== -1) {
                        connections[key].splice(index, 1);
                    }

                    if (participants[key]) {
                        delete participants[key][socket.id];
                        connections[key].forEach((elem) => {
                            io.to(elem).emit("participants-updated", participants[key]);
                        });
                    }

                    if (connections[key].length === 0) {
                        delete connections[key];
                        delete participants[key];
                        delete messages[key];
                        delete transcripts[key];
                        delete polls[key];
                        if (pomodoroTimers[key]?.intervalId) {
                            clearInterval(pomodoroTimers[key].intervalId);
                        }
                        delete pomodoroTimers[key];
                    }
                    break;
                }
            }

        })


    })


    return io;
}

