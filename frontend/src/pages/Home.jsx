
import React, { useContext, useEffect, useState, useRef } from "react";
import { userDataContext } from "../context/UserContext.jsx";
import { useNavigate } from "react-router-dom";
import axios from "axios";

import { CgMenuRight } from "react-icons/cg";
import { RxCross1 } from "react-icons/rx";

import userImg from "../assets/user.gif";
import aiImg from "../assets/ai.gif";

function Home() {
    const {
        userData,
        serverUrl,
        setUserData,
        getGeminiResponse
    } = useContext(userDataContext);

    const navigate = useNavigate();

    const [listening, setListening] = useState(false);
    const [ham, setHam] = useState(false);
    const [aiText, setAiText] = useState("");
    const [userText, setUserText] = useState("");

    const recognitionRef = useRef(null);
    const isSpeakingRef = useRef(false);
    const isRecognizingRef = useRef(false);
    const isProcessingRef = useRef(false);
    const mountedRef = useRef(false);
    // A secondary tab is opened during the user's button click. Voice commands
    // can then navigate this already-open tab without Chrome blocking a popup.
    const websiteTabRef = useRef(null);

    const synth = window.speechSynthesis;

    // Normalize text
    const normalizeText = (text) => {
        return (text || "")
            .toLowerCase()
            .replace(/[^\w\s]/g, "")
            .replace(/\s+/g, " ")
            .trim();
    };

    // Remove assistant name if spoken
    const cleanCommand = (transcript) => {
        const assistantName = normalizeText(userData?.assistantName);
        let command = normalizeText(transcript);

        if (assistantName) {
            command = command.replace(
                new RegExp(`\\b${assistantName}\\b`, "gi"),
                ""
            );
        }

        command = command
            .replace(/\bhey\b/g, "")
            .replace(/\s+/g, " ")
            .trim();

        return command || normalizeText(transcript);
    };

    // Detect common website commands directly from the recognized voice text.
    // This accepts phrases such as "open Google", "please open Google",
    // "Jarvis open Google" (after cleanCommand removes the assistant name), etc.
    const getDirectWebsiteCommand = (command) => {
        const text = normalizeText(command);

        const websites = [
            { name: "google", url: "https://www.google.com", message: "Opening Google" },
            { name: "youtube", url: "https://www.youtube.com", message: "Opening YouTube" },
            { name: "instagram", url: "https://www.instagram.com", message: "Opening Instagram" },
            { name: "facebook", url: "https://www.facebook.com", message: "Opening Facebook" }
        ];

        for (const website of websites) {
            const name = website.name;
            const isOpenCommand = new RegExp(`\\b(open|launch|visit)\\s+(the\\s+)?${name}\\b`).test(text);
            const isGoToCommand = new RegExp(`\\b(go to|navigate to)\\s+(the\\s+)?${name}\\b`).test(text);
            const isWebsiteOnly = text === name || text === `${name} website`;

            if (isOpenCommand || isGoToCommand || isWebsiteOnly) {
                return website;
            }
        }

        return null;
    };

    // Start recognition
    const startRecognition = () => {
        if (
            !mountedRef.current ||
            isSpeakingRef.current ||
            isRecognizingRef.current ||
            isProcessingRef.current
        ) {
            return;
        }

        try {
            recognitionRef.current?.start();
        } catch (error) {
            if (error.name !== "InvalidStateError") {
                console.error("Recognition start error:", error);
            }
        }
    };

    // Navigate the tab prepared by the Click to Start button.
    // Browsers usually block creating a brand-new tab inside speech callbacks.
    const openWebsiteInPreparedTab = (url) => {
        const websiteTab = websiteTabRef.current;

        if (websiteTab && !websiteTab.closed) {
            websiteTab.location.href = url;
            console.log("Opened website in prepared tab:", url);
            return true;
        }

        console.warn("No prepared website tab. Click Click to Start first.");
        setAiText("Please click Click to Start first to allow website opening.");
        return false;
    };

    // Speak text
    const speak = (text) => {
        if (!text) {
            isSpeakingRef.current = false;
            setTimeout(startRecognition, 800);
            return;
        }

        synth.cancel();

        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = "en-IN";

        const voices = synth.getVoices();

        const selectedVoice = voices.find(
            voice => voice.lang === "en-IN"
        );

        if (selectedVoice) {
            utterance.voice = selectedVoice;
        }

        isSpeakingRef.current = true;

        utterance.onend = () => {
            console.log("Assistant finished speaking");
            setAiText("");
            isSpeakingRef.current = false;
            setTimeout(startRecognition, 800);
        };

        utterance.onerror = (error) => {
            console.error("Speech error:", error);
            setAiText("");
            isSpeakingRef.current = false;
            setTimeout(startRecognition, 800);
        };

        synth.speak(utterance);
    };

    // Greeting and prepare a secondary browser tab from a real user click.
    // This is important: Chrome may block window.open inside speech callbacks.
    const speak1 = (text) => {
        const existingTab = websiteTabRef.current;

        if (!existingTab || existingTab.closed) {
            const newTab = window.open("about:blank", "_blank");

            if (newTab) {
                websiteTabRef.current = newTab;
                // Try to keep the Jarvis page active so speech recognition can continue.
                window.focus();
                console.log("Website tab prepared. Waiting for a voice command.");
            } else {
                websiteTabRef.current = null;
                console.error("Popup blocked. Please allow pop-ups for this site.");
                setAiText("Allow pop-ups for this site, then click Start again.");
            }
        }

        if (!synth) {
            startRecognition();
            return;
        }

        synth.cancel();

        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = "en-IN";

        isSpeakingRef.current = true;

        utterance.onend = () => {
            isSpeakingRef.current = false;
            setTimeout(startRecognition, 800);
        };

        utterance.onerror = () => {
            isSpeakingRef.current = false;
            setTimeout(startRecognition, 800);
        };

        synth.speak(utterance);
    };

    // Logout
    const handleLogOut = async () => {
        try {
            await axios.post(
                `${serverUrl}/api/auth/logout`,
                {},
                { withCredentials: true }
            );

            setUserData(null);
            navigate("/signin");

        } catch (error) {
            console.error("Logout error:", error);
            setUserData(null);
            navigate("/signin");
        }
    };

    // Handle commands returned by the backend/Gemini.
    const handlecommand = (data) => {
        const { type, userInput, response } = data;

        console.log("Command type:", type);
        console.log("Command input:", userInput);
        console.log("Assistant reply:", response);

        // Website navigation must not depend on window.open from an async
        // speech-recognition callback, because Chrome may block that popup.
        if (type === "google-search") {
            const normalizedInput = normalizeText(userInput);
            const isOpenGoogle = /\b(open|launch|visit|go to|navigate to)\s+(the\s+)?google\b/.test(normalizedInput);
            const url = isOpenGoogle
                ? "https://www.google.com"
                : `https://www.google.com/search?q=${encodeURIComponent(userInput || "")}`;
            openWebsiteInPreparedTab(url);
            return;
        }

        if (type === "calculator-open") {
            openWebsiteInPreparedTab("https://www.google.com/search?q=calculator");
            return;
        }

        if (type === "instagram-open") {
            openWebsiteInPreparedTab("https://www.instagram.com/");
            return;
        }

        if (type === "facebook-open") {
            openWebsiteInPreparedTab("https://www.facebook.com/");
            return;
        }

        if (type === "weather-show") {
            openWebsiteInPreparedTab("https://www.google.com/search?q=weather");
            return;
        }

        if (type === "youtube-search" || type === "youtube-play") {
            if (!userInput || /\b(open|launch|visit|go to)\s+(the\s+)?youtube\b/i.test(userInput)) {
                openWebsiteInPreparedTab("https://www.youtube.com/");
            } else {
                openWebsiteInPreparedTab(
                    `https://www.youtube.com/results?search_query=${encodeURIComponent(userInput)}`
                );
            }
            return;
        }

        speak(response);
    };

    // Speech recognition setup
    useEffect(() => {
        const SpeechRecognition =
            window.SpeechRecognition ||
            window.webkitSpeechRecognition;

        if (!SpeechRecognition) {
            console.error("Speech recognition is not supported.");
            return;
        }

        mountedRef.current = true;

        const recognition = new SpeechRecognition();

        recognition.continuous = true;
        recognition.lang = "en-IN";
        recognition.interimResults = false;
        recognition.maxAlternatives = 1;

        recognitionRef.current = recognition;

        console.log("Speech recognition initialized");

        const startTimeout = setTimeout(() => {
            startRecognition();
        }, 1000);

        recognition.onstart = () => {
            isRecognizingRef.current = true;
            setListening(true);
            console.log("Listening...");
        };

        recognition.onend = () => {
            isRecognizingRef.current = false;
            setListening(false);

            console.log("Recognition stopped");

            if (
                mountedRef.current &&
                !isSpeakingRef.current &&
                !isProcessingRef.current
            ) {
                setTimeout(startRecognition, 1000);
            }
        };

        // Process recognized speech
        recognition.onresult = async (event) => {
            if (isProcessingRef.current) {
                return;
            }

            const transcript =
                event.results[event.results.length - 1][0]
                    .transcript.trim();

            console.log("Recognized command:", transcript);

            if (!transcript) return;

            // Wake word is now OPTIONAL
            const command = cleanCommand(transcript);

            console.log("Cleaned command:", command);

            if (!command) {
                console.log("Empty command");
                return;
            }

            setUserText(transcript);
            setAiText("");

            isProcessingRef.current = true;

            recognition.stop();

            // Website commands are handled locally, without waiting for Gemini.
            // The tab was prepared by the Click to Start button's user gesture.
            const directWebsiteCommand = getDirectWebsiteCommand(command);
            console.log("Direct website command match:", directWebsiteCommand);

            if (directWebsiteCommand) {
                console.log("Opening website in the prepared tab:", directWebsiteCommand.url);
                setUserText("");
                setAiText(directWebsiteCommand.message);
                openWebsiteInPreparedTab(directWebsiteCommand.url);
                isProcessingRef.current = false;
                return;
            }

            try {
                console.log("Sending command to Gemini:", command);

                const data = await getGeminiResponse(command);

                console.log("Gemini response:", data);

                if (!data || !data.response) {
                    throw new Error(
                        "No valid response received from backend"
                    );
                }

                setAiText(data.response);
                setUserText("");

                handlecommand(data);

            } catch (error) {
                console.error("Assistant command error:", error);

                setUserText("");
                setAiText("Sorry, something went wrong.");

                speak("Sorry, something went wrong. Please try again.");

            } finally {
                isProcessingRef.current = false;

                if (!isSpeakingRef.current) {
                    setTimeout(startRecognition, 1000);
                }
            }
        };

        recognition.onerror = (event) => {
            console.error("Speech recognition error:", event.error);

            isRecognizingRef.current = false;
            setListening(false);

            if (
                event.error === "not-allowed" ||
                event.error === "service-not-allowed" ||
                event.error === "audio-capture"
            ) {
                console.error(
                    "Please check microphone permission."
                );
            }
        };

        return () => {
            mountedRef.current = false;

            clearTimeout(startTimeout);

            recognition.onresult = null;
            recognition.onend = null;
            recognition.onerror = null;
            recognition.onstart = null;

            try {
                recognition.abort();
            } catch (error) {
                console.log(error.message);
            }

            synth.cancel();

            recognitionRef.current = null;

            isRecognizingRef.current = false;
            isSpeakingRef.current = false;
            isProcessingRef.current = false;
        };

    }, [userData]);

    return (
        <div className="w-full h-[100vh] bg-gradient-to-t from-[black] to-[#02023d] flex justify-center items-center flex-col gap-[15px] overflow-hidden max-w-screen">

            <CgMenuRight
                onClick={() => setHam(true)}
                className="lg:hidden text-white absolute top-[20px] right-[20px] w-[25px] h-[25px]"
            />

            {/* Mobile menu */}
            <div
                className={`fixed lg:hidden top-0 w-full h-full bg-[#00000053] backdrop-blur-lg p-[20px] flex flex-col gap-[20px] items-start ${
                    ham ? "translate-x-0" : "translate-x-full"
                } transition-transform`}
            >
                <RxCross1
                    onClick={() => setHam(false)}
                    className="text-white absolute top-[20px] right-[20px] w-[25px] h-[25px]"
                />

                <button
                    className="min-w-[150px] h-[60px] text-black font-semibold bg-white rounded-full text-[19px] cursor-pointer"
                    onClick={handleLogOut}
                >
                    Log Out
                </button>

                <button
                    className="min-w-[150px] h-[60px] text-black font-semibold bg-white rounded-full text-[19px] px-[20px] py-[10px] cursor-pointer"
                    onClick={() => navigate("/customize")}
                >
                    Customize your Assistant
                </button>

                <div className="w-full h-[2px] bg-gray-400"></div>

                <h1 className="text-white font-semibold text-[19px]">
                    History
                </h1>

                <div className="w-full h-[400px] overflow-y-auto flex flex-col gap-[20px]">
                    {userData?.history?.map((his, ind) => (
                        <span
                            key={ind}
                            className="text-gray-200 text-[18px] truncate"
                        >
                            {his}
                        </span>
                    ))}
                </div>
            </div>

            {/* Desktop buttons */}
            <button
                className="min-w-[150px] h-[60px] text-black font-semibold bg-white rounded-full text-[19px] absolute hidden lg:block top-[20px] right-[20px] cursor-pointer"
                onClick={handleLogOut}
            >
                Log Out
            </button>

            <button
                className="min-w-[150px] h-[60px] text-black font-semibold bg-white rounded-full text-[19px] absolute hidden lg:block top-[100px] right-[20px] px-[20px] py-[10px] cursor-pointer"
                onClick={() => navigate("/customize")}
            >
                Customize your Assistant
            </button>

            {/* Assistant image */}
            <div className="w-[300px] h-[400px] flex justify-center items-center overflow-hidden rounded-4xl shadow-lg">
                <img
                    src={userData?.assistantImage}
                    alt="Assistant"
                    className="h-full object-cover"
                />
            </div>

            <h1 className="text-white text-[18px] font-semibold text-center">
                I'm {userData?.assistantName}. You can ask me anything.
            </h1>

            {!aiText && (
                <img
                    src={userImg}
                    alt="User"
                    className="w-[200px]"
                />
            )}

            {aiText && (
                <img
                    src={aiImg}
                    alt="AI"
                    className="w-[200px]"
                />
            )}

            <h1 className="text-white text-[18px] font-semibold text-wrap text-center">
                {userText || aiText || null}
            </h1>

            <p className="text-white text-sm">
                {listening ? "Listening..." : "Microphone inactive"}
            </p>

            <button
                className="min-w-[300px] h-[60px] text-black font-semibold bg-white rounded-full text-[19px] mt-[20px] cursor-pointer"
                onClick={() =>
                    speak1(
                        `Hi ${userData?.name}, how can I help you today?`
                    )
                }
            >
                Click to Start
            </button>

        </div>
    );
}

export default Home;
