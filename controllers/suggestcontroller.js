require('dotenv').config()
const genai = require('@google/genai');
// In your generateCategory function

async function generateCategory(text) {
    const ai = new genai.GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY
    });

    const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        // --- KEY CHANGE 1: Specify the response format as JSON ---
        config: {
            responseMimeType: "application/json",
        },
        contents: [
            // --- KEY CHANGE 2: Instruct the model to structure the response ---
            `Generate a list of exactly 5 words or emojis, next sugggested words or emojies "${text}". 
            Output must be a JSON object with a single key named "suggestions", 
            where the value is an array of the 5 items.`,
        ],
    });
    
    const jsonString = response.text.trim();
    console.log('Raw JSON Output:', jsonString);

    // --- KEY CHANGE 3: Parse the JSON string into a JavaScript object ---
    try {
        const parsedObject = JSON.parse(jsonString);
        return parsedObject.suggestions; // Returns a clean JavaScript Array
    } catch (e) {
        console.error("Failed to parse JSON output:", e);
        // Fallback or error handling if parsing fails
        return [];
    }
}

const suggest = async (req, res) => {
    try {
        const query = req.query.query.toLowerCase();
        
        // generateCategory now returns a clean Array directly
        const suggestionsArray = await generateCategory(query); 
        
        console.log("Cleaned suggestions array:", suggestionsArray);
        
        // Send the clean array in the JSON response
        return res.status(200).json({ suggestions: suggestionsArray });
    }
    catch(err) {
        // ... (Error handling)
        console.log(err)
        return res.status(500).json({error:err})
    }
}
module.exports={
    suggest
}