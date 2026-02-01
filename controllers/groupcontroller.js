const { where, Op } = require('sequelize');
const groupModel = require('../models/group');
const User = require('../models/user');
const archiveChatData = require('../models/archivedmsgs')
const sequelize=require('../utils/dbconncetion')
// Assuming the WebSocket server instance is passed or accessible
// For simplicity, we'll assume the main server file imports and uses this function.

// 📢 NOTE: The `wss` object from your main server file needs to be accessible here
// or the broadcast logic needs to be moved back to the main server file.
// For this example, let's assume the broadcast logic is moved to the main server file (server.js/index.js)
// and this function will return the saved message object.

const message = async (req, res) => {
    try {
        const { message, roomName } = req.body;
        const userId = req.user.id;

        // 1. Save to database
        const newMessage = await groupModel.create({ message: message, roomName: roomName, userId: userId });


        res.status(201).json({
            message: 'Message sent successfully',
            data: newMessage
        });
    } catch (err) {
        console.error('Error sending message:', err);
        res.status(500).json({ message: 'Error sending message', error: err.message });
    }
}



const getmessages = async (req, res) => {
    try {
        const currentUserId = req.user.id.toString(); // Ensure ID is a string for JSON_CONTAINS
        const roomName = req.params.roomName;

        // 🎯 CRITICAL MODIFICATION: Filter out messages deleted by the current user
      const deletionFilter = sequelize.literal(`
            NOT JSON_CONTAINS(deletedbyusers, '"${currentUserId}"')
        `);
        console.log('delddddddddddddd',deletionFilter)

        // Fetch messages, including the deletion filter
        const responses = await groupModel.findAll({
            where: { 
                roomName: roomName,
                // Combine the room filter with the deletion filter
                [Op.and]: [
                    { roomName: roomName },
                    deletionFilter
                ]
            },
            order: [['createdAt', 'DESC']],
            include: [{
                model: User,
                attributes: ['name']
            }],
            // Use plain JSON object mapping if raw is true
            raw: true 
        });
        
        console.log("Messages found:", responses.length);
        const reversedResponses = responses.reverse(); // Reverse for chronological order

        // Map the data into a cleaner object structure
        const messagesWithNames = reversedResponses.map(msg => ({
            id: msg.id,
            message: msg.message,
            userId: msg.userId,
            username: msg['user.name'], // Accessing the included user name
            timestamp: msg.timestamp,
            mediaUrl: msg.mediaUrl,
            mimeType: msg.mimeType,
            filename: msg.filename,
            isdeleted: msg.isdeleted
            // Note: deletedByUsers column is NOT included in the final output
        }));

        res.status(200).json({
            message: 'Messages retrieved successfully',
            data: {
                messages: messagesWithNames,
                currentUserId: req.user.id // Passing current ID for frontend comparison
            }
        });

    } catch (error) {
        console.error('Error in getmessages:', error);
        res.status(500).json({ error: 'Failed to retrieve messages.' });
    }
};

 
const checkingEmailExistsOrNot = async (req, res) => {
    try {
        const { email } = req.body
        const result = User.findOne({ where: { email: email } })
        if (!result) {
            res.status(404).json({ succses: false, message: 'user not found' })
        }
        res.status(200).json({ succses: true, message: 'user found' })

    } catch (err) {
        res.status(500).json({ succses: false, message: err.message })
    }

}

const ARCHIVE_BATCH_SIZE = 50; // Fetch 50 messages per scroll action


const getArchivedMessages = async (currentUserId,roomName, beforeTimestamp) => {
    // 1. Validate and convert the cursor
    const cursorDate = new Date(beforeTimestamp);
    if (isNaN(cursorDate.getTime())) {
        throw new Error("Invalid timestamp format.");
    }
     const deletionFilter = sequelize.literal(`
            NOT JSON_CONTAINS(deletedbyusers, '"${currentUserId.toString()}"')
        `);

    // 2. Query the ArchivedChat table
    const messages = await archiveChatData.findAll({
        where: {
            roomName: roomName,
             [Op.and]: [
                    { roomName: roomName },
                    deletionFilter
                ],
            // KEY LOGIC: Find records where the timestamp is strictly LESS THAN the cursor
            timestamp: {
                [Op.lt]: cursorDate
            }
        },
        limit: ARCHIVE_BATCH_SIZE,
        // Fetch them in reverse chronological order (newest archived first)
        // This is crucial for efficient indexed lookup, and we reverse it later.
        order: [['timestamp', 'DESC']],

        // Include sender details for the frontend display
        // NOTE: You must ensure your ArchivedChat model has the correct association setup to the User model
        include: [{
            model: User,
            as: 'user',// Assuming the association alias is 'sender'
            attributes: ['id', 'name']
        }],
        raw: true
    });
    // console.log('messges from archived', messages)
    // 3. Reverse the array to send the oldest messages first
    // The frontend needs the list ordered from oldest (to be prepended first) to newest
    // (to butt up against the currently displayed messages).
    return messages;

}

const deletemsg = async (req, res) => {
    try {
        const messageid = req.params.messageid
        const count = await groupModel.update({ isdeleted: true }, { where: { id: messageid } })
        console.log('cccccccccccc', count)

        return res.status(200).json({ success: true, message: 'dleted msg updated sucesfully' });
    }
    catch (err) {
        res.status(500).json({ error: err })

    }
}
const deleteforme = async (req, res) => {
    try {
        const messageid = req.params.messageid
        const currentUserId = req.user.id.toString();
        console.log('........currentuserid',currentUserId)
        if (!currentUserId) {
            return res.status(401).json({ message: 'Authentication required.' });
        }
        const obj = await groupModel.findByPk(messageid)
        console.log('delted fror me',obj)
        if (!obj) {
            return res.status(404).json({ message: 'Message not found.' });
        }
        let deletedUsers = obj.deletedbyusers || []; 
        console.log(deletedUsers)

        // Check if the currentUserId is already in the list
        if (!deletedUsers.includes(currentUserId)) {
            deletedUsers.push(currentUserId);
        }
        console.log('...........',deletedUsers)


        const [rowsUpdated] = await groupModel.update(
            { deletedbyusers: deletedUsers },
            { 
                where: { id: messageid } 
            }
        );

        if (rowsUpdated === 0) {
            console.log("not uuuupppdattted")
        }
      
    
        // If the user ID is already present, the database update is skipped.

        // 4. Respond successfully
        res.status(200).json({ 
            message: 'Message successfully deleted for current user (soft-delete).' 
        });


    }
    catch (err) {
        console.log(err)
        res.status(500).json({ error: err })
    }

}
module.exports = {
    message,
    getmessages,
    checkingEmailExistsOrNot,
    getArchivedMessages,
    deletemsg,
    deleteforme
};