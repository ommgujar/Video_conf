import React, { useContext, useEffect, useState } from 'react'
import { AuthContext } from '../contexts/AuthContext'
import { useNavigate } from 'react-router-dom';
import Card from '@mui/material/Card';
import Box from '@mui/material/Box';
import CardActions from '@mui/material/CardActions';
import CardContent from '@mui/material/CardContent';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import HomeIcon from '@mui/icons-material/Home';
import VideoCallIcon from '@mui/icons-material/VideoCall';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import { Alert, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Snackbar } from '@mui/material';
import withAuth from '../utils/withAuth';
import MeetingSummaryView from '../components/MeetingSummaryView';

function History() {


    const { getHistoryOfUser } = useContext(AuthContext);

    const [meetings, setMeetings] = useState([]);
    const [error, setError] = useState("");
    const [selectedMeeting, setSelectedMeeting] = useState(null);
    const [toastMsg, setToastMsg] = useState("");


    const routeTo = useNavigate();

    useEffect(() => {
        const fetchHistory = async () => {
            try {
                const history = await getHistoryOfUser();
                setMeetings(Array.isArray(history) ? history : []);
            } catch {
                setError("Failed to load meeting history.");
            }
        }

        fetchHistory();
    }, [getHistoryOfUser])

    let formatDate = (dateString) => {

        const date = new Date(dateString);
        const day = date.getDate().toString().padStart(2, "0");
        const month = (date.getMonth() + 1).toString().padStart(2, "0")
        const year = date.getFullYear();

        return `${day}/${month}/${year}`

    }

    return (
        <Box sx={{ maxWidth: 800, margin: "0 auto", padding: 3 }}>

            <Box sx={{ display: "flex", alignItems: "center", gap: 1, marginBottom: 3 }}>
                <IconButton onClick={() => routeTo("/home")} aria-label="Back to home">
                    <HomeIcon />
                </IconButton>
                <Typography variant="h5" fontWeight={600}>
                    Meeting History
                </Typography>
            </Box>

            {
                (meetings.length !== 0) ? (
                    <Box sx={{ display: "grid", gap: 2 }}>
                        {meetings.map((e, i) => (
                            <Card key={e._id || i} variant="outlined" sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingRight: 2 }}>
                                <CardContent>
                                    <Typography variant="subtitle1" fontWeight={600} gutterBottom>
                                        Code: {e.meetingCode}
                                    </Typography>
                                    <Typography variant="body2" color="text.secondary">
                                        Date: {formatDate(e.date)}
                                    </Typography>
                                </CardContent>
                                <CardActions sx={{ gap: 1 }}>
                                    {e.summary && (
                                        <Button
                                            variant="outlined"
                                            size="small"
                                            startIcon={<AutoAwesomeIcon />}
                                            onClick={() => setSelectedMeeting(e)}
                                        >
                                            AI Summary
                                        </Button>
                                    )}
                                    <Button
                                        variant="contained"
                                        size="small"
                                        startIcon={<VideoCallIcon />}
                                        onClick={() => routeTo(`/${e.meetingCode}`)}
                                    >
                                        Rejoin
                                    </Button>
                                </CardActions>
                            </Card>
                        ))}
                    </Box>
                ) : (
                    <Typography color="text.secondary" sx={{ textAlign: "center", marginTop: 6 }}>
                        No past meetings yet. Join or create a meeting from Home to see it here.
                    </Typography>
                )
            }

            <Dialog
                open={Boolean(selectedMeeting)}
                onClose={() => setSelectedMeeting(null)}
                maxWidth="sm"
                fullWidth
            >
                <DialogTitle>
                    AI Meeting Summary — {selectedMeeting?.meetingCode}
                </DialogTitle>
                <DialogContent dividers>
                    <MeetingSummaryView
                        summary={selectedMeeting?.summary}
                        meetingCode={selectedMeeting?.meetingCode}
                        onCopy={(msg) => setToastMsg(msg)}
                    />
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setSelectedMeeting(null)}>Close</Button>
                </DialogActions>
            </Dialog>

            <Snackbar open={Boolean(error)} autoHideDuration={4000} onClose={() => setError("")}>
                <Alert severity="error" onClose={() => setError("")}>{error}</Alert>
            </Snackbar>
            <Snackbar open={Boolean(toastMsg)} autoHideDuration={3000} onClose={() => setToastMsg("")}>
                <Alert severity="success" onClose={() => setToastMsg("")}>{toastMsg}</Alert>
            </Snackbar>

        </Box>
    )
}

export default withAuth(History);
