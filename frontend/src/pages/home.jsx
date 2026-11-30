import React, { useContext, useState } from 'react'
import withAuth from '../utils/withAuth'
import { useNavigate } from 'react-router-dom'
import "../App.css";
import { Alert, Button, IconButton, Snackbar, TextField } from '@mui/material';
import RestoreIcon from '@mui/icons-material/Restore';
import VideoCallIcon from '@mui/icons-material/VideoCall';
import LogoutIcon from '@mui/icons-material/Logout';
import { AuthContext } from '../contexts/AuthContext';

function HomeComponent() {


    let navigate = useNavigate();
    const [meetingCode, setMeetingCode] = useState("");
    const [errorMessage, setErrorMessage] = useState("");


    const { addToUserHistory } = useContext(AuthContext);

    const generateMeetingCode = () => {
        const segment = () => Math.random().toString(36).substring(2, 5);
        return `${segment()}-${segment()}-${segment()}`;
    };

    let handleJoinVideoCall = async (codeToJoin) => {
        const trimmedCode = (typeof codeToJoin === "string" ? codeToJoin : meetingCode).trim();
        if (!trimmedCode) {
            setErrorMessage("Please enter a meeting code or start a new meeting.");
            return;
        }
        try {
            await addToUserHistory(trimmedCode);
        } catch (e) {
            console.log(e);
        }
        navigate(`/${trimmedCode}`);
    };

    const handleCreateMeeting = async () => {
        const newCode = generateMeetingCode();
        await handleJoinVideoCall(newCode);
    };

    return (
        <>

            <div className="navBar">

                <div style={{ display: "flex", alignItems: "center" }}>

                    <h2>Video Call</h2>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                    <Button
                        startIcon={<RestoreIcon />}
                        onClick={() => navigate("/history")}
                        color="inherit"
                    >
                        History
                    </Button>

                    <Button
                        startIcon={<LogoutIcon />}
                        onClick={() => {
                            localStorage.removeItem("token")
                            navigate("/auth")
                        }}
                        variant="outlined"
                        color="error"
                        size="small"
                    >
                        Logout
                    </Button>
                </div>


            </div>


            <div className="meetContainer">
                <div className="leftPanel">
                    <div>
                        <h2>Providing Quality Video Call Just Like Quality Education</h2>

                        <div style={{ display: 'flex', gap: "10px", marginTop: "20px", flexWrap: "wrap", alignItems: "center" }}>

                            <TextField
                                value={meetingCode}
                                onChange={e => setMeetingCode(e.target.value)}
                                onKeyDown={e => {
                                    if (e.key === "Enter") {
                                        handleJoinVideoCall();
                                    }
                                }}
                                id="outlined-basic"
                                label="Meeting Code"
                                variant="outlined"
                                placeholder="e.g. abc-def-ghi"
                            />
                            <Button onClick={() => handleJoinVideoCall()} variant='contained' size="large">
                                Join
                            </Button>
                            <Button
                                onClick={handleCreateMeeting}
                                variant='outlined'
                                size="large"
                                startIcon={<VideoCallIcon />}
                            >
                                New Meeting
                            </Button>

                        </div>
                    </div>
                </div>
                <div className='rightPanel'>
                    <img srcSet='/logo3.png' alt="Video call illustration" />
                </div>
            </div>

            <Snackbar
                open={Boolean(errorMessage)}
                autoHideDuration={3500}
                onClose={() => setErrorMessage("")}
            >
                <Alert severity="warning" onClose={() => setErrorMessage("")}>
                    {errorMessage}
                </Alert>
            </Snackbar>
        </>
    )
}


export default withAuth(HomeComponent)