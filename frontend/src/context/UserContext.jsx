
import React, { useEffect, useState, createContext } from "react";
import axios from "axios";

export const userDataContext = createContext();

function UserContext({ children }) {
    const serverUrl = import.meta.env.VITE_SERVER_URL || "http://localhost:5000";
    console.log("SERVER URL:", serverUrl);
    const [userData, setUserData] = useState(null);
    const [frontendImage, setFrontendImage] = useState(null);
    const [backendImage, setBackendImage] = useState(null);
    const [selectedImage, setSelectedImage] = useState(null);

    // Get logged-in user
    const handleCurrentUser = async () => {
        try {
            const result = await axios.get(
                `${serverUrl}/api/user/current`,
                { withCredentials: true }
            );

            setUserData(result.data);
            console.log("Current user:", result.data);

        } catch (error) {
            console.error(
                "Current user error:",
                error.response?.data || error.message
            );
        }
    };

    // Send voice command to backend and get Gemini response
    const getGeminiResponse = async (command) => {
        try {
            console.log("Sending command to backend:", command);

            const result = await axios.post(
                `${serverUrl}/api/user/asktoAssistant`,
                { command },
                {
                    withCredentials: true,
                    headers: {
                        "Content-Type": "application/json"
                    },
                    timeout: 60000
                }
            );

            console.log("Backend response:", result.data);

            if (!result.data || !result.data.response) {
                throw new Error("Backend returned an empty response");
            }

            return result.data;

        } catch (error) {
            console.error(
                "Gemini API request failed:",
                error.response?.data || error.message
            );

            throw error;
        }
    };

    // Load current user when component mounts
    useEffect(() => {
        handleCurrentUser();
    }, []);

    const value = {
        serverUrl,
        userData,
        setUserData,
        frontendImage,
        setFrontendImage,
        backendImage,
        setBackendImage,
        selectedImage,
        setSelectedImage,
        getGeminiResponse
    };

    return (
        <userDataContext.Provider value={value}>
            {children}
        </userDataContext.Provider>
    );
}

export default UserContext;
