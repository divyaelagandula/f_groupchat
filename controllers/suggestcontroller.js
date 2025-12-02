// suggestcontroller.js

require('dotenv').config()
const genai = require('@google/genai');

// --- 1. Helper Function for Delaying Execution (used for Backoff) ---
function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

// Configuration for the retry mechanism
const MAX_RETRIES = 5;
const INITIAL_DELAY_MS = 1000; // Start with 1 second delay

// --- 2. The Core Function with Retry Logic ---
async function generateCategory(text) {
    // Instantiate the AI client inside the function to ensure the latest config/key is used
    const ai = new genai.GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY
    });

    // Retry Loop Implementation
    for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
        try {
            const response = await ai.models.generateContent({
                model: "gemini-2.5-flash",
                // Specify the response format as JSON
                config: {
                    responseMimeType: "application/json",
                },
                contents: [
                    // Prompt for the model
                    `Generate a list of exactly 5 words or emojis, next sugggested words or emojies "${text}". 
                    Output must be a JSON object with a single key named "suggestions", 
                    where the value is an array of the 5 items.`,
                ],
            });
            
            const jsonString = response.text.trim();
            console.log('Raw JSON Output:', jsonString);

            // Parse the JSON string into a JavaScript object
            try {
                const parsedObject = JSON.parse(jsonString);
                // Success, return the clean JavaScript Array
                return parsedObject.suggestions; 
            } catch (e) {
                console.error("Failed to parse JSON output. Model did not return valid JSON:", e);
                // Return empty array if the model output is malformed (non-retryable error)
                return []; 
            }
            
        } catch (error) {
            // Check if the error is a temporary one (like 429 Quota Exceeded or 500 server error)
            if (error.status === 429 || error.status === 500 && attempt < MAX_RETRIES - 1) {
                // Calculate exponential delay: 1s, 2s, 4s, 8s, 16s...
                const delay = INITIAL_DELAY_MS * (2 ** attempt); 
                console.warn(`⚠️ API Quota Exceeded (${error.status}). Retrying in ${delay / 1000}s... (Attempt ${attempt + 1}/${MAX_RETRIES})`);
                await sleep(delay);
                // Continue the loop to retry
            } else {
                // For other fatal errors (400, 401, final retry failure), stop and report
                console.error(`❌ Fatal API error after ${attempt + 1} attempts:`, error);
                return [];
            }
        }
    }
    
    // If the loop finishes without success (all retries failed)
    console.error(`❌ Failed to get suggestions after ${MAX_RETRIES} attempts.`);
    return [];
}

// --- 3. The Controller Endpoint ---
const suggest = async (req, res) => {
    try {
        // Ensure query parameter exists and convert to lowercase
        const query = req.query.query ? req.query.query.toLowerCase() : '';
        
        // Call the function that handles API interaction and retries
        const suggestionsArray = await generateCategory(query); 
        
        console.log("Cleaned suggestions array:", suggestionsArray);
        
        // Send the clean array in the JSON response
        return res.status(200).json({ suggestions: suggestionsArray });
    }
    catch(err) {
        // This catch block handles errors *outside* of the generateCategory retry loop 
        // (e.g., issues with req.query.query access or other external errors).
        console.error('Error in suggest endpoint:', err)
        return res.status(500).json({error: err.message || 'Internal Server Error'})
    }
}

module.exports={
    suggest
}