import express from "express";
import { createServer } from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { Server } from "socket.io";
import mongoose from "mongoose";
import { connectToSocket } from "./controllers/socketManager.js";
import cors from "cors";
import userRoutes from "./routes/users.routes.js";
import meetingRoutes from "./routes/meetings.routes.js";

// ── Load .env file when present (local dev) ──────────────────────────────────
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.resolve(__dirname, "../.env");
if (fs.existsSync(envPath)) {
    const envLines = fs.readFileSync(envPath, "utf-8").split(/\r?\n/);
    for (const line of envLines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) continue;
        const eqIndex = trimmed.indexOf("=");
        if (eqIndex > 0) {
            const key = trimmed.slice(0, eqIndex).trim();
            const val = trimmed.slice(eqIndex + 1).trim().replace(/^["']|["']$/g, "");
            if (!process.env[key]) process.env[key] = val;
        }
    }
}

// ── CORS: allow Render/Vercel/Netlify frontends + localhost ──────────────────
const allowedOriginPatterns = [
    /\.onrender\.com$/,
    /\.vercel\.app$/,
    /\.netlify\.app$/,
    /^http:\/\/localhost(:\d+)?$/,
    /^http:\/\/127\.0\.0\.1(:\d+)?$/
];

if (process.env.FRONTEND_URL) {
    allowedOriginPatterns.push(process.env.FRONTEND_URL);
}

const corsOptions = {
    origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        const allowed = allowedOriginPatterns.some((pattern) =>
            typeof pattern === "string" ? pattern === origin : pattern.test(origin)
        );
        if (allowed) return callback(null, true);
        return callback(new Error(`CORS blocked: ${origin}`));
    },
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    credentials: true
};

const app = express();
const server = createServer(app);
const io = connectToSocket(server, corsOptions);

const PORT = process.env.PORT || 8000;
const MONGO_URI = process.env.MONGO_URI ||
    "mongodb+srv://imdigitalashish:imdigitalashish@cluster0.cujabk4.mongodb.net/";

app.use(cors(corsOptions));
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ limit: "2mb", extended: true }));

// Health-check (Render pings this to verify the service is alive)
app.get("/health", (_, res) => res.json({ status: "ok", ts: Date.now() }));

app.use("/api/v1/users", userRoutes);
app.use("/api/v1/meetings", meetingRoutes);

const start = async () => {
    try {
        const connectionDb = await mongoose.connect(MONGO_URI);
        console.log(`MONGO Connected: ${connectionDb.connection.host}`);
        server.listen(PORT, () => {
            console.log(`Server listening on port ${PORT}`);
        });
    } catch (err) {
        console.error("Failed to start server:", err);
        process.exit(1);
    }
};

start();
