import { Router } from "express";
import { getMeetingSummary, summarizeMeeting, transcribeAudio } from "../controllers/meeting.controller.js";

const router = Router();

router.route("/summarize").post(summarizeMeeting);
router.route("/transcribe-audio").post(transcribeAudio);
router.route("/summary/:meetingCode").get(getMeetingSummary);

export default router;
